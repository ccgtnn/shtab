import { getClient } from './client'
import { loadAiAudit } from './ai-audit'
import type { AiConnection, AiAgent, NewAiConnection, ConsentDetails, RevokeResult } from './ai-access.models'

const consentError = 'Не удалось получить запрос. Возможно, он просрочен или OAuth Server недоступен. Начните подключение заново.'
async function listConnections(): Promise<AiConnection[]> {
  const { data, error } = await getClient().from('ai_connections')
    .select('id,client_id,agent,mode,note,created_at,revoked_at').order('created_at', { ascending: false })
  if (error) throw new Error('Не удалось загрузить доступы ИИ. Проверьте подключение и попробуйте ещё раз.')
  return (data ?? []).map((row) => {
    if (!['claude', 'chatgpt', 'other'].includes(row.agent) || !['ro', 'rw'].includes(row.mode)) {
      throw new Error('Не удалось прочитать список доступов ИИ.')
    }
    return { id: row.id, clientId: row.client_id, agent: row.agent as AiAgent,
      mode: row.mode as 'ro' | 'rw', note: row.note, createdAt: row.created_at, revokedAt: row.revoked_at }
  })
}
async function details(authorizationId: string): Promise<ConsentDetails> {
  const oauth = getClient().auth.oauth
  if (typeof oauth?.getAuthorizationDetails !== 'function') throw new Error(consentError)
  const { data, error } = await oauth.getAuthorizationDetails(authorizationId)
  if (error || !data) throw new Error(consentError)
  // An auto-consent redirect has no client identity: never bypass our registry gate.
  if (!('authorization_id' in data)) {
    throw new Error('Запрос уже обработан. Начните подключение заново; при необходимости отзовите прежний доступ в Настройках.')
  }
  if (data.authorization_id !== authorizationId || !data.client?.id) throw new Error(consentError)
  return { authorizationId: data.authorization_id, clientId: data.client.id,
    clientName: data.client.name || 'Клиент без названия', redirectUri: data.redirect_uri,
    scopes: data.scope.split(/\s+/).filter(Boolean) }
}
function checkedRedirect(value: string, redirectUri: string): string {
  const actual = new URL(value), expected = new URL(redirectUri)
  if (actual.origin !== expected.origin || actual.pathname !== expected.pathname) throw new Error('Неверный адрес возврата OAuth.')
  return value
}
export const aiAccessRepository = {
  list: listConnections,
  recentCalls: loadAiAudit,
  details,
  async create(input: NewAiConnection): Promise<void> {
    const { error } = await getClient().rpc('ai_connection_create', {
      p_client_id: input.clientId.trim(), p_agent: input.agent, p_mode: 'ro', p_note: input.note.trim() || undefined,
    })
    if (error) throw new Error(error.code === '23505'
      ? 'Активное подключение с таким client_id уже есть.' : 'Не удалось добавить подключение. Попробуйте ещё раз.')
  },
  async approve(authorizationId: string): Promise<string> {
    if (window.self !== window.top) throw new Error('Откройте разрешение доступа в отдельном окне.')
    // Re-read both request identity and grants immediately before approval.
    const request = await details(authorizationId)
    const connections = await listConnections()
    if (!connections.some((row) => row.clientId === request.clientId && row.revokedAt === null && row.mode === 'ro')) {
      throw new Error('Сначала добавьте это подключение в Настройки → Доступы ИИ.')
    }
    const { data, error } = await getClient().auth.oauth.approveAuthorization(authorizationId, { skipBrowserRedirect: true })
    if (error || !data?.redirect_url) throw new Error('Не удалось разрешить доступ. Запрос мог просрочиться. Попробуйте заново.')
    return checkedRedirect(data.redirect_url, request.redirectUri)
  },
  async deny(authorizationId: string): Promise<string> {
    const request = await details(authorizationId)
    const oauth = getClient().auth.oauth
    if (typeof oauth?.denyAuthorization !== 'function') throw new Error(consentError)
    const { data, error } = await oauth.denyAuthorization(authorizationId, { skipBrowserRedirect: true })
    if (error || !data?.redirect_url) throw new Error('Не удалось отклонить запрос. Попробуйте ещё раз или начните подключение заново.')
    return checkedRedirect(data.redirect_url, request.redirectUri)
  },
  async revoke(connection: AiConnection): Promise<RevokeResult> {
    const client = getClient()
    const { error } = await client.rpc('ai_connection_revoke', { p_id: connection.id })
    if (error) throw new Error('Не удалось отозвать доступ. Попробуйте ещё раз.')
    // Registry first: failures in Auth must never leave database access active.
    if (typeof client.auth.oauth?.revokeGrant !== 'function') {
      return { grantRevoked: false, message: 'Доступ в Штабе отозван. Отзыв OAuth-гранта недоступен в этом клиенте.' }
    }
    try {
      const result = await client.auth.oauth.revokeGrant({ clientId: connection.clientId })
      if (result.error) throw new Error('OAuth revoke failed')
      return { grantRevoked: true, message: 'Доступ и OAuth-грант отозваны.' }
    } catch {
      return { grantRevoked: false, message: 'Доступ в Штабе отозван, но OAuth-грант отозвать не удалось. Повторите отзыв.' }
    }
  },
}
