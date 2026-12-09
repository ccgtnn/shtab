# Каюты Cognitive Ship

Часть игры с одной сборкой, входом и сохранением.
Версия данных 2: доверие, уют, события, просьба и истории героинь.

## Структура
- src/logic.ts — публичный вход чистой логики, версии, миграции, команды и контракты.
- src/ui.ts — публичный вход Vue, лениво загружается игрой через lazyScreen.
- src/trust.ts — общие правила; src/content/trust.ts — диалоги и цены.
- src/content/stories.ts — реестр тем, глав, артов и особых диалогов по id героини.
- Новую историю добавляй записью в реестр, без веток по id в логике и UI.
- src/content/ — фразы; TrustInteraction.vue — диалоги, подарки и главы. Тесты рядом.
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
- Команда игры {type:'cabins',action}: dialogue/gift/request/topic/chapter/comfort.
- Факты: serverDay, nowMs (эпоха UTC, часы UTC+5), ownedHeroes, today/yesterday, balances.
- pushups/squats необязательны; без них соответствующая просьба — главное дело.
- Событие закрывается по day+line, не по героине. Хранить три дня; пропуски без штрафа.
- Просьбы по 2 дня, сон только второй; requestAnchor после выполнения — завтра.
- Все выборы — hash, без Math.random/часов/автозаписей. Trust 0..100; comfort 1..5.
- apply возвращает data/spend/grant либо null. Игра применяет всё атомарно.
- Все суммы целые, конечные и неотрицательные. Отказ сохраняет входное состояние.
- Ресурсы принадлежат игре. При replay дела берутся из свежего feed.

## Проверка
- Из корня npm run check:cabins — линтер, строгие типы и тесты только кают.
- Для изменений только этой папки локально достаточно check:cabins, полный check делает CI.
- Без новых зависимостей, личных данных и секретов. Браузер не открывать.
