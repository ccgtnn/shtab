import assert from "node:assert/strict";
import { mockDatabase, request, rpc, token } from "./fixtures.ts";
Deno.test("batch and non-object JSON are rejected before RPC", async () => {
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
    assert.equal(response.headers.get("Cache-Control"), "no-store");
  }
  assert.equal(db.calls.length, 0);
});
Deno.test("unknown tools and control plane never invoke a business/audit RPC", async () => {
  const db = mockDatabase();
  await rpc(await db.app(request(await token())));
  await rpc(
    await db.app(
      request(await token(), {
        method: "tools/call",
        params: { name: "untrusted-name", arguments: {} },
      }),
    ),
    true,
  );
  assert.equal(db.calls.length, 0);
});
Deno.test("input over 64 KiB is rejected with no RPC", async () => {
  const db = mockDatabase();
  const original = request(await token());
  const response = await db.app(
    new Request(original.url, {
      method: "POST",
      headers: original.headers,
      body: JSON.stringify({ value: "Ж".repeat(33_000) }),
    }),
  );
  assert.equal(response.status, 413);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.equal(db.calls.length, 0);
});
