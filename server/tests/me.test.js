import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetAuth = vi.fn();

vi.mock('@clerk/express', () => ({
  clerkMiddleware: () => (req, res, next) => next(),
  getAuth: mockGetAuth,
}));

const { createApp } = await import('../src/app.js');
const { User } = await import('../src/models/User.js');

describe('GET /api/me auth and lazy User upsert', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockGetAuth.mockReset();
  });

  it('returns 401 JSON when getAuth reports unauthenticated', async () => {
    mockGetAuth.mockReturnValue({ isAuthenticated: false, userId: null });

    const app = createApp({ clientUrl: 'http://localhost:5173' });
    const res = await request(app).get('/api/me');

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      error: {
        code: 'UNAUTHORIZED',
        message: 'Authentication required.',
      },
    });
  });

  it('lazily upserts User document and returns 200 { userId } when authenticated', async () => {
    const createdAt = new Date('2026-11-29T10:00:00.000Z');
    mockGetAuth.mockReturnValue({ isAuthenticated: true, userId: 'user_abc123' });

    const upsertSpy = vi
      .spyOn(User, 'findOneAndUpdate')
      .mockResolvedValue({ clerkId: 'user_abc123', createdAt });

    const app = createApp({ clientUrl: 'http://localhost:5173' });
    const res = await request(app).get('/api/me');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      userId: 'user_abc123',
      createdAt: createdAt.toISOString(),
    });
    expect(upsertSpy).toHaveBeenCalledTimes(1);
    expect(upsertSpy).toHaveBeenCalledWith(
      { clerkId: 'user_abc123' },
      expect.objectContaining({
        $setOnInsert: expect.objectContaining({ clerkId: 'user_abc123' }),
      }),
      { upsert: true, returnDocument: 'after' }
    );
  });
});
