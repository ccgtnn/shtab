import { getClient } from './client'
import type { AiAuditCall, AiAuditStatus } from './ai-access.models'

const statuses: readonly string[] = ['ok', 'denied', 'error', 'too_large', 'invalid']
export async function loadAiAudit(clientId: string): Promise<AiAuditCall[]> {
  const { data, error } = await getClient().from('ai_audit')
    .select('id,tool,status,duration_ms,created_at').eq('client_id', clientId)
    .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(20)
  if (error) throw new Error('Не удалось загрузить последние вызовы. Попробуйте ещё раз.')
  return (data ?? []).map((row) => {
    if (!statuses.includes(row.status)) throw new Error('Не удалось прочитать журнал вызовов.')
    return { id: row.id, tool: row.tool, status: row.status as AiAuditStatus,
      durationMs: row.duration_ms, createdAt: row.created_at }
  })
}
