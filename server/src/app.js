import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { clerkMiddleware } from '@clerk/express';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import healthRoutes from './routes/healthRoutes.js';
import meRoutes from './routes/meRoutes.js';
import projectRoutes from './routes/projectRoutes.js';
import publicShareRoutes from './routes/publicShareRoutes.js';
import { AppError } from './utils/AppError.js';
import { normalizeOrigin, parseAllowedOrigins } from './utils/env.js';

/**
 * Builds the configured Express application without starting the HTTP listener.
 */
export function createApp({
  clientUrl = process.env.CLIENT_URL,
  authMiddleware = clerkMiddleware(),
  enableRateLimit = process.env.NODE_ENV !== 'test',
} = {}) {
  const app = express();
  const allowedOrigins = parseAllowedOrigins(clientUrl);

  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      frameguard: { action: 'deny' },
      contentSecurityPolicy: {
        directives: {
          frameAncestors: ["'none'"],
        },
      },
    })
  );

  // Allow framing only on /embed/* routes.
  app.use((req, res, next) => {
    if (req.path === '/embed' || req.path.startsWith('/embed/')) {
      res.removeHeader('X-Frame-Options');
      res.setHeader('Content-Security-Policy', 'frame-ancestors *');
    }
    next();
  });

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          return callback(null, true);
        }
        if (allowedOrigins.includes(normalizeOrigin(origin))) {
          return callback(null, true);
        }
        return callback(
          new AppError(
            403,
            'CORS_NOT_ALLOWED',
            `Origin ${origin} is not allowed by CORS.`
          )
        );
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );

  app.use(express.json({ limit: '1mb' }));

  if (enableRateLimit) {
    app.use(
      '/api',
      rateLimit({
        windowMs: 60 * 1000,
        limit: 120,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        handler(req, res) {
          res.status(429).json({
            error: {
              code: 'RATE_LIMIT_EXCEEDED',
              message: 'Too many requests, please try again shortly.',
            },
          });
        },
      })
    );
  }

  // Health and public share endpoints work without Clerk session auth.
  app.use('/api/health', healthRoutes);
  app.use('/api/share', publicShareRoutes);

  if (authMiddleware) {
    app.use(authMiddleware);
  }

  app.use('/api/me', meRoutes);
  app.use('/api/projects', projectRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
