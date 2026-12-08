import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;

let poolInstance = null;
let pgliteInstance = null;

/**
 * Wraps PGlite in a pg.Pool-compatible interface with a single-connection checkout queue
 * so concurrent transactions (e.g. Promise.all tests) never interleave BEGIN/COMMIT.
 */
function createPglitePoolWrapper(db) {
  let locked = false;
  const waitQueue = [];

  const acquire = () =>
    new Promise((resolve) => {
      if (!locked) {
        locked = true;
        resolve();
      } else {
        waitQueue.push(resolve);
      }
    });

  const releaseLock = () => {
    if (waitQueue.length > 0) {
      const next = waitQueue.shift();
      next();
    } else {
      locked = false;
    }
  };

  const normalizeResult = (res) => ({
    ...res,
    rowCount:
      res.rowCount ??
      (Array.isArray(res.rows) && res.rows.length > 0
        ? res.rows.length
        : (res.affectedRows ?? 0)),
  });

  return {
    async query(text, params = []) {
      await acquire();
      try {
        return normalizeResult(await db.query(text, params));
      } finally {
        releaseLock();
      }
    },
    async exec(sql) {
      await acquire();
      try {
        return await db.exec(sql);
      } finally {
        releaseLock();
      }
    },
    async connect() {
      await acquire();
      let released = false;
      return {
        async query(text, params = []) {
          return normalizeResult(await db.query(text, params));
        },
        async exec(sql) {
          return db.exec(sql);
        },
        release() {
          if (!released) {
            released = true;
            releaseLock();
          }
        },
      };
    },
    async end() {
      await db.close();
    },
    isPglite: true,
  };
}

export async function getPool() {
  if (poolInstance) {
    return poolInstance;
  }

  const connectionString =
    process.env.NODE_ENV === 'test'
      ? process.env.TEST_DATABASE_URL || process.env.DATABASE_URL
      : process.env.DATABASE_URL;

  if (connectionString) {
    const useSsl =
      process.env.DATABASE_SSL === 'true' ||
      (process.env.NODE_ENV === 'production' && process.env.DATABASE_SSL !== 'false');

    poolInstance = new Pool({
      connectionString,
      ssl: useSsl ? { rejectUnauthorized: false } : false,
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    });

    poolInstance.on('error', (err) => {
      console.error('Unexpected PostgreSQL pool error:', err.message);
    });

    return poolInstance;
  }

  if (process.env.NODE_ENV === 'test') {
    const { PGlite } = await import('@electric-sql/pglite');
    pgliteInstance = new PGlite();
    await pgliteInstance.waitReady;
    poolInstance = createPglitePoolWrapper(pgliteInstance);
    return poolInstance;
  }

  if (process.env.NODE_ENV !== 'production' && process.env.LOCAL_DEV_FALLBACK === 'true') {
    const path = await import('node:path');
    const fs = await import('node:fs/promises');
    const dataDir = path.resolve(process.cwd(), '.tmp-local-pgdata');
    await fs.mkdir(dataDir, { recursive: true });
    const { PGlite } = await import('@electric-sql/pglite');
    pgliteInstance = new PGlite(dataDir);
    await pgliteInstance.waitReady;
    poolInstance = createPglitePoolWrapper(pgliteInstance);
    return poolInstance;
  }

  throw new Error('DATABASE_URL environment variable is required.');
}

export async function query(text, params = []) {
  const pool = await getPool();
  return pool.query(text, params);
}

export async function withTransaction(callback) {
  const pool = await getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // ignore rollback failure if connection is already closed
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function closePool() {
  if (poolInstance) {
    await poolInstance.end();
    poolInstance = null;
    pgliteInstance = null;
  }
}
