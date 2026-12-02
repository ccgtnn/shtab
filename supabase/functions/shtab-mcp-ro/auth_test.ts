import assert from "node:assert/strict";
import { generateKeyPair, SignJWT } from "jose";
import {
  app,
  config,
  jwk,
  mockDatabase,
  request,
  rpc,
  token,
} from "./fixtures.ts";
import { createApp } from "./app.ts";
import { projectKeys } from "./auth.ts";
import { readConfig } from "./config.ts";

Deno.test("metadata is public and describes the configured resource/issuer", async () => {
  for (
    const path of [
      `${config.resource}/.well-known/oauth-protected-resource`,
      "https://example.supabase.co/.well-known/oauth-protected-resource",
      "https://example.supabase.co/.well-known/oauth-protected-resource/functions/v1/shtab-mcp-ro",
    ]
  ) {
    const response = await app(new Request(path));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      resource: config.resource,
      authorization_servers: [config.issuer],
      bearer_methods_supported: ["header"],
    });
  }
});

Deno.test("missing/malformed Bearer returns a discoverable 401 challenge", async () => {
  for (const value of [undefined, "", "bad.jwt", "has spaces"]) {
    const response = await app(request(value));
    assert.equal(response.status, 401);
    assert.equal(
      response.headers.get("WWW-Authenticate"),
      `Bearer resource_metadata="${config.resource}/.well-known/oauth-protected-resource"`,
    );
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    assert.deepEqual(await response.json(), { error: "unauthorized" });
  }
});

Deno.test("ES256 rejects expired, foreign, forged and incomplete JWTs offline", async () => {
  const other = await generateKeyPair("ES256");
  const valid = await token();
  const [header, payload, signature] = valid.split(".");
  const forgedPayload = btoa(JSON.stringify({ sub: "attacker" })).replace(
    /=+$/,
    "",
  );
  const candidates = [
    await token({ exp: Math.floor(Date.now() / 1000) - 1 }),
    await token({ iss: "https://other.example/auth/v1" }),
    await token({}, other.privateKey),
    `${header}.${forgedPayload}.${signature}`,
    await token({ exp: undefined }),
    await token({ sub: undefined }),
    await token({ sub: "" }),
    await token({ sub: " " }),
    await token({ iss: undefined }),
    await new SignJWT({ sub: "attacker", iss: config.issuer })
      .setProtectedHeader({ alg: "HS256" }).setExpirationTime("5m")
      .sign(new TextEncoder().encode("fictional-local-test-secret-32-bytes")),
    `${header}.${payload}.invalid-signature`,
  ];
  for (const candidate of candidates) {
    const response = await app(request(candidate));
    assert.equal(response.status, 401);
    const body = await response.text();
    assert.equal(body.includes(candidate), false);
    assert.equal(body.includes("attacker"), false);
  }
});

Deno.test("unknown Origin is forbidden, including on public metadata", async () => {
  const bearer = await token();
  for (
    const origin of [
      "https://evil.example",
      "null",
      "https://example.test.evil",
    ]
  ) {
    assert.equal((await app(request(bearer, { origin }))).status, 403);
    assert.equal(
      (await app(
        new Request(
          `${config.resource}/.well-known/oauth-protected-resource`,
          { headers: { Origin: origin } },
        ),
      )).status,
      403,
    );
  }
});

Deno.test("tokens in query are rejected even with a valid Authorization header", async () => {
  const bearer = await token();
  for (
    const key of ["access_token", "token", "Authorization", "ACCESS_TOKEN"]
  ) {
    for (const header of [undefined, bearer]) {
      assert.equal(
        (await app(request(header, { path: `?${key}=query-credential` })))
          .status,
        401,
      );
    }
  }
});

Deno.test("configuration requires explicit safe URLs and exact origins", () => {
  const env: Record<string, string> = {
    MCP_OWNER_USER_ID: config.ownerUserId,
    MCP_RESOURCE_URL: config.resource,
    MCP_AUTH_ISSUER: config.issuer,
    MCP_SUPABASE_URL: config.supabaseUrl,
    MCP_SUPABASE_PUBLISHABLE_KEY: config.publishableKey,
    MCP_ALLOWED_ORIGINS: config.allowedOrigins.join(","),
  };
  assert.deepEqual(readConfig((key) => env[key]), config);
  assert.throws(() => readConfig(() => undefined));
  for (
    const invalid of [
      "http://remote.example",
      "https://user:secret@example.test",
      "https://example.test?token=x",
    ]
  ) {
    assert.throws(() =>
      readConfig((key) => key === "MCP_RESOURCE_URL" ? invalid : env[key])
    );
  }
  assert.throws(() =>
    readConfig((key) => key === "MCP_ALLOWED_ORIGINS" ? "*" : env[key])
  );
});

Deno.test("remote JWKS verifies against only the configured issuer and caches keys", async () => {
  const urls: string[] = [];
  const keys = projectKeys(config.issuer, (input) => {
    urls.push(String(input));
    return Promise.resolve(Response.json({ keys: [jwk] }));
  });
  const remoteApp = createApp(config, keys, mockDatabase().factory);
  const bearer = await token();
  await rpc(await remoteApp(request(bearer)));
  await rpc(await remoteApp(request(bearer)));
  assert.deepEqual(urls, [`${config.issuer}/.well-known/jwks.json`]);
});

Deno.test("website/malformed client_id tokens receive 401 before any RPC", async () => {
  const db = mockDatabase();
  for (const client_id of [undefined, null, "", " ", 12, true]) {
    const response = await db.app(request(await token({ client_id })));
    assert.equal(response.status, 401);
    assert.ok(
      response.headers.get("WWW-Authenticate")?.includes("resource_metadata="),
    );
  }
  assert.equal(db.calls.length, 0);
});
Deno.test("inactive RO registry is denied before any data RPC", async () => {
  const db = mockDatabase({ ai_access_active: false });
  const response = await db.app(request(await token()));
  assert.equal(response.status, 403);
  assert.match(await response.text(), /Доступ отозван или не выдан/);
  assert.deepEqual(db.calls.map(({ name, args }) => ({ name, args })), [{
    name: "ai_access_active",
    args: { p_mode: "ro" },
  }]);
});
Deno.test("configuration refuses admin/legacy secret keys", () => {
  for (
    const key of [
      "sb_secret_fictional",
      "fictional-service-role-jwt",
      "sb_publishable_ unsafe",
    ]
  ) {
    assert.throws(() =>
      readConfig((name) =>
        ({
          MCP_OWNER_USER_ID: config.ownerUserId,
          MCP_RESOURCE_URL: config.resource,
          MCP_AUTH_ISSUER: config.issuer,
          MCP_SUPABASE_URL: config.supabaseUrl,
          MCP_SUPABASE_PUBLISHABLE_KEY: key,
        } as Record<string, string>)[name]
      )
    );
  }
});

Deno.test("only authenticated OAuth access JWTs for the owner reach RPC", async () => {
  const invalid = [
    { role: undefined },
    { role: "anon" },
    { role: "service_role" },
    { aud: undefined },
    { aud: "other" },
    { aud: ["other"] },
    { nonce: "fictional" },
    { nonce: null },
    { at_hash: "fictional" },
  ];
  const db = mockDatabase();
  for (const claims of invalid) {
    const response = await db.app(request(await token(claims)));
    assert.equal(response.status, 401);
    assert.ok(response.headers.has("WWW-Authenticate"));
  }
  const otherOwner = await db.app(
    request(await token({ sub: "22222222-2222-4222-8222-222222222222" })),
  );
  assert.equal(otherOwner.status, 403);
  assert.equal(db.calls.length, 0);
  assert.equal(db.auditCalls.length, 0);
  assert.equal(
    (await db.app(request(await token({ aud: ["other", "authenticated"] }))))
      .status,
    200,
  );
});

Deno.test("JWKS transport failure, HTTP failure and timeout are unavailable, invalid JWT is unauthorized", async () => {
  const { errors } = await import("jose");
  const fetchers: typeof fetch[] = [
    () => Promise.reject(new TypeError("FICTIONAL PRIVATE NETWORK ERROR")),
    () => Promise.resolve(new Response("unavailable", { status: 503 })),
  ];
  for (const fetcher of fetchers) {
    const db = mockDatabase();
    const serve = createApp(
      config,
      projectKeys(config.issuer, fetcher),
      db.factory,
    );
    const response = await serve(request(await token()));
    assert.equal(response.status, 503);
    assert.equal(db.calls.length, 0);
    assert.ok(!(await response.text()).includes("PRIVATE"));
  }
  const serve = createApp(config, () => {
    throw new errors.JWKSTimeout();
  }, mockDatabase().factory);
  assert.equal((await serve(request(await token()))).status, 503);
  assert.equal((await serve(request("invalid.jwt"))).status, 401);
});

Deno.test("owner configuration requires a UUID", () => {
  const env: Record<string, string> = {
    MCP_OWNER_USER_ID: config.ownerUserId,
    MCP_RESOURCE_URL: config.resource,
    MCP_AUTH_ISSUER: config.issuer,
    MCP_SUPABASE_URL: config.supabaseUrl,
    MCP_SUPABASE_PUBLISHABLE_KEY: config.publishableKey,
  };
  for (
    const invalid of [undefined, "", "not-a-uuid", `${config.ownerUserId}\n`]
  ) {
    assert.throws(() =>
      readConfig((key) => key === "MCP_OWNER_USER_ID" ? invalid : env[key])
    );
  }
});
