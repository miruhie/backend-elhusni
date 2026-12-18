import { getParentSummary } from '../services/parentSummary.service.js';
import { success } from '../utils/http.js';

export async function parentSummaryController(req, res, next) {
  try { return success(res, req, 'Ringkasan tahunan wali', await getParentSummary(req.query, req.auth.userId)); }
  catch (error) { return next(error); }
}
