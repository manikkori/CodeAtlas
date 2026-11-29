import { getAuth } from '@clerk/express';

/**
 * Enforces Clerk API authentication without HTML redirects.
 */
export function requireApiAuth(req, res, next) {
  const auth = getAuth(req);

  if (!auth?.isAuthenticated || !auth?.userId) {
    return res.status(401).json({
      error: {
        code: 'UNAUTHORIZED',
        message: 'Authentication required.',
      },
    });
  }

  req.authUserId = auth.userId;
  return next();
}
