<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { Card } from '@/shared'
import type { Task } from '@/api'
const props = defineProps<{ tasks: Task[] }>()
const emit = defineEmits<{
  change: [id: string, command: string, done?: boolean]
  edit: [task: Task]
  reorder: [ids: string[]]
  create: []
  inbox: []
}>()
const ordered = ref<Task[]>([]),
  menu = ref<string | null>(null),
  dragging = ref<string | null>(null)
watch(
  () => props.tasks,
  (tasks) => {
    if (!dragging.value) ordered.value = [...tasks]
  },
  { immediate: true },
)
const main = computed(() => props.tasks.find((t) => t.main))
let cleanup: (() => void) | undefined
function drag(task: Task, event: PointerEvent) {
  if (event.button !== 0 || task.main) return
  event.preventDefault()
  cleanup?.()
  dragging.value = task.id
  const move = (e: PointerEvent) => {
    const target = globalThis.document
      .elementsFromPoint(e.clientX, e.clientY)
      .map((el) => el.closest<HTMLElement>('[data-task-id]'))
      .find((el) => el && el.dataset.taskId !== task.id)
    const from = ordered.value.findIndex((t) => t.id === task.id),
      to = ordered.value.findIndex((t) => t.id === target?.dataset.taskId)
    if (from >= 0 && to >= 0 && !ordered.value[to]?.main) {
      const item = ordered.value.splice(from, 1)[0]
      if (item) ordered.value.splice(to, 0, item)
    }
    if (e.clientY < 90) globalThis.scrollBy(0, -10)
    if (e.clientY > globalThis.innerHeight - 100) globalThis.scrollBy(0, 10)
  }
  const finish = () => {
    dragging.value = null
    cleanup?.()
    emit(
      'reorder',
      ordered.value.filter((t) => !t.main).map((t) => t.id),
    )
  }
  cleanup = () => {
    globalThis.removeEventListener('pointermove', move)
    globalThis.removeEventListener('pointerup', finish)
    globalThis.removeEventListener('pointercancel', finish)
  }
  globalThis.addEventListener('pointermove', move)
  globalThis.addEventListener('pointerup', finish, { once: true })
  globalThis.addEventListener('pointercancel', finish, { once: true })
}
function keyboardMove(task: Task, step: number) {
  const list = ordered.value.filter((t) => !t.main),
    from = list.findIndex((t) => t.id === task.id),
    to = from + step
  if (to < 0 || to >= list.length) return
  const item = list.splice(from, 1)[0]
  if (item) list.splice(to, 0, item)
  ordered.value = [...(main.value ? [main.value] : []), ...list]
  emit(
    'reorder',
    list.map((t) => t.id),
  )
}
onBeforeUnmount(() => cleanup?.())
</script>
<template>
  <Card class="tasks-panel"
    ><div class="panel-heading"><h2>Дела на сегодня</h2></div>
    <p v-if="!tasks.length" class="muted empty-inline">Пока дел нет. Начнём с одного?</p>
    <div class="task-list">
      <div
        v-for="task in ordered"
        :key="task.id"
        :data-task-id="task.id"
        class="task-row"
        :class="{ main: task.main, done: !!task.doneAt, dragging: dragging === task.id }"
      >
        <button
          v-if="!task.main"
          type="button"
          class="drag-handle"
          :aria-label="`Переместить ${task.title}. Стрелки вверх и вниз меняют порядок`"
          @pointerdown="drag(task, $event)"
          @keydown.up.prevent="keyboardMove(task, -1)"
          @keydown.down.prevent="keyboardMove(task, 1)"
        >
          ≡</button
        ><span v-else class="main-star" aria-label="Дело дня">★</span>
        <input
          type="checkbox"
          :checked="!!task.doneAt"
          :aria-label="`Выполнено: ${task.title}`"
          @change="
            emit('change', task.id, 'task_done', ($event.target as HTMLInputElement).checked)
          "
        /><span class="task-title"
          >{{ task.title
          }}<small v-if="task.planMin != null || task.factMin != null" class="muted"
            >{{ task.factMin ?? 0
            }}<template v-if="task.planMin != null"> / {{ task.planMin }}</template> мин</small
          ></span
        >
        <button
          v-if="!task.doneAt"
          type="button"
          class="timer-button"
          :class="{ running: task.timerStartedAt }"
          :aria-label="task.timerStartedAt ? 'Остановить таймер' : 'Запустить таймер'"
          @click="emit('change', task.id, task.timerStartedAt ? 'task_stop' : 'task_start')"
        >
          {{ task.timerStartedAt ? 'Ⅱ' : '▶' }}
        </button>
        <div class="task-menu">
          <button
            type="button"
            class="menu-button"
            :aria-label="`Меню: ${task.title}`"
            :aria-expanded="menu === task.id"
            @click="menu = menu === task.id ? null : task.id"
          >
            ⋯
          </button>
          <div v-if="menu === task.id" class="task-popover">
            <button
              type="button"
              @click="
                emit('edit', task)
                menu = null
              "
            >
              Править</button
            ><button
              type="button"
              @click="
                emit('change', task.id, 'task_inbox')
                menu = null
              "
            >
              В кучу</button
            ><button
              v-if="!task.main"
              type="button"
              @click="
                emit('change', task.id, 'task_main')
                menu = null
              "
            >
              Сделать делом дня</button
            ><button
              type="button"
              class="error"
              @click="
                emit('change', task.id, 'task_delete')
                menu = null
              "
            >
              Удалить
            </button>
          </div>
        </div>
      </div>
    </div>
    <div class="panel-links">
      <button class="text-button" type="button" @click="emit('inbox')">+ из кучи</button
      ><button class="text-button" type="button" @click="emit('create')">+ новое</button>
    </div></Card
  >
</template>
