# Каюты Cognitive Ship

Часть игры с одной сборкой, входом и сохранением.
Вид и поведение сохраняются. Новые механики требуют отдельной задачи.

## Структура
- src/logic.ts — публичный вход чистой логики, версии, миграции, команды и контракты.
- src/ui.ts — публичный вход Vue, лениво загружается игрой через lazyScreen.
- src/content/ — фразы и тексты. Тесты рядом с кодом.
- CabinsView.vue — палубы, CabinRoom.vue — комната, ScreenHeader.vue — заголовок.

## Контракт
- Обратные импорты из idle-game/ и web/ запрещены.
- Игра передаёт cabins {version,data}, список героинь id/name/faction/rarity/owned, artUrl,
  phase/nightDay, busy, dispatch(action), событие back.
- logic.ts не использует Vue, DOM, часы и сеть.
- cabinsModule задаёт version, initialData, validate, migrations, validateAction, apply.
- SaveState хранит cabins {version,data}. Новые поля меняют только версию модуля.
- Миграция версии N проверяет N и результат N+1. Исходные данные не мутировать.
- Будущая версия блокирует запись. In-flight конверты сохраняются точно до подтверждения.
- Команда игры {type:'cabins',action}. Реальных action пока нет.
- Факты передаются игрой: serverDay, nowMs, ownedHeroes, today/yesterday, balances.
- apply возвращает data/spend/grant либо null. Игра применяет всё атомарно.
- Все суммы целые, конечные и неотрицательные. Отказ сохраняет входное состояние.
- Ресурсы принадлежат игре. При replay дела берутся из свежего feed.

## Проверка
- Из корня npm run check:cabins — линтер, строгие типы и тесты только кают.
- Для изменений только этой папки локально достаточно check:cabins, полный check делает CI.
- Без новых зависимостей, личных данных и секретов. Браузер не открывать.
