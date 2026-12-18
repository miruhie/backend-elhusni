import { dashboardActivity, dashboardSummary } from '../services/dashboard.service.js';
import { success } from '../utils/http.js';

export async function summaryController(req, res, next) {
  try { return success(res, req, 'Ringkasan dashboard', await dashboardSummary(req.query)); }
  catch (error) { return next(error); }
}

export async function activityController(req, res, next) {
  try {
    const result = await dashboardActivity(req.query);
    return success(res, req, 'Aktivitas terbaru', { items: result.items }, 200, result.meta);
  } catch (error) { return next(error); }
}
