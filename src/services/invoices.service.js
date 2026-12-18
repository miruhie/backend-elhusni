import { cancelInvoice, createInvoice, findInvoice, listInvoices, listStudentPaymentHistory, updateInvoice } from '../repositories/invoices.repository.js';
import { HttpError } from '../utils/http.js';
import { ensureObjectBody, invalid, rejectUnknownFields, requiredText, requirePositiveId, validatePagination } from '../utils/validation.js';

const statuses = ['unpaid', 'pending_verification', 'paid', 'cancelled'];

function queryText(value, field, maxLength) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || value.length > maxLength) throw new HttpError(400, `Filter ${field} tidak valid`, 'INVALID_FILTER');
  return value.trim() || undefined;
}

function validDate(value, field, allowNull = false, statusCode = 422) {
  if (allowNull && value === null) return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    if (statusCode === 400) throw new HttpError(400, `Filter ${field} harus memakai format YYYY-MM-DD`, 'INVALID_FILTER');
    invalid([{ field, message: 'Gunakan format tanggal YYYY-MM-DD' }]);
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (value.slice(0, 4) < '1000' || Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value) {
    if (statusCode === 400) throw new HttpError(400, `Filter ${field} tidak valid`, 'INVALID_FILTER');
    invalid([{ field, message: 'Tanggal tidak valid' }]);
  }
  return value;
}

function amount(value) {
  if (typeof value !== 'string' || !/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(value)) {
    invalid([{ field: 'amountDue', message: 'Gunakan angka desimal positif dengan maksimal dua digit pecahan' }]);
  }
  const [whole, fraction = ''] = value.split('.');
  if (Number(whole) === 0 && Number(fraction || 0) === 0) {
    invalid([{ field: 'amountDue', message: 'Nominal harus lebih dari 0' }]);
  }
  return `${whole}.${fraction.padEnd(2, '0')}`;
}

export async function getInvoices(query, auth) {
  const unknown = Object.keys(query).filter((key) => !['studentId', 'status', 'period', 'from', 'to', 'page', 'limit'].includes(key));
  if (unknown.length) throw new HttpError(400, 'Filter tidak dikenal', 'INVALID_FILTER');
  const { page, limit, offset } = validatePagination(query);
  const studentId = query.studentId === undefined ? undefined : requirePositiveId(query.studentId, 'studentId');
  const status = queryText(query.status, 'status', 32);
  if (status && !statuses.includes(status)) throw new HttpError(400, 'Filter status tidak valid', 'INVALID_FILTER');
  const period = queryText(query.period, 'period', 40);
  const from = query.from === undefined ? undefined : validDate(query.from, 'from', false, 400);
  const to = query.to === undefined ? undefined : validDate(query.to, 'to', false, 400);
  if (from && to && from > to) throw new HttpError(400, 'Rentang tanggal tidak valid', 'INVALID_DATE_RANGE');
  const result = await listInvoices({ studentId, status, period, from, to, userId: auth.userId, isParent: auth.role === 'parent', limit, offset });
  return { items: result.items, meta: { page, limit, totalItems: result.totalItems, totalPages: Math.ceil(result.totalItems / limit) } };
}

export async function getInvoice(id, auth) {
  const invoice = await findInvoice(requirePositiveId(id, 'invoiceId'), { userId: auth.userId, isParent: auth.role === 'parent' });
  if (!invoice) throw new HttpError(404, 'Tagihan tidak ditemukan', 'INVOICE_NOT_FOUND');
  return invoice;
}

export async function addInvoice(body, actorId) {
  ensureObjectBody(body);
  rejectUnknownFields(body, ['studentId', 'title', 'billingPeriod', 'academicYear', 'amountDue', 'dueDate']);
  const input = {
    studentId: requirePositiveId(body.studentId, 'studentId'),
    title: requiredText(body.title, 'title', 160),
    billingPeriod: requiredText(body.billingPeriod, 'billingPeriod', 40),
    academicYear: requiredText(body.academicYear, 'academicYear', 20),
    amountDue: amount(body.amountDue),
    dueDate: body.dueDate === undefined ? null : validDate(body.dueDate, 'dueDate', true)
  };
  return createInvoice(input, actorId);
}

export async function editInvoice(id, body, actorId) {
  const invoiceId = requirePositiveId(id, 'invoiceId');
  ensureObjectBody(body);
  rejectUnknownFields(body, ['title', 'amountDue', 'dueDate']);
  const changes = {};
  if (Object.hasOwn(body, 'title')) changes.title = requiredText(body.title, 'title', 160);
  if (Object.hasOwn(body, 'amountDue')) changes.amountDue = amount(body.amountDue);
  if (Object.hasOwn(body, 'dueDate')) changes.dueDate = validDate(body.dueDate, 'dueDate', true);
  if (!Object.keys(changes).length) invalid([{ field: 'body', message: 'Minimal satu field harus diubah' }]);
  return updateInvoice(invoiceId, changes, actorId);
}

export async function removeInvoice(id, actorId) {
  return cancelInvoice(requirePositiveId(id, 'invoiceId'), actorId);
}

export async function getStudentPaymentHistory(studentId, query, auth) {
  const { page, limit, offset } = validatePagination(query);
  const unknown = Object.keys(query).filter((key) => !['page', 'limit'].includes(key));
  if (unknown.length) throw new HttpError(400, 'Filter tidak dikenal', 'INVALID_FILTER');
  const result = await listStudentPaymentHistory(
    requirePositiveId(studentId, 'studentId'),
    { userId: auth.userId, isParent: auth.role === 'parent', limit, offset }
  );
  return { items: result.items, meta: { page, limit, totalItems: result.totalItems, totalPages: Math.ceil(result.totalItems / limit) } };
}
