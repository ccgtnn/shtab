<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { z } from 'zod'
import { Card, Button } from '@/shared'
import { loginReturnTo } from '../auth-navigation'
import { useSessionStore } from '../stores/session'
const store = useSessionStore()
const router = useRouter(), route = useRoute()
const email = ref(''), password = ref(''), error = ref(''), busy = ref(false)
const form = z.object({ email: z.email(), password: z.string().min(1) })
async function submit() {
  const result = form.safeParse({ email: email.value.trim(), password: password.value })
  if (!result.success) { error.value = 'Введите почту и пароль.'; return }
  busy.value = true; error.value = ''
  try { await store.signIn(result.data.email, result.data.password); password.value = ''; await router.replace(loginReturnTo(route.query.returnTo)) }
  catch (cause) { error.value = cause instanceof Error ? cause.message : 'Не удалось войти.' }
  finally { busy.value = false }
}
</script>
<template><div class="login"><p class="brand">Штаб <span class="muted">/ личное пространство</span></p><Card title="Вход"><p class="muted">Всё важное — в одном месте.</p><form class="stack" @submit.prevent="submit"><label class="field">Почта<input v-model="email" class="input" type="email" autocomplete="username" required :disabled="busy"></label><label class="field">Пароль<input v-model="password" class="input" type="password" autocomplete="current-password" required :disabled="busy"></label><p v-if="error || store.error" class="error" role="alert">{{ error || store.error }}</p><Button type="submit" :disabled="busy">{{ busy ? 'Входим…' : 'Войти' }}</Button></form></Card></div></template>
<style scoped>.login { width: 100%; max-width: 25rem; margin: 12dvh auto; }.brand { font-weight: var(--weight-medium); margin-bottom: var(--space-6); }.brand span { font-weight: normal; font-size: var(--text-sm); }</style>
