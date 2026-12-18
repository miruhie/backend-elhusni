import { getInvoicesReport, getPaymentsReport } from '../repositories/reports.repository.js';
import { HttpError } from '../utils/http.js';
import { requirePositiveId, validatePagination } from '../utils/validation.js';

const paymentStatuses = ['initiated', 'submitted', 'pending_verification', 'verified', 'rejected', 'failed'];
const invoiceStatuses = ['unpaid', 'pending_verification', 'paid', 'cancelled'];

function queryText(value, field, maxLength) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !value.trim() || value.length > maxLength) throw new HttpError(400, `Filter ${field} tidak valid`, 'INVALID_FILTER');
  return value.trim();
}

function queryDate(value, field, required = false) {
  if (value === undefined && !required) return undefined;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new HttpError(400, `Filter ${field} harus memakai format YYYY-MM-DD`, 'INVALID_FILTER');
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (value.slice(0, 4) < '1000' || Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new HttpError(400, `Filter ${field} tidak valid`, 'INVALID_FILTER');
  }
  return value;
}

function pagination(query) {
  const { page, limit, offset } = validatePagination(query);
  return { page, limit, offset };
}

export async function paymentReport(query) {
  const unknown = Object.keys(query).filter((key) => !['from', 'to', 'gradeName', 'paymentMethodId', 'status', 'page', 'limit'].includes(key));
  if (unknown.length) throw new HttpError(400, 'Filter tidak dikenal', 'INVALID_FILTER');
  const from = queryDate(query.from, 'from', true);
  const to = queryDate(query.to, 'to', true);
  if (from > to) throw new HttpError(400, 'Rentang tanggal tidak valid', 'INVALID_DATE_RANGE');
  const gradeName = queryText(query.gradeName, 'gradeName', 32);
  const paymentMethodId = query.paymentMethodId === undefined ? undefined : requirePositiveId(query.paymentMethodId, 'paymentMethodId');
  const status = query.status;
  if (status !== undefined && (typeof status !== 'string' || !paymentStatuses.includes(status))) throw new HttpError(400, 'Filter status tidak valid', 'INVALID_FILTER');
  const pageInfo = pagination(query);
  const result = await getPaymentsReport({ from, to, gradeName, paymentMethodId, status, ...pageInfo });
  return { ...result, meta: { page: pageInfo.page, limit: pageInfo.limit, totalItems: result.totalItems, totalPages: Math.ceil(result.totalItems / pageInfo.limit) } };
}

export async function invoiceReport(query) {
  const unknown = Object.keys(query).filter((key) => !['from', 'to', 'gradeName', 'status', 'page', 'limit'].includes(key));
  if (unknown.length) throw new HttpError(400, 'Filter tidak dikenal', 'INVALID_FILTER');
  const from = queryDate(query.from, 'from');
  const to = queryDate(query.to, 'to');
  if (from && to && from > to) throw new HttpError(400, 'Rentang tanggal tidak valid', 'INVALID_DATE_RANGE');
  const gradeName = queryText(query.gradeName, 'gradeName', 32);
  const status = query.status;
  if (status !== undefined && (typeof status !== 'string' || !invoiceStatuses.includes(status))) throw new HttpError(400, 'Filter status tidak valid', 'INVALID_FILTER');
  const pageInfo = pagination(query);
  const result = await getInvoicesReport({ from, to, gradeName, status, ...pageInfo });
  return { ...result, meta: { page: pageInfo.page, limit: pageInfo.limit, totalItems: result.totalItems, totalPages: Math.ceil(result.totalItems / pageInfo.limit) } };
}
