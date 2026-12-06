# engines

Чистые игровые движки. Импортируют только core через index.ts.
brain/contracts.ts — общий контракт generate(seed, difficulty), result(round, timestamped events).
brain/staircase.ts — полосы q и адаптивная лестница без часов.
brain/stroop.ts — 24 стимула, детерминированные чернила, лимит, медиана верных RT и anti-AFK.
Движки не запускают таймеры; app передаёт монотонные timestamp из performance.now().
Входные события не мутируются. Прерванный раунд не записывается.
