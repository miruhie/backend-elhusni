import { getCurrentUser, login, updateCurrentUserProfile } from '../services/auth.service.js';
import { HttpError, success } from '../utils/http.js';
import { revokeToken } from '../repositories/tokenRevocations.repository.js';

export async function loginController(req, res, next) {
  try {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || username.trim().length < 1 || username.length > 254 ||
        typeof password !== 'string' || password.length < 1 || password.length > 1024) {
      throw new HttpError(400, 'username dan password wajib diisi', 'INVALID_CREDENTIALS_FORMAT');
    }
    const data = await login(username.trim(), password);
    return success(res, req, 'Login berhasil', data);
  } catch (error) { return next(error); }
}

export async function logoutController(req, res, next) {
  try {
    await revokeToken(req.auth.tokenHash, new Date(req.auth.expiresAt * 1000));
    return success(res, req, 'Logout berhasil', null);
  } catch (error) { return next(error); }
}

export async function meController(req, res, next) {
  try { return success(res, req, 'Profil pengguna', await getCurrentUser(req.auth.userId)); }
  catch (error) { return next(error); }
}

export async function updateMeController(req, res, next) {
  try { return success(res, req, 'Profil berhasil diperbarui', await updateCurrentUserProfile(req.body, req.auth.userId)); }
  catch (error) { return next(error); }
}
