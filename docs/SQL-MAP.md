# SQL: карта актуальных функций

Индекс исходников main, не снимок production. Миграции неизменяемы; исправления только новой миграцией. Mxx — сокращения этой карты. Открывай последнее полное определение и перечисленные поздние патчи. Перед заменой RPC проверяй итог через pg_get_functiondef на локальной базе, включая guards, grants, volatility и search_path.

## Миграции

- M01: [20261130141000_core.sql](../supabase/migrations/20261130141000_core.sql)
- M02: [20261130170000_today.sql](../supabase/migrations/20261130170000_today.sql)
- M03: [20261201091500_today_review.sql](../supabase/migrations/20261201091500_today_review.sql)
- M04: [20261201102000_tracker_other.sql](../supabase/migrations/20261201102000_tracker_other.sql)
- M05: [20261201110000_import_history.sql](../supabase/migrations/20261201110000_import_history.sql)
- M06: [20261201143000_overview.sql](../supabase/migrations/20261201143000_overview.sql)
- M07: [20261201170000_tracker_overview.sql](../supabase/migrations/20261201170000_tracker_overview.sql)
- M08: [20261201200000_v2_audit.sql](../supabase/migrations/20261201200000_v2_audit.sql)
- M09: [20261202070000_ai_database_guards.sql](../supabase/migrations/20261202070000_ai_database_guards.sql)
- M10: [20261202100000_ai_audit.sql](../supabase/migrations/20261202100000_ai_audit.sql)
- M11: [20261202120000_confirmed_audit.sql](../supabase/migrations/20261202120000_confirmed_audit.sql)
- M12: [20261202140000_ai_ro_quota_guards.sql](../supabase/migrations/20261202140000_ai_ro_quota_guards.sql)
- M13: [20261202150000_ai_read_rpcs.sql](../supabase/migrations/20261202150000_ai_read_rpcs.sql)
- M14: [20261202160000_ai_close_bypass.sql](../supabase/migrations/20261202160000_ai_close_bypass.sql)
- M15: [20261202170000_ai_operational_gate.sql](../supabase/migrations/20261202170000_ai_operational_gate.sql)
- M16: [20261202180000_gym.sql](../supabase/migrations/20261202180000_gym.sql)
- M17: [20261202190000_gym_volume.sql](../supabase/migrations/20261202190000_gym_volume.sql)
- M18: [20261206090000_tracker_intervals.sql](../supabase/migrations/20261206090000_tracker_intervals.sql)

- M19: [20261206100000_today_task_dispatch.sql](../supabase/migrations/20261206100000_today_task_dispatch.sql)

- M20: [20261206110000_overview_sleep_batch.sql](../supabase/migrations/20261206110000_overview_sleep_batch.sql)

- M21: [20261206150000_money.sql](../supabase/migrations/20261206150000_money.sql)

- M22: [20261206171000_game_core.sql](../supabase/migrations/20261206171000_game_core.sql)
- M23: [20261206202300_game_weighted_habits.sql](../supabase/migrations/20261206202300_game_weighted_habits.sql)
- M24: [20261206203700_game_status.sql](../supabase/migrations/20261206203700_game_status.sql)
- M25: [20261206224000_game_profile.sql](../supabase/migrations/20261206224000_game_profile.sql)
- M26: [20261207063000_game_sleep_streak.sql](../supabase/migrations/20261207063000_game_sleep_streak.sql)

- M27: [20261208070000_game_wake_target.sql](../supabase/migrations/20261208070000_game_wake_target.sql)

- M28: [20261208120000_sleep_goals.sql](../supabase/migrations/20261208120000_sleep_goals.sql)

- M29: [20261208170000_game_sleep_week.sql](../supabase/migrations/20261208170000_game_sleep_week.sql)

## Публичные функции

Строки указывают на начало определения. Последующие изменения — изменения определения или прав после этой точки, включая динамические патчи; общие изменения таблиц/RLS см. отдельно в миграциях. Тесты — стартовые точки, не гарантия полного покрытия, имена относительно supabase/tests/<имя>.test.sql.

| Функция | Полное определение | Поздние изменения | Тесты |
|---|---|---|---|
| `logical_date` | M01:2 | — | core, today, overview |
| `touch_updated_at` | M01:12 | — | core |
| `shtab_clock` | M09:130 | M12, M14 | today, ai_read_chain |
| `shtab_scheduled` | M02:11 | — | today, tracker_overview |
| `shtab_tracker_due` | M18:15 | — | today, tracker_overview, ai_security_catalog |
| `trackers_due` | M08:3 | M12, M14, M18 | today, today_review, tracker_overview |
| `today_rings` | M03:18 | M12, M14, M28, M33 | today, today_review, overview |
| `ratings_compare` | M02:52 | M09, M12, M14 | today |
| `today_snapshot` | M02:69 | M09, M12, M14, M20, M28, M33 | today, today_review, tracker_other, ai_read_chain |
| `today_write` | M19:57 | — | today, today_review, confirmed_audit, tracker_overview |
| `tracker_write` | M02:207 | M08 (definer), M09, M18 | today, v2_audit, ai_access |
| `history_site_edit` | M05:3 | — | import_history |
| `import_history` | M11:159 | — | import_history, confirmed_audit |
| `sleep_score_with_goals` | M28 | pure, immutable invoker | sleep_goals |
| `sleep_score` | M28 | M06: original signature/ACL retained | overview, sleep_goals |
| `overview_days` | M06:38 | M09, M12, M14 | overview, tracker_overview |
| `weight_overview` | M11:336 | M12, M14 | overview, tracker_overview, confirmed_audit |
| `overview_sleep` | M28 | M20: original signature/ACL retained | overview, ai_security_catalog |
| `overview_stats` | M07:2 | M09, M12, M14 | tracker_overview |
| `tracker_grid` | M07:49 | M09, M12, M14, M18 | tracker_overview, ai_read_chain |
| `tracker_stats` | M07:89 | M09, M12, M14 | tracker_overview, ai_read_rpcs |
| `discipline_score` | M07:142 | M09, M12, M14 | tracker_overview |
| `validate_settings_timezone` | M08:293 | — | v2_audit |
| `request_client_id` | M09:22 | — | ai_access, ai_security_catalog |
| `ai_access_active` | M11:10 | — | ai_access, confirmed_audit |
| `ai_connection_create` | M09:40 | — | ai_access |
| `ai_connection_revoke` | M09:56 | — | ai_access |
| `ai_audit_log` | M11:25 | M14 (execute revoked) | ai_audit, ai_security_catalog |
| `ai_get_overview` | M13:47 | — | ai_read_rpcs, ai_read_chain, ai_ro_quota |
| `ai_get_day` | M13:116 | — | ai_read_rpcs, ai_read_chain, ai_ro_quota |
| `ai_get_sleep` | M13:199 | — | ai_read_rpcs, ai_read_chain, ai_ro_quota |
| `ai_get_trackers` | M13:267 | — | ai_read_rpcs, ai_read_chain, ai_ro_quota |
| `ai_get_weight` | M13:335 | — | ai_read_rpcs, ai_read_chain, ai_ro_quota |
| `gym_snapshot` | M16:65 | — | gym |
| `gym_progress` | M16:108 | — | gym |
| `gym_summary` | M16:137 | — | gym |
| `gym_overview_days` | M16:161 | — | gym |
| `gym_write` | M16:183 | — | gym, ai_security_catalog |
| `gym_volume` | M17:3 | — | gym_volume |

| `money_snapshot` | M21:125 | — | money, ai_security_catalog |
| `money_write` | M21:183 | — | money, ai_security_catalog |

| `game_feed` | M33 | — | game_core, game_sleep_streak, game_sleep_week, game_wake_target, ai_security_catalog |
| `game_load` | M22:126 | — | game_core, ai_security_catalog |
| `game_write` | M33 | — | game_core, game_weighted_habits, game_status, game_sleep_week, game_wake_target, game_claim_audit, ai_security_catalog |
| `game_status` | M33 | — | game_status, game_sleep_week, game_wake_target, game_claim_audit, ai_security_catalog |
| `game_profile` | M25:111 | — | game_profile, ai_security_catalog |

## Private helpers

| Функция | Последнее полное определение |
|---|---|
| `private.ai_quota_keys` | M12:58 |
| `private.ai_quota_admit` | M15:20 |
| `private.ai_audit_finish` | M15:61 |
| `private.ai_pick` | M13:4 |
| `private.ai_notes` | M13:9 |
| `private.ai_rows` | M13:16 |
| `private.ai_check_payload` | M13:28 |
| `private.ai_cleanup` | M15:115 |
| `private.gym_kind_fixed` | M16:39 |

| `private.today_write_tasks` | M33 |

| `private.money_defaults` | M21:82 |
| `private.money_balances` | M21:100 |

| `private.game_day` | M27:6 |
| `private.game_sleep_week` | M29:3 |
| `private.game_sleep_streak` | M27:66 |
| `private.game_zones` | M29:229 |

## Зависимости

- Сегодня: today_snapshot → trackers_due / today_rings → shtab_tracker_due → shtab_scheduled для старых режимов; today_write также проверяет shtab_tracker_due, ведёт receipts, делегирует задачи в private.today_write_tasks и возвращает снимок.
- Трекеры: tracker_write сохраняет настройки; tracker_grid → shtab_tracker_due; tracker_stats и discipline_score используют grid. M18 динамически меняет четыре существующие RPC.
- Обзор: overview_days, overview_stats, weight_overview; sleep_score для оценки сна, overview_sleep для пакетных сегментов и сна в today_snapshot, today_snapshot для деталей дня.
- Тренировки: gym_write (receipts, версии), gym_snapshot, gym_progress, gym_summary, gym_overview_days, gym_volume; проверка конкурентных записей scripts/check-gym-concurrency.mjs.
- Деньги: money_write → receipts, owner lock, money_snapshot; money_snapshot → private.money_defaults / money_balances. game_status → game_saves.status, private.game_zones, private.game_day, game_claims; только сайт, без MCP.
- Cognitive Ship: game_feed → shtab_clock, private.game_sleep_week, private.game_sleep_streak, private.game_day → logical_date, shtab_tracker_due, sleep/gym/trackers/tasks (только минимальная проекция). game_load → saves/claims; game_write → receipts, owner lock, версия, game_feed для habits (сумма impact, M23; прежние ratios сохраняются), game_*; P0409 — конфликт, повтор возвращает исходную версию. Только сайт, без MCP.
- AI: M09 вводит guards; M12 преобразует read RPC и вводит приватную квоту; M13 создаёт пять ai_get_*; M14 закрывает прямой OAuth доступ; M15 меняет квоту, аудит и cleanup. ai_security_catalog.test.sql — закрытый перечень функций. Не обходить ACL/квоту.

## Поддержка карты

При новой миграции добавь её в индекс, обнови затронутые строки и перечисли поздние ALTER/динамические патчи. Не копируй тела функций или сгенерированные типы. Поиск: `rg -n 'имя_функции' supabase/migrations supabase/tests`.

M27: target_wake (09:00 включительно), game_day/streak/feed/status используют обе цели; game_write проверяет идеальный сон для новых конвертов sleep_rules_version=2. Неизменные старые in-flight конверты сохраняют прежний протокол, чтобы очередь не блокировалась. Настройки меняются в «Ещё» рядом с отбоем.

M28: sleep_score reads only auth.uid() settings, defaults 23:00/09:00; pure helper takes both goals. today_rings = score/10. overview_sleep and Today share score/segments with target_wake. Existing overview_days/overview_stats and audited ai_get_sleep inherit the new score; guards, owner filters and RLS retained. game_day/streak unchanged.

M29: sleep_week (Пн–Вс по feed day), пороги 3/5/7 в game_write проверяются для всех конвертов; owner lock и weekly dedupe, sleep-streak legacy unchanged. game_status dedupes across both eligible days; evening window ends 22:00.

## Повторы без веса

M30: [20261209064000_gym_bodyweight.sql](../supabase/migrations/20261209064000_gym_bodyweight.sql) — gym_bodyweight, gym_bodyweight_day, gym_bodyweight_history, gym_bodyweight_write. История отжиманий включает активные старые подходы упражнения 5. Силовые и игровые RPC сохранены.

## Награды за повторы

M31: [20261209073400_game_reps_rewards.sql](../supabase/migrations/20261209073400_game_reps_rewards.sql) — game_feed, game_write, game_status. pushups/squats читаются только из gym_bodyweight для сегодня/вчера. game_claims.ratio хранит оплаченные повторы / 200; ограничение типа доли расширено на два новых ключа. Точный отказ `Invalid repetitions claim ratio` (23514) обрабатывается как ClaimRejected. Накопленный максимум сохраняется при исправлении вниз.

M32: [20261209194000_game_claim_audit.sql](../supabase/migrations/20261209194000_game_claim_audit.sql) — только CREATE OR REPLACE game_write/game_status, прежние владельцы и ACL сохранены. sleep требует sleep_logged AND wake_before_target, bedtime — sleep_logged AND bed_before_target. game_write проверяет факты для обычных наград, workout_is_pr при наличии поля, идеальный сон и legacy sleep-streak для всех конвертов независимо от sleep_rules_version; старые in-flight payload не переписываются. Белый список: 20 текущих префиксов клиента (14 Штаба и 6 тренировок: morning/day/evening, первая и вторая попытки) плюс legacy sleep-streak; тренировки не сверяются с фактами Штаба, повторы отклоняет game_claims. Отказы claims: P0422 и claim_rejected:, клиент также понимает старые тексты. reps_daily_limit=200 проверяется контрактом с economyConfig.reps.dailyLimit. pgTAP: game_claim_audit и прежние игровые контракты.

M33: [20261209213000_tasks_weight.sql](../supabase/migrations/20261209213000_tasks_weight.sql) — tasks.weight 1..3 (старые=1), today_write_tasks, актуальные today_rings/today_snapshot, game_feed/game_write/game_status. Главное дело даёт кольцу 3 независимо от сохранённого weight; main_task_done в снимке дня. Feed суммирует выполненные обычные today-задачи без лимита. tasks-weight: 50 кристаллов за вес, 12 в день; оплаченная доля только растёт, кратна каноническому IEEE значению вес/12 (JSON не хранит треть точно). Guards, ACL и owner-фильтры сохранены; старые RPC без weight создают вес 1 и сохраняют прежний вес при правке. pgTAP tasks_weight, прежние контракты и клиентский двусторонний allowlist/cap-тест.
