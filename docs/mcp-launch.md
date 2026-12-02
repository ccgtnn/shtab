# Подключение Claude к «Штабу» — доступ только для чтения

Проверено по документации 02.12.2026. Выполняйте после одобрения Claude и мёржа V3-7.
`<project-ref>` ниже — код проекта в адресе `https://supabase.com/dashboard/project/<project-ref>`; угловые скобки замените вместе с текстом.
Токены и client_id не присылайте в чат и не сохраняйте в репозиторий.

## 1. Добавьте значения в GitHub

1. Supabase → значок аккаунта → **Account preferences → Access Tokens → Generate new token** ([прямая ссылка](https://supabase.com/dashboard/account/tokens)).
2. Название — `shtab-mcp-deploy`; выберите только проект Штаба. Разрешите **Edge Functions** и **Edge function secrets**: **Read and write** (включая чтение). Остальные права не нужны; полный доступ не выбирайте. Скопируйте токен.
3. GitHub → репозиторий Штаба → **Settings → Secrets and variables → Actions → New repository secret**.
4. Для каждой строки таблицы заполните **Name** и **Secret**, нажмите **Add secret**. Уже существующий секрет обновляется через значок карандаша → **Update secret**.

| Name | Что вставить в Secret |
| --- | --- |
| `SUPABASE_ACCESS_TOKEN` | Токен из шага 2; это токен аккаунта Supabase, не ключ БД и не OAuth-токен Claude. |
| `SUPABASE_PROJECT_REF` | Только `<project-ref>` из адреса открытого проекта Supabase. |
| `MCP_SUPABASE_URL` | Supabase → **Settings → Data API → Project URL → Copy**: `https://<project-ref>.supabase.co`, без `/` в конце. |
| `MCP_SUPABASE_PUBLISHABLE_KEY` | **Settings → API Keys → Publishable key → Copy**: начинается с `sb_publishable_`. Не берите Secret key, service_role или старый anon. |
| `MCP_RESOURCE_URL` | `https://<project-ref>.supabase.co/functions/v1/shtab-mcp-ro`, без `/` в конце. |
| `MCP_AUTH_ISSUER` | `https://<project-ref>.supabase.co/auth/v1`, без `/` в конце. |
| `MCP_OWNER_USER_ID` | UUID владельца: Supabase → **Authentication → Users → User ID**. Добавить **до мёржа** исправления MCP. |
| `MCP_ALLOWED_ORIGINS` | Пока `https://claude.ai`; позже можно `https://claude.ai,https://chatgpt.com`. Без путей, завершающих `/` и `*`. |

Пароль БД для этого workflow не нужен. Все шесть значений `MCP_*` workflow сам передаст функции; вручную в Edge Function Secrets ничего добавлять не надо.

## 2. Настройте вход в Supabase

1. Откройте проект → **Authentication → URL Configuration**. В **Site URL** поставьте `https://ccgtnn.github.io/shtab` → **Save**. Здесь нужен `/shtab`, без `/#/` и без `/` в конце.
2. **Authentication → OAuth Server** → включите OAuth Server; **Authorization Path** = `/oauth/consent`; **Dynamic OAuth Apps** оставьте выключенным → **Save**.
3. Итоговый адрес согласия: `https://ccgtnn.github.io/shtab/oauth/consent?authorization_id=…`; страница сама перенесёт параметр в приложение. Добавлять callback Claude в Redirect URLs сайта не требуется: его задают в OAuth Apps ниже.
4. **Settings → JWT Keys**: активный ключ должен быть **ES256**. Если там HS256 или RS256, остановитесь и сообщите разработчику: смена ключей — отдельная операция, эта функция принимает только ES256.

## 3. Создайте приложение Claude

1. Supabase → **Authentication → OAuth Apps → Add a new client**.
2. **Client name** = `Штаб — Claude RO`, **Client type** = **Public**, **Redirect URIs** = `https://claude.ai/api/mcp/auth_callback` → **Create**.
3. Скопируйте **Client ID** (`client_id`). У Public нет Client Secret; если есть выбор метода входа приложения, оставьте **none**.
4. Сайт «Штаб» → **Ещё → Настройки → Доступы ИИ → + Подключение**. Вставьте client_id, агент **Claude**, режим **Только чтение**, заметка по желанию → **Добавить**.

## 4. Опубликуйте функцию вручную

1. После добавления секретов и мёржа PR: GitHub → **Actions → Deploy MCP RO → Run workflow**.
2. В **Use workflow from** выберите **main** → **Run workflow**. Дождитесь зелёного результата.
3. Workflow проверяет функцию, передаёт настройки и публикует только `shtab-mcp-ro`. При неполных значениях остановится до изменения Supabase. После этого будущие изменения каталога функции в main обновляют её автоматически.

## 5. Подключите Claude

1. На компьютере откройте claude.ai → **Customize → Connectors → + Add → Add custom connector** (в прежнем интерфейсе: **Settings → Connectors**).
2. Имя — `Штаб`, адрес сервера — значение `MCP_RESOURCE_URL`. Нажмите **Continue**, проверьте распознанный OAuth и снова **Continue**. Если предложен тип, выберите **Web**.
3. **Authentication** = **Sign in now**; **OAuth client** = **Use your own OAuth client**. Введите **Client ID** из шага 3; **Client Secret** оставьте пустым. В прежнем интерфейсе эти поля находятся в **Advanced settings**.
4. Нажмите **Add**, затем **Connect**. Войдите в «Штаб», проверьте клиента и «Только чтение», нажмите **Разрешить**. Если кнопка недоступна, сверьте client_id в Доступах ИИ.
5. В новом чате Claude нажмите **+ → Connectors**, включите «Штаб» и попросите: «Покажи мой сон за неделю из Штаба». Разрешите вызов инструмента, если Claude спросит.
6. В «Штабе» откройте у подключения **Последние вызовы**: должны быть инструмент, статус, время и мс, без содержимого ответа.
7. **Отозвать → Подтвердить отзыв**. В новом чате попросите снова вызвать get_sleep за другую неделю; нужен новый вызов с отказом, а не пересказ уже прочитанного. Старые ответы из чатов не исчезнут.
8. Для повторного подключения: **+ Подключение**, тот же client_id новой строкой; в Claude заново **Connect**, вход и **Разрешить**. Если нужно, удалите коннектор через **Remove** и создайте его снова.

## ChatGPT — позже

Создадим отдельное Public-приложение и новую строку с агентом ChatGPT; точный Redirect URI скопируем из экрана добавления подключения ChatGPT. У Claude и ChatGPT будут независимые отзывы. До этой проверки совместимость ChatGPT не подтверждена.

## Что ещё проверить перед постоянным использованием

Шаги V3-5 1–4 в production по подтверждению владельца; шаг 5 на ревью Claude.
**V3-5 закрыт после мёржа PR шага 5**, применение SQL — после ревью и бэкапа.
После применения проверить выбранный scheduler и его первый успешный запуск,
два клиента, общий лимит, отзыв старого JWT, refresh/resource и сохранения сайта.
Эти production-проверки не объявляются пройденными по локальным тестам.

Источники: [деплой](https://supabase.com/docs/guides/functions/deploy), [переменные](https://supabase.com/docs/guides/functions/secrets), [права токена](https://supabase.com/docs/guides/platform/personal-access-tokens), [OAuth Apps](https://supabase.com/docs/guides/auth/oauth-server/getting-started), [Claude](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp).

## Аудит: привязка владельца

До мёржа исправления добавьте GitHub Actions Secret `MCP_OWNER_USER_ID`: UUID владельца из Supabase → Authentication → Users → User ID. Значение не публиковать в issue/PR/логах. Workflow валидирует UUID и передаёт его через `supabase secrets`; без него деплой останавливается. Функция принимает только OAuth access JWT с role/aud authenticated, без nonce/at_hash, и возвращает 403 для другого sub до RPC/аудита.

Невалидный JWT и PGRST301/302 дают 401 с WWW-Authenticate; недоступный JWKS — 503. JSON-RPC batch/примитивы отклоняются до проверки реестра/аудита. Для конечного stateless tools/call ответ SSE буферизуется до окончания инструмента, чтобы ошибка JWT от Data API могла изменить HTTP-статус до отправки заголовков. Отказ реестра (403) фиксирует сама ai_get_* с ограничением журнала отказов; Edge не вызывает ai_audit_log.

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
