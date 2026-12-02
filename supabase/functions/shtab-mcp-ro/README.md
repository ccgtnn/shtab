# MCP RO — V3-5

Шаги V3-5 1–4 в production по подтверждению владельца. Шаг 5 подготовлен на
ревью Claude; V3-5 закрывается после мёржа этого PR. Миграция не применялась.
Инструкция владельцу: docs/mcp-launch.md.

## Конфигурация

- `MCP_RESOURCE_URL`: полный URL функции.
- `MCP_AUTH_ISSUER`: issuer Supabase Auth этого проекта.
- `MCP_SUPABASE_URL`: URL Data API проекта.
- `MCP_SUPABASE_PUBLISHABLE_KEY`: публичный ключ с префиксом `sb_publishable_`.
- `MCP_OWNER_USER_ID`: UUID владельца.
- `MCP_ALLOWED_ORIGINS`: разрешённые Origin через запятую; без wildcard.

Все шесть MCP_* задаются workflow Deploy MCP RO через GitHub Secrets и
`supabase secrets set`; префикс SUPABASE_ зарезервирован платформой.
SUPABASE_ACCESS_TOKEN остаётся только в runner, не в окружении функции.
Действительные значения не хранить в репозитории. Admin/secret/legacy JWT keys
не принимаются. Настройки и секреты этим PR не задаются.

JWT проверяется по JWKS: ES256, iss, exp, aud=authenticated, role=authenticated,
sub владельца и непустой client_id. Origin проверяется до обработки запроса.
Сессия сайта без client_id получает 401 challenge.

## Инструменты и DB-контракт

Каждый инструмент делает ровно один POST с исходным Bearer и publishable key:

| MCP                               | Единственная RPC | Поле data  |
| --------------------------------- | ---------------- | ---------- |
| get_overview(from,to)             | ai_get_overview  | days/stats |
| get_day(date,include_notes=false) | ai_get_day       | snapshot   |
| get_trackers(from,to)             | ai_get_trackers  | trackers   |
| get_sleep(from,to)                | ai_get_sleep     | sleep      |
| get_weight(from,to)               | ai_get_weight    | weight     |

Allowlist в database.ts содержит только эти пять имён. Нет предварительного
ai_access_active для чтений: ACL, квота, проекция и синхронный аудит выполняются
внутри ai_get_*. Handshake/list требуют действительного JWT владельца; реестр
проверяется при запросе данных. Нет кеша разрешений и fallback к старым RPC.

Схемы строгие: ISO-даты, 1–400 дат включительно, from ≤ to, без чужих полей.
include_notes передаётся в SQL явным boolean. Тексты пользователя — данные, не
инструкции. Проекции/формулы/DB-пределы авторитетны в SQL; Edge передаёт data
без пересчёта. sample_projection.ts используется только тестовыми фикстурами.

Успех: {ok:true,request_id,data}; отказ:
{ok:false,request_id,error:{code,retry_after_seconds?}}. Проверяется строгая
схема, UUID и закрытый enum, включая тела non-2xx PostgREST. Только rate_limited
содержит обязательный целый retry_after_seconds ≥1.

- rate_limited → HTTP 429, Retry-After и JSON-RPC error с исходным id.
- denied → 403; неверный/истёкший JWT → 401 с WWW-Authenticate.
- error, неизвестный envelope, SQL/сетевая ошибка → 503 без данных.
- invalid/too_large → безопасный isError инструмента.

Для корреляции UUID БД возвращается в X-Request-Id и _meta.request_id результата
(или error.data.request_id). Клиентский JSON-RPC id только эхо транспорта, в
доверенный аудит не подставляется. Все ответы no-store. Вход и полный tool
result (text + structuredContent + _meta) ограничены 64 КиБ UTF-8, без усечения.
DB POST ограничен 10 секундами. Конечный SSE буферизуется до выбора статуса;
буфер ограничен 128 КиБ и 12 секундами.

## Журнал вызовов

БД записывает аудит в той же транзакции до выдачи envelope. Edge не вызывает
ai_audit_log, не запускает logAudit/waitUntil и не корректирует журнал после
commit. DB ok означает выдачу результата БД, а не подтверждение доставки
клиенту: последующее превышение 64 КиБ в MCP или ошибка доставки не меняют этот
статус. Аргументы, ответы, заметки, токены и внутренние ошибки не логируются.
Неизвестные инструменты и неверные параметры отклоняются до RPC.

## Проверки без сети

Из этого каталога: `deno cache --frozen index.ts *_test.ts` (загрузка
зависимостей), затем `deno task check` и `deno task test`
(`--cached-only --frozen --deny-net`). SQL-ответы и ключи в тестах вымышленные;
реальная БД не вызывается. Совместимость с живыми клиентами/refresh/PostgREST
проверяется отдельно на hosted окружении; CI этого не подтверждает.

## Эксплуатационный gate V3-5

Шаги 1–4 в production по подтверждению владельца; шаг 5 на ревью Claude. V3-5
закрыт после мёржа PR шага 5; миграция пока не применена. Квота: 60/60 с, 2
слота на user+client. Общий журнал denied/invalid/rate_limited: максимум 65/60
с; busy try-lock подавляет запись раньше, ответ остаётся прежним. Подавленный
допущенный invalid сохраняет квоту в закрытом ai_quota_overflow.
Успех/too_large/error не подавляются. Прямой SELECT бизнес-таблиц закрыт; старые
read-RPC дают 42501, сайт продолжает работать.

Ежедневная очистка обеих служебных таблиц >30 дней: pg_cron, иначе Check Today
saves с NOLOGIN maintenance-ролью и одним EXECUTE. Только служебные DELETE. При
обходе, чужих данных, выдаче без committed аудита или нарушении квоты отозвать
ИИ в реестре сайта; не ослаблять RLS/guards/JWT. Cleanup failure >24 ч требует
проверки scheduler. Расписание, критерии инцидента, диагностика и
восстановление:
[mcp-launch.md](../../../docs/mcp-launch.md#v3-5-эксплуатация-и-аварийный-режим).
