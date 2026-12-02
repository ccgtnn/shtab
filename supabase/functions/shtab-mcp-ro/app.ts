import {
  createMcpHandler,
  readRequestBody,
} from "@modelcontextprotocol/server";
import { jwksUnavailable, projectKeys, verifyPrincipal } from "./auth.ts";
import type { McpConfig } from "./config.ts";
import { type ClientFactory, createUserClient, ReadError } from "./database.ts";
import { readServer } from "./tools.ts";
import { bufferResponse } from "./transport.ts";

// Supabase's gateway removes /functions/v1 before invoking the function.
// Normalize only routing comparisons; advertised URLs remain public URLs.
function routingPath(pathname: string): string {
  return pathname.replace(/^\/functions\/v1(?=\/)/, "").replace(/\/$/, "");
}

export function createApp(
  config: McpConfig,
  keys = projectKeys(config.issuer),
  clientFactory: ClientFactory = createUserClient,
) {
  const resource = new URL(config.resource);
  const metadataUrl = `${config.resource}/.well-known/oauth-protected-resource`;
  const resourcePath = routingPath(resource.pathname);
  const metadataPaths = new Set([
    new URL(metadataUrl).pathname,
    "/.well-known/oauth-protected-resource",
    `/.well-known/oauth-protected-resource${resource.pathname}`,
  ].map(routingPath));
  const challenge = () =>
    Response.json({ error: "unauthorized" }, {
      status: 401,
      headers: {
        "WWW-Authenticate": `Bearer resource_metadata="${metadataUrl}"`,
        "Cache-Control": "no-store",
      },
    });

  const serve = async (request: Request): Promise<Response> => {
    const origin = request.headers.get("Origin");
    if (origin !== null && !config.allowedOrigins.includes(origin)) {
      return new Response("Forbidden origin", {
        status: 403,
        headers: { "Cache-Control": "no-store" },
      });
    }
    const url = new URL(request.url);
    // Bearer credentials belong exclusively in the Authorization header.
    if (
      [...url.searchParams.keys()].some((key) =>
        ["access_token", "token", "authorization"].includes(key.toLowerCase())
      )
    ) return challenge();
    const pathname = routingPath(url.pathname);
    if (request.method === "GET" && metadataPaths.has(pathname)) {
      return Response.json({
        resource: config.resource,
        authorization_servers: [config.issuer],
        bearer_methods_supported: ["header"],
      });
    }
    if (pathname !== resourcePath) {
      return new Response("Not found", { status: 404 });
    }
    const match = /^Bearer ([^\s,]+)$/i.exec(
      request.headers.get("Authorization") ?? "",
    );
    if (!match?.[1]) return challenge();
    try {
      const principal = await verifyPrincipal(match[1], config.issuer, keys);
      if (principal.sub !== config.ownerUserId) {
        return Response.json({ error: "Forbidden" }, {
          status: 403,
          headers: { "Cache-Control": "no-store" },
        });
      }
    } catch (error) {
      // Never log credentials, request URLs, claims, or verification errors.
      return jwksUnavailable(error)
        ? Response.json({ error: "Verification unavailable" }, {
          status: 503,
          headers: { "Cache-Control": "no-store" },
        })
        : challenge();
    }
    let body: unknown;
    if (request.method === "POST") {
      try {
        const input = await readRequestBody(request, 64 * 1024);
        if (input.tooLarge) {
          return Response.json({ error: "Request too large" }, { status: 413 });
        }
        body = JSON.parse(input.text);
        if (!body || typeof body !== "object" || Array.isArray(body)) {
          return Response.json({ error: "Expected a single JSON-RPC object" }, {
            status: 400,
          });
        }
      } catch {
        return Response.json({ error: "Invalid JSON request" }, {
          status: 400,
        });
      }
    }
    let failure: ReadError | undefined;
    let requestId: string | undefined;
    let client;
    try {
      client = clientFactory(config, match[1]);
    } catch {
      return Response.json({ error: "Data unavailable" }, {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      });
    }
    // No permission cache/session store: new client and server for every request.
    const handler = createMcpHandler(() =>
      readServer(client, (error) => {
        failure = error;
      }, (id) => {
        requestId = id;
      }), {
      legacy: "stateless",
      maxRequestBodySize: 64 * 1024,
    });
    try {
      let response = await handler.fetch(request, { parsedBody: body });
      if (body && (body as Record<string, unknown>).method === "tools/call") {
        // Finite stateless SSE: choose status before sending any headers/data.
        response = await bufferResponse(response);
      }
      if (failure && !["too_large", "invalid"].includes(failure.code)) {
        if (failure.code === "unauthorized") return challenge();
        const status = failure.code === "rate_limited"
          ? 429
          : failure.code === "denied"
          ? 403
          : 503;
        const headers = new Headers({ "Cache-Control": "no-store" });
        if (failure.code === "rate_limited") {
          headers.set("Retry-After", String(failure.retryAfter));
        }
        if (requestId) headers.set("X-Request-Id", requestId);
        const id = (body as Record<string, unknown>)?.id;
        const payload = {
          jsonrpc: "2.0",
          id: typeof id === "string" || typeof id === "number" ? id : null,
          error: {
            code: status === 429 ? -32029 : status === 403 ? -32003 : -32603,
            message: status === 429
              ? "Rate limited"
              : status === 403
              ? "Access denied"
              : "Data unavailable",
            ...(requestId ? { data: { request_id: requestId } } : {}),
          },
        };
        if (
          response.headers.get("Content-Type")?.includes("text/event-stream")
        ) {
          headers.set("Content-Type", "text/event-stream");
          return new Response(
            `event: message\ndata: ${JSON.stringify(payload)}\n\n`,
            { status, headers },
          );
        }
        return Response.json(payload, { status, headers });
      }
      response.headers.set("Cache-Control", "no-store");
      if (requestId) response.headers.set("X-Request-Id", requestId);
      return response;
    } catch {
      return Response.json({ error: "Data unavailable" }, {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      });
    }
  };
  return async (request: Request) => {
    const response = await serve(request);
    response.headers.set("Cache-Control", "no-store");
    return response;
  };
}
