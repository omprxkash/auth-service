import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { privateKey, publicKey } from '../config/keys';
import { env } from '../config/env';

export interface AccessTokenPayload {
  sub: string;
  role: string;
  jti: string;
  type: 'access';
  iss: string;
  aud: string;
  iat: number;
  exp: number;
}

export interface RefreshTokenPayload {
  sub: string;
  familyId: string;
  jti: string;
  type: 'refresh';
  iat: number;
  exp: number;
}

function parseTtlToSeconds(ttl: string): number {
  const match = ttl.match(/^(\d+)([smhd])$/);
  if (!match) throw new Error(`Invalid TTL format: ${ttl}`);
  const value = parseInt(match[1], 10);
  const unit = match[2];
  const multipliers: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400 };
  return value * multipliers[unit];
}

export function signAccessToken(sub: string, role: string): string {
  const jti = uuidv4();
  return jwt.sign(
    { sub, role, jti, type: 'access' },
    privateKey,
    {
      algorithm: 'RS256',
      expiresIn: env.ACCESS_TOKEN_TTL as jwt.SignOptions['expiresIn'],
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
    }
  );
}

export function signRefreshToken(sub: string, familyId: string): string {
  const jti = uuidv4();
  return jwt.sign(
    { sub, familyId, jti, type: 'refresh' },
    privateKey,
    {
      algorithm: 'RS256',
      expiresIn: env.REFRESH_TOKEN_TTL as jwt.SignOptions['expiresIn'],
    }
  );
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  return jwt.verify(token, publicKey, {
    algorithms: ['RS256'],
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  }) as AccessTokenPayload;
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  return jwt.verify(token, publicKey, {
    algorithms: ['RS256'],
  }) as RefreshTokenPayload;
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function getRefreshTokenTtlSeconds(): number {
  return parseTtlToSeconds(env.REFRESH_TOKEN_TTL);
}

export function getAccessTokenTtlSeconds(): number {
  return parseTtlToSeconds(env.ACCESS_TOKEN_TTL);
}
