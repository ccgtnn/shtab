import {
  createMcpHandler,
  readRequestBody,
} from "@modelcontextprotocol/server";
import { projectKeys, verifyPrincipal } from "./auth.ts";
import type { McpConfig } from "./config.ts";
import {
  type ClientFactory,
  createUserClient,
  type ReadClient,
  ReadError,
  readRpc,
} from "./database.ts";
import { readServer } from "./tools.ts";
import {
  auditResponse,
  type AuditStatus,
  auditTool,
  type BackgroundTask,
  keepAlive,
  logAudit,
} from "./audit.ts";

// Supabase's gateway removes /functions/v1 before invoking the function.
// Normalize only routing comparisons; advertised URLs remain public URLs.
function routingPath(pathname: string): string {
  return pathname.replace(/^\/functions\/v1(?=\/)/, "").replace(/\/$/, "");
}

export function createApp(
  config: McpConfig,
  keys = projectKeys(config.issuer),
  clientFactory: ClientFactory = createUserClient,
  background: BackgroundTask = keepAlive,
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

  return async (request: Request): Promise<Response> => {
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
      await verifyPrincipal(match[1], config.issuer, keys);
    } catch {
      // Never log credentials, request URLs, claims, or verification errors.
      return challenge();
    }
    const started = performance.now();
    let body: unknown;
    if (request.method === "POST") {
      try {
        const input = await readRequestBody(request, 64 * 1024);
        if (input.tooLarge) {
          return Response.json({ error: "Request too large" }, { status: 413 });
        }
        body = JSON.parse(input.text);
      } catch {
        return Response.json({ error: "Invalid JSON request" }, {
          status: 400,
        });
      }
    }
    const tool = auditTool(body);
    let status: AuditStatus = "invalid";
    let client: ReadClient;
    try {
      client = clientFactory(config, match[1]);
    } catch {
      return Response.json({ error: "Access check unavailable" }, {
        status: 503,
      });
    }
    const complete = (response: Response) =>
      tool === undefined ? response : auditResponse(response, (failed) => {
        logAudit(
          client,
          tool,
          failed ? "error" : status,
          performance.now() - started,
          background,
        );
      });
    try {
      if (
        await readRpc(client, "ai_access_active", { p_mode: "ro" }) !== true
      ) {
        status = "denied";
        return complete(Response.json({
          error: "Доступ отозван или не выдан / Access revoked or not granted",
        }, { status: 403, headers: { "Cache-Control": "no-store" } }));
      }
    } catch (error) {
      const revoked = error instanceof ReadError && error.revoked;
      status = revoked ? "denied" : "error";
      return complete(Response.json({
        error: revoked
          ? "Доступ отозван или не выдан / Access revoked or not granted"
          : "Не удалось проверить доступ / Access check unavailable",
      }, {
        status: revoked ? 403 : 503,
        headers: { "Cache-Control": "no-store" },
      }));
    }
    // No permission cache/session store: new client and server for every request.
    const handler = createMcpHandler(() =>
      readServer(client, (value) => {
        status = value;
      }), {
      legacy: "stateless",
      maxRequestBodySize: 64 * 1024,
    });
    try {
      const response = await handler.fetch(request, { parsedBody: body });
      response.headers.set("Cache-Control", "no-store");
      return complete(response);
    } catch {
      status = "error";
      return complete(
        Response.json({ error: "MCP request failed" }, { status: 500 }),
      );
    }
  };
}
