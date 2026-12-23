import { ApiError } from '../utils/http.js';
import { logError } from '../utils/safeLog.js';

/** 404 for unknown /api routes. */
export function notFoundHandler(req, _res, next) {
  next(new ApiError(404, 'ROUTE_NOT_FOUND', `Route not found: ${req.method} ${req.originalUrl}`));
}

/** Single JSON error shape for every endpoint: { success:false, error:{ code, message, details? } }. */
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  if (res.headersSent || res.writableEnded) {
    if (res.headersSent && !res.writableEnded) {
      try {
        res.end();
      } catch {
        /* connection already closed */
      }
    }
    return;
  }

  if (err instanceof ApiError) {
    return res.status(err.status).json({
      success: false,
      error: { code: err.code, message: err.message, ...(err.details ? { details: err.details } : {}) },
    });
  }

  // PostgreSQL unique violation / check / foreign key
  if (err && err.code === '23505') {
    return res.status(409).json({
      success: false,
      error: { code: 'DUPLICATE', message: 'A record with these details already exists.' },
    });
  }
  if (err && (err.code === '23503' || err.code === '23502' || err.code === '22P02' || err.code === '23514')) {
    return res.status(400).json({
      success: false,
      error: { code: 'INVALID_DATA', message: 'Some of the submitted data is invalid.' },
    });
  }

  const route = req && req.method && req.path ? `${req.method} ${req.path}` : 'request';
  logError(`[error] ${route}`, err);
  return res.status(500).json({
    success: false,
    error: { code: 'INTERNAL_ERROR', message: 'Something went wrong on the server. Please try again.' },
  });
}
