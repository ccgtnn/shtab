import {
  createRemoteJWKSet,
  customFetch,
  type JWTPayload,
  jwtVerify,
  type JWTVerifyGetKey,
} from "jose";

// Intentionally incomplete, LOCAL ping only. Do not use this gate for data access.
// TODO V3-2: decide aud policy; V3-7: prove interoperability end-to-end.
// See docs/mcp-design.md, §3 Interoperability gate and §8.
function deferAudienceCheck(payload: JWTPayload): void {
  void payload.aud;
}

export function projectKeys(
  issuer: string,
  fetcher?: typeof fetch,
): JWTVerifyGetKey {
  return createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`), {
    timeoutDuration: 5000,
    [customFetch]: fetcher,
  });
}

export async function verifySubject(
  token: string,
  issuer: string,
  keys: JWTVerifyGetKey,
): Promise<string> {
  const { payload } = await jwtVerify(token, keys, {
    algorithms: ["ES256"],
    issuer,
    requiredClaims: ["iss", "exp", "sub"],
  });
  if (typeof payload.sub !== "string" || !payload.sub.trim()) {
    throw new Error("Invalid subject");
  }
  deferAudienceCheck(payload);
  return payload.sub;
}
