import assert from "node:assert/strict";
import { createApp } from "./app.ts";
import { callTool, config, keys, request, rpc, token } from "./fixtures.ts";
import type { ReadClient, ReadRpc } from "./database.ts";

Deno.test("SQL and thrown transport errors never log details or personal data", async () => {
  const logs: unknown[] = [];
  const originalError = console.error, originalWarn = console.warn;
  console.error = (...args: unknown[]) => {
    logs.push(args);
  };
  console.warn = (...args: unknown[]) => {
    logs.push(args);
  };
  try {
    for (const fail of ["42501", "XX000", "throw"]) {
      const client: ReadClient = {
        rpc(name: ReadRpc) {
          if (name === "ai_access_active") {
            return Promise.resolve({ data: true, error: null });
          }
          if (fail === "throw") {
            throw new Error("FICTIONAL PRIVATE DATA");
          }
          return Promise.resolve({
            data: null,
            error: { code: fail, details: "FICTIONAL PRIVATE DATA" },
          });
        },
      };
      const reply = await callTool("get_day", {
        date: "2025-01-08",
        include_notes: true,
      }, createApp(config, keys, () => client));
      assert.equal(reply.result.isError, true);
      assert.ok(!JSON.stringify(reply).includes("PRIVATE"));
    }
    assert.deepEqual(logs, []);
  } finally {
    console.error = originalError;
    console.warn = originalWarn;
  }
});
Deno.test("registry is rechecked on every request, with no cached permission", async () => {
  let active = true;
  let checks = 0;
  const serve = createApp(config, keys, () => ({
    rpc: () => {
      checks++;
      return Promise.resolve({ data: active, error: null });
    },
  }));
  const bearer = await token();
  await rpc(await serve(request(bearer)));
  active = false;
  assert.equal((await serve(request(bearer))).status, 403);
  assert.equal(checks, 2);
});
