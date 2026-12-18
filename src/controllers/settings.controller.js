import { changeBimbel, changePassword, changePreferences, changeProfile, getSettings, patchProfile } from '../services/settings.service.js';
import { success } from '../utils/http.js';

export async function getSettingsController(req, res, next) {
  try { return success(res, req, 'Pengaturan pengguna', await getSettings(req.auth.userId)); }
  catch (error) { return next(error); }
}
export async function updateSettingsProfileController(req, res, next) {
  try { return success(res, req, 'Profil berhasil diperbarui', await changeProfile(req.body, req.file, req.auth.userId)); }
  catch (error) { return next(error); }
}
export async function patchSettingsProfileController(req, res, next) {
  try { return success(res, req, 'Profil berhasil diperbarui', await patchProfile(req.body, req.auth.userId)); }
  catch (error) { return next(error); }
}
export async function updateSettingsPasswordController(req, res, next) {
  try { return success(res, req, 'Kata sandi berhasil diperbarui', await changePassword(req.body, req.auth.userId)); }
  catch (error) { return next(error); }
}
export async function updateSettingsPreferencesController(req, res, next) {
  try { return success(res, req, 'Preferensi berhasil diperbarui', await changePreferences(req.body, req.auth.userId)); }
  catch (error) { return next(error); }
}
export async function updateBimbelSettingsController(req, res, next) {
  try {
    if (req.auth.role !== 'admin') return res.status(403).json({
      success: false, message: 'Pengaturan bimbel hanya dapat diakses dan diubah oleh admin', data: null,
      meta: { requestId: req.requestId, code: 'FORBIDDEN' }
    });
    return success(res, req, 'Pengaturan bimbel berhasil diperbarui', await changeBimbel(req.body, req.auth.userId));
  } catch (error) { return next(error); }
}
