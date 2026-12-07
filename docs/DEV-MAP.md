# Маршруты разработки

Выбери только строку своей задачи. Пути фронта относительно web/src/. Остальные — от корня. Для SQL — [SQL-MAP.md](SQL-MAP.md).

| Задача | Первые файлы | Тесты (рядом с исходниками, если не указано иначе) |
|---|---|---|
| Сегодня: отметки, задачи, таймер | modules/today/useToday.ts, useTodayDay.ts (загрузка), useTodayWrites.ts (записи), useTodayInbox.ts (undo), useTodayTasks.ts (задачи/таймер), TodayView.vue, нужный components/; api/today.ts, today.models.ts | useToday.test.ts, TodayView.tasks.test.ts, TodayView.plan.test.ts |
| Здоровье | modules/today/useHealthDraft.ts, components/HealthPanel.vue, forms.ts | useHealthDraft.test.ts, TodayView.health.test.ts |
| Расписание трекеров | modules/trackers/TrackerSettingsView.vue, useTrackerSettings.ts, components/TrackerEditorSheet.vue, components/TrackerSettingsList.vue, forms.ts; api/today.ts, today.models.ts; SQL-MAP | forms.test.ts, api/tracker-other.test.ts, SQL today / tracker_overview |
| Сетки и дисциплина | modules/trackers/useTrackerDashboard.ts, TrackersView.vue, components/TrackerGrid.vue; api/tracker-dashboard.ts | trackers.test.ts, api/tracker-dashboard.test.ts |
| Обзор и графики | modules/overview/useOverview.ts, useOverviewCharts.ts, нужный компонент; api/overview.ts | overview.test.ts, overviewCharts.test.ts, overviewRender.test.ts |
| Тренировки | modules/gym/useGym.ts, workoutForm.ts (валидация/сериализация), нужный Gym*.vue; api/gym.ts, gym.models.ts | gym.test.ts (экран/каталог), gym.drafts.test.ts, gym.charts.test.ts, testing/harness.ts, workoutForm.test.ts, api/gym.test.ts, SQL gym / gym_volume |
| Быстрая трата из Сегодня | app/views/TodayRoute.vue, modules/today/TodayView.vue (слот quick-actions), modules/money/index.ts | app/views/TodayRoute.test.ts, TodayView.tasks.test.ts |
| Деньги V4a | modules/money/MoneyView.vue, MoneySettingsView.vue, OperationSheet.vue, ReconcileSheet.vue, useMoney.ts; api/money.ts, money.models.ts; shared/money.ts; docs/money-design.md, SQL-MAP (M21) | money.test.ts (экран), shared/money.test.ts, api/money.test.ts, SQL money / ai_security_catalog |
| Офлайн | api/writes.ts (очередь), api/write-handlers.ts (доменные обработчики), shared/storage/queue.ts, drafts.ts, app/views/SettingsView.vue | api/writes.test.ts, shared/storage/storage.test.ts, app/stores/session.test.ts |
| Импорт | modules/history/ImportHistoryView.vue, forms.ts; api/history.ts | history.test.ts, api/history.test.ts, SQL import_history |
| Авторизация | app/stores/session.ts, app/auth-navigation.ts, api/auth.ts | session.test.ts, auth-navigation.test.ts, api/auth.test.ts |
| AI-доступы | modules/ai-access/, api/ai-access.ts; SQL-MAP | AiAccessView.test.ts, ConsentView.test.ts, api/ai-access.test.ts |
| MCP Edge | supabase/functions/shtab-mcp-ro/README.md, tools.ts, database.ts, transport.ts или auth.ts | соседние *_test.ts; SQL ai_*; docs/mcp-launch.md для эксплуатации |
| Общий UI | shared/ui/ нужный компонент, theme.css | соседние *.test.ts |
| Cognitive Ship RPG (изолированная игра) | idle-game/AGENTS.md, idle-game/src/app/, core/, engines/, infra/, meta/; idle-game/vite.config.ts, vitest.config.ts | idle-game/src/app/App.test.ts, scripts/check-game-architecture.mjs, scripts/check-game-build.mjs |
| Cognitive Ship экономика | idle-game/src/core/index.ts, idle-game/src/meta/index.ts, economy/config.ts, commands.ts | core.test.ts, economy.test.ts, simulation.test.ts |
| Cognitive Ship мобильная навигация | idle-game/src/app/App.vue, ScreenHeader.vue, theme.css, ship/CurrencyBar.vue | App.test.ts, ScreenHeader.test.ts |
| Cognitive Ship синхронизация | idle-game/src/infra/index.ts, idle-game/src/app/sync.ts, replay.ts, save-codec.ts, store.ts | infra/cache.test.ts, app/sync.test.ts, App.test.ts |
| Cognitive Ship тренажёры | idle-game/src/engines/brain/, meta/practice.ts, app/brain/ (useTrainerSession, StroopView, MemoryView, HiddenRuleView, NbackView, TowerView, BrainRules), app/save-codec.ts | useTrainerSession.test.ts, *View.test.ts, stroop.test.ts, stroop-ranks.test.ts, memory.test.ts, hiddenrule.test.ts, nback.test.ts, core/tower.ts, tower.test.ts, practice.test.ts, save-codec.test.ts |
| Cognitive Ship корабль и арт | idle-game/src/app/ship/, idle-game/art-src/, idle-game/public/art/, idle-game/tools/ship_alpha.py, scripts/prepare-game-art.py, idle-game/vite.config.ts | ship.test.ts, scripts/check-game-build.mjs |
| Cognitive Ship тренировка дня | idle-game/src/meta/training.ts, training-types.ts, app/training/, app/brain/ | training.test.ts, simulation.test.ts, save-codec.test.ts, TrainingPanel.test.ts |
| Статус Cognitive Ship в Сегодня | api/game-status.ts, modules/today/useToday.ts, components/GameStatusCard.vue, idle-game/src/meta/ship.ts, app/sync.ts | TodayView.game-status.test.ts, status.test.ts, SQL game_status |
| Cognitive Ship экипаж | idle-game/src/core/heroes.ts, meta/heroes.ts, meta/hero-catalog.ts, meta/economy/config.ts, app/crew/ | heroes.test.ts, save-codec.test.ts, CrewView.test.ts |
| Cognitive Ship призыв | idle-game/src/meta/summon.ts, meta/economy/config.ts, app/summon/, app/save-codec.ts | summon.test.ts, SummonView.test.ts, save-codec.test.ts, sync.test.ts |
| Cognitive Ship бой | idle-game/src/core/battle.ts, engines/battle/, meta/hero-skills.ts, meta/battle.ts, economy/config.ts | battle.test.ts (engine/meta), idle-game/scripts/balance.ts |
| Cognitive Ship кампания | idle-game/src/meta/campaign.ts, campaign-progress.ts, campaign-locations.ts, app/campaign/, app/save-codec.ts | campaign.test.ts, CampaignView.test.ts, save-codec.test.ts, check-game-build.mjs |
| Cognitive Ship профиль | idle-game/src/meta/profile.ts, infra/rpc.ts, app/profile/ | profile.test.ts, ProfileView.test.ts, SQL game_profile |
| Cognitive Ship SQL | SQL-MAP M22–M25, supabase/migrations/20261206171000_game_core.sql, 20261206202300_game_weighted_habits.sql | SQL game_core / game_weighted_habits / game_status / game_profile / ai_security_catalog |
| CI и деплой | .github/workflows/ci.yml, migrate.yml; конкретный scripts/ | соответствующий *.test.mjs |

## Экономия контекста

- Сначала публичный контракт и узкий поиск символа; читай найденные диапазоны, не весь каталог.
- database.types.ts: ищи имя таблицы/RPC, не читать целиком и не менять вручную.
- Тесты: ищи describe/it по сценарию, затем нужные fixtures.
- gym-design.md, mcp-design.md, v3-5-design.md — исторические проектные документы; открывай конкретный раздел только при необходимости. ARCHIVE.md — история.
- Узкий фронтенд-тест: `npx vitest run --config web/vite.config.ts web/src/путь/файл.test.ts`. SQL: `supabase test db` после локального старта. Финально один полный check согласно AGENTS.md, CI не отключать.

- Башня Разлома и песочница Cognitive Ship: idle-game/src/meta/tower.ts, meta/sandbox.ts, app/rift/RiftTower.vue, app/sandbox.ts, app/SandboxPanel.vue. Проверки tower.test.ts, sandbox.test.ts и App.test.ts.

- Трюм Cognitive Ship: meta/items.ts и item-catalog.ts, app/cargo/CargoView.vue, общий app/crew/SsrPicker.vue. Арт и маски — scripts/prepare-game-art.py и test_prepare_game_art.py.

- Сезоны и Новый год Cognitive Ship: meta/seasons.ts, season-calendar.ts, app/SeasonBanner.vue, SeasonCalendar.vue, SeasonSnow.vue. Проверки meta/seasons.test.ts и app/seasons.test.ts.
