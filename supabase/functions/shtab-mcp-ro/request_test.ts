import assert from "node:assert/strict";
import { createApp } from "./app.ts";
import { config, keys, mockDatabase, request, token } from "./fixtures.ts";

Deno.test("batch and non-object JSON are rejected before RPC, audit or handler", async () => {
  const db = mockDatabase();
  for (
    const body of [null, false, 12, "text", [], [{
      jsonrpc: "2.0",
      id: 1,
      method: "tools/list",
    }]]
  ) {
    const original = request(await token());
    const response = await db.app(
      new Request(original.url, {
        method: "POST",
        headers: original.headers,
        body: JSON.stringify(body),
      }),
    );
    assert.equal(response.status, 400);
  }
  assert.equal(db.calls.length, 0);
  assert.equal(db.auditCalls.length, 0);
});
Deno.test("Data API JWT errors return HTTP 401 challenge at both registry and tool RPC", async () => {
  for (const code of ["PGRST301", "PGRST302"]) {
    for (const failRegistry of [true, false]) {
      const db = mockDatabase();
      const serve = createApp(config, keys, (cfg, bearer) => {
        const client = db.factory(cfg, bearer);
        return {
          rpc(name, args) {
            return (failRegistry || name !== "ai_access_active")
              ? Promise.resolve({ data: null, error: { code } })
              : client.rpc(name, args);
          },
        };
      });
      const response = await serve(
        request(await token(), {
          method: "tools/call",
          params: { name: "get_day", arguments: { date: "2025-01-08" } },
        }),
      );
      assert.equal(response.status, 401);
      assert.ok(response.headers.has("WWW-Authenticate"));
      assert.equal(db.auditCalls.length, 0);
    }
  }
});
Deno.test("registry 403 never attempts audit RPC", async () => {
  const calls: string[] = [];
  const serve = createApp(config, keys, () => ({
    rpc(name) {
      calls.push(name);
      return Promise.resolve({ data: null, error: { code: "42501" } });
    },
  }));
  const response = await serve(
    request(await token(), {
      method: "tools/call",
      params: { name: "get_day", arguments: { date: "2025-01-08" } },
    }),
  );
  assert.equal(response.status, 403);
  await response.text();
  assert.deepEqual(calls, ["ai_access_active"]);
});
