import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { projectKeys, verifySubject } from "./auth.ts";
import type { McpConfig } from "./config.ts";

export function createApp(
  config: McpConfig,
  keys = projectKeys(config.issuer),
) {
  const resource = new URL(config.resource);
  const metadataUrl = `${config.resource}/.well-known/oauth-protected-resource`;
  const metadataPaths = new Set([
    new URL(metadataUrl).pathname,
    "/.well-known/oauth-protected-resource",
    `/.well-known/oauth-protected-resource${resource.pathname}`,
  ]);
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
      return new Response("Forbidden origin", { status: 403 });
    }
    const url = new URL(request.url);
    // Bearer credentials belong exclusively in the Authorization header.
    if (
      [...url.searchParams.keys()].some((key) =>
        ["access_token", "token", "authorization"].includes(key.toLowerCase())
      )
    ) return challenge();
    if (request.method === "GET" && metadataPaths.has(url.pathname)) {
      return Response.json({
        resource: config.resource,
        authorization_servers: [config.issuer],
        bearer_methods_supported: ["header"],
      });
    }
    if (url.pathname.replace(/\/$/, "") !== resource.pathname) {
      return new Response("Not found", { status: 404 });
    }
    const match = /^Bearer ([^\s,]+)$/i.exec(
      request.headers.get("Authorization") ?? "",
    );
    if (!match?.[1]) return challenge();
    let sub: string;
    try {
      sub = await verifySubject(match[1], config.issuer, keys);
    } catch {
      // Never log credentials, request URLs, claims, or verification errors.
      return challenge();
    }
    // No session store; both the handler and the SDK server live for this request.
    const handler = createMcpHandler(() => {
      const server = new McpServer({ name: "shtab-mcp-ro", version: "0.1.0" });
      server.registerTool("ping", {
        description: "Local compatibility probe; no database access.",
        inputSchema: z.object({}).strict(),
        annotations: {
          readOnlyHint: true,
          destructiveHint: false,
          openWorldHint: false,
        },
      }, () => {
        const result = { ok: true, sub };
        return {
          content: [{ type: "text", text: JSON.stringify(result) }],
          structuredContent: result,
        };
      });
      return server;
    }, { legacy: "stateless", maxRequestBodySize: 64 * 1024 });
    try {
      const response = await handler.fetch(request);
      response.headers.set("Cache-Control", "no-store");
      return response;
    } catch {
      return Response.json({ error: "MCP request failed" }, { status: 500 });
    }
  };
}
