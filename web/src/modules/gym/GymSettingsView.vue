<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { authRepository, gymRepository, type GymSnapshot, type WriteOperation } from '@/api'
import { BlockBoundary, Button, Card } from '@/shared'
import { message } from './useGym'
const snapshot = ref<GymSnapshot | null>(null), names = ref<Record<string, string>>({}), newName = ref(''), kind = ref<'weighted' | 'bodyweight'>('weighted'), error = ref(''), busy = ref(false), userId = ref('')
let disposed = false
async function load() {
  busy.value = true; error.value = ''
  try {
    const session = await authRepository.session()
    if (!session || disposed) return
    userId.value = session.userId
    const data = await gymRepository.load()
    if (disposed) return
    snapshot.value = data; names.value = Object.fromEntries(data.catalog.map(e => [e.id, e.name]))
  } catch (cause) { if (!disposed) error.value = message(cause) }
  finally { busy.value = false }
}
// Catalog changes are online only. Retain an operation after an uncertain response,
// so Retry uses exactly the same UUID, payload and timestamp.
const operation = ref<WriteOperation | null>(null)
async function send(op?: WriteOperation) {
  if (busy.value || (!op && !operation.value)) return
  operation.value = op ?? operation.value
  busy.value = true; error.value = ''
  try {
    const data = await gymRepository.execute(operation.value!)
    if (disposed) return
    snapshot.value = data; names.value = Object.fromEntries(data.catalog.map(e => [e.id, e.name])); newName.value = ''; operation.value = null
  } catch (cause) { if (!disposed) error.value = message(cause) }
  finally { busy.value = false }
}
function add() { change('add_exercise', { id: crypto.randomUUID(), name: newName.value.trim(), kind: kind.value }) }
function change(action: string, body: WriteOperation['body']) {
  if (!userId.value || busy.value || operation.value) return
  void send({ id: crypto.randomUUID(), userId: userId.value, date: '', eventAt: new Date().toISOString(), module: 'gym-v1', kind: action, body })
}
onMounted(load)
onBeforeUnmount(() => { disposed = true })
</script>
<template>
  <div class="stack"><RouterLink to="/more">‹ Настройки</RouterLink><h1>Упражнения</h1><p class="muted">Изменения справочника требуют связи. Скрытые упражнения остаются в истории.</p>
    <p v-if="error" role="alert" class="error">{{ error }} <Button :disabled="busy" @click="operation ? send() : load()">Повторить</Button></p>
    <div v-if="operation && !busy" class="row"><p>Запрос ещё не подтверждён.</p><Button @click="operation = null">Вернуться к редактированию</Button></div>
    <BlockBoundary label="Справочник упражнений"><div class="stack">
      <Card v-for="exercise in snapshot?.catalog" :key="exercise.id"><form class="stack" @submit.prevent="change('rename_exercise', { id: exercise.id, name: names[exercise.id]?.trim() ?? '' })"><label class="field">Название<input v-model="names[exercise.id]" class="input" :aria-label="`Название: ${exercise.name}`" maxlength="80" required :disabled="busy || !!operation" /></label><span class="muted">{{ exercise.kind === 'weighted' ? 'С весом' : 'Без веса' }}{{ exercise.archived_at ? ' · скрыто' : '' }}</span><div class="row"><Button type="submit" :disabled="busy || !!operation || names[exercise.id]?.trim() === exercise.name">Сохранить название</Button><Button type="button" :disabled="busy || !!operation" @click="change('set_exercise_archived', { id: exercise.id, archived: !exercise.archived_at })">{{ exercise.archived_at ? 'Вернуть в список' : 'Скрыть' }}</Button></div></form></Card>
      <Card title="Новое упражнение"><form class="stack" @submit.prevent="add()"><label class="field">Название<input v-model="newName" class="input" aria-label="Новое упражнение" required maxlength="80" :disabled="busy || !!operation" /></label><label class="field">Тип<select v-model="kind" class="input" :disabled="busy || !!operation"><option value="weighted">С весом</option><option value="bodyweight">Без веса</option></select></label><Button type="submit" :disabled="busy || !!operation || !newName.trim()">Добавить упражнение</Button></form></Card>
    </div></BlockBoundary>
  </div>
</template>
