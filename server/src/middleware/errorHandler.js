import multer from 'multer';
import { ZodError } from 'zod';
import { AppError } from '../utils/AppError.js';

/**
 * Maps unmatched routes into a structured 404 AppError.
 */
export function notFoundHandler(req, res, next) {
  next(
    new AppError(
      404,
      'NOT_FOUND',
      `Route ${req.method} ${req.originalUrl} not found.`
    )
  );
}

/**
 * Formats all errors into consistent { error: { code, message } } JSON responses.
 */
export function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
      },
    });
  }

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        error: {
          code: 'ZIP_TOO_LARGE',
          message: 'ZIP archive exceeds the 30 MB upload limit.',
        },
      });
    }
    return res.status(400).json({
      error: {
        code: 'UPLOAD_ERROR',
        message: err.message || 'Invalid multipart upload.',
      },
    });
  }

  if (err instanceof ZodError) {
    const firstIssue = err.issues?.[0];
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: firstIssue?.message || 'Invalid request input.',
      },
    });
  }

  if (err?.name === 'ValidationError' || err?.name === 'CastError') {
    return res.status(400).json({
      error: {
        code: 'INVALID_DATA',
        message: err.message || 'Invalid database query or payload.',
      },
    });
  }

  if (err?.status === 401 || err?.statusCode === 401) {
    return res.status(401).json({
      error: {
        code: 'UNAUTHORIZED',
        message: err.message || 'Authentication failed.',
      },
    });
  }

  const statusCode = Number(err?.statusCode || err?.status) || 500;
  const isProd = process.env.NODE_ENV === 'production';

  if (statusCode >= 500) {
    console.error('[server error]', err);
  }

  return res.status(statusCode).json({
    error: {
      code: statusCode >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR',
      message:
        statusCode >= 500 && isProd
          ? 'An unexpected error occurred.'
          : err?.message || 'An unexpected error occurred.',
    },
  });
}
