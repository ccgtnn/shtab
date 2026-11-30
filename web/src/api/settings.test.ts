import { expect, it, vi } from 'vitest'
import { ensureSettings } from './settings'
import { getClient } from './client'
vi.mock('./client', () => ({ getClient: vi.fn() }))
it('creates first-login settings without overwriting an existing user row', async () => {
  const upsert = vi.fn().mockResolvedValue({ error: null }),
    from = vi.fn().mockReturnValue({ upsert })
  vi.mocked(getClient).mockReturnValue({ from } as unknown as ReturnType<typeof getClient>)
  await ensureSettings('fictional-user')
  expect(from).toHaveBeenCalledWith('settings')
  expect(upsert).toHaveBeenCalledWith(
    { user_id: 'fictional-user' },
    { onConflict: 'user_id', ignoreDuplicates: true },
  )
})
it('does not hide failed settings initialization', async () => {
  vi.mocked(getClient).mockReturnValue({
    from: () => ({ upsert: async () => ({ error: { code: 'offline' } }) }),
  } as unknown as ReturnType<typeof getClient>)
  await expect(ensureSettings('fictional-user')).rejects.toThrow('настройки')
})
