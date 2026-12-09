import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import authRoutes from './routes/authRoutes.js';
import documentRoutes from './routes/documentRoutes.js';
import shareRoutes from './routes/shareRoutes.js';
import userRoutes from './routes/userRoutes.js';
import auditRoutes from './routes/auditRoutes.js';
import { createApiRateLimiter } from './middleware/rateLimitMiddleware.js';
import { AppError, errorHandler, notFoundHandler } from './middleware/errorMiddleware.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendDistPath = path.resolve(__dirname, '../../frontend/dist');

export function createApp() {
  const app = express();

  // Required behind Render / reverse proxy for secure cookies and rate limiting IP
  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", 'https://fonts.googleapis.com', "'unsafe-inline'"],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          imgSrc: ["'self'", 'data:', 'blob:'],
          frameSrc: ["'self'", 'blob:'],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          frameAncestors: ["'self'"],
        },
      },
    })
  );

  const configuredOrigins = (process.env.FRONTEND_URL || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (process.env.RENDER_EXTERNAL_URL) {
    configuredOrigins.push(process.env.RENDER_EXTERNAL_URL.trim());
  }

  const devLoopbackOrigins =
    process.env.NODE_ENV !== 'production'
      ? [
          'http://localhost:5173',
          'http://127.0.0.1:5173',
          'http://[::1]:5173',
          'http://localhost:5174',
          'http://127.0.0.1:5174',
        ]
      : [];

  const allowedOrigins = new Set([...configuredOrigins, ...devLoopbackOrigins]);

  app.use(
    cors((req, callback) => {
      const requestOrigin = req.get('origin');
      const host = req.get('host');
      const sameOrigin = host ? `${req.protocol}://${host}` : null;

      if (!requestOrigin || allowedOrigins.has(requestOrigin) || (sameOrigin && requestOrigin === sameOrigin)) {
        return callback(null, {
          origin: true,
          credentials: true,
          allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
          methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        });
      }

      return callback(new AppError(403, 'Origin not allowed by CORS', 'CORS_ORIGIN_DENIED'));
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use('/api', createApiRateLimiter());

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok', service: 'trustvault-api' });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/documents', documentRoutes);
  app.use('/api/documents', shareRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/audit', auditRoutes);

  // Unknown API endpoints always return JSON 404 before SPA fallback
  app.use('/api', notFoundHandler);

  // Serve built React frontend on the same origin when frontend/dist exists
  const indexHtmlPath = path.join(frontendDistPath, 'index.html');
  if (fs.existsSync(indexHtmlPath)) {
    app.use(
      express.static(frontendDistPath, {
        index: false,
        maxAge: '1d',
        setHeaders(res, filePath) {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );

    app.get('*', (req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      return res.sendFile(indexHtmlPath);
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

const app = createApp();
export default app;
