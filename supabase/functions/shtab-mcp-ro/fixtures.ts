import assert from "node:assert/strict";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { createApp } from "./app.ts";
import type { ClientFactory, McpRpc, ReadClient, RpcArgs } from "./database.ts";
import { overview, snapshot, stats, trackers, weight } from "./samples.ts";

import {
  daySnapshot,
  overviewDays,
  overviewStats,
  pick,
  rows,
  sleepKeys,
  trackerStats,
  weightOverview,
} from "./sample_projection.ts";

export const requestId = "33333333-3333-4333-8333-333333333333";
export const ok = (data: Record<string, unknown>) => ({
  ok: true,
  request_id: requestId,
  data,
});
export const denied = (code: string, extra = {}) => ({
  ok: false,
  request_id: requestId,
  error: { code, ...extra },
});
export const config = {
  ownerUserId: "11111111-1111-4111-8111-111111111111",
  resource: "https://example.supabase.co/functions/v1/shtab-mcp-ro",
  issuer: "https://example.supabase.co/auth/v1",
  supabaseUrl: "https://example.supabase.co",
  publishableKey: "sb_publishable_fictional",
  allowedOrigins: ["https://example.test"],
};
export const subject = "11111111-1111-4111-8111-111111111111";
const pair = await generateKeyPair("ES256", { extractable: true });
export const jwk = {
  ...await exportJWK(pair.publicKey),
  kid: "local-test",
  alg: "ES256",
};
export const keys = createLocalJWKSet({ keys: [jwk] });
export function mockDatabase(
  responses: Partial<Record<McpRpc, unknown>> = {},
) {
  const calls: {
    name: McpRpc;
    args: RpcArgs;
    token: string;
  }[] = [];
  const auditCalls: typeof calls = [];
  const events: string[] = [];
  const clients: ReadClient[] = [];
  const defaults: Record<McpRpc, unknown> = {
    ai_get_overview: ok({
      days: overviewDays(overview),
      stats: overviewStats(stats),
    }),
    ai_get_day: ok({ snapshot: daySnapshot(snapshot, false) }),
    ai_get_trackers: ok({ trackers: trackerStats(trackers) }),
    ai_get_sleep: ok({ sleep: rows(overview, (row) => pick(row, sleepKeys)) }),
    ai_get_weight: ok({ weight: weightOverview(weight) }),
  };
  const factory: ClientFactory = (_config, bearer) => {
    const client: ReadClient = {
      rpc(name, args) {
        events.push(name);
        calls.push({
          name,
          args,
          token: bearer,
        });
        return Promise.resolve({
          data: Object.hasOwn(responses, name)
            ? responses[name]
            : name === "ai_get_day"
            ? ok({
              snapshot: daySnapshot(snapshot, args.p_include_notes === true),
            })
            : defaults[name],
          error: null,
        });
      },
    };
    clients.push(client);
    return client;
  };
  return {
    calls,
    auditCalls,
    events,
    clients,
    factory,
    app: createApp(config, keys, factory),
  };
}
export const app = mockDatabase().app;

export async function token(
  claims: Record<string, unknown> = {},
  key = pair.privateKey,
): Promise<string> {
  return await new SignJWT({
    iss: config.issuer,
    sub: subject,
    exp: Math.floor(Date.now() / 1000) + 300,
    aud: "authenticated",
    role: "authenticated",
    client_id: "fictional-client",
    ...claims,
  }).setProtectedHeader({ alg: "ES256", kid: "local-test" }).sign(key);
}

export function request(
  bearer?: string,
  options: {
    origin?: string;
    protocolVersion?: string;
    path?: string;
    method?: string;
    params?: Record<string, unknown>;
  } = {},
): Request {
  const headers = new Headers({
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
  });
  if (bearer !== undefined) headers.set("Authorization", `Bearer ${bearer}`);
  if (options.origin !== undefined) headers.set("Origin", options.origin);
  if (options.protocolVersion) {
    headers.set("MCP-Protocol-Version", options.protocolVersion);
  }
  const method = options.method ?? "tools/list";
  if (options.protocolVersion) {
    headers.set("Mcp-Method", method);
    if (typeof options.params?.name === "string") {
      headers.set("Mcp-Name", options.params.name);
    }
  }
  return new Request(`${config.resource}${options.path ?? ""}`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method,
      params: options.params,
    }),
  });
}

interface RpcResponse {
  result: {
    tools: {
      name: string;
      description: string;
      inputSchema: Record<string, unknown>;
      annotations: {
        readOnlyHint: boolean;
        destructiveHint: boolean;
        openWorldHint: boolean;
      };
    }[];
    structuredContent: Record<string, unknown>;
    isError?: boolean;
    content: { type: string; text: string }[];
    protocolVersion?: string;
  };
  error?: unknown;
}

export async function rpc(
  response: Response,
  expectError = false,
): Promise<RpcResponse> {
  const body = await response.text();
  assert.equal(response.status, 200, body);
  assert.equal(response.headers.get("mcp-session-id"), null);
  const data =
    response.headers.get("Content-Type")?.includes("text/event-stream")
      ? body.split("\n").filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trim()).join("\n")
      : body;
  const parsed = JSON.parse(data) as RpcResponse;
  if (!expectError) assert.equal(parsed.error, undefined, data);
  return parsed;
}

export async function callTool(
  name: string,
  args: Record<string, unknown>,
  serve = app,
) {
  return await rpc(
    await serve(request(await token(), {
      method: "tools/call",
      params: { name, arguments: args },
    })),
  );
}
