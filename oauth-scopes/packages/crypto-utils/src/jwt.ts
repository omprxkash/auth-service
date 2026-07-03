import { SignJWT, jwtVerify, createRemoteJWKSet, type JWTPayload, type KeyLike } from "jose";

export interface SignAccessTokenInput {
  privateKey: KeyLike;
  kid: string;
  issuer: string;
  audience: string;
  subject: string;
  clientId: string;
  scope: string;
  ttlSeconds: number;
  jti: string;
}

export async function signAccessToken(input: SignAccessTokenInput): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return await new SignJWT({
    scope: input.scope,
    client_id: input.clientId,
  })
    .setProtectedHeader({ alg: "RS256", kid: input.kid, typ: "at+jwt" })
    .setIssuer(input.issuer)
    .setAudience(input.audience)
    .setSubject(input.subject)
    .setIssuedAt(now)
    .setExpirationTime(now + input.ttlSeconds)
    .setJti(input.jti)
    .sign(input.privateKey);
}

export interface VerifyAccessTokenInput {
  token: string;
  jwksUrl: string;
  issuer: string;
  audience: string;
}

const jwksCache = new Map<string, ReturnType<typeof createRemoteJWKSet>>();
function getJwks(url: string) {
  let jwks = jwksCache.get(url);
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(url), {
      cacheMaxAge: 10 * 60 * 1000,
      cooldownDuration: 30 * 1000,
    });
    jwksCache.set(url, jwks);
  }
  return jwks;
}

export async function verifyAccessToken(input: VerifyAccessTokenInput): Promise<JWTPayload> {
  const jwks = getJwks(input.jwksUrl);
  const { payload } = await jwtVerify(input.token, jwks, {
    algorithms: ["RS256"],
    issuer: input.issuer,
    audience: input.audience,
    typ: "at+jwt",
  });
  return payload;
}
