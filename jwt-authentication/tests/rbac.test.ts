import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/server';
import { prisma } from '../src/services/auth.service';
import { redis } from '../src/services/blocklist.service';

const app = createApp();

let userToken: string;
let adminToken: string;

beforeAll(async () => {
  await prisma.refreshToken.deleteMany();
  await prisma.user.deleteMany();

  // Register a regular user
  const userReg = await request(app)
    .post('/auth/register')
    .send({ email: 'user@rbac.com', password: 'password123' });
  userToken = userReg.body.accessToken;

  // Register and manually promote an admin
  const adminReg = await request(app)
    .post('/auth/register')
    .send({ email: 'admin@rbac.com', password: 'password123' });

  await prisma.user.update({
    where: { email: 'admin@rbac.com' },
    data: { role: 'ADMIN' },
  });

  const adminLogin = await request(app)
    .post('/auth/login')
    .send({ email: 'admin@rbac.com', password: 'password123' });
  adminToken = adminLogin.body.accessToken;
});

afterAll(async () => {
  await prisma.refreshToken.deleteMany();
  await prisma.user.deleteMany();
  await prisma.$disconnect();
  await redis.quit();
});

describe('GET /admin/users (RBAC)', () => {
  it('blocks a USER role from accessing the admin endpoint', async () => {
    const res = await request(app)
      .get('/admin/users')
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(403);
  });

  it('allows an ADMIN role to access the admin endpoint', async () => {
    const res = await request(app)
      .get('/admin/users')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.users)).toBe(true);
  });

  it('blocks unauthenticated requests', async () => {
    const res = await request(app).get('/admin/users');
    expect(res.status).toBe(401);
  });
});

describe('GET /users/me', () => {
  it('returns own profile for USER role', async () => {
    const res = await request(app)
      .get('/users/me')
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe('user@rbac.com');
    expect(res.body.user.role).toBe('USER');
  });

  it('returns own profile for ADMIN role', async () => {
    const res = await request(app)
      .get('/users/me')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe('admin@rbac.com');
    expect(res.body.user.role).toBe('ADMIN');
  });
});
