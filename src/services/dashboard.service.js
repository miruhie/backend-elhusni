import { getDashboardMetrics, listDashboardActivity } from '../repositories/dashboard.repository.js';
import { HttpError } from '../utils/http.js';

function isDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

export async function dashboardSummary(query) {
  let { from, to } = query;
  if (query.period && query.period !== 'month') {
    throw new HttpError(400, 'Parameter period hanya mendukung month', 'INVALID_PERIOD');
  }
  if ((from && !to) || (!from && to)) throw new HttpError(400, 'from dan to harus dikirim bersama', 'INVALID_DATE_RANGE');
  if (!from) {
    const now = new Date();
    from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString().slice(0, 10);
    to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
  }
  if (!isDate(from) || !isDate(to) || from > to) throw new HttpError(400, 'Rentang tanggal tidak valid', 'INVALID_DATE_RANGE');
  return getDashboardMetrics(from, to);
}

export async function dashboardActivity(query) {
  const page = query.page === undefined ? 1 : Number(query.page);
  const limit = query.limit === undefined ? 20 : Number(query.limit);
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new HttpError(400, 'page atau limit tidak valid', 'INVALID_PAGINATION');
  }
  const result = await listDashboardActivity(limit, (page - 1) * limit);
  return {
    items: result.rows.map((row) => ({
      auditLogId: Number(row.audit_log_id), actionCode: row.action_code,
      entityType: row.entity_type, entityId: row.entity_id === null ? null : Number(row.entity_id),
      createdAt: new Date(row.created_at).toISOString()
    })),
    meta: { page, limit, totalItems: result.totalItems, totalPages: Math.ceil(result.totalItems / limit) }
  };
}
