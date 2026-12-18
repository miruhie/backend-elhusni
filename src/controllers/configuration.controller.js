import { editConfiguration, getConfiguration } from '../services/configuration.service.js';
import { success } from '../utils/http.js';

export async function getConfigurationController(req, res, next) {
  try { return success(res, req, 'Konfigurasi sekolah', await getConfiguration()); }
  catch (error) { return next(error); }
}

export async function updateConfigurationController(req, res, next) {
  try { return success(res, req, 'Konfigurasi berhasil diperbarui', await editConfiguration(req.body, req.auth.userId)); }
  catch (error) { return next(error); }
}
