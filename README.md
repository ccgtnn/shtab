# Штаб

Личный трекер жизни. V0: архитектура, вход, UI-кит и инфраструктура; разделы пока пустые.

## Разработка

Node 22. Команды выполняются из корня:

```sh
npm ci
cp .env.example web/.env.local
npm run dev
npm run check
```

Заполните web/.env.local публичными URL и publishable key своего проекта. Service key во фронте запрещён.

Стек: Vue 3, TypeScript strict, Vite, Vue Router hash, Pinia, Tailwind, Supabase, Vitest.
Инструкции разработчику: AGENTS.md. Текущее состояние: docs/STATE.md.

## Вход и проверка

Создать учётную запись: Supabase Dashboard → Authentication → Users → Add user → Create new user.
Введите свою почту и пароль, подтвердите email через Auto Confirm User. Данные пользователя не добавлять в репозиторий.
Публичной регистрации в приложении нет; hosted Auth должен иметь disable_signup=true.

После входа UI-кит доступен через Ещё → Посмотреть UI-кит или #/dev/kit.
Pages: https://ccgtnn.github.io/shtab/ . Визуальную проверку выполняет владелец; агент браузер не открывает.

## Подключение к базе из Actions

`SUPABASE_DB_URL` хранится только в GitHub Actions Secrets. Используйте строку Supavisor **Session pooler**, порт **5432**, и добавьте к строке из Supabase `?sslmode=require`. Если параметры уже есть, добавьте `&sslmode=require` вместо второго `?`. Проверка `scripts/validate-pooler.mjs` требует TLS и отклоняет прямой хост БД и Transaction pooler.

Миграции применяются только после успешного зашифрованного бэкапа в приватном shtab-backups. `BACKUP_REPO_TOKEN` должен иметь доступ только к shtab-backups, Actions read/write; `BACKUP_PASSPHRASE` хранится только в shtab-backups.

## V1

Настройки пользователя (`settings`) создавать идемпотентным upsert при первом входе. Учётная запись может существовать до применения миграции; одного триггера создания пользователя недостаточно.
