# Маршруты разработки

Выбери только строку своей задачи. Пути фронта относительно web/src/. Остальные — от корня. Для SQL — [SQL-MAP.md](SQL-MAP.md).

| Задача | Первые файлы | Тесты (рядом с исходниками, если не указано иначе) |
|---|---|---|
| Сегодня: отметки, задачи, таймер (weight 1..3, ⭐ в кольце из snapshot.mainTaskDone) | modules/today/useToday.ts, useTodayDay.ts (загрузка), useTodayWrites.ts (записи), useTodayInbox.ts (undo), useTodayTasks.ts (задачи/таймер), TodayView.vue, нужный components/; api/today.ts, today.models.ts | useToday.test.ts, TodayView.tasks.test.ts, TodayView.plan.test.ts |
| Здоровье | modules/today/useHealthDraft.ts, components/{HealthPanel,SleepCharts}.vue, sleep-chart.ts; api/sleep-history.ts, shared/sleep.ts, forms.ts | useHealthDraft.test.ts, TodayView.health.test.ts, components/{HealthPanel.sleep,SleepCharts}.test.ts, sleep-chart.test.ts, api/sleep-history.test.ts |
| Расписание трекеров | modules/trackers/TrackerSettingsView.vue, useTrackerSettings.ts, components/TrackerEditorSheet.vue, components/TrackerSettingsList.vue, forms.ts; api/today.ts, today.models.ts; SQL-MAP | forms.test.ts, api/tracker-other.test.ts, SQL today / tracker_overview |
| Сетки и дисциплина | modules/trackers/useTrackerDashboard.ts, TrackersView.vue, components/TrackerGrid.vue; api/tracker-dashboard.ts | trackers.test.ts, api/tracker-dashboard.test.ts |
| Обзор и графики | modules/overview/useOverview.ts, useOverviewCharts.ts, нужный компонент; api/overview.ts | overview.test.ts, overviewCharts.test.ts, overviewRender.test.ts |
| Тренировки | modules/gym/GymView.vue (обзор), GymBarbellView.vue (силовая), GymWeek.vue (отметки недели), GymBodyweight.vue, useBodyweight.ts (числа/очередь/кеш), GymBodyweightChart.vue, api/gym-bodyweight.ts, useGym.ts, workoutForm.ts (валидация/сериализация), нужный Gym*.vue; api/gym.ts, gym.models.ts | gym.test.ts (экран/каталог), gym.drafts.test.ts, gym.charts.test.ts, testing/harness.ts, workoutForm.test.ts, api/gym.test.ts, SQL gym / gym_volume |
| Быстрая трата из Сегодня | app/views/TodayRoute.vue, modules/today/TodayView.vue (слот quick-actions), modules/money/index.ts | app/views/TodayRoute.test.ts, TodayView.tasks.test.ts |
| Деньги V4a | modules/money/MoneyView.vue, MoneySettingsView.vue, OperationSheet.vue, ReconcileSheet.vue, useMoney.ts; api/money.ts, money.models.ts; shared/money.ts; docs/money-design.md, SQL-MAP (M21) | money.test.ts (экран), shared/money.test.ts, api/money.test.ts, SQL money / ai_security_catalog |
| Офлайн | api/writes.ts (очередь), api/write-handlers.ts (доменные обработчики), shared/storage/queue.ts, drafts.ts, app/views/SettingsView.vue | api/writes.test.ts, shared/storage/storage.test.ts, app/stores/session.test.ts |
| Импорт | modules/history/ImportHistoryView.vue, forms.ts; api/history.ts | history.test.ts, api/history.test.ts, SQL import_history |
| Авторизация | app/stores/session.ts, app/auth-navigation.ts, api/auth.ts | session.test.ts, auth-navigation.test.ts, api/auth.test.ts |
| AI-доступы | modules/ai-access/, api/ai-access.ts; SQL-MAP | AiAccessView.test.ts, ConsentView.test.ts, api/ai-access.test.ts |
| MCP Edge | supabase/functions/shtab-mcp-ro/README.md, tools.ts, database.ts, transport.ts или auth.ts | соседние *_test.ts; SQL ai_*; docs/mcp-launch.md для эксплуатации |
| Общий UI | shared/ui/ нужный компонент, theme.css | соседние *.test.ts |
| Cognitive Ship RPG | [idle-game/docs/DEV-MAP.md](../idle-game/docs/DEV-MAP.md) — нужная строка перед чтением кода | Карта содержит файлы, тесты и инварианты по функциям |
| CI и деплой | .github/workflows/ci.yml: detect → параллельные static/web/game/db/build → итоговый CI / verify; migrate.yml; конкретный scripts/ | соответствующий *.test.mjs; пути и jobs ниже |
| Обновления PWA | app/pwa-updates.ts, AppVersion.vue, App.vue; views/SettingsView.vue; web/vite.config.ts | app/pwa-updates.test.ts, AppVersion.test.ts, gym-navigation.test.ts. Собственный SW Штаба. Авто 60 с / таймер 15 минут; ручная проверка игнорирует интервал. Версия через define. |

## Экономия контекста

- Сначала публичный контракт и узкий поиск символа; читай найденные диапазоны, не весь каталог.
- database.types.ts: ищи имя таблицы/RPC, не читать целиком. При изменении схемы обновлять в PR по AGENTS.md; CI job db сверяет diff.
- Тесты: ищи describe/it по сценарию, затем нужные fixtures.
- gym-design.md, mcp-design.md, v3-5-design.md — исторические проектные документы; открывай конкретный раздел только при необходимости. ARCHIVE.md — история.
- Узкий фронтенд-тест: `npx vitest run --config web/vite.config.ts web/src/путь/файл.test.ts`. SQL: pgTAP и `supabase test db` запускает CI; локально Supabase/Docker не поднимать. Финально один полный check согласно AGENTS.md, CI не отключать.

## Пути и jobs CI

- `detect` вычисляет флаги PR по diff с базовой веткой (включая удалённые пути при переносах). На push в main все флаги `web/game/db=true`.
- `web/**` → `web=true`: `test:web`, Deno MCP и прежняя проверка pooler без подключения.
- `idle-game/**`, `idle-game-brain/**`, `idle-game-cabins/**`, `idle-game-events/**`, `idle-game-beyond/**` → только `game=true`: art chromakey и `test:game`. Web эти модули не импортирует.
- `supabase/**`, `.github/workflows/ci.yml`, `.github/workflows/migrate.yml` → все три флага. Только `db=true` включает job `db`: Supabase, pgTAP, check-gym-concurrency, генерацию/diff database.types и диагностический artifact.
- Остальные `docs/**` и `*.md` не включают web/game/db; прочие пути (например package.json, lockfile, scripts/) включают web/game, без db.
- `static` (lint/types) и `build` (обе сборки) выполняются всегда после `detect`; пять проверочных jobs работают параллельно, каждый с Node 22, npm cache и npm ci. Pages artifact публикуется только на main.
- Итоговый `CI / verify` сохраняет обязательное имя: ждёт detect и все пять jobs, принимает skipped, отклоняет failure/cancelled. После него прежняя цепочка changes → migrate при изменении базы → deploy; deploy допускается только после успеха verify/changes и успеха либо пропуска migrate.
