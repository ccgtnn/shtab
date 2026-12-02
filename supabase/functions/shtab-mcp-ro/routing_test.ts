import assert from "node:assert/strict";
import {
  app,
  config,
  denied as denyEnvelope,
  mockDatabase,
  request,
  rpc,
  token,
} from "./fixtures.ts";

const paths = [
  "/functions/v1/shtab-mcp-ro",
  "/shtab-mcp-ro",
];
const metadata = "/.well-known/oauth-protected-resource";
const origin = new URL(config.resource).origin;

Deno.test("public and runtime paths serve metadata with full public URLs", async () => {
  for (const path of paths) {
    for (const slash of ["", "/"]) {
      const response = await app(
        new Request(`${origin}${path}${metadata}${slash}`),
      );
      assert.equal(response.status, 200);
      assert.match(
        response.headers.get("Content-Type") ?? "",
        /application\/json/,
      );
      assert.deepEqual(await response.json(), {
        resource: config.resource,
        authorization_servers: [config.issuer],
        bearer_methods_supported: ["header"],
      });
    }
  }
});

Deno.test("public and runtime POST paths require Bearer with a full metadata URL", async () => {
  for (const path of paths) {
    for (const slash of ["", "/"]) {
      const response = await app(
        new Request(`${origin}${path}${slash}`, {
          method: "POST",
        }),
      );
      assert.equal(response.status, 401);
      assert.equal(
        response.headers.get("WWW-Authenticate"),
        `Bearer resource_metadata="${config.resource}${metadata}"`,
      );
      assert.equal(response.headers.get("Cache-Control"), "no-store");
      assert.deepEqual(await response.json(), { error: "unauthorized" });
    }
  }
});

Deno.test("unrelated paths and near matches remain 404", async () => {
  for (
    const path of [
      "/unrelated",
      "/functions/v1/another-function",
      "/shtab-mcp-ro-extra",
      "/functions/v10/shtab-mcp-ro",
      ...paths.flatMap((path) => [
        `${path}/unrelated`,
        `${path}${metadata}/extra`,
      ]),
    ]
  ) {
    for (const method of ["GET", "POST"]) {
      assert.equal(
        (await app(new Request(`${origin}${path}`, { method }))).status,
        404,
      );
    }
  }
});

Deno.test("runtime paths retain Origin and query credential checks", async () => {
  for (const suffix of ["", metadata]) {
    const url = `${origin}/shtab-mcp-ro${suffix}`;
    const method = suffix ? "GET" : "POST";
    assert.equal(
      (await app(
        new Request(url, {
          method,
          headers: { Origin: "https://evil.example" },
        }),
      )).status,
      403,
    );
    assert.equal(
      (await app(
        new Request(`${url}?access_token=fictional`, {
          method,
        }),
      )).status,
      401,
    );
  }
});

Deno.test("runtime paths verify JWT and let the DB RPC record denial", async () => {
  const bearer = await token();
  for (const slash of ["", "/"]) {
    const url = `${origin}/shtab-mcp-ro${slash}`;
    const invalid = mockDatabase();
    assert.equal(
      (await invalid.app(new Request(url, request("invalid")))).status,
      401,
    );
    assert.equal(invalid.calls.length, 0);
    const denied = mockDatabase({ ai_get_day: denyEnvelope("denied") });
    assert.equal(
      (await denied.app(
        new Request(
          url,
          request(bearer, {
            method: "tools/call",
            params: { name: "get_day", arguments: { date: "2025-01-08" } },
          }),
        ),
      )).status,
      403,
    );
    assert.deepEqual(denied.calls.map(({ name }) => name), [
      "ai_get_day",
    ]);
    await rpc(await app(new Request(url, request(bearer))));
  }
});
