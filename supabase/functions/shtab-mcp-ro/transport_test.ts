import assert from "node:assert/strict";
import {
  CLIENT_CAPABILITIES_META_KEY,
  CLIENT_INFO_META_KEY,
  PROTOCOL_VERSION_META_KEY,
} from "@modelcontextprotocol/server";
import { app, request, rpc, subject, token } from "./fixtures.ts";

Deno.test("tools/list exposes only the read-only ping tool", async () => {
  const { result } = await rpc(await app(request(await token())));
  assert.equal(result.tools.length, 1);
  assert.equal(result.tools[0]?.name, "ping");
  assert.equal(result.tools[0]?.annotations.readOnlyHint, true);
});

Deno.test("valid locally signed ES256 JWT calls ping without database or network", async () => {
  const { result } = await rpc(
    await app(request(await token(), {
      origin: "https://example.test",
      method: "tools/call",
      params: { name: "ping", arguments: {} },
    })),
  );
  assert.deepEqual(result.structuredContent, { ok: true, sub: subject });
  assert.deepEqual(JSON.parse(result.content[0]?.text ?? ""), {
    ok: true,
    sub: subject,
  });
});

Deno.test("legacy initialize and subsequent calls work without server-side session", async () => {
  const bearer = await token();
  const initialized = await rpc(
    await app(request(bearer, {
      method: "initialize",
      params: {
        protocolVersion: "2025-11-25",
        capabilities: {},
        clientInfo: { name: "fictional-local-test", version: "1.0.0" },
      },
    })),
  );
  assert.equal(initialized.result.protocolVersion, "2025-11-25");
  await rpc(await app(request(bearer)));
});

Deno.test("concurrent stateless requests never share their authenticated subject", async () => {
  const subjects = [subject, "22222222-2222-4222-8222-222222222222"];
  const results = await Promise.all(subjects.map(async (sub) => {
    return await rpc(
      await app(request(await token({ sub }), {
        method: "tools/call",
        params: { name: "ping", arguments: {} },
      })),
    );
  }));
  assert.deepEqual(
    results.map(({ result }) => result.structuredContent.sub),
    subjects,
  );
});

Deno.test("prototype deliberately defers audience to the V3-7 interoperability gate", async () => {
  for (const aud of [undefined, "local-test-audience"]) {
    await rpc(await app(request(await token({ aud }))));
  }
});

Deno.test("modern per-request metadata supports tools/list and ping", async () => {
  const bearer = await token();
  const _meta = {
    [PROTOCOL_VERSION_META_KEY]: "2026-07-28",
    [CLIENT_CAPABILITIES_META_KEY]: {},
    [CLIENT_INFO_META_KEY]: { name: "fictional-local-test", version: "1.0.0" },
  };
  const listed = await rpc(
    await app(
      request(bearer, { protocolVersion: "2026-07-28", params: { _meta } }),
    ),
  );
  assert.deepEqual(listed.result.tools.map((tool) => tool.name), ["ping"]);
  const called = await rpc(
    await app(request(bearer, {
      method: "tools/call",
      protocolVersion: "2026-07-28",
      params: { name: "ping", arguments: {}, _meta },
    })),
  );
  assert.deepEqual(called.result.structuredContent, { ok: true, sub: subject });
});
