import { v4 as uuidv4 } from 'uuid';
import { PrismaClient } from '@prisma/client';
import { hashPassword, verifyPassword } from '../utils/password';
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashToken,
  getRefreshTokenTtlSeconds,
} from './token.service';
import { blockJti } from './blocklist.service';

const prisma = new PrismaClient();

export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  familyId: string;
}

async function issueTokenPair(userId: string, role: string, familyId?: string): Promise<TokenPair> {
  const family = familyId ?? uuidv4();
  const accessToken = signAccessToken(userId, role);
  const refreshToken = signRefreshToken(userId, family);

  const ttlSeconds = getRefreshTokenTtlSeconds();
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000);

  await prisma.refreshToken.create({
    data: {
      userId,
      familyId: family,
      tokenHash: hashToken(refreshToken),
      expiresAt,
    },
  });

  return { accessToken, refreshToken, familyId: family };
}

export async function register(email: string, password: string) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw new AppError(409, 'Email already in use');

  const hashedPassword = await hashPassword(password);
  const user = await prisma.user.create({
    data: { email, password: hashedPassword },
    select: { id: true, email: true, role: true, createdAt: true },
  });

  const tokens = await issueTokenPair(user.id, user.role);
  return { user, tokens };
}

export async function login(email: string, password: string) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) throw new AppError(401, 'Invalid credentials');

  const valid = await verifyPassword(password, user.password);
  if (!valid) throw new AppError(401, 'Invalid credentials');

  const tokens = await issueTokenPair(user.id, user.role);
  return {
    user: { id: user.id, email: user.email, role: user.role },
    tokens,
  };
}

export async function refresh(rawRefreshToken: string): Promise<TokenPair> {
  let payload;
  try {
    payload = verifyRefreshToken(rawRefreshToken);
  } catch {
    throw new AppError(401, 'Invalid refresh token');
  }

  if (payload.type !== 'refresh') throw new AppError(401, 'Invalid token type');

  const tokenHash = hashToken(rawRefreshToken);
  const stored = await prisma.refreshToken.findFirst({
    where: { tokenHash, userId: payload.sub },
    include: { user: true },
  });

  if (!stored) throw new AppError(401, 'Refresh token not found');

  if (stored.revoked) {
    // Token reuse detected — revoke entire family
    await prisma.refreshToken.updateMany({
      where: { userId: payload.sub, familyId: payload.familyId },
      data: { revoked: true },
    });
    throw new AppError(401, 'Token reuse detected. Please log in again');
  }

  // Revoke the current token
  await prisma.refreshToken.update({
    where: { id: stored.id },
    data: { revoked: true },
  });

  return issueTokenPair(stored.userId, stored.user.role, payload.familyId);
}

export async function logout(
  accessJti: string,
  accessTtlSeconds: number,
  userId: string,
  familyId: string
): Promise<void> {
  await Promise.all([
    blockJti(accessJti, accessTtlSeconds),
    prisma.refreshToken.updateMany({
      where: { userId, familyId },
      data: { revoked: true },
    }),
  ]);
}

export { prisma };
