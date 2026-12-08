import dotenv from 'dotenv';
import app from './app.js';
import { runMigrations } from './migrations/migrate.js';
import { closePool } from './config/database.js';

dotenv.config();

const PORT = Number(process.env.PORT) || 5000;

async function start() {
  if (process.env.NODE_ENV === 'production') {
    if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
      throw new Error('SESSION_SECRET must be set to at least 32 characters in production.');
    }
    if (
      !process.env.SUPABASE_URL ||
      !process.env.SUPABASE_SERVICE_ROLE_KEY ||
      !process.env.SUPABASE_STORAGE_BUCKET
    ) {
      throw new Error('Supabase private storage environment variables are required in production.');
    }
  }

  await runMigrations();

  const server = app.listen(PORT, () => {
    console.log(`TrustVault backend listening on port ${PORT}`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await closePool();
      process.exit(0);
    });
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

start().catch((err) => {
  console.error('Failed to start TrustVault server:', err);
  process.exit(1);
});
