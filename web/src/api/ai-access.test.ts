import { beforeEach, expect, it, vi } from 'vitest'
import { getClient } from './client'
import { aiAccessRepository } from './ai-access'
import type { AiConnection } from './ai-access.models'
vi.mock('./client', () => ({ getClient: vi.fn() }))
const row = { id: 'fictional-row', client_id: 'fictional-client', agent: 'claude', mode: 'ro', note: null, created_at: '2025-01-08T12:00:00Z', revoked_at: null }
const connection: AiConnection = { id: row.id, clientId: row.client_id, agent: 'claude', mode: 'ro', note: null, createdAt: row.created_at, revokedAt: null }
const authorization = { authorization_id: 'fictional-request', client: { id: row.client_id, name: 'Fictional AI' }, redirect_uri: 'https://example.invalid/callback', scope: 'openid profile' }
const rpc = vi.fn(), order = vi.fn(), select = vi.fn(), from = vi.fn()
const oauth = { getAuthorizationDetails: vi.fn(), approveAuthorization: vi.fn(), denyAuthorization: vi.fn(), revokeGrant: vi.fn() }
function configure(methods: Partial<typeof oauth> = oauth) {
  vi.mocked(getClient).mockReturnValue({ from, rpc, auth: { oauth: methods } } as unknown as ReturnType<typeof getClient>)
}
beforeEach(() => {
  vi.resetAllMocks()
  from.mockReturnValue({ select }); select.mockReturnValue({ order })
  order.mockResolvedValue({ data: [row], error: null }); rpc.mockResolvedValue({ data: null, error: null })
  oauth.getAuthorizationDetails.mockResolvedValue({ data: authorization, error: null })
  oauth.approveAuthorization.mockResolvedValue({ data: { redirect_url: 'https://example.invalid/callback?code=fictional' }, error: null })
  oauth.denyAuthorization.mockResolvedValue({ data: { redirect_url: 'https://example.invalid/callback?error=access_denied' }, error: null })
  oauth.revokeGrant.mockResolvedValue({ data: {}, error: null }); configure()
})
it('maps only connection fields without exposing the database client', async () => {
  expect(await aiAccessRepository.list()).toEqual([connection])
  expect(from).toHaveBeenCalledWith('ai_connections')
  expect(order).toHaveBeenCalledWith('created_at', { ascending: false })
})
it('creates exclusively RO grants through RPC', async () => {
  await aiAccessRepository.create({ clientId: ' fictional-client ', agent: 'claude', note: ' Fictional note ' })
  expect(rpc).toHaveBeenCalledWith('ai_connection_create', { p_client_id: row.client_id, p_agent: 'claude', p_mode: 'ro', p_note: 'Fictional note' })
})
it('maps OAuth client, callback and requested scopes', async () => {
  expect(await aiAccessRepository.details('fictional-request')).toEqual({ authorizationId: 'fictional-request', clientId: row.client_id, clientName: 'Fictional AI', redirectUri: authorization.redirect_uri, scopes: ['openid', 'profile'] })
})
it('rechecks registry and approves with automatic browser redirection disabled', async () => {
  expect(await aiAccessRepository.approve('fictional-request')).toContain('?code=')
  expect(oauth.getAuthorizationDetails).toHaveBeenCalledWith('fictional-request')
  expect(order).toHaveBeenCalled()
  expect(oauth.approveAuthorization).toHaveBeenCalledWith('fictional-request', { skipBrowserRedirect: true })
})
it.each([[], [{ ...row, revoked_at: '2025-01-09T12:00:00Z' }], [{ ...row, client_id: 'fictional-other' }], [{ ...row, mode: 'rw' }]])('denies approval without a current matching active connection', async (...rows) => {
  order.mockResolvedValue({ data: rows, error: null })
  await expect(aiAccessRepository.approve('fictional-request')).rejects.toThrow('Сначала добавьте')
  expect(oauth.approveAuthorization).not.toHaveBeenCalled()
})
it('registry failure cannot become permission to approve', async () => {
  order.mockResolvedValue({ error: { code: 'offline' }, data: null })
  await expect(aiAccessRepository.approve('fictional-request')).rejects.toThrow('загрузить')
  expect(oauth.approveAuthorization).not.toHaveBeenCalled()
})
it('rejects redirect-only or mismatched details instead of bypassing the registry', async () => {
  oauth.getAuthorizationDetails.mockResolvedValue({ data: { redirect_url: 'https://example.invalid/callback' }, error: null })
  await expect(aiAccessRepository.details('fictional-request')).rejects.toThrow('уже обработан')
  oauth.getAuthorizationDetails.mockResolvedValue({ data: { ...authorization, authorization_id: 'fictional-other-request' }, error: null })
  await expect(aiAccessRepository.details('fictional-request')).rejects.toThrow('просрочен')
  expect(oauth.approveAuthorization).not.toHaveBeenCalled()
})
it('denies using the returned redirect even when the registry is unavailable', async () => {
  order.mockRejectedValue(new Error('offline'))
  expect(await aiAccessRepository.deny('fictional-request')).toContain('access_denied')
  expect(oauth.denyAuthorization).toHaveBeenCalledWith('fictional-request', { skipBrowserRedirect: true })
  expect(order).not.toHaveBeenCalled()
})
it('revokes the registry before calling the actual OAuth revokeGrant method', async () => {
  expect((await aiAccessRepository.revoke(connection)).grantRevoked).toBe(true)
  expect(rpc).toHaveBeenCalledWith('ai_connection_revoke', { p_id: row.id })
  expect(oauth.revokeGrant).toHaveBeenCalledWith({ clientId: row.client_id })
  expect(rpc.mock.invocationCallOrder[0]).toBeLessThan(oauth.revokeGrant.mock.invocationCallOrder[0] ?? 0)
})
it('never revokes OAuth if the registry RPC fails', async () => {
  rpc.mockResolvedValue({ error: { code: '42501' } })
  await expect(aiAccessRepository.revoke(connection)).rejects.toThrow('отозвать доступ')
  expect(oauth.revokeGrant).not.toHaveBeenCalled()
})
it('reports a partial revoke without reopening database access', async () => {
  oauth.revokeGrant.mockResolvedValue({ error: { code: 'offline' } })
  expect(await aiAccessRepository.revoke(connection)).toMatchObject({ grantRevoked: false, message: expect.stringContaining('Доступ в Штабе отозван') })
  expect(rpc).toHaveBeenCalledOnce()
})
it('supports registry-only revoke when OAuth method is absent', async () => {
  configure({})
  expect(await aiAccessRepository.revoke(connection)).toMatchObject({ grantRevoked: false, message: expect.stringContaining('недоступен') })
  expect(rpc).toHaveBeenCalledWith('ai_connection_revoke', { p_id: row.id })
})
it('turns an expired/unavailable OAuth response into a readable error', async () => {
  oauth.getAuthorizationDetails.mockResolvedValue({ error: { message: 'server detail' }, data: null })
  await expect(aiAccessRepository.details('fictional-request')).rejects.toThrow('просрочен')
})

it.each(['https://other.invalid/callback', 'https://example.invalid/other'])('rejects a mismatched OAuth callback %s', async (redirect_url) => {
  oauth.approveAuthorization.mockResolvedValue({ data: { redirect_url }, error: null })
  oauth.denyAuthorization.mockResolvedValue({ data: { redirect_url }, error: null })
  await expect(aiAccessRepository.approve('fictional-request')).rejects.toThrow('адрес возврата')
  await expect(aiAccessRepository.deny('fictional-request')).rejects.toThrow('адрес возврата')
})
it('rejects approval within a frame before calling OAuth', async () => {
  vi.spyOn(window, 'self', 'get').mockReturnValue({} as Window & typeof globalThis)
  try {
    await expect(aiAccessRepository.approve('fictional-request')).rejects.toThrow('отдельном окне')
    expect(oauth.approveAuthorization).not.toHaveBeenCalled()
  } finally { vi.restoreAllMocks() }
})
