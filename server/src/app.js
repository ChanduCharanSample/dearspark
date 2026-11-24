import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import compression from 'compression';
import mongoSanitize from 'express-mongo-sanitize';
import fs from 'node:fs';
import path from 'node:path';
import { env } from './config/env.js';
import routes from './routes/index.js';
import { notFound, errorHandler } from './middleware/error.js';

/**
 * The Express app — kept separate from `server.js` so tests can mount it
 * without opening a port.
 */
export function createApp() {
  const app = express();

  app.set('trust proxy', 1); // accurate client IPs behind a reverse proxy (rate limiting)

  // ── Security headers ──
  app.use(
    helmet({
      contentSecurityPolicy: env.isProduction
        ? {
            directives: {
              defaultSrc: ["'self'"],
              scriptSrc: ["'self'"],
              styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
              fontSrc: ["'self'", 'https://fonts.gstatic.com'],
              imgSrc: ["'self'", 'data:', 'https:'],
              connectSrc: ["'self'"],
            },
          }
        : false, // Vite dev server needs looser CSP
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    }),
  );

  // ── CORS (cookies are same-site in dev thanks to the Vite proxy) ──
  app.use(
    cors({
      origin: (origin, cb) => {
        const allowed = [env.clientUrl, env.apiUrl, 'http://localhost:5173', 'http://127.0.0.1:5173'];
        if (!origin || allowed.includes(origin)) return cb(null, true);
        return cb(null, false);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    }),
  );

  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));
  app.use(cookieParser());
  app.use(compression());

  // ── NoSQL injection / operator protection ──
  app.use(mongoSanitize({ replaceWith: '_' }));

  // ── API ──
  app.use('/api', routes);

  // ── Unknown API route → 404, everything else → SPA in production ──
  app.use('/api', notFound);

  if (env.isProduction) {
    // Single-origin deployment: serve the built client if it exists.
    const distPath = path.resolve(process.cwd(), '..', 'client', 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath, { index: false, maxAge: '1y', immutable: true }));
      app.get('*', (req, res, next) => {
        if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
        res.setHeader('Cache-Control', 'no-cache');
        return res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

export default createApp;
