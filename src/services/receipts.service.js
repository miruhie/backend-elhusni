import { findReceipt, listReceipts } from '../repositories/receipts.repository.js';
import { HttpError } from '../utils/http.js';
import { requirePositiveId, validatePagination } from '../utils/validation.js';

function queryDate(value, field) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new HttpError(400, `Filter ${field} harus memakai format YYYY-MM-DD`, 'INVALID_FILTER');
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (value.slice(0, 4) < '1000' || Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new HttpError(400, `Filter ${field} tidak valid`, 'INVALID_FILTER');
  }
  return value;
}

export async function getReceipts(query, auth) {
  const unknown = Object.keys(query).filter((key) => !['studentId', 'from', 'to', 'page', 'limit'].includes(key));
  if (unknown.length) throw new HttpError(400, 'Filter tidak dikenal', 'INVALID_FILTER');
  const { page, limit, offset } = validatePagination(query);
  const studentId = query.studentId === undefined ? undefined : requirePositiveId(query.studentId, 'studentId');
  const from = queryDate(query.from, 'from');
  const to = queryDate(query.to, 'to');
  if (from && to && from > to) throw new HttpError(400, 'Rentang tanggal tidak valid', 'INVALID_DATE_RANGE');
  const result = await listReceipts({ studentId, from, to, userId: auth.userId, isParent: auth.role === 'parent', limit, offset });
  return { items: result.items, meta: { page, limit, totalItems: result.totalItems, totalPages: Math.ceil(result.totalItems / limit) } };
}

export async function getReceipt(id, auth) {
  const receipt = await findReceipt(requirePositiveId(id, 'receiptId'), { userId: auth.userId, isParent: auth.role === 'parent' });
  if (!receipt) throw new HttpError(404, 'Kuitansi tidak ditemukan', 'RECEIPT_NOT_FOUND');
  return receipt;
}
