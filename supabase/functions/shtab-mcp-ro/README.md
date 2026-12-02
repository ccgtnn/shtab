# MCP RO — V3-4

Локальная реализация, без деплоя и настройки проекта. Миграции не меняются.

## Конфигурация при будущем включении

- `MCP_RESOURCE_URL`: полный URL функции.
- `MCP_AUTH_ISSUER`: issuer Supabase Auth этого проекта.
- `SUPABASE_URL`: URL Data API проекта.
- `SUPABASE_PUBLISHABLE_KEY`: публичный ключ с префиксом `sb_publishable_`.
- `MCP_ALLOWED_ORIGINS`: разрешённые Origin через запятую; без wildcard.

Действительные значения не хранить в репозитории. Admin/secret/legacy JWT keys
не принимаются. Настройки и секреты этим PR не задаются.

JWT проверяется по JWKS (ES256, iss, exp, sub, client_id). Сессия сайта без
client_id получает 401 challenge. На каждом запросе создаётся новый supabase-js
клиент с publishable key и входным Bearer, без persistSession/autoRefreshToken.
Затем ai_access_active(p_mode=ro) от имени пользователя: false/42501 → 403,
ошибка инфраструктуры → 503. Разрешение не кешируется. Отдельный aud не нужен по
решению V3-2: docs/mcp-design.md §3.

## Инструменты

- get_overview(from,to): overview_days + overview_stats → days/stats.
- get_day(date,include_notes=false): today_snapshot → snapshot.
- get_trackers(from,to): tracker_stats → trackers.
- get_sleep(from,to): overview_days → только поля сна.
- get_weight(from,to): weight_overview → weight.

Схемы строгие: только ISO-даты, от 1 до 400 дат включительно, from ≤ to. В TS
только проверка входа и проекция, все метрики/прогнозы остаются SQL. null
сохраняется. Служебные поля/идентификаторы пользователя не выдаются. По
умолчанию тексты заметок, комментариев и действий скрыты, остаётся has_notes на
соответствующей записи. Названия дел/трекеров остаются видимыми.
include_notes=true возвращает тексты как данные пользователя, не инструкции.

structuredContent и text содержат одно и то же JSON-представление. Лимит 64 КиБ
считается по UTF-8 всего tool result, включая обе формы ответа. Превышение даёт
ошибку с предложением сузить период, без усечения. RPC ограничен 10 секундами.
42501 даёт «Доступ отозван», прочие сбои — общий текст; данные/токены не
логируются.

## Проверки без сети

Из этого каталога: `deno cache --frozen index.ts *_test.ts` (загрузка
зависимостей), затем `deno task check` и `deno task test`
(`--cached-only --frozen --deny-net`). SQL-ответы и ключи в тестах вымышленные;
реальная БД не вызывается. Совместимость с живыми клиентами/refresh/PostgREST
проверяется только в V3-7.
