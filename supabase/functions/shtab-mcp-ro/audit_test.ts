import assert from "node:assert/strict";
import { createApp } from "./app.ts";
import {
  callTool,
  config,
  keys,
  mockDatabase,
  request,
  rpc,
  token,
} from "./fixtures.ts";
import { snapshot } from "./samples.ts";
import { auditTool, keepAlive } from "./audit.ts";
import type { McpRpc, ReadClient } from "./database.ts";

Deno.test("one metadata-only audit RPC follows a completed tool, never tools/list", async () => {
  const db = mockDatabase();
  await callTool(
    "get_day",
    { date: "2025-01-08", include_notes: true },
    db.app,
  );
  assert.deepEqual(db.events, [
    "ai_access_active",
    "today_snapshot",
    "ai_audit_log",
  ]);
  assert.equal(db.auditCalls.length, 1);
  const call = db.auditCalls[0];
  assert.equal(call?.name, "ai_audit_log");
  assert.deepEqual(Object.keys(call?.args ?? {}).sort(), [
    "p_duration_ms",
    "p_status",
    "p_tool",
  ]);
  assert.equal(call?.args.p_tool, "get_day");
  assert.equal(call?.args.p_status, "ok");
  assert.ok(Number.isInteger(call?.args.p_duration_ms));
  assert.ok(Number(call?.args.p_duration_ms) >= 0);
  assert.ok(!JSON.stringify(call?.args).includes("Fictional private"));
  await rpc(await db.app(request(await token())));
  assert.equal(db.auditCalls.length, 1);
});
Deno.test("invalid arguments, unknown tool and too-large result get bounded audit labels", async () => {
  const db = mockDatabase({
    today_snapshot: {
      ...snapshot,
      day: { ...snapshot.day, notes: "Ж".repeat(20_000) },
    },
  });
  await callTool(
    "get_day",
    { date: "invalid", extra: "private-input" },
    db.app,
  );
  await rpc(
    await db.app(
      request(await token(), {
        method: "tools/call",
        params: { name: "Fictional private token", arguments: {} },
      }),
    ),
    true,
  );
  await callTool(
    "get_day",
    { date: "2025-01-08", include_notes: true },
    db.app,
  );
  assert.deepEqual(
    db.auditCalls.map((row) => [row.args.p_tool, row.args.p_status]),
    [
      ["get_day", "invalid"],
      ["unknown", "invalid"],
      ["get_day", "too_large"],
    ],
  );
});
Deno.test("audit errors or a thrown lifetime hook do not affect a successful response", async () => {
  for (const failure of ["error", "throw"]) {
    const db = mockDatabase();
    const pending: Promise<void>[] = [];
    const serve = createApp(config, keys, (cfg, bearer) => {
      const client = db.factory(cfg, bearer);
      return {
        rpc(name, args) {
          if (name !== "ai_audit_log") return client.rpc(name, args);
          if (failure === "throw") throw new Error("Fictional private error");
          return Promise.resolve({ data: null, error: { code: "XX000" } });
        },
      };
    }, (task) => {
      pending.push(task);
      throw new Error("worker gone");
    });
    const result = await callTool("get_day", { date: "2025-01-08" }, serve);
    assert.equal(result.result.isError, undefined);
    assert.ok(result.result.structuredContent.snapshot);
    await Promise.all(pending);
  }
});
Deno.test("audit is fire-and-forget and starts only after the data RPC finishes", async () => {
  let releaseData: (value: { data: unknown; error: null }) => void = () => {};
  let releaseLog: (value: { data: null; error: null }) => void = () => {};
  let dataStarted: () => void = () => {};
  const started = new Promise<void>((resolve) => {
    dataStarted = resolve;
  });
  const data = new Promise<{ data: unknown; error: null }>((resolve) => {
    releaseData = resolve;
  });
  const log = new Promise<{ data: null; error: null }>((resolve) => {
    releaseLog = resolve;
  });
  const pending: Promise<void>[] = [];
  let logged = false;
  const client: ReadClient = {
    rpc(name) {
      if (name === "ai_access_active") {
        return Promise.resolve({
          data: true,
          error: null,
        });
      }
      if (name === "ai_audit_log") {
        logged = true;
        return log;
      }
      dataStarted();
      return data;
    },
  };
  const serve = createApp(config, keys, () => client, (task) => {
    pending.push(task);
  });
  const result = callTool("get_day", { date: "2025-01-08" }, serve);
  await started;
  assert.equal(logged, false);
  releaseData({ data: snapshot, error: null });
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const response = await Promise.race([
      result,
      new Promise<never>((_, reject) => {
        timeout = setTimeout(
          () => reject(new Error("audit blocked response")),
          1000,
        );
      }),
    ]);
    assert.equal(response.result.isError, undefined);
    assert.equal(logged, true);
  } finally {
    clearTimeout(timeout);
    releaseLog({ data: null, error: null });
    await Promise.all(pending);
  }
});
Deno.test("denied, SQL and transport failures are classified without recording details", async () => {
  for (const [code, expected] of [["42501", "denied"], ["XX000", "error"]]) {
    const statuses: unknown[] = [];
    const serve = createApp(config, keys, () => ({
      rpc(name: McpRpc, args) {
        if (name === "ai_audit_log") {
          statuses.push(args.p_status);
          return Promise.resolve({ data: null, error: null });
        }
        return Promise.resolve(
          name === "ai_access_active"
            ? { data: true, error: null }
            : { data: null, error: { code } },
        );
      },
    }));
    await callTool(
      "get_trackers",
      { from: "2025-01-01", to: "2025-01-08" },
      serve,
    );
    assert.deepEqual(statuses, [expected]);
  }
  const denied = mockDatabase({ ai_access_active: false });
  const response = await denied.app(
    request(await token(), {
      method: "tools/call",
      params: { name: "get_day", arguments: { date: "2025-01-08" } },
    }),
  );
  assert.equal(response.status, 403);
  await response.text();
  await Promise.resolve();
  assert.equal(denied.auditCalls[0]?.args.p_status, "denied");
});
Deno.test("arbitrary names are redacted; EdgeRuntime extends background lifetime", () => {
  assert.equal(
    auditTool({ method: "tools/call", params: { name: "private-input" } }),
    "unknown",
  );
  assert.equal(auditTool({ method: "tools/list" }), undefined);
  const target = globalThis as typeof globalThis & {
    EdgeRuntime?: { waitUntil(task: Promise<void>): void };
  };
  const original = target.EdgeRuntime;
  const captured: Promise<void>[] = [];
  try {
    target.EdgeRuntime = {
      waitUntil: (task) => {
        captured.push(task);
      },
    };
    const task = Promise.resolve();
    keepAlive(task);
    assert.deepEqual(captured, [task]);
  } finally {
    target.EdgeRuntime = original;
  }
});
