import { createClient } from "@supabase/supabase-js";
import type { McpConfig } from "./config.ts";

export type McpRpc =
  | "ai_access_active"
  | "overview_days"
  | "overview_stats"
  | "today_snapshot"
  | "tracker_stats"
  | "weight_overview"
  | "ai_audit_log"; // Sole metadata-write exception; no business writes.
export interface ReadClient {
  rpc(name: McpRpc, args: Record<string, string | number>): Promise<{
    data: unknown;
    error: { code?: string } | null;
  }>;
}
export type ClientFactory = (config: McpConfig, token: string) => ReadClient;

export const createUserClient: ClientFactory = (config, token) => {
  // Fresh user context on every HTTP request; never use an admin key/session.
  const client = createClient(config.supabaseUrl, config.publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  return {
    async rpc(name, args) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10_000);
      try {
        const { data, error } = await client.rpc(name, args).abortSignal(
          controller.signal,
        );
        return { data, error };
      } finally {
        clearTimeout(timeout);
      }
    },
  };
};

export class ReadError extends Error {
  constructor(readonly revoked: boolean) {
    super(
      revoked
        ? "Доступ отозван / Access revoked"
        : "Не удалось получить данные / Data unavailable",
    );
  }
}
export async function readRpc(
  client: ReadClient,
  name: Exclude<McpRpc, "ai_audit_log">,
  args: Record<string, string>,
): Promise<unknown> {
  try {
    const result = await client.rpc(name, args);
    if (result.error) throw new ReadError(result.error.code === "42501");
    return result.data;
  } catch (error) {
    if (error instanceof ReadError) throw error;
    // SQL/transport errors may contain personal data. Never forward or log them.
    throw new ReadError(false);
  }
}
