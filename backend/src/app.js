import http from 'node:http';
import { assertConfig, config } from './config.js';
import { readJsonBody } from './http/body.js';
import { applyCors, parseOrigins } from './http/cors.js';
import { Router } from './http/router.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { logError } from './utils/safeLog.js';
import { router as adminRouter } from './routes/admin.routes.js';
import { router as authRouter } from './routes/auth.routes.js';
import { router as bookingsRouter } from './routes/bookings.routes.js';
import { adminServicesRouter, router as catalogRouter } from './routes/catalog.routes.js';
import { router as notificationsRouter } from './routes/notifications.routes.js';
import { router as staffRouter } from './routes/staff.routes.js';
import { router as vendorRouter } from './routes/vendor.routes.js';

function enhanceResponse(res) {
  res.status = function status(code) {
    this.statusCode = code;
    return this;
  };

  res.json = function json(payload) {
    if (this.writableEnded) return this;

    const text = JSON.stringify(payload);
    if (text === undefined) {
      this.statusCode = 204;
      this.end();
      return this;
    }

    const body = Buffer.from(text, 'utf8');
    this.setHeader('Content-Type', 'application/json; charset=utf-8');
    this.setHeader('Content-Length', body.length);
    this.end(body);
    return this;
  };

  return res;
}

function sendInternalFallback(res) {
  if (!res.headersSent) {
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
  } else if (!res.writableEnded) {
    res.end();
  }
}

function handleFatalError(err, res) {
  logError('[error] fatal request failure', err);
  try {
    sendInternalFallback(res);
  } catch {
    /* connection already closed */
  }
}

function parseRequestUrl(rawUrl) {
  const raw = typeof rawUrl === 'string' && rawUrl ? rawUrl : '/';

  if (/^https?:\/\//i.test(raw)) {
    try {
      const absolute = new URL(raw);
      const pathname = absolute.pathname || '/';
      return {
        pathname,
        query: absolute.search ? absolute.search.slice(1) : '',
        full: `${pathname}${absolute.search}`,
      };
    } catch {
      /* fall through to origin-form parsing */
    }
  }

  const queryIndex = raw.indexOf('?');
  let pathname = queryIndex === -1 ? raw : raw.slice(0, queryIndex);
  const query = queryIndex === -1 ? '' : raw.slice(queryIndex + 1);
  if (!pathname) pathname = '/';
  if (!pathname.startsWith('/')) pathname = `/${pathname}`;

  return { pathname, query, full: raw };
}

function parseQueryString(queryString) {
  const query = Object.create(null);
  if (!queryString) return query;

  for (const [key, value] of new URLSearchParams(queryString)) {
    if (Object.prototype.hasOwnProperty.call(query, key)) {
      if (Array.isArray(query[key])) query[key].push(value);
      else query[key] = [query[key], value];
    } else {
      query[key] = value;
    }
  }
  return query;
}

function installRequestLogger(req, res) {
  if (process.env.NODE_ENV === 'test') return;

  const started = Date.now();
  res.on('finish', () => {
    if (req.path === '/api/health') return;
    // Log only the pathname so query strings cannot leak tokens or credentials.
    console.log(`[api] ${req.method} ${req.path} -> ${res.statusCode} (${Date.now() - started}ms)`);
  });
}

function buildRouter() {
  const router = Router();

  router.get('/', (_req, res) =>
    res.json({
      success: true,
      data: {
        name: 'Trunestt API',
        version: '1.0.0',
        docs: 'See README.md for the endpoint overview.',
        health: '/api/health',
      },
    }),
  );

  router.get('/api/health', (_req, res) =>
    res.json({
      success: true,
      data: { status: 'ok', service: 'aarogyanest-api', time: new Date().toISOString() },
    }),
  );

  router.use('/api/auth', authRouter);
  router.use('/api/catalog', catalogRouter);
  router.use('/api/bookings', bookingsRouter);
  router.use('/api/staff', staffRouter);
  router.use('/api/vendor', vendorRouter);
  router.use('/api/admin', adminRouter);
  router.use('/api/admin', adminServicesRouter);
  router.use('/api/notifications', notificationsRouter);

  return router;
}

/**
 * Creates the raw Node.js HTTP request handler (IncomingMessage, ServerResponse).
 * Used by both the standalone `node:http` server and the Vercel serverless entry.
 */
export function createRequestHandler() {
  assertConfig();
  const router = buildRouter();
  const allowedOrigins = parseOrigins(config.corsOrigin);

  return function handleRequest(req, res) {
    const reportError = (err) => {
      try {
        errorHandler(err, req, res);
      } catch (handlerErr) {
        handleFatalError(handlerErr, res);
      }
    };

    try {
      enhanceResponse(res);

      if (applyCors(req, res, allowedOrigins)) {
        return Promise.resolve();
      }

      return readJsonBody(req)
        .then((body) => {
          req.body = body;

          const parsed = parseRequestUrl(req.url);
          req.originalUrl = req.url || parsed.full;
          req.path = parsed.pathname;
          req.query = parseQueryString(parsed.query);
          req.params = {};

          installRequestLogger(req, res);

          router.dispatch(req, res, {
            onDone: () =>
              notFoundHandler(req, res, (err) => {
                reportError(err);
              }),
            onError: reportError,
          });
        })
        .catch(reportError);
    } catch (err) {
      reportError(err);
      return Promise.resolve();
    }
  };
}

/**
 * Creates a native Node.js HTTP server (http.Server) with the API request handler.
 * Existing `createApp().listen(...)` usage continues to work unchanged.
 */
export function createApp() {
  const handleRequest = createRequestHandler();

  return http.createServer((req, res) => {
    try {
      const result = handleRequest(req, res);
      if (result && typeof result.catch === 'function') {
        result.catch((err) => handleFatalError(err, res));
      }
    } catch (err) {
      handleFatalError(err, res);
    }
  });
}
