import assert from "node:assert/strict";
import { createApp } from "./app.ts";
import {
  callTool,
  config,
  keys,
  mockDatabase,
  request,
  token,
} from "./fixtures.ts";
import { snapshot, stats, weight } from "./samples.ts";
import type { ReadClient, ReadRpc } from "./database.ts";

const range = { from: "2025-01-01", to: "2025-01-08" };
for (
  const [tool, names] of [
    ["get_overview", ["overview_days", "overview_stats"]],
    ["get_day", ["today_snapshot"]],
    ["get_trackers", ["tracker_stats"]],
    ["get_sleep", ["overview_days"]],
    ["get_weight", ["weight_overview"]],
  ] as const
) {
  Deno.test(`${tool} calls only its existing SQL RPCs with exact arguments`, async () => {
    const db = mockDatabase();
    const args = tool === "get_day" ? { date: "2025-01-08" } : range;
    const result = await callTool(tool, args, db.app);
    assert.equal(result.result.isError, undefined);
    assert.deepEqual(db.calls.map(({ name, args }) => ({ name, args })), [
      { name: "ai_access_active", args: { p_mode: "ro" } },
      ...names.map((name) => ({
        name,
        args: name === "today_snapshot"
          ? { p_date: "2025-01-08" }
          : { p_from: range.from, p_to: range.to },
      })),
    ]);
    assert.deepEqual(
      JSON.parse(result.result.content[0]?.text ?? ""),
      result.result.structuredContent,
    );
    assert.ok(!JSON.stringify(result.result).includes("private-user-id"));
    assert.ok(db.calls.every(({ args }) => !("user_id" in args)));
  });
}
Deno.test("get_day defaults to removing every known note/comment/action text", async () => {
  const { result } = await callTool("get_day", { date: "2025-01-08" });
  const json = JSON.stringify(result.structuredContent);
  assert.ok(!json.includes("Fictional private"));
  assert.ok(!json.includes("private-settings"));
  const day = result.structuredContent.snapshot as Record<string, unknown>;
  assert.deepEqual(day.day, {
    date: snapshot.day.date,
    mood: 6,
    energy: null,
    wellbeing: 7,
    efficiency: 5,
    has_notes: true,
  });
  for (const name of ["trackers", "tasks", "inbox", "actions"]) {
    const rows = day[name] as Record<string, unknown>[];
    assert.equal(rows[0]?.has_notes, true);
  }
});
Deno.test("include_notes=true retains text as untrusted data, without service fields", async () => {
  const result = await callTool("get_day", {
    date: "2025-01-08",
    include_notes: true,
  });
  const json = JSON.stringify(result.result.structuredContent);
  for (
    const text of [
      snapshot.day.notes,
      snapshot.day.wellbeing_note,
      snapshot.trackers[0]?.note,
      snapshot.tasks[0]?.note,
      snapshot.inbox[0]?.comment,
      snapshot.actions[0]?.text,
    ]
  ) assert.ok(json.includes(text ?? ""));
  assert.ok(!json.includes("user_id"));
  assert.ok(!json.includes("source"));
});
Deno.test("SQL means, nulls, weight points and forecast endpoints are preserved", async () => {
  const overview = await callTool("get_overview", range);
  assert.deepEqual(overview.result.structuredContent.stats, stats);
  const result = await callTool("get_weight", range);
  assert.deepEqual(result.result.structuredContent.weight, {
    target_weight: weight.target_weight,
    points: weight.points,
    trend_kg_per_week: weight.trend_kg_per_week,
    forecast_date: weight.forecast_date,
    trend_line: weight.trend_line,
  });
  const empty = mockDatabase({
    weight_overview: {
      ...weight,
      points: [],
      trend_line: null,
      trend_kg_per_week: null,
      forecast_date: null,
    },
  });
  const projected = (await callTool("get_weight", range, empty.app)).result
    .structuredContent.weight as Record<string, unknown>;
  assert.deepEqual(projected.points, []);
  assert.equal(projected.trend_line, null);
  assert.equal(projected.trend_kg_per_week, null);
});
Deno.test("empty/null SQL responses are not replaced with fabricated values", async () => {
  for (
    const [name, field, rpc] of [
      ["get_day", "snapshot", "today_snapshot"],
      ["get_weight", "weight", "weight_overview"],
      ["get_trackers", "trackers", "tracker_stats"],
      ["get_sleep", "sleep", "overview_days"],
    ] as const
  ) {
    const db = mockDatabase({ [rpc]: null });
    const result = await callTool(
      name,
      name === "get_day" ? { date: "2025-01-08" } : range,
      db.app,
    );
    assert.equal(result.result.structuredContent[field], null);
  }
});
Deno.test("get_sleep returns only sleep fields from overview_days", async () => {
  const result = await callTool("get_sleep", range);
  assert.deepEqual(result.result.structuredContent.sleep, [{
    date: "2025-01-08",
    bed_local: "23:15:00",
    wake_local: "07:10:00",
    sleep_minutes: 475,
    sleep_score: 8.1,
  }]);
});
Deno.test("all range tools reject 401 dates, reversed/invalid dates and unknown fields", async () => {
  for (
    const tool of ["get_overview", "get_sleep", "get_trackers", "get_weight"]
  ) {
    for (
      const input of [
        { from: "2025-01-01", to: "2026-02-05" },
        { from: "2025-01-08", to: "2025-01-01" },
        { from: "2025-02-29", to: "2025-03-01" },
        { ...range, user_id: "foreign" },
        { ...range, extra: "unknown" },
        { from: "2025-01-01T00:00:00Z", to: range.to },
      ]
    ) {
      const db = mockDatabase();
      const result = await callTool(tool, input, db.app);
      assert.equal(
        result.result.isError,
        true,
        `${tool}: ${JSON.stringify(input)}`,
      );
      assert.deepEqual(db.calls.map((call) => call.name), ["ai_access_active"]);
    }
  }
  const tooLong = await callTool("get_sleep", {
    from: "2025-01-01",
    to: "2026-02-05",
  });
  assert.match(JSON.stringify(tooLong.result.content), /400 дней/);
});
Deno.test("400 inclusive dates and same-day ranges are accepted", async () => {
  for (
    const input of [{ from: "2025-01-01", to: "2026-02-04" }, {
      from: "2024-02-29",
      to: "2024-02-29",
    }]
  ) {
    assert.equal(
      (await callTool("get_trackers", input)).result.isError,
      undefined,
    );
  }
});
Deno.test("get_day schema rejects foreign fields and non-boolean note consent", async () => {
  for (
    const input of [{ date: "invalid" }, {
      date: "2025-01-08",
      include_notes: "true",
    }, { date: "2025-01-08", user_id: "foreign" }]
  ) {
    const db = mockDatabase();
    assert.equal(
      (await callTool("get_day", input, db.app)).result.isError,
      true,
    );
    assert.equal(db.calls.length, 1);
  }
});
Deno.test("full UTF-8 response over 64 KiB returns an explicit error, never truncates", async () => {
  const db = mockDatabase({
    today_snapshot: {
      ...snapshot,
      day: { ...snapshot.day, notes: "Ж".repeat(20_000) },
    },
  });
  const result = await callTool("get_day", {
    date: "2025-01-08",
    include_notes: true,
  }, db.app);
  assert.equal(result.result.isError, true);
  assert.match(String(result.result.structuredContent.error), /сузьте период/);
  assert.ok(!JSON.stringify(result.result).includes("Ж"));
  assert.ok(
    new TextEncoder().encode(JSON.stringify(result.result)).length < 64 * 1024,
  );
});
for (
  const [code, message] of [["42501", "Доступ отозван"], [
    "22023",
    "Не удалось получить данные",
  ]]
) {
  Deno.test(`SQL ${code} is sanitized without leaking data or logs`, async () => {
    const factory = (): ReadClient => ({
      rpc(name: ReadRpc) {
        return Promise.resolve(
          name === "ai_access_active"
            ? { data: true, error: null }
            : { data: null, error: { code, message: "PRIVATE SQL DATA" } },
        );
      },
    });
    const result = await callTool(
      "get_trackers",
      range,
      createApp(config, keys, factory),
    );
    assert.equal(result.result.isError, true);
    assert.match(
      String(result.result.structuredContent.error),
      new RegExp(message ?? ""),
    );
    assert.ok(!JSON.stringify(result.result).includes("PRIVATE"));
  });
}
Deno.test("registry errors fail closed without serving any tool data", async () => {
  for (const code of ["42501", "XX000"]) {
    const response = await createApp(
      config,
      keys,
      () => ({ rpc: () => Promise.resolve({ data: null, error: { code } }) }),
    )(request(await token()));
    assert.equal(response.status, code === "42501" ? 403 : 503);
    assert.ok(!String(await response.text()).includes(code));
  }
});
