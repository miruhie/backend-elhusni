import { addAcademicPeriod, getAcademicPeriods } from '../services/academicPeriods.service.js';
import { success } from '../utils/http.js';

export async function listAcademicPeriodsController(req, res, next) {
  try { return success(res, req, 'Daftar periode tahun ajaran', { items: await getAcademicPeriods() }); }
  catch (error) { return next(error); }
}

export async function createAcademicPeriodController(req, res, next) {
  try { return success(res, req, 'Periode tahun ajaran berhasil ditambahkan', await addAcademicPeriod(req.body, req.auth.userId), 201); }
  catch (error) { return next(error); }
}
