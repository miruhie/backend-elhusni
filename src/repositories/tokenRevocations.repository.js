import { pool } from '../config/database.js';

export async function isTokenRevoked(tokenHash) {
  const [rows] = await pool.execute(
    'SELECT token_hash FROM revoked_tokens WHERE token_hash = ? AND expires_at > UTC_TIMESTAMP() LIMIT 1',
    [tokenHash]
  );
  return rows.length > 0;
}

export async function revokeToken(tokenHash, expiresAt) {
  await pool.execute(
    'INSERT IGNORE INTO revoked_tokens (token_hash, expires_at) VALUES (?, ?)',
    [tokenHash, expiresAt]
  );
}
