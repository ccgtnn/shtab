import { createApp } from "./app.ts";
import { readConfig } from "./config.ts";

// MCP_RESOURCE_URL=https://<project-ref>.supabase.co/functions/v1/shtab-mcp-ro
// MCP_AUTH_ISSUER=https://<project-ref>.supabase.co/auth/v1
// MCP_SUPABASE_URL=https://<project-ref>.supabase.co
// MCP_SUPABASE_PUBLISHABLE_KEY=sb_publishable_<configured-at-release>
// MCP_ALLOWED_ORIGINS=https://<explicitly-allowed-origin> (optional; no wildcard)
Deno.serve(createApp(readConfig((name) => Deno.env.get(name))));
