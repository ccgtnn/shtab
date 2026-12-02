import assert from "node:assert/strict";
import { createUserClient } from "./database.ts";
import { config } from "./fixtures.ts";

Deno.test("supabase-js sends each request's JWT and publishable key, without a shared auth session", async () => {
  const original = globalThis.fetch;
  const requests: {
    authorization: string | null;
    apikey: string | null;
    url: string;
    body: unknown;
  }[] = [];
  globalThis.fetch = async (input, init) => {
    const req = new Request(input, init);
    requests.push({
      authorization: req.headers.get("authorization"),
      apikey: req.headers.get("apikey"),
      url: req.url,
      body: await req.json(),
    });
    return Response.json(true);
  };
  try {
    const first = createUserClient(config, "fictional-jwt-one"),
      second = createUserClient(config, "fictional-jwt-two");
    assert.notEqual(first, second);
    await Promise.all([
      first.rpc("ai_access_active", { p_mode: "ro" }),
      second.rpc("ai_access_active", { p_mode: "ro" }),
    ]);
    assert.deepEqual(requests.map((r) => r.authorization).sort(), [
      "Bearer fictional-jwt-one",
      "Bearer fictional-jwt-two",
    ]);
    assert.ok(
      requests.every((r) =>
        r.apikey === config.publishableKey &&
        r.url === `${config.supabaseUrl}/rest/v1/rpc/ai_access_active`
      ),
    );
    assert.ok(
      requests.every((r) => JSON.stringify(r.body) === '{"p_mode":"ro"}'),
    );
  } finally {
    globalThis.fetch = original;
  }
});
