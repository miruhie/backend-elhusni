import jwt from 'jsonwebtoken';
import { createHash } from 'node:crypto';
import { env } from '../config/env.js';
import { HttpError } from '../utils/http.js';
import { isTokenRevoked } from '../repositories/tokenRevocations.repository.js';

export async function requireAuth(req, res, next) {
  const header = req.get('authorization') || '';
  const match = /^Bearer\s+([^\s]+)$/i.exec(header);
  if (!match) return next(new HttpError(401, 'Autentikasi diperlukan', 'AUTH_REQUIRED'));
  if (env.jwtSecret.length < 32) return next(new HttpError(503, 'Autentikasi belum dikonfigurasi', 'AUTH_UNAVAILABLE'));
  let payload;
  try { payload = jwt.verify(match[1], env.jwtSecret, { algorithms: ['HS256'] }); }
  catch {
    return next(new HttpError(401, 'Token tidak sah atau kedaluwarsa', 'INVALID_TOKEN'));
  }
  const userId = Number(payload.sub);
  if (!Number.isSafeInteger(userId) || userId < 1 || !['admin', 'parent'].includes(payload.role)) {
    return next(new HttpError(401, 'Token tidak sah atau kedaluwarsa', 'INVALID_TOKEN'));
  }
  const tokenHash = createHash('sha256').update(match[1]).digest('hex');
  try {
    if (await isTokenRevoked(tokenHash)) return next(new HttpError(401, 'Sesi sudah berakhir', 'TOKEN_REVOKED'));
    req.auth = { userId, role: payload.role, tokenHash, expiresAt: payload.exp };
    return next();
  } catch (error) { return next(error); }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.auth) return next(new HttpError(401, 'Autentikasi diperlukan', 'AUTH_REQUIRED'));
    if (!roles.includes(req.auth.role)) return next(new HttpError(403, 'Akses ditolak', 'FORBIDDEN'));
    next();
  };
}
