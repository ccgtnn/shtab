export type Row = Record<string, unknown>;
export function record(value: unknown): Row {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Unexpected data shape");
  }
  return value as Row;
}
export function pick(value: unknown, keys: readonly string[]): Row | null {
  if (value === null) return null;
  const row = record(value);
  return Object.fromEntries(
    keys.filter((key) => Object.hasOwn(row, key)).map((key) => [key, row[key]]),
  );
}
export function rows(
  value: unknown,
  project: (row: unknown) => Row | null,
): (Row | null)[] | null {
  if (value === null) return null;
  if (!Array.isArray(value)) throw new Error("Unexpected data shape");
  return value.map(project);
}
export const sleepKeys = [
  "date",
  "bed_local",
  "wake_local",
  "sleep_minutes",
  "sleep_score",
];
const overviewKeys = [
  ...sleepKeys,
  "mood",
  "energy",
  "wellbeing",
  "efficiency",
  "has_notes",
  "ring_tasks",
  "ring_sleep",
  "ring_pills",
  "ring_trackers",
  "actions_good",
  "actions_bad",
];
const statsKeys = [
  "mood",
  "energy",
  "wellbeing",
  "efficiency",
  "sleep_score",
  "sleep_minutes",
  "bedtime_minutes",
];
export const overviewDays = (value: unknown) =>
  rows(value, (row) => pick(row, overviewKeys));
export function overviewStats(value: unknown): Row | null {
  if (value === null) return null;
  const raw = record(value);
  return { ...pick(raw, statsKeys), counts: pick(raw.counts, statsKeys) };
}
export const trackerStats = (value: unknown) =>
  rows(value, (row) =>
    pick(row, [
      "id",
      "name",
      "grp",
      "kind",
      "impact",
      "due_days",
      "done_days",
      "missed_days",
      "unmarked_days",
      "current_streak",
      "best_streak",
    ]));
export function weightOverview(value: unknown): Row | null {
  if (value === null) return null;
  const raw = record(value);
  const endpoint = (point: unknown) => pick(point, ["date", "value"]);
  const trend = raw.trend_line === null ? null : record(raw.trend_line);
  return {
    ...pick(raw, ["target_weight", "trend_kg_per_week", "forecast_date"]),
    points: rows(raw.points, endpoint),
    trend_line: trend === null
      ? null
      : { from: endpoint(trend.from), to: endpoint(trend.to) },
  };
}

// Presence flags are a privacy projection, not a metric. Unknown fields never leak.
function withNotes(
  value: unknown,
  keys: readonly string[],
  textKeys: readonly string[],
  include: boolean,
): Row | null {
  if (value === null) return null;
  const raw = record(value);
  const result = pick(raw, keys);
  return {
    ...result,
    has_notes: textKeys.some((key) =>
      typeof raw[key] === "string" && (raw[key] as string).trim().length > 0
    ),
    ...(include ? pick(raw, textKeys) : {}),
  };
}
export function daySnapshot(value: unknown, include: boolean): Row | null {
  if (value === null) return null;
  const raw = record(value);
  const sleep = pick(raw.sleep, [
    "date",
    "bed_at",
    "wake_at",
    "tz",
    "is_main",
    "duration_minutes",
  ]);
  if (sleep) {
    sleep.segments = rows(
      record(raw.sleep).segments,
      (segment) => pick(segment, ["from", "to", "tone"]),
    );
  }
  const tasks = (task: unknown) =>
    withNotes(
      task,
      [
        "id",
        "title",
        "list",
        "date",
        "is_main",
        "sort_order",
        "plan_min",
        "fact_min",
        "timer_started_at",
        "done_at",
      ],
      ["note", "notes", "comment", "comments", "description"],
      include,
    );
  return {
    ...pick(raw, [
      "date",
      "today",
      "server_now",
      "local_time",
      "ratings_available",
      "action_axis_end",
    ]),
    settings: pick(raw.settings, [
      "timezone",
      "day_boundary_hour",
      "target_bedtime",
    ]),
    day: withNotes(
      raw.day,
      ["date", "mood", "energy", "wellbeing", "efficiency"],
      ["notes", "wellbeing_note"],
      include,
    ),
    sleep,
    rings: pick(raw.rings, ["tasks", "sleep", "pills", "trackers"]),
    trackers: rows(
      raw.trackers,
      (row) =>
        withNotes(
          row,
          [
            "id",
            "name",
            "kind",
            "grp",
            "impact",
            "unit",
            "time_of_day",
            "marked",
            "value_bool",
            "value_num",
            "is_available",
            "unlock_at",
          ],
          ["note"],
          include,
        ),
    ),
    tasks: rows(raw.tasks, tasks),
    inbox: rows(raw.inbox, tasks),
    actions: rows(
      raw.actions,
      (row) =>
        withNotes(row, ["id", "date", "at", "kind", "local_time", "minute"], [
          "text",
          "note",
          "comment",
        ], include),
    ),
  };
}
