export type AiAgent = 'claude' | 'chatgpt' | 'other'
export interface AiConnection {
  id: string
  clientId: string
  agent: AiAgent
  mode: 'ro' | 'rw'
  note: string | null
  createdAt: string
  revokedAt: string | null
}
export interface NewAiConnection { clientId: string; agent: AiAgent; note: string }
export interface ConsentDetails {
  authorizationId: string
  clientId: string
  clientName: string
  redirectUri: string
  scopes: string[]
}
export interface RevokeResult { grantRevoked: boolean; message: string }

export type AiAuditStatus = 'ok' | 'denied' | 'error' | 'too_large' | 'invalid'
export interface AiAuditCall {
  id: string
  tool: string
  status: AiAuditStatus
  durationMs: number
  createdAt: string
}
