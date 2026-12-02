import assert from "node:assert/strict";
import { createApp } from "./app.ts";
import { config, keys, request, token } from "./fixtures.ts";
Deno.test("thrown transport/SQL failures fail closed without logging details or returning data", async () => {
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
      let calls = 0;
      const serve = createApp(config, keys, () => ({
        rpc() {
          calls++;
          if (fail === "throw") throw new Error("FICTIONAL PRIVATE DATA");
          return Promise.resolve({
            data: { snapshot: "PRIVATE" },
            error: { code: fail, details: "PRIVATE" },
          });
        },
      }));
      const response = await serve(
        request(await token(), {
          method: "tools/call",
          params: { name: "get_day", arguments: { date: "2025-01-08" } },
        }),
      );
      assert.equal(response.status, 503);
      assert.ok(!(await response.text()).includes("PRIVATE"));
      assert.equal(calls, 1);
    }
    assert.deepEqual(logs, []);
  } finally {
    console.error = originalError;
    console.warn = originalWarn;
  }
});
