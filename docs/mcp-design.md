# V3-0 — проект MCP-сервера «Штаба»

Проверено по официальной документации **01.12.2026 (Екатеринбург)**. Проект и результаты локальных этапов; сервер не развёрнут.
Решения задания сохранены: Supabase Edge Functions, OAuth 2.1, отдельный отзыв доступа каждого ИИ, два URL; первый прототип только читает.
В текущем checkout отдельный блок «Доступ ИИ» в docs не найден; исходные решения взяты из задания. Личных данных и действительных идентификаторов здесь нет.

## 1. Подключение клиентов: что требуется сейчас

| Клиент | Транспорт и подключение | OAuth и регистрация |
| --- | --- | --- |
| Claude, custom connector | Публичный HTTPS:443; предпочтителен Streamable HTTP, старый HTTP+SSE ещё принимается. Customize → Connectors → Add custom connector. | Authorization Code + PKCE S256; discovery; DCR, CIMD или вручную зарегистрированный клиент. Секрет нужен только confidential-клиенту. [C1][C2] |
| ChatGPT, custom MCP/plugin | Текущий путь: Plugins → «+» → Add custom MCP server → URL → OAuth → Create as a plugin; доступ зависит от аккаунта/политик. Для нового сервера Streamable HTTP; официальный compatibility-пример сохраняет SSE. | OAuth 2.1 + PKCE S256; discovery; CIMD, DCR или predefined client. CIMD предпочтителен, DCR не обязателен. Публикация в каталоге и собственный UI для личного прототипа не нужны. [O1][O2][O3] |

- Для защищённого HTTP MCP обязательны Protected Resource Metadata (RFC 9728), discovery AS (RFC 8414 либо OIDC), Authorization Code + PKCE; AS обязан объявить `code_challenge_methods_supported: S256`. [M1]
- Без токена возвращаем **401** с `WWW-Authenticate: Bearer resource_metadata=...`; metadata доступна без входа и указывает канонический `resource` и единственный AS issuer. Claude не запускает вход по challenge в ответе 200. [C2]
- `resource` передаётся в authorize/token flow; сервер проверяет подпись JWT, `iss`, `exp`, пользователя, OAuth client_id и активный RO-реестр на каждый вызов (решение V3-2, без отдельного aud/hook). ID token вместо access token не принимаем. [O1][M1]
- DCR — опция, не условие OAuth: в спецификации 2026-07-28 он deprecated; CIMD рекомендован, предварительная регистрация допустима. Claude документирует совместимость также с редакциями 2025 года. [M1][C1]
- Для прототипа выбираем **два заранее зарегистрированных public-клиента**, Claude-RO и ChatGPT-RO, с PKCE и token auth `none`; DCR выключен. Это поддерживаемый путь без открытой регистрации и без client secrets. [C2][O1][S1]
- Callback Claude: `https://claude.ai/api/mcp/auth_callback`; ChatGPT: копировать точный URI из управления подключением — callback-ID-specific либо stable в зависимости от issuer identification. Не угадывать callback и не разрешать wildcard. [C2][O1]
- OIDC `openid`/профиль, CIMD, отдельный legacy SSE endpoint и запись — не обязательны для прототипа. Машинный `client_credentials` не заменяет пользовательский consent. [C2][O1][S2]

## 2. Рекомендуемая схема — одна

**Claude/ChatGPT → OAuth consent в «Штабе» → Supabase Auth → MCP Edge Function → Data API/RPC с JWT этого пользователя → существующий SQL.**

- **Supabase Auth OAuth 2.1 Server доступен на Free**, сейчас beta, без отдельной платы; действует MAU-квота проекта. Это именно выдача токенов third-party clients, а не вход через Google/GitHub. [S1]
- Включить OAuth Server, оставить DCR выключенным, создать consent-страницу и зарегистрировать два клиента. Права хранить в серверном реестре подключений: `user_id`, `client_id`, `mode`, `agent`, `revoked_at`; реальные значения только в БД. [S1; проект]
- RO: `https://<project-ref>.supabase.co/functions/v1/shtab-mcp-ro`; RW: `https://<project-ref>.supabase.co/functions/v1/shtab-mcp-rw` — зарезервирован, до отдельного этапа не развёрнут.
- Будущий RW требует отдельного разрешённого client_id/consent. MCP проверяет client_id и активный RO-реестр; запись на RO-этапе запрещена любому OAuth-клиенту независимо от mode.
- У каждого подключения свой grant и отзыв. `client_id` обозначает подключение, а не модель: две модели внутри одного ChatGPT-коннектора разделить по промпту нельзя; для независимого отзыва нужны отдельные клиенты/подключения.
- Стартуем с Supabase Auth; если beta недоступна проекту или не проходит interoperability gate ниже — остановить выпуск прототипа, а не снимать проверки.

| Резервный вариант, только при блокере | Плюсы | Минусы |
| --- | --- | --- |
| Внешний готовый OAuth AS, например Auth0 | Готовые OAuth/discovery/PKCE, меньше своей криптографии | Ещё один провайдер, его тариф/лимиты; отдельно связать subject с существующим Supabase user и проверить RLS. [O1; оценка проекта] |
| Собственный AS в Edge Function | Полный контроль, та же площадка | Хранение кодов, refresh rotation/reuse detection, PKCE, consent, discovery, revocation; значительная поверхность ошибок. Не рекомендуем ради одного пользователя. [оценка проекта] |

## 3. Deno/Edge и контекст пользователя

- Официальный актуальный пример использует TypeScript SDK **`npm:@modelcontextprotocol/server` v2**, `McpServer`/`createMcpHandler`, `Deno.serve`; новый сервер создаётся на запрос. Не переносить Node/Express-адаптер. Версии закрепить lock-файлом при реализации. [S3]
- Stateless Streamable HTTP: короткие запросы, без постоянной SSE-сессии/памяти worker. tools/list/call и совместимость версий поручить SDK: клиенты редакций 2025 используют initialize, новая редакция — metadata на запрос. GET-stream прототипу не нужен. [S3][M2]
- Free: worker wall-clock **150 с**, CPU **2 с** без async I/O, RAM **256 МБ**, request idle timeout **150 с**. Это пределы, не целевые длительности инструмента. [S4]
- Cold start возможен; гарантированного численного SLA задержки документация не даёт. Замерить cold/warm p95; проектный timeout tool — 10 с, малый bundle. У Claude discovery/registration/token endpoint budget 10 с, refresh — 30 с. [S5][C2]
- Metadata/challenge должна пройти без JWT: для MCP-функции `verify_jwt=false`, **внутри** обязательная проверка токена до tools. Официальный пример: `withOAuthProtectedResource` перед `withSupabase({auth:'user'})`; нужны ES256/RS256 signing keys. [S3]
- На каждый запрос — новый пользовательский Supabase client с publishable key и входным Bearer JWT, без persistSession/autoRefreshToken. Вызывать только явный allowlist RPC: PostgREST устанавливает роль/claims, `auth.uid()` берётся из `sub`. Не принимать `user_id` аргументом инструмента. [S6]
- Не использовать `service_role`/`supabaseAdmin` для чтения данных. `security definer` обходит RLS даже с пользовательским JWT: существующие фильтры владельца сохранить, новые definer — на ревью Claude. [репозиторий: AGENTS.md]
- **Interoperability gate (решение V3-2):** отдельный aud/hook не делаем. MCP будет требовать OAuth client_id + активное RO-подключение владельца; сессия сайта без client_id на MCP не принимается. В V3-7 проверить resource flow, refresh, JWKS, PostgREST/RLS и отзыв с реальными клиентами. [S7][O1]

## 4. Реальное разграничение прав и отзыв

- Supabase пока не поддерживает custom OAuth scopes: `openid/email/profile/phone` управляют OIDC, **не правами БД**. Не рекламировать несуществующие `shtab:read/write`; режим доступа задают реестр, claim client_id и проверки БД. [S2]
- **Блокер до выдачи первого RO-токена:** сейчас JWT `authenticated` может вызвать today_write/tracker_write/import_history напрямую через Data API; две ссылки и readOnlyHint этого не запрещают.
- Отдельной SQL-миграцией закрыть OAuth-клиентам запись в `settings` через restrictive RLS, а в каждом пишущем definer RPC — явной проверкой client_id/реестра. В RO-этапе любой OAuth-клиент не имеет бизнес-записи; обычная сессия сайта продолжает работать.
- SELECT/RPC-read тоже проверяют активность подключения и владельца на уровне БД: иначе украденный JWT обойдёт отзыв через прямой Data API. Учесть permissive-policy OR: одна дополнительная allow-policy запрет не создаёт.
- Реестр и проверки доступа не содержат новых бизнес-формул. Узкие guard/audit-функции, RLS и pgTAP — отдельный PR на Claude; не менять старые миграции.
- Access/refresh tokens остаются в защищённом хранилище OAuth-клиента Claude/ChatGPT; Supabase Auth ведёт grants/sessions и rotation. Edge видит access token только на время запроса; не хранит refresh token, не возвращает его модели, не пишет токены в логи/репозиторий/черновики. [S2; проект]
- Отзыв: сначала запрет в реестре (без кеша разрешения), затем `auth.oauth.revokeGrant` для нужного client_id. Он удаляет сессии и refresh tokens, но одной локальной проверки подписи JWT недостаточно для немедленного отзыва до exp. Проверять активный grant/реестр в Edge **и БД**. [S8][S9]
- Re-consent — только действием владельца и новой строкой реестра. ACL привязан к client_id: повторное разрешение снова допускает его действующие JWT; OAuth grant/session отзываются отдельно. Disconnect в клиенте не считать доказательством серверного отзыва.
- Только существующий пользователь-владелец: выключить публичную регистрацию, сверять `sub` с серверным allowlist; client name/User-Agent/аргумент `agent` не являются удостоверением личности.
- Проверять Host/Origin (неизвестный Origin → 403), только зарегистрированные redirect URI; токен не передавать в query string. Публичная metadata не делает tools публичными. [M2]
- Проектный rate limit: 60 tool calls/мин на user+client_id, 2 параллельных; анонимный metadata endpoint — отдельный IP-limit. Счётчик общий в БД, не в памяти Edge; 429 + Retry-After, fail closed при недоступном guard.
- Аудит: request_id, timestamp UTC, user_id, client_id, agent, tool, mode, status, duration, response_bytes; без аргументов, заметок и результатов. Закрытая таблица, служебная запись только сервером, хранение 30 дней; политика очистки отдельно согласуется.
- Для будущей записи `source=mcp:claude`/`mcp:chatgpt` определяет SQL из проверенного client_id, не аргумент модели. client_id/session_id/operation_id — в аудите; идемпотентность и текущие receipts сохранить. Источник — происхождение записи, не механизм авторизации.

## 5. Инструменты RO-прототипа

| Tool и вход | Существующий SQL | Выход |
| --- | --- | --- |
| `get_overview(from,to)` | `overview_days` + `overview_stats` | Даты, оценки, кольца, SQL-средние/счётчики; пропуски null |
| `get_day(date,include_notes=false)` | `today_snapshot` | День, сон, дела, действия, отметки; заметки только по явному флагу |
| `get_trackers(from,to)` | `tracker_stats` | Группы, типы, влияние, SQL-серии и счётчики |
| `get_sleep(from,to)` | `overview_days`, проекция полей сна | Локальное время, длительность и sleep_score; подробные SQL-сегменты — через get_day |
| `get_weight(from,to)` | `weight_overview` | Points, target, trend_line, trendKgPerWeek, forecastDate без пересчёта |

- Валидация: ISO-даты, from≤to, 1–400 дат (общий проектный предел); границы today/логического дня и timezone — только из существующего SQL. У overview_days/overview_stats/tracker_stats уже есть SQL-предел 400 дат.
- Схемы строгие, неизвестные поля запрещены; structuredContent + текстовое JSON-представление; личные идентификаторы/служебные поля не отдавать без нужды. `null` не заменять нулём, ошибки SQL не скрывать вымышленными результатами.
- Все пять tools: `readOnlyHint=true`, `destructiveHint=false`, `openWorldHint=false`; это подсказки клиенту, не защита. Для ChatGPT объявить oauth2 securitySchemes по действительным scopes AS; обеспечить `_meta['mcp/www_authenticate']` при tool-level auth failure. [O1]
- Результат ≤64 КиБ; при превышении явная ошибка с предложением сузить период, без молчаливого усечения/новых средних. Нет произвольного SQL, URL fetch, записи, экспорта всей БД или универсального RPC-инструмента.

## 6. План отдельных PR — каждый про одну тему

1. **V3-1, локальная совместимость:** Deno SDK/Streamable HTTP и OAuth discovery на вымышленных данных; pin версий; офлайн ping/JWKS-тесты; реальные клиенты и полный gate — только V3-7. Публичного доступа к личной БД ещё нет.
2. **V3-2, защита БД:** одна миграция — реестр, guards user_id/client_id, restrictive RLS и запрет обхода RO через все write RPC/settings; pgTAP чужого пользователя, отзыва и старого JWT. Ревью Claude, бэкап/workflow после одобрения.
3. **V3-3, OAuth UI:** consent и список доступов/отзыв в «Штабе», deny-by-default; обычная сессия сайта не смешивается с OAuth grant ИИ.
4. **V3-4, RO tools:** пять адаптеров существующих SQL; тесты схем, null/пустых данных, 400 дат, таймаута и ограничения ответа. Никаких формул в TS.
5. **V3-5, граница в БД и эксплуатация:** пять шагов по [v3-5-design.md](v3-5-design.md) §7; шаги 1–4 в production по подтверждению владельца. Шаг 5 на ревью; **V3-5 закрыт после мёржа PR шага 5**, SQL пока не применён.
6. **V3-6, журнал (история):** закрытая таблица; V3-5 заменил фоновый audit RPC синхронной записью в ai_get_* и отозвал EXECUTE legacy RPC.
7. **V3-7, включение прототипа:** CI deploy Edge, закрытые настройки OAuth-клиентов, ручная проверка двух подключений и отзыва; только после guards/audit/лимитов. Всё в supabase/ — на Claude, не автомёржить.
8. **Позже, RW:** отдельный проект/consent/client_id/endpoint, список конкретных write tools и SQL-source; не часть RO-прототипа.

## 7. Что владелец сделает руками — после реализации, не сейчас

1. В Supabase проверить наличие OAuth Server на Free и signing keys ES256/RS256; при legacy HS256 — спланировать ротацию с сохранением входа сайта. Включить OAuth Server, не включать DCR.
2. Указать точный URL consent-страницы в уже развёрнутом «Штабе». Для GitHub Pages/hash-router разработчик должен сохранить authorization_id из query до перехода к hash-маршруту; не размещать consent HTML в обычной Edge Function. [S1][S4]
3. Создать Claude-RO/ChatGPT-RO public clients, скопировать точные callback URI из клиентских настроек, сохранить client_id в закрытом реестре; секреты/токены в чат не присылать.
4. В Claude добавить custom connector с RO URL, выбрать собственный OAuth client, указать client_id, войти владельцем и подтвердить consent. [C3]
5. В ChatGPT Plugins добавить custom MCP server с тем же RO URL и своим predefined client; выполнить OAuth и проверить найденные пять read tools. Если пункта нет — проверить политику аккаунта, а не ослаблять auth. [O2]
6. В обоих клиентах прочитать выбранный вымышленный/разрешённый период; отозвать только Claude в «Штабе»: Claude и прямой старый JWT должны получить отказ, ChatGPT и сайт продолжить работу. Повторить наоборот; проверить отсутствие секретов в журнале.

## 8. Риски и открытые проверки

- Beta OAuth/SDK и меняющиеся интерфейсы: перепроверить источники перед V3-1; документация не заменяет тест двух реальных клиентов. CIMD Supabase этим планом не предполагается.
- Главный gate: обязательные client_id и активный RO-реестр на MCP, resource parameter, refresh и совместимость Data API. Общий aud сохраняется; дополнительный hook не нужен по решению V3-2.
- Проверить, что реестр подключений блокирует старый JWT после revoke/re-consent на всех обходных путях, включая settings, read RPC и definer writes; это условие выпуска.
- Уточнить минимальную версию CLI: официальный MCP guide требует ≥2.117.0; в V3-1 закреплён CLI 2.117.0. [S3; package.json]
- `include_notes` минимизирует ответ MCP, но не ограничивает прямой SELECT с этим JWT: состав доступных данных задаёт БД; consent не должен обещать более узкие права.
- Заметки могут содержать prompt injection: возвращать как данные, не инструкции; результат чтения уже передан провайдеру ИИ, отзыв не удаляет его из старых диалогов. Объём/состав передаваемых данных подтвердить при consent.
- Проверить фактический доступ к custom MCP в аккаунтах, cold-start задержки, лимиты Free/логи, формат scopes/securitySchemes. Подключение и настройки в рамках V3-0 не выполнялись.

## Источники — все проверены 01.12.2026

- [C1](https://claude.com/docs/connectors/building) — transport и совместимость Claude; [C2](https://claude.com/docs/connectors/building/authentication) — discovery, PKCE, регистрация, callback, latency.
- [C3](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp) — ручное добавление custom connector.
- [O1](https://developers.openai.com/plugins/build/auth) — OAuth ChatGPT, callback, resource/aud, securitySchemes; [O2](https://developers.openai.com/plugins/deploy/connect-chatgpt) — подключение; [O3](https://developers.openai.com/api/docs/mcp) — compatibility, включая SSE.
- [M1](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization) — текущий контракт OAuth; [M2](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports) — Streamable HTTP.
- [S1](https://supabase.com/docs/guides/auth/oauth-server/getting-started) — Free/beta, OAuth clients, consent; [S2](https://supabase.com/docs/guides/auth/oauth-server/oauth-flows) — grants, scopes, refresh.
- [S3](https://supabase.com/docs/guides/ai-tools/byo-mcp) — официальный Deno MCP, SDK и auth middleware; [S4](https://supabase.com/docs/guides/functions/limits) — лимиты Free.
- [S5](https://supabase.com/docs/guides/functions) — cold starts; [S6](https://supabase.com/docs/guides/functions/auth) — пользовательский клиент и RLS.
- [S7](https://supabase.com/docs/guides/auth/oauth-server/token-security) — client_id, scopes, token hook; [S8](https://supabase.com/docs/reference/javascript/oauth-server-revokegrant) — отзыв grant; [S9](https://supabase.com/docs/guides/auth/sessions) — JWT/session_id после отзыва.

## V3-1: результат

- 01.12.2026: CLI **2.117.0** (отдельный коммит), Deno **2.9.6**, официальный `npm:@modelcontextprotocol/server` **2.4.0**, `jose` **6.2.18**, Zod **4.6.7**; зависимости закреплены `deno.lock`.
- Локальный `shtab-mcp-ro`: stateless Streamable HTTP, новый сервер на запрос, только `ping` (`readOnlyHint=true`) → `{ok:true,sub}`; обращений к БД нет.
- 13 офлайн-тестов: MCP 2025-11-25/2026-07-28, metadata/challenge, ES256/JWKS (подпись, iss, обязательные exp/sub), запрет неизвестного Origin и токенов query покрыты тестами с локальной ключевой парой; `deno task test` работает с `--cached-only --frozen --deny-net`.
- Конфигурация только из `MCP_RESOURCE_URL`, `MCP_AUTH_ISSUER`, `MCP_ALLOWED_ORIGINS` (список через запятую; пустой запрещает любой переданный Origin). Запуск из каталога функции: `deno cache --frozen index.ts *_test.ts`, затем `deno task check && deno task test`; локальный listener — `deno run --allow-env --allow-net index.ts` с вымышленными URL.
- CLI применяет существующие миграции в локальной CI-базе; все 488 pgTAP проходят. Генерируемые типы обновлены точным артефактом CI (изменилось форматирование генератора), без ручных правок и изменения схемы.
- `aud` **намеренно не проверяется**; V3-2 утвердил client_id + активный RO-реестр вместо отдельного aud/hook. Полный interoperability gate **только в V3-7 с реальными Claude/ChatGPT**: client_id/активный RO-реестр, `resource`, refresh, приём JWT PostgREST/RLS/auth.uid(), отзыв и gateway discovery. До gate прототип не готов к работе с данными.
- Функция не развёрнута, настройки Supabase/OAuth/gateway не менялись; внешний маршрут well-known и cold start ещё не проверены. Пять read tools — V3-4, вне этого PR.

## V3-2: защита БД (#26, одобрено и применено после бэкапа)

- Проверено 02.12.2026: OAuth access token содержит `client_id` и `session_id`; ACL привязан к user_id + client_id, без привязки к session_id. [S7]
- Одна миграция: `ai_connections`, сайт создаёт/отзывает через RPC; прямые записи закрыты. Активный RW-реестр допускает чтение, но любому OAuth-токену запись пока запрещена.
- RESTRICTIVE SELECT на всех девяти пользовательских таблицах; отзыв действует со следующего запроса, без ожидания exp. Read-RPC — invoker; явные guard также закрывают сводки/календарь, которые могли бы вернуть синтетические пустые данные после отзыва.
- Пишущие RPC: `today_write`, `tracker_write`, `import_history`, `ai_connection_create`, `ai_connection_revoke`. Definer read-RPC, отдающих пользовательские данные в обход RLS, нет; auth-хелперы возвращают claim/флаг и фильтруют реестр по auth.uid().
- Проверки: 620 pgTAP (132 новых), включая прежние сценарии сайта, отзыв без ожидания exp, чужой user_id с тем же client_id, read-only для rw, гранты и охват каталога. Только вымышленные данные; всё откатывается.
- MCP-код V3-1 остаётся локальным ping: обязательная проверка client_id + реестра добавится до включения V3-7. Миграция применена после одобрения Claude; hook и настройки OAuth не менялись.

## V3-3: consent и управление доступами

- Настройки → Доступы ИИ: создание только RO через ai_connection_create; отзыв сначала ai_connection_revoke, затем клиентский auth.oauth.revokeGrant({clientId}). Если Auth недоступен, реестр остаётся отозванным, показаны предупреждение и повтор.
- /oauth/consent/ — статическая Pages-страница без внешних скриптов; единая тестируемая функция переносит authorization_id в hash с сохранением base. PWA fallback исключает этот маршрут; сборка проверяет готовый файл и его precache revision.
- Защищённый #/oauth/consent сохраняется через вход; getAuthorizationDetails показывает клиента, callback и scopes. Approve только для активного client_id, с повторной проверкой непосредственно перед approveAuthorization; denyAuthorization не требует записи в реестре. SDK-редиректы отключены через skipBrowserRedirect: true, используется только возвращённый API URL.
- Redirect-only ответ getAuthorizationDetails без идентификатора клиента не обходит deny-by-default: показан понятный отказ/предложение начать заново. Оба экрана полностью монтируются в тестах с настоящими UI-компонентами; включение OAuth Server, настройка consent URL и реальные клиенты остаются для V3-7.

## V3-5: эксплуатация и аварийный режим

Единственный путь чтения ИИ — пять `ai_get_*`: claims/ACL → общая квота
60 запросов за скользящие 60 секунд и 2 слота на user+client → owner-scoped
SQL/проекция → пределы → синхронный аудит → envelope. Прямой REST-вызов этих
RPC проходит те же проверки. Бизнес-SELECT/GraphQL для ИИ не видят строк;
11 прежних read-RPC дают 42501, legacy `ai_audit_log` недоступен.
Сайт без client_id сохраняет чтение и запись. Переподключение квоту не сбрасывает.
Заметки только с include_notes=true; 400 дат, DB 24 КиБ/1000 элементов/8 КиБ
на текст, MCP 64 КиБ. 429 содержит Retry-After, denied → 403, JWT → 401,
сбой БД/аудита → 503 без данных/fallback.

`denied`/`invalid`/`rate_limited` вместе дают максимум 65 записей за скользящие
60 секунд на пару. При конкуренции запись может быть подавлена раньше:
отдельный try-lock не задерживает отказ за читающим запросом. Ответ и request_id
не меняются, подавленный отказ может не находиться в журнале. Успех, too_large
и error не подавляются. Для допущенного invalid при подавлении хранится только
request_id/user/client/время в закрытой `private.ai_quota_overflow`: квота считает
UNION ALL этого учёта и quota_counted из ai_audit, поэтому лимит журнала не
открывает обход квоты. Денай отозванного клиента не пополняет этот учёт.
Аудит отражает DB-выдачу, доставка в чат отдельно не гарантируется.

Ежедневная очистка удаляет **только** ai_audit и ai_quota_overflow старше 30 дней,
порциями по 1000 строк в одной транзакции; индексы по created_at. Миграция на
целевой БД проверяет наличие/предзагрузку pg_cron, включает доступное расширение
и регистрирует `shtab-ai-retention` на `17 1 * * *` (01:17 UTC / 06:17 Екатеринбург
при стандартной cron.timezone=GMT; проверить cron.timezone в проекте). Если
pg_cron недоступен, существующий Check Today saves выполняет тот же job по
расписанию 01:17 UTC. Workflow использует существующий защищённый Session pooler
с TLS, затем SET LOCAL ROLE `shtab_ai_maintenance`: NOLOGIN, только USAGE private
и EXECUTE одной cleanup-функции, без прямого DELETE. Новых секретов нет.
При pg_cron workflow пропускает cleanup; до применения миграции тоже пропускает.
В production этот PR ничего не включает: SQL только после Claude/мёржа/бэкапа.

Ежедневно проверять успешный запуск: cron.job_run_details для job либо Actions
Check Today saves для fallback, отсутствие строк старше 31 дня в обеих служебных
таблицах, размер журнала и отсутствие устойчивого потока 403/429/503. Настройка
оповещений провайдера и проверка hosted job не подтверждаются локальным CI.

Критерии инцидента: бизнес-строка через прямой AI SELECT/старый RPC; чужие
данные; успешная выдача без committed аудита; более 60 допусков/60 с; запись
бизнес-данных RO-токеном; более 65 refusal rows/60 с; очистка неуспешна более
24 часов либо затронула бизнес-данные. Ошибки JWT/единичный 429 сами по себе
не доказывают инцидент; устойчивые 503 требуют проверки БД/аудита без логирования
токенов, аргументов, ответов и заметок.

Аварийный режим: в сайте **Ещё → Настройки → Доступы ИИ → Отозвать** нужное
подключение (при неизвестном масштабе — все). Сначала закрывается реестр БД,
затем OAuth grant; при ошибке Auth повторить только отзыв grant. Следующий
вызов старого JWT должен дать denied/403, другой клиент и сайт — работать.
Уже начатая транзакция может завершиться. При сбое cleanup остановить только
`shtab-ai-retention` через cron.unschedule либо убрать schedule fallback;
RLS/guards/JWT не ослаблять, старый Edge не возвращать. Чинить отдельным PR
через Claude; SQL после бэкапа. Возобновление — после проверки причины,
прямых обходов, аудита/квоты и новой явной регистрации/consent владельца.
