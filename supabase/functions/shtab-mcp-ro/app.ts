import { createMcpHandler } from "@modelcontextprotocol/server";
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

export function createApp(
  config: McpConfig,
  keys = projectKeys(config.issuer),
  clientFactory: ClientFactory = createUserClient,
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
    try {
      await verifyPrincipal(match[1], config.issuer, keys);
    } catch {
      // Never log credentials, request URLs, claims, or verification errors.
      return challenge();
    }
    let client: ReadClient;
    try {
      client = clientFactory(config, match[1]);
      if (
        await readRpc(client, "ai_access_active", { p_mode: "ro" }) !== true
      ) {
        return Response.json({
          error: "Доступ отозван или не выдан / Access revoked or not granted",
        }, { status: 403, headers: { "Cache-Control": "no-store" } });
      }
    } catch (error) {
      const revoked = error instanceof ReadError && error.revoked;
      return Response.json({
        error: revoked
          ? "Доступ отозван или не выдан / Access revoked or not granted"
          : "Не удалось проверить доступ / Access check unavailable",
      }, {
        status: revoked ? 403 : 503,
        headers: { "Cache-Control": "no-store" },
      });
    }
    // No permission cache/session store: new client and server for every request.
    const handler = createMcpHandler(() => readServer(client), {
      legacy: "stateless",
      maxRequestBodySize: 64 * 1024,
    });
    try {
      const response = await handler.fetch(request);
      response.headers.set("Cache-Control", "no-store");
      return response;
    } catch {
      return Response.json({ error: "MCP request failed" }, { status: 500 });
    }
  };
}
