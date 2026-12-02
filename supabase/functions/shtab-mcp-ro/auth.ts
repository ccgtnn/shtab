import {
  createRemoteJWKSet,
  customFetch,
  errors,
  jwtVerify,
  type JWTVerifyGetKey,
} from "jose";

export class JwksUnavailableError extends Error {}
export function jwksUnavailable(error: unknown): boolean {
  return error instanceof JwksUnavailableError ||
    error instanceof errors.JWKSTimeout;
}

// V3-2: client_id + the active owner-scoped RO registry replaces a custom aud.
// See docs/mcp-design.md §3 (решение V3-2); JWT verification remains mandatory.
export function projectKeys(
  issuer: string,
  fetcher?: typeof fetch,
): JWTVerifyGetKey {
  return createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`), {
    timeoutDuration: 5000,
    [customFetch]: async (...args) => {
      try {
        const response = await (fetcher ?? fetch)(...args);
        if (response.status !== 200) throw new JwksUnavailableError();
        return response;
      } catch {
        throw new JwksUnavailableError();
      }
    },
  });
}

export async function verifyPrincipal(
  token: string,
  issuer: string,
  keys: JWTVerifyGetKey,
): Promise<{ sub: string; clientId: string }> {
  const { payload } = await jwtVerify(token, keys, {
    algorithms: ["ES256"],
    issuer,
    audience: "authenticated",
    requiredClaims: ["iss", "exp", "sub", "client_id", "aud", "role"],
  });
  if (
    payload.role !== "authenticated" || "nonce" in payload ||
    "at_hash" in payload
  ) {
    throw new Error("Access token required");
  }
  if (typeof payload.sub !== "string" || !payload.sub.trim()) {
    throw new Error("Invalid subject");
  }
  if (typeof payload.client_id !== "string" || !payload.client_id.trim()) {
    throw new Error("OAuth client_id required");
  }
  return { sub: payload.sub, clientId: payload.client_id };
}
