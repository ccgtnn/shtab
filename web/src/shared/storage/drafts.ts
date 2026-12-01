export function draftsFor(userId: string) {
  const prefix = `shtab:draft:${userId}:`
  return {
    save(key: string, value: unknown) {
      try { localStorage.setItem(prefix + key, JSON.stringify(value)) } catch { /* Storage may be full or disabled. */ }
    },
    read<T>(key: string, validate: (value: unknown) => value is T): T | null {
      try { const value: unknown = JSON.parse(localStorage.getItem(prefix + key) ?? 'null'); return validate(value) ? value : null }
      catch { return null }
    },
    remove(key: string) {
      try { localStorage.removeItem(prefix + key) } catch { /* Storage may be disabled. */ }
    },
    clear() {
      try {
        const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))
        for (const key of keys) if (key?.startsWith(prefix)) localStorage.removeItem(key)
      } catch { /* Clearing unavailable storage is best effort. */ }
    },
  }
}
