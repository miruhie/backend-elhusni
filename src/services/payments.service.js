import {
  approvePayment, createPaymentInstruction, findPayment, findPaymentProof,
  listPayments, rejectPayment, submitPaymentProof
} from '../repositories/payments.repository.js';
import { HttpError } from '../utils/http.js';
import { deleteProof, inspectProof, storeProof } from '../utils/proofStorage.js';
import { ensureObjectBody, invalid, rejectUnknownFields, requiredText, requirePositiveId, validatePagination } from '../utils/validation.js';

const statuses = ['initiated', 'submitted', 'pending_verification', 'verified', 'rejected', 'failed'];

function queryDate(value, field) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new HttpError(400, `Filter ${field} harus memakai format YYYY-MM-DD`, 'INVALID_FILTER');
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (value.slice(0, 4) < '1000' || Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new HttpError(400, `Filter ${field} tidak valid`, 'INVALID_FILTER');
  }
  return value;
}

export async function getPayments(query, auth) {
  const unknown = Object.keys(query).filter((key) => !['status', 'studentId', 'from', 'to', 'page', 'limit'].includes(key));
  if (unknown.length) throw new HttpError(400, 'Filter tidak dikenal', 'INVALID_FILTER');
  const { page, limit, offset } = validatePagination(query);
  const status = query.status;
  if (status !== undefined && (typeof status !== 'string' || !statuses.includes(status))) {
    throw new HttpError(400, 'Filter status tidak valid', 'INVALID_FILTER');
  }
  const studentId = query.studentId === undefined ? undefined : requirePositiveId(query.studentId, 'studentId');
  const from = queryDate(query.from, 'from');
  const to = queryDate(query.to, 'to');
  if (from && to && from > to) throw new HttpError(400, 'Rentang tanggal tidak valid', 'INVALID_DATE_RANGE');
  const result = await listPayments({ status, studentId, from, to, userId: auth.userId, isParent: auth.role === 'parent', limit, offset });
  return { items: result.items, meta: { page, limit, totalItems: result.totalItems, totalPages: Math.ceil(result.totalItems / limit) } };
}

export async function getPayment(id, auth) {
  const payment = await findPayment(requirePositiveId(id, 'paymentId'), { userId: auth.userId, isParent: auth.role === 'parent' });
  if (!payment) throw new HttpError(404, 'Pembayaran tidak ditemukan', 'PAYMENT_NOT_FOUND');
  return payment;
}

export async function initiatePayment(invoiceId, body, userId) {
  ensureObjectBody(body);
  rejectUnknownFields(body, ['paymentMethodId']);
  return createPaymentInstruction(
    requirePositiveId(invoiceId, 'invoiceId'), requirePositiveId(body.paymentMethodId, 'paymentMethodId'), userId
  );
}

export async function submitProof(paymentId, userId, file) {
  const id = requirePositiveId(paymentId, 'paymentId');
  const detectedType = inspectProof(file.buffer);
  const stored = await storeProof(file.buffer, detectedType);
  try {
    const result = await submitPaymentProof(id, userId, stored.storageKey, stored.fileName);
    if (result.oldStorageKey) {
      try { await deleteProof(result.oldStorageKey); }
      catch (error) { console.error('Old proof cleanup failed', { code: error.code || 'UNKNOWN' }); }
    }
    return { paymentId: id, paymentStatus: result.paymentStatus, proofAvailable: true };
  } catch (error) {
    try { await deleteProof(stored.storageKey); }
    catch (cleanupError) { console.error('Proof cleanup failed', { code: cleanupError.code || 'UNKNOWN' }); }
    throw error;
  }
}

export async function verifyPayment(paymentId, body, adminId) {
  ensureObjectBody(body);
  rejectUnknownFields(body, ['decision']);
  if (body.decision !== 'approve') invalid([{ field: 'decision', message: 'Keputusan harus approve' }]);
  return approvePayment(requirePositiveId(paymentId, 'paymentId'), adminId);
}

export async function rejectPaymentRequest(paymentId, body, adminId) {
  ensureObjectBody(body);
  rejectUnknownFields(body, ['reason']);
  const reason = requiredText(body.reason, 'reason', 500);
  return rejectPayment(requirePositiveId(paymentId, 'paymentId'), adminId, reason);
}

export async function getPaymentProof(paymentId, auth) {
  return findPaymentProof(requirePositiveId(paymentId, 'paymentId'), { userId: auth.userId, isParent: auth.role === 'parent' });
}
