import 'dotenv/config';
import path from 'node:path';

function integer(name, fallback, minimum) {
  const value = process.env[name] ?? String(fallback);
  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed < minimum) {
    throw new Error(`${name} must be an integer >= ${minimum}`);
  }
  return parsed;
}

const origins = (process.env.CORS_ORIGINS || 'http://localhost:5173')
  .split(',').map((origin) => origin.trim()).filter(Boolean);

export const env = Object.freeze({
  nodeEnv: process.env.NODE_ENV || 'development',
  host: process.env.HOST || '127.0.0.1',
  port: integer('PORT', 3000, 1),
  corsOrigins: origins,
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresInSeconds: integer('JWT_EXPIRES_IN_SECONDS', 3600, 60),
  proofStorageDir: path.resolve(process.env.PROOF_STORAGE_DIR || '.private_uploads'),
  proofMaxFileSizeBytes: integer('PROOF_MAX_FILE_SIZE_BYTES', 5 * 1024 * 1024, 1),
  avatarStorageDir: path.resolve(process.env.AVATAR_STORAGE_DIR || 'public/avatars'),
  avatarMaxFileSizeBytes: integer('AVATAR_MAX_FILE_SIZE_BYTES', 2 * 1024 * 1024, 1),
  avatarPublicBaseUrl: (process.env.AVATAR_PUBLIC_BASE_URL || 'http://localhost:3000').replace(/\/$/, ''),
  db: Object.freeze({
    host: process.env.DB_HOST || '127.0.0.1',
    port: integer('DB_PORT', 3306, 1),
    user: process.env.DB_USER || '',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || '',
    connectionLimit: integer('DB_POOL_LIMIT', 10, 1),
    connectTimeout: integer('DB_CONNECT_TIMEOUT_MS', 5000, 100)
  })
});
