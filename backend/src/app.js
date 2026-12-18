import cors from 'cors';
import express from 'express';
import { config } from './config.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { router as adminRouter } from './routes/admin.routes.js';
import { router as authRouter } from './routes/auth.routes.js';
import { router as bookingsRouter } from './routes/bookings.routes.js';
import { adminServicesRouter, router as catalogRouter } from './routes/catalog.routes.js';
import { router as notificationsRouter } from './routes/notifications.routes.js';
import { router as staffRouter } from './routes/staff.routes.js';
import { router as vendorRouter } from './routes/vendor.routes.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');

  const allowed = String(config.corsOrigin || '*')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  app.use(
    cors({
      origin: allowed.includes('*') ? true : allowed,
      credentials: false,
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  // Tiny request log so the API is easy to follow while developing.
  if (process.env.NODE_ENV !== 'test') {
    app.use((req, res, next) => {
      const started = Date.now();
      res.on('finish', () => {
        if (req.path === '/api/health') return;
        console.log(`[api] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${Date.now() - started}ms)`);
      });
      next();
    });
  }

  app.get('/', (_req, res) =>
    res.json({
      success: true,
      data: {
        name: 'AarogyaNest API',
        version: '1.0.0',
        docs: 'See README.md for the endpoint overview.',
        health: '/api/health',
      },
    }),
  );

  app.get('/api/health', (_req, res) =>
    res.json({
      success: true,
      data: { status: 'ok', service: 'aarogyanest-api', time: new Date().toISOString() },
    }),
  );

  app.use('/api/auth', authRouter);
  app.use('/api/catalog', catalogRouter);
  app.use('/api/bookings', bookingsRouter);
  app.use('/api/staff', staffRouter);
  app.use('/api/vendor', vendorRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/admin', adminServicesRouter);
  app.use('/api/notifications', notificationsRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
