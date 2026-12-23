import { createRequestHandler } from '../src/app.js';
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

  return handleRequest(req, res);
}
