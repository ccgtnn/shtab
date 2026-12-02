import assert from "node:assert/strict";
import { callTool, mockDatabase, ok, requestId } from "./fixtures.ts";
const range = { from: "2025-01-01", to: "2025-01-08" };
for (const tool of ["overview", "day", "trackers", "sleep", "weight"]) {
  Deno.test(`get_${tool} calls exactly its ai_get RPC, no old reads or audit`, async () => {
    const db = mockDatabase();
    const result = await callTool(
      `get_${tool}`,
      tool === "day" ? { date: "2025-01-08" } : range,
      db.app,
    );
    assert.equal(result.result.isError, undefined);
    assert.deepEqual(db.calls.map(({ name, args }) => ({ name, args })), [{
      name: `ai_get_${tool}`,
      args: tool === "day"
        ? { p_date: "2025-01-08", p_include_notes: false }
        : { p_from: range.from, p_to: range.to },
    }]);
    assert.equal(db.auditCalls.length, 0);
    assert.deepEqual(
      JSON.parse(result.result.content[0]!.text),
      result.result.structuredContent,
    );
    assert.ok(JSON.stringify(result).includes(requestId));
  });
}
Deno.test("day note consent is forwarded explicitly to SQL", async () => {
  const db = mockDatabase();
  await callTool(
    "get_day",
    { date: "2025-01-08", include_notes: true },
    db.app,
  );
  assert.equal(db.calls[0]?.args.p_include_notes, true);
});
Deno.test("strict schemas reject invalid/401-day ranges, unknown fields and non-boolean consent before RPC", async () => {
  for (const tool of ["overview", "trackers", "sleep", "weight", "day"]) {
    const inputs = tool === "day"
      ? [{ date: "invalid" }, { date: "2025-01-08", include_notes: "true" }, {
        date: "2025-01-08",
        user_id: "foreign",
      }]
      : [
        { from: "2025-01-01", to: "2026-02-05" },
        { from: range.to, to: range.from },
        { from: "2025-02-29", to: "2025-03-01" },
        { ...range, user_id: "foreign" },
        { ...range, extra: "unknown" },
        { ...range, from: "2025-01-01T00:00:00Z" },
      ];
    for (const args of inputs) {
      const db = mockDatabase();
      assert.equal(
        (await callTool(`get_${tool}`, args, db.app)).result.isError,
        true,
      );
      assert.equal(db.calls.length, 0);
    }
  }
});
Deno.test("400 inclusive dates and same-day ranges remain accepted", async () => {
  for (
    const args of [{ from: "2025-01-01", to: "2026-02-04" }, {
      from: "2024-02-29",
      to: "2024-02-29",
    }]
  ) {
    assert.equal((await callTool("get_sleep", args)).result.isError, undefined);
  }
});
Deno.test("SQL payload passes through unchanged, including nulls; Edge performs no projections or formulas", async () => {
  const data = { snapshot: { day: null, tasks: [], value: 3.14159 } };
  const db = mockDatabase({ ai_get_day: ok(data) });
  assert.deepEqual(
    (await callTool("get_day", { date: "2025-01-08" }, db.app)).result
      .structuredContent,
    data,
  );
});
Deno.test("UTF-8 full tool result over 64 KiB fails without truncation or leaked data", async () => {
  // Escaping + duplicate text can exceed MCP limit even with a DB-sized payload.
  const data = ok({ snapshot: { notes: "\\".repeat(11000) } });
  assert.ok(new TextEncoder().encode(JSON.stringify(data)).length < 24 * 1024);
  const db = mockDatabase({ ai_get_day: data });
  const result = await callTool("get_day", { date: "2025-01-08" }, db.app);
  assert.equal(result.result.isError, true);
  assert.match(String(result.result.structuredContent.error), /сузьте период/);
  assert.equal(result.result.structuredContent.snapshot, undefined);
  assert.ok(
    new TextEncoder().encode(JSON.stringify(result.result)).length <= 64 * 1024,
  );
});
