<script setup lang="ts">
import { computed, watch, provide, unref } from 'vue'
import { useRoute, useRouter, RouterView } from 'vue-router'
import { BottomNav, SideNav, Button, type NavItem } from '@/shared'
import { usePwaUpdates, pwaUpdateKey } from './pwa-updates'
import { useRegisterSW } from 'virtual:pwa-register/vue'
import { useSessionStore } from './stores/session'
const route = useRoute()
const router = useRouter()
const session = useSessionStore()
let swRegistration: globalThis.ServiceWorkerRegistration | undefined
const updates = usePwaUpdates(() => swRegistration)
const { needRefresh, updateServiceWorker } = useRegisterSW({ onRegisteredSW(_url, registration) {
  swRegistration = registration
  void updates.checkForUpdate()
} })
function checkForUpdate(manual = false) {
  const promise = updates.checkForUpdate(manual)
  void promise.then(() => { if (swRegistration?.waiting) needRefresh.value = true })
  return promise
}
provide(pwaUpdateKey, { ...updates, checkForUpdate, hasUpdate: computed(() => unref(needRefresh)) })
const showShell = computed(() => !!session.session && !route.meta.public)
const items: NavItem[] = [
  { to: '/today', label: 'Сегодня', icon: 'calendar' }, { to: '/overview', label: 'Обзор', icon: 'overview' },
  { to: '/trackers', label: 'Трекеры', icon: 'trackers' },
  { to: '/money', label: 'Деньги', icon: 'money' },
  { to: '/gym', label: 'Тренировки', icon: 'training' }, { to: '/more', label: 'Ещё', icon: 'more' },
]
watch(() => session.session, (next) => { if (!next && session.verified && !route.meta.public) void router.replace({ name: 'login', query: { returnTo: route.fullPath } }) })
watch(() => route.meta.title, (title) => { document.title = title ? `${String(title)} · Штаб` : 'Штаб' }, { immediate: true })
</script>
<template>
  <SideNav v-if="showShell" :items="items" />
  <main :class="{ shell: showShell }"><div class="content"><section v-if="!session.verified" role="status">
    <p>{{ session.error|| (session.slow?'Связь медленная':'Загрузка…') }}</p>
    <Button v-if="session.slow||session.error" @click="session.initialize(true)">Повторить</Button>
  </section><RouterView v-else /></div></main>
  <BottomNav v-if="showShell" :items="items" />
  <div v-if="needRefresh" role="status" class="update"><span>Доступно обновление</span><Button @click="updateServiceWorker(true)">Обновить</Button><Button tone="blue" @click="needRefresh = false">Позже</Button></div>
</template>
<style scoped>main { min-height: 100dvh; padding: var(--space-4); }.content { max-width: var(--content-width); margin-inline: auto; }.shell { padding-bottom: calc(7rem + env(safe-area-inset-bottom)); }.update { position: fixed; z-index: 30; inset: var(--space-4) var(--space-4) auto; display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-3); background: var(--card); padding: var(--space-4); border: 1px solid var(--border); border-radius: var(--radius); }@media(min-width:900px) { .shell { margin-left: 220px; padding: var(--space-8); } }</style>
