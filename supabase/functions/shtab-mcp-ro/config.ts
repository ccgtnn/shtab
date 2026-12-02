export interface McpConfig {
  ownerUserId: string;
  resource: string;
  issuer: string;
  supabaseUrl: string;
  publishableKey: string;
  allowedOrigins: readonly string[];
}

function endpoint(value: string | undefined, name: string): string {
  if (!value) throw new Error(`Missing ${name}`);
  const url = new URL(value);
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (
    (url.protocol !== "https:" && !(local && url.protocol === "http:")) ||
    url.username || url.password || url.search || url.hash
  ) throw new Error(`Invalid ${name}`);
  return url.href.replace(/\/$/, "");
}

export function readConfig(
  env: (name: string) => string | undefined,
): McpConfig {
  const publishableKey = env("MCP_SUPABASE_PUBLISHABLE_KEY");
  if (
    !publishableKey?.startsWith("sb_publishable_") || /\s/.test(publishableKey)
  ) {
    throw new Error("A Supabase publishable key is required");
  }
  const ownerUserId = env("MCP_OWNER_USER_ID");
  if (
    !ownerUserId ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      ownerUserId,
    )
  ) {
    throw new Error("Missing or invalid MCP_OWNER_USER_ID");
  }
  return {
    ownerUserId: ownerUserId.toLowerCase(),
    supabaseUrl: endpoint(env("MCP_SUPABASE_URL"), "MCP_SUPABASE_URL"),
    publishableKey,
    resource: endpoint(env("MCP_RESOURCE_URL"), "MCP_RESOURCE_URL"),
    issuer: endpoint(env("MCP_AUTH_ISSUER"), "MCP_AUTH_ISSUER"),
    allowedOrigins: (env("MCP_ALLOWED_ORIGINS") ?? "").split(",")
      .map((origin) => origin.trim()).filter(Boolean).map((origin) => {
        const value = endpoint(origin, "MCP_ALLOWED_ORIGINS");
        if (new URL(value).origin !== value) throw new Error("Invalid origin");
        return value;
      }),
  };
}
