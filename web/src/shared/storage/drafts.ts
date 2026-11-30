export function draftsFor(userId: string) {
  const prefix = `shtab:draft:${userId}:`
  return {
    save(key: string, value: unknown) { localStorage.setItem(prefix + key, JSON.stringify(value)) },
    read<T>(key: string, validate: (value: unknown) => value is T): T | null {
      try { const value: unknown = JSON.parse(localStorage.getItem(prefix + key) ?? 'null'); return validate(value) ? value : null }
      catch { return null }
    },
    remove(key: string) { localStorage.removeItem(prefix + key) },
    clear() {
      const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))
      for (const key of keys) if (key?.startsWith(prefix)) localStorage.removeItem(key)
    },
  }
}
