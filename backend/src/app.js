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

export function createApp() {
  const app = express();

  // Required behind Render / reverse proxy for secure cookies and rate limiting IP
  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  const configuredOrigins = (process.env.FRONTEND_URL || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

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
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.has(origin)) {
          return callback(null, true);
        }
        return callback(new AppError(403, 'Origin not allowed by CORS', 'CORS_ORIGIN_DENIED'));
      },
      credentials: true,
      allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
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

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

const app = createApp();
export default app;
