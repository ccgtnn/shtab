import { z } from "zod";
import type { McpConfig } from "./config.ts";

export const rpcNames = [
  "ai_get_overview",
  "ai_get_day",
  "ai_get_trackers",
  "ai_get_sleep",
  "ai_get_weight",
] as const;
export type McpRpc = typeof rpcNames[number];
export type RpcArgs = Record<string, string | boolean>;
export interface ReadClient {
  rpc(
    name: McpRpc,
    args: RpcArgs,
  ): Promise<
    { data: unknown; error: { code?: string } | null; status?: number }
  >;
}
export type ClientFactory = (config: McpConfig, token: string) => ReadClient;
export const createUserClient: ClientFactory = (config, token) => ({
  async rpc(name, args) {
    if (!rpcNames.includes(name)) throw new ReadError("error");
    // Preserve envelopes on non-2xx; supabase-js discards their bodies.
    const response = await fetch(`${config.supabaseUrl}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: config.publishableKey,
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(10_000),
      redirect: "error",
      cache: "no-store",
    });
    const data = await response.json();
    const code = data && typeof data === "object" ? data.code : undefined;
    return {
      data,
      status: response.status,
      error: ["PGRST301", "PGRST302", "PGRST303"].includes(code)
        ? { code }
        : null,
    };
  },
});
const requestId = z.uuid();
const envelope = z.union([
  z.strictObject({
    ok: z.literal(true),
    request_id: requestId,
    data: z.record(z.string(), z.unknown()),
  }),
  z.strictObject({
    ok: z.literal(false),
    request_id: requestId,
    error: z.union([
      z.strictObject({
        code: z.literal("rate_limited"),
        retry_after_seconds: z.number().int().min(1).max(
          Number.MAX_SAFE_INTEGER,
        ),
      }),
      z.strictObject({
        code: z.enum(["denied", "invalid", "too_large", "error"]),
      }),
    ]),
  }),
]);
export type FailureCode =
  | "unauthorized"
  | "denied"
  | "rate_limited"
  | "invalid"
  | "too_large"
  | "error";
export class ReadError extends Error {
  constructor(
    readonly code: FailureCode,
    readonly requestId?: string,
    readonly retryAfter?: number,
  ) {
    super("Data unavailable");
  }
}
export interface ReadResult {
  data: Record<string, unknown>;
  requestId: string;
}
export async function readRpc(
  client: ReadClient,
  name: McpRpc,
  args: RpcArgs,
): Promise<ReadResult> {
  try {
    const result = await client.rpc(name, args);
    if (result.error) {
      throw new ReadError(
        ["PGRST301", "PGRST302", "PGRST303"].includes(result.error.code ?? "")
          ? "unauthorized"
          : "error",
      );
    }
    const parsed = envelope.safeParse(result.data);
    if (!parsed.success) throw new ReadError("error");
    const value = parsed.data;
    if (!value.ok) {
      throw new ReadError(
        value.error.code,
        value.request_id,
        value.error.code === "rate_limited"
          ? value.error.retry_after_seconds
          : undefined,
      );
    }
    if (
      result.status !== undefined &&
      (result.status < 200 || result.status >= 300)
    ) throw new ReadError("error", value.request_id);
    return { data: value.data, requestId: value.request_id };
  } catch (error) {
    if (error instanceof ReadError) throw error;
    // Never expose SQL/transport details, arguments or personal data.
    throw new ReadError("error");
  }
}
