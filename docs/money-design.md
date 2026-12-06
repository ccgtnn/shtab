# V4a — Деньги, минимум

## Модель
- Все суммы — bigint в копейках RUB. JSON возвращает суммы десятичными строками (точность вне JS safe integer); payload принимает целые числа или строки.
- Все пять таблиц: UUID id, user_id, created_at/updated_at, deleted_at, RLS владельца. Доступ сайта только SELECT/RPC; OAuth/MCP закрыты.
- accounts: name, kind card/cash/savings/investment, sort_order, archived_at, signed opening_balance.
- categories: name, direction expense/income, sort_order, archived_at. При первом snapshot/write создаются 6 расходных и 3 доходных категории по ТЗ, под блокировкой владельца.
- debts: name, initial_amount > 0, closed_at автоматически при полном погашении, открывается при отмене выплаты.
- transactions: logical date, kind, amount > 0, account_id, nullable to_account_id/category_id/debt_id/direction/note.
- valuations: investment account_id, date, value >= 0; один активный снимок за день.
- Частичные UNIQUE: имена счетов/долгов, имя+направление категории, счёт+дата оценки. Повторные одинаковые траты допустимы.
- Составные FK исключают связи с чужими объектами, направление категории и вид инвестсчёта проверяются в БД; CHECK исключает лишние поля.
- Архив скрывает из выбора, не списывает деньги и не меняет историю. Вид счёта и направление категории неизменяемы; архив обратим.

## Команды money_write
Общий envelope как today_write: p_date — выбранный логический день (не будущий), p_kind, p_payload, p_idempotency_key, p_event_at. Дата для каталога тоже обязательна; возврат money_snapshot месяца p_date.
- account_create: id,name,kind,sort_order?,opening_balance?; account_update: id,name,sort_order?,opening_balance?; account_archive: id,archived:boolean.
- category_create: id,name,direction,sort_order?; category_update: id,name,sort_order?; category_archive: id,archived:boolean.
- tx_create / tx_update: id,kind,amount,account_id, допустимые ссылки, direction?,note?. Полная замена записи; p_date — новая дата.
- expense/income: обязательна категория своего направления; transfer: обязательный отличный to_account_id; debt_payment: debt_id; adjustment: direction in/out. Иные ссылки/направление запрещены.
- tx_delete: id; мягкое удаление.
- debt_create / debt_update: id,name,initial_amount. Переплата запрещена, уменьшение начального долга ниже выплаченного тоже.
- valuation_set: account_id,value, upsert активного снимка на p_date.
- reconcile: account_id,actual_balance,note?. Для investment — только upsert снимка стоимости на p_date (включая первый снимок и нулевую разницу), без adjustment. Для остальных счетов сравнивает баланс на p_date, создаёт adjustment на абсолютную разницу с in/out; при нуле — только receipt.
- Общая очередь будет подключена в PR 2; в SQL receipts с domain-separated hash, совпавший повтор возвращает свежий snapshot, несовпавший — ошибка. Все записи и создание дефолтов сериализованы по владельцу.

## Чтение money_snapshot(p_month)
- p_month нормализуется к первому числу месяца; null — текущий логический месяц из shtab_clock.
- Текущий баланс счёта = opening_balance + income + входящие переводы + adjustment in − expense − исходящие переводы − debt_payment − adjustment out. Только живые операции до today включительно.
- Для инвестиций последний живой снимок до today включительно заменяет расчётный баланс (без прибавления последующих операций); ledger_balance доступен отдельно. Всего есть = сумма всех не удалённых счетов, включая архив.
- Расходы/доходы месяца — только expense/income, расходы по категориям; transfer/debt_payment/adjustment исключены. Дата логическая, без пересчёта UTC на фронте.
- Долги: initial_amount, paid, remaining, закрытие, до 20 последних выплат каждого долга; общий debt_remaining. Не вычитаются повторно из total_balance.
- Последние 30 живых операций месяца; до 6 ID недавних активных расходных категорий (по дате и времени создания).
- Суммы и сводки исключительно SQL. PR 2 — отображение и интеграция очереди.

## Не входит в V4a
Бюджеты, другие валюты, купоны, калькулятор, импорт из Нотиона, MCP-инструменты. PR 1 без UI.
