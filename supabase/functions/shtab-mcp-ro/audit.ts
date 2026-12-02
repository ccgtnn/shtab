import type { ReadClient } from "./database.ts";

export type AuditStatus = "ok" | "denied" | "error" | "too_large" | "invalid";
const tools = new Set([
  "get_overview",
  "get_day",
  "get_trackers",
  "get_sleep",
  "get_weight",
]);
export function auditTool(body: unknown): string | undefined {
  if (!body || typeof body !== "object" || Array.isArray(body)) return;
  const request = body as Record<string, unknown>;
  if (request.method !== "tools/call") return;
  const params = request.params;
  const name = params && typeof params === "object" && !Array.isArray(params)
    ? (params as Record<string, unknown>).name
    : undefined;
  // Never persist an arbitrary name: it could contain a token or user text.
  return typeof name === "string" && tools.has(name) ? name : "unknown";
}
export type BackgroundTask = (task: Promise<void>) => void;
export const keepAlive: BackgroundTask = (task) => {
  const runtime = (globalThis as typeof globalThis & {
    EdgeRuntime?: { waitUntil(task: Promise<void>): void };
  }).EdgeRuntime;
  runtime?.waitUntil(task);
};
export function logAudit(
  client: ReadClient,
  tool: string,
  status: AuditStatus,
  duration: number,
  background: BackgroundTask,
): void {
  const task = Promise.resolve().then(async () => {
    await client.rpc("ai_audit_log", {
      p_tool: tool,
      p_status: status,
      p_duration_ms: Math.max(0, Math.round(duration)),
    });
  }).catch(() => {});
  // RPC errors and missing worker lifetime support must not affect the response.
  try {
    background(task);
  } catch { /* The rejection handler is already attached. */ }
}

// fetch() may return SSE headers before a tool finishes. Observe stream EOF,
// without inspecting/buffering its data, so audit runs AFTER the actual result.
export function auditResponse(
  response: Response,
  finish: (failed: boolean) => void,
): Response {
  let finished = false;
  const done = (failed = false) => {
    if (!finished) {
      finished = true;
      finish(failed);
    }
  };
  if (!response.body) {
    done();
    return response;
  }
  const reader = response.body.getReader();
  return new Response(
    new ReadableStream<Uint8Array>({
      async pull(controller) {
        try {
          const chunk = await reader.read();
          if (chunk.done) {
            done();
            controller.close();
          } else controller.enqueue(chunk.value);
        } catch {
          done(true);
          controller.error(new Error("MCP stream failed"));
        }
      },
      async cancel() {
        done(true);
        try {
          await reader.cancel();
        } catch { /* No data logging. */ }
      },
    }),
    {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    },
  );
}
