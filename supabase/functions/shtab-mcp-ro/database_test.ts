import assert from "node:assert/strict";
import {
  createUserClient,
  type McpRpc,
  ReadError,
  readRpc,
  rpcNames,
} from "./database.ts";
import { config, denied, ok, requestId } from "./fixtures.ts";
Deno.test("five allowlisted POST calls carry original JWT/key/args; legacy RPC rejected", async () => {
  const original = globalThis.fetch;
  const requests: Request[] = [];
  globalThis.fetch = (input, init) => {
    requests.push(new Request(input, init));
    return Promise.resolve(Response.json(ok({ snapshot: null })));
  };
  try {
    for (const name of rpcNames) {
      await readRpc(createUserClient(config, `fictional-${name}`), name, {
        p_date: "2025-01-08",
        p_include_notes: false,
      });
    }
    for (const [index, req] of requests.entries()) {
      assert.equal(req.method, "POST");
      assert.equal(
        req.url,
        `${config.supabaseUrl}/rest/v1/rpc/${rpcNames[index]}`,
      );
      assert.equal(
        req.headers.get("Authorization"),
        `Bearer fictional-${rpcNames[index]}`,
      );
      assert.equal(req.headers.get("apikey"), config.publishableKey);
      assert.deepEqual(await req.json(), {
        p_date: "2025-01-08",
        p_include_notes: false,
      });
    }
    for (
      const name of [
        "ai_access_active",
        "ai_audit_log",
        "overview_days",
        "overview_stats",
        "today_snapshot",
        "tracker_stats",
        "weight_overview",
      ]
    ) {
      await assert.rejects(() =>
        createUserClient(config, "fictional").rpc(name as McpRpc, {})
      );
    }
    assert.equal(requests.length, 5);
  } finally {
    globalThis.fetch = original;
  }
});
Deno.test("raw non-2xx DB envelopes and PostgREST JWT errors are decoded", async () => {
  const original = globalThis.fetch;
  try {
    for (
      const [code, status] of [
        ["denied", 403],
        ["rate_limited", 429],
        ["invalid", 400],
        ["too_large", 413],
        ["error", 503],
      ] as const
    ) {
      globalThis.fetch = () =>
        Promise.resolve(
          Response.json(
            denied(
              code,
              code === "rate_limited" ? { retry_after_seconds: 7 } : {},
            ),
            { status },
          ),
        );
      await assert.rejects(
        () => readRpc(createUserClient(config, "fictional"), "ai_get_day", {}),
        (e: unknown) =>
          e instanceof ReadError && e.code === code &&
          e.requestId === requestId &&
          (code !== "rate_limited" || e.retryAfter === 7),
      );
    }
    for (const code of ["PGRST301", "PGRST302", "PGRST303"]) {
      globalThis.fetch = () =>
        Promise.resolve(
          Response.json({ code, message: "PRIVATE" }, { status: 401 }),
        );
      await assert.rejects(
        () => readRpc(createUserClient(config, "fictional"), "ai_get_day", {}),
        (e: unknown) => e instanceof ReadError && e.code === "unauthorized",
      );
    }
  } finally {
    globalThis.fetch = original;
  }
});
Deno.test("malformed envelopes fail closed: retry/id/data/unknown fields, success on non-2xx", async () => {
  const bodies = [
    null,
    true,
    [],
    {},
    { ...ok({}), request_id: "invalid" },
    { ...ok({}), data: null },
    { ...ok({}), data: [] },
    { ...ok({}), error: { code: "denied" } },
    denied("unknown"),
    { ...denied("denied"), data: { secret: "PRIVATE" } },
    ...[undefined, 0, -1, 1.5, "3", null, Number.MAX_SAFE_INTEGER + 1].map(
      (retry_after_seconds) => denied("rate_limited", { retry_after_seconds }),
    ),
    denied("error", { retry_after_seconds: 1 }),
    { ...ok({}), extra: true },
  ];
  for (const data of bodies) {
    await assert.rejects(() =>
      readRpc(
        { rpc: () => Promise.resolve({ data, error: null }) },
        "ai_get_day",
        {},
      ), (e: unknown) =>
      e instanceof ReadError && e.code === "error" &&
      e.requestId === undefined);
  }
  await assert.rejects(
    () =>
      readRpc(
        {
          rpc: () =>
            Promise.resolve({ data: ok({}), error: null, status: 503 }),
        },
        "ai_get_day",
        {},
      ),
    (e: unknown) => e instanceof ReadError && e.code === "error",
  );
});
