import { createRequestHandler } from '../src/app.js';
import { ensureMobileMediaSchema } from '../src/db/mobile-media.js';
import { logError } from '../src/utils/safeLog.js';

/**
 * Vercel Node.js serverless function entry point.
 * Uses the same native `node:http` request handler as the standalone server.
 *
 * Configuration errors are caught here so the function always answers with a
 * JSON API error (and a sanitised log line) instead of a generic platform 500.
 */
let handleRequest = null;
let initError = null;

try {
  handleRequest = createRequestHandler();
} catch (err) {
  initError = err;
  logError('[api] initialization failed', err);
}

// Lazily make sure tables added after the initial deployment exist in the
// production database (the standalone server does this on startup too).
let schemaPromise = null;
function ensureSchema() {
  if (!schemaPromise) {
    schemaPromise = ensureMobileMediaSchema().catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }
  return schemaPromise;
}

export default function handler(req, res) {
  if (initError || !handleRequest) {
    if (!res.headersSent && !res.writableEnded) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(
        JSON.stringify({
          success: false,
          error: {
            code: 'SERVER_CONFIG_ERROR',
            message: 'The server is not configured correctly. Please try again later.',
          },
        }),
      );
    }
    return Promise.resolve();
  }

  return ensureSchema()
    .then(() => handleRequest(req, res))
    .catch((err) => {
      logError('[api] schema setup failed', err);
      if (!res.headersSent && !res.writableEnded) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(
          JSON.stringify({
            success: false,
            error: {
              code: 'INTERNAL_ERROR',
              message: 'Something went wrong on the server. Please try again.',
            },
          }),
        );
      }
    });
}
