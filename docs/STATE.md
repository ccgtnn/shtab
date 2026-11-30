# Состояние

## V0 — фундамент
- PR 1 смёржен и развёрнут: вход, hash-навигация, UI-кит /dev/kit, тема, PWA, офлайн-основа.
- main защищён обязательным CI/PR; secret scanning и push protection включены.
- PR 2: семь таблиц ядра, RLS, soft delete, импортные ID, logical_date и updated_at.
- settings использует user_id как PK; общий id UUID сохранён с UNIQUE.
- tracker_entries проверяет владельца трекера составным FK.
- Проверены 95 pgTAP-сценариев, 18 тестов фронта и 6 правил архитектуры.
- Типы database.types.ts получены из локальной Supabase на CI; ручных изменений нет.
- CI сравнивает supabase/ с последним успешным main, включая пропущенные очередью push.
- Перед db push обязательно успешное завершение backup.yml в приватном shtab-backups.
- Подключения из Actions только через Session pooler с TLS; ошибки блокируют миграции/деплой.
- PR 3 в shtab-backups: ночные шифрованные Releases, retention и ежемесячный restore drill.
- Интеграционные тесты бэкапов используют только вымышленные данные.
- Restore drill проверяет прикладные схемы/Auth/Storage и ядро; провайдерская инфраструктура Supabase не воспроизводится обычным PostgreSQL-контейнером.

## Следующее
- PR 2 готов к ревью Claude. Не мёржить и не применять миграцию без ревью владельца/Claude.
- Добавить BACKUP_PASSPHRASE в Actions secrets shtab-backups; реального архива пока нет.
- BACKUP_REPO_TOKEN в shtab ожидает отдельного разрешения владельца; без него миграция заблокирована.
- После добавления пароля выполнить первый штатный backup и restore workflow.
- Создать пользователя через Supabase Authentication → Users → Add user → Create new user.
- Выключить Allow new users to sign up в hosted Auth; токен не имеет project_admin_write.
- config.toml запрещает регистрацию локально; db push не меняет hosted Auth config.
- Визуальную проверку выполняет владелец после деплоя.

## Ограничения
- Разделы — заглушки; форм и отправки записей пока нет.
- Pinia только для сессии/настроек; бизнес-формулы только в SQL.
- Дополнительная выгрузка рабочей БД для preflight не выполнялась и убрана из кода.
- Точный расход лимита модели недоступен.
