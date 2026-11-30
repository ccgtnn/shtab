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
