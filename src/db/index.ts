import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

// Global connection pool caching to persist across hot-reloads
declare global {
  var _postgresPool: Pool | undefined;
}

const TRANSIENT_IDLE_ERROR_CODES = new Set([
  'ECONNRESET',
  'ECONNREFUSED',
  'EPIPE',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EAI_AGAIN',
  'EHOSTUNREACH',
  '57P01',
  '57P02',
  '57P03',
  '53300',
  '08000',
  '08001',
  '08003',
  '08004',
  '08006',
  '08P01',
]);

const TRANSIENT_MESSAGE_RE = /Connection terminated|terminating connection|server closed the connection|Client has encountered a connection error|timeout exceeded when trying to connect|database system is starting up|database system is shutting down|database system is in recovery mode|socket hang up|ECONNRESET|ECONNREFUSED|ETIMEDOUT|EPIPE|too many clients/i;

export function isTransientIdleDisconnect(err: any, depth = 0): boolean {
  if (!err || depth > 5) return false;
  const code = String(err.code || '');
  if (TRANSIENT_IDLE_ERROR_CODES.has(code)) return true;
  const msg = String(err.message || '');
  if (TRANSIENT_MESSAGE_RE.test(msg)) return true;
  if (err.cause && isTransientIdleDisconnect(err.cause, depth + 1)) return true;
  if (err.originalError && isTransientIdleDisconnect(err.originalError, depth + 1)) return true;
  if (Array.isArray(err.errors) && err.errors.some((e: any) => isTransientIdleDisconnect(e, depth + 1))) return true;
  return false;
}

export function isDatabaseQueryError(err: any): boolean {
  if (!err) return false;
  if (isTransientIdleDisconnect(err)) return true;
  const msg = String(err.message || '');
  if (/^Failed query:/i.test(msg)) return true;
  if (err.cause && (err.cause.severity === 'ERROR' || err.cause.severity === 'FATAL')) return true;
  return false;
}

export async function withDbRetry<T>(fn: () => Promise<T>, maxAttempts = 4): Promise<T> {
  const backoffMs = [300, 800, 1600, 2500];
  let lastErr: any;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt < maxAttempts && isTransientIdleDisconnect(err)) {
        const delay = backoffMs[Math.min(attempt - 1, backoffMs.length - 1)];
        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const sharedPoolOptions = {
      max: 15,
      idleTimeoutMillis: 20000,
      connectionTimeoutMillis: 35000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
      allowExitOnIdle: true,
    };

    const poolConfig = process.env.DATABASE_URL
      ? {
          connectionString: process.env.DATABASE_URL,
          ...sharedPoolOptions,
        }
      : {
          host: process.env.SQL_HOST,
          user: process.env.SQL_USER,
          password: process.env.SQL_PASSWORD,
          database: process.env.SQL_DB_NAME,
          ...sharedPoolOptions,
        };

    global._postgresPool = new Pool(poolConfig);

    global._postgresPool.on('error', (err) => {
      // Scale-to-zero / idle DB sockets naturally close; pg.Pool automatically evicts them and opens a fresh client on next query.
      if (isTransientIdleDisconnect(err)) return;
      console.warn('SQL pool idle client warning:', err?.message || String(err));
    });
  }
  return global._postgresPool;
};

const pool = createPool();

export const db = drizzle(pool, { schema });
