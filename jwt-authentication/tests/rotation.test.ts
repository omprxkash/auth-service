import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/server';
import { prisma } from '../src/services/auth.service';
import { redis } from '../src/services/blocklist.service';

const app = createApp();

beforeAll(async () => {
  await prisma.refreshToken.deleteMany();
  await prisma.user.deleteMany();

  await request(app)
    .post('/auth/register')
    .send({ email: 'refresh-user@example.com', password: 'password123' });
});

afterAll(async () => {
  await prisma.refreshToken.deleteMany();
  await prisma.user.deleteMany();
  await prisma.$disconnect();
  await redis.quit();
});

function extractRefreshCookie(setCookieHeader: string[]): string {
  return setCookieHeader.find((c) => c.startsWith('refresh_token=')) ?? '';
}

describe('Refresh token rotation', () => {
  it('issues a new access token and rotates the refresh cookie', async () => {
    const loginRes = await request(app)
      .post('/auth/login')
      .send({ email: 'refresh-user@example.com', password: 'password123' });

    const cookie = extractRefreshCookie(loginRes.headers['set-cookie']);

    const refreshRes = await request(app)
      .post('/auth/refresh')
      .set('Cookie', cookie);

    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.accessToken).toBeDefined();
    expect(refreshRes.headers['set-cookie']).toBeDefined();

    const newCookie = extractRefreshCookie(refreshRes.headers['set-cookie']);
    expect(newCookie).not.toBe(cookie);
  });

  it('rejects a missing refresh cookie', async () => {
    const res = await request(app).post('/auth/refresh');
    expect(res.status).toBe(401);
  });
});

describe('Refresh token reuse detection', () => {
  it('revokes the entire family when a used token is replayed', async () => {
    const loginRes = await request(app)
      .post('/auth/login')
      .send({ email: 'refresh-user@example.com', password: 'password123' });

    const originalCookie = extractRefreshCookie(loginRes.headers['set-cookie']);

    // First refresh — valid, rotates the token
    const firstRefresh = await request(app)
      .post('/auth/refresh')
      .set('Cookie', originalCookie);

    expect(firstRefresh.status).toBe(200);

    // Replay the original (now-revoked) refresh token
    const reuseRes = await request(app)
      .post('/auth/refresh')
      .set('Cookie', originalCookie);

    expect(reuseRes.status).toBe(401);
    expect(reuseRes.body.message).toMatch(/reuse/i);

    // The new token from the first refresh should also be dead (family revoked)
    const newCookie = extractRefreshCookie(firstRefresh.headers['set-cookie']);
    const afterRevokeRes = await request(app)
      .post('/auth/refresh')
      .set('Cookie', newCookie);

    expect(afterRevokeRes.status).toBe(401);
  });
});
