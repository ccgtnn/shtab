// Pre-core V0: the application does not query public tables yet.
// PR 2 replaces this bootstrap interface with Supabase CLI output and enables its drift check.
export interface Database {
  public: {
    Tables: Record<string, never>
    Views: Record<string, never>
    Functions: Record<string, never>
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}
