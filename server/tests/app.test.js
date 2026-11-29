import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { clerkMiddleware } from '@clerk/express';
import { createApp } from '../src/app.js';

const TEST_CLERK_PK = `pk_test_${Buffer.from('clerk.example.com$').toString('base64')}`;
const TEST_CLERK_SK = 'sk_test_codeatlas_local_test_secret';

describe('CodeAtlas server API foundation', () => {
  it('GET /api/health returns 200 with ok status', async () => {
    const app = createApp({
      clientUrl: 'https://codeatlas.vercel.app',
      authMiddleware: (req, res, next) => next(),
    });

    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(typeof res.body.db).toBe('string');
    expect(typeof res.body.uptimeSeconds).toBe('number');
  });

  it('allows CORS origins listed in CLIENT_URL and blocks unknown origins', async () => {
    const app = createApp({
      clientUrl: 'http://localhost:5173, https://codeatlas.vercel.app/',
      authMiddleware: (req, res, next) => next(),
    });

    const allowedRes = await request(app)
      .get('/api/health')
      .set('Origin', 'https://codeatlas.vercel.app');

    expect(allowedRes.status).toBe(200);
    expect(allowedRes.headers['access-control-allow-origin']).toBe(
      'https://codeatlas.vercel.app'
    );

    const blockedRes = await request(app)
      .get('/api/health')
      .set('Origin', 'https://evil.example.com');

    expect(blockedRes.status).toBe(403);
    expect(blockedRes.body).toEqual({
      error: {
        code: 'CORS_NOT_ALLOWED',
        message: 'Origin https://evil.example.com is not allowed by CORS.',
      },
    });
  });

  it('returns consistent JSON 404 for unknown routes', async () => {
    const app = createApp({
      clientUrl: 'http://localhost:5173',
      authMiddleware: (req, res, next) => next(),
    });

    const res = await request(app).get('/api/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'Route GET /api/does-not-exist not found.',
      },
    });
  });

  it('GET /api/me returns JSON 401 (never redirects) when unauthenticated with real clerkMiddleware', async () => {
    const app = createApp({
      clientUrl: 'http://localhost:5173',
      authMiddleware: clerkMiddleware({
        publishableKey: TEST_CLERK_PK,
        secretKey: TEST_CLERK_SK,
      }),
    });

    const res = await request(app)
      .get('/api/me')
      .set('Accept', 'application/json');

    expect(res.status).toBe(401);
    expect(res.headers.location).toBeUndefined();
    expect(res.body).toEqual({
      error: {
        code: 'UNAUTHORIZED',
        message: 'Authentication required.',
      },
    });
  });
});
