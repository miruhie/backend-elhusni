import { randomBytes } from 'node:crypto';
import { pool } from '../config/database.js';
import { HttpError } from '../utils/http.js';

function dateTime(value) {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  return new Date(`${String(value).replace(' ', 'T')}Z`).toISOString();
}

function mapPayment(row) {
  return {
    paymentId: Number(row.payment_id),
    paymentReference: row.payment_reference,
    amountPaid: String(row.amount_paid),
    paymentStatus: row.payment_status,
    paidAt: dateTime(row.paid_at),
    createdAt: dateTime(row.payment_created_at),
    rejectionReason: row.rejection_reason,
    hasProof: Boolean(row.proof_storage_key),
    invoice: {
      invoiceId: Number(row.invoice_id), invoiceNumber: row.invoice_number,
      title: row.invoice_title, billingPeriod: row.billing_period,
      amountDue: String(row.amount_due), invoiceStatus: row.invoice_status
    },
    student: {
      studentId: Number(row.student_id), studentNumber: row.student_number,
      fullName: row.student_name, gradeName: row.grade_name
    },
    paymentMethod: row.payment_method_id === null ? null : {
      paymentMethodId: Number(row.payment_method_id), methodCode: row.method_code,
      displayName: row.method_display_name
    }
  };
}

const paymentSelect = `SELECT p.payment_id, p.payment_reference, p.invoice_id, p.amount_paid,
                              p.payment_status, p.paid_at, p.created_at AS payment_created_at, p.rejection_reason,
                              p.proof_storage_key, i.invoice_number, i.title AS invoice_title,
                              i.billing_period, i.amount_due, i.invoice_status,
                              s.student_id, s.student_number, s.full_name AS student_name, s.grade_name,
                              pm.payment_method_id, pm.method_code, pm.display_name AS method_display_name
                         FROM payments p JOIN invoices i ON i.invoice_id = p.invoice_id
                         JOIN students s ON s.student_id = i.student_id
                         LEFT JOIN payment_methods pm ON pm.payment_method_id = p.payment_method_id`;

export async function listPayments({ status, studentId, from, to, userId, isParent, limit, offset }) {
  const conditions = [];
  const values = [];
  if (isParent) { conditions.push('s.parent_user_id = ?'); values.push(userId); }
  if (status) { conditions.push('p.payment_status = ?'); values.push(status); }
  if (studentId !== undefined) { conditions.push('s.student_id = ?'); values.push(studentId); }
  if (from) { conditions.push('DATE(COALESCE(p.paid_at, p.created_at)) >= ?'); values.push(from); }
  if (to) { conditions.push('DATE(COALESCE(p.paid_at, p.created_at)) <= ?'); values.push(to); }
  const where = conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '';
  const [[count]] = await pool.execute(
    `SELECT COUNT(*) AS total_items FROM payments p JOIN invoices i ON i.invoice_id = p.invoice_id
       JOIN students s ON s.student_id = i.student_id${where}`, values
  );
  const [rows] = await pool.execute(
    `${paymentSelect}${where} ORDER BY COALESCE(p.paid_at, p.created_at) DESC, p.payment_id DESC LIMIT ? OFFSET ?`,
    [...values, limit, offset]
  );
  return { items: rows.map(mapPayment), totalItems: Number(count.total_items) };
}

export async function findPayment(paymentId, { userId, isParent }) {
  const conditions = ['p.payment_id = ?'];
  const values = [paymentId];
  if (isParent) { conditions.push('s.parent_user_id = ?'); values.push(userId); }
  const [rows] = await pool.execute(`${paymentSelect} WHERE ${conditions.join(' AND ')} LIMIT 1`, values);
  return rows[0] ? mapPayment(rows[0]) : null;
}

async function audit(connection, actorId, actionCode, paymentId, changedFields) {
  await connection.execute(
    'INSERT INTO audit_logs (user_id, action_code, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
    [actorId, actionCode, 'payment', paymentId, JSON.stringify({ changedFields })]
  );
}

export async function createPaymentInstruction(invoiceId, paymentMethodId, parentUserId) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [invoices] = await connection.execute(
      `SELECT i.invoice_id, i.invoice_status, i.amount_due, s.parent_user_id
         FROM invoices i JOIN students s ON s.student_id = i.student_id
        WHERE i.invoice_id = ? FOR UPDATE`, [invoiceId]
    );
    if (!invoices.length || Number(invoices[0].parent_user_id) !== parentUserId) {
      throw new HttpError(404, 'Tagihan tidak ditemukan', 'INVOICE_NOT_FOUND');
    }
    const invoice = invoices[0];
    if (invoice.invoice_status !== 'unpaid') {
      throw new HttpError(409, 'Tagihan tidak tersedia untuk pembayaran', 'INVOICE_NOT_PAYABLE');
    }
    const [activePayments] = await connection.execute(
      `SELECT payment_id FROM payments
        WHERE invoice_id = ? AND payment_status IN ('initiated','submitted','pending_verification')
        LIMIT 1 FOR UPDATE`, [invoiceId]
    );
    if (activePayments.length) throw new HttpError(409, 'Instruksi pembayaran aktif sudah tersedia', 'PAYMENT_ALREADY_ACTIVE');
    const [methods] = await connection.execute(
      'SELECT payment_method_id, method_code, display_name FROM payment_methods WHERE payment_method_id = ? AND is_enabled = TRUE FOR UPDATE',
      [paymentMethodId]
    );
    if (!methods.length) throw new HttpError(422, 'Metode pembayaran tidak tersedia', 'INVALID_PAYMENT_METHOD');
    const paymentReference = `PAY-${new Date().getUTCFullYear()}-${randomBytes(5).toString('hex').toUpperCase()}`;
    const [result] = await connection.execute(
      `INSERT INTO payments (payment_reference, invoice_id, payment_method_id, amount_paid, payment_status)
       VALUES (?, ?, ?, ?, 'initiated')`,
      [paymentReference, invoiceId, paymentMethodId, invoice.amount_due]
    );
    await audit(connection, parentUserId, 'payment.initiated', result.insertId,
      ['invoiceId', 'paymentMethodId', 'amountPaid']);
    await connection.commit();
    return {
      paymentId: Number(result.insertId), paymentReference, invoiceId,
      amountPaid: String(invoice.amount_due), paymentStatus: 'initiated',
      paymentMethod: { methodCode: methods[0].method_code, displayName: methods[0].display_name }
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}

export async function submitPaymentProof(paymentId, parentUserId, storageKey, fileName) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      `SELECT p.payment_id, p.invoice_id, p.payment_status, p.proof_storage_key,
              i.invoice_status, s.parent_user_id
         FROM payments p JOIN invoices i ON i.invoice_id = p.invoice_id
         JOIN students s ON s.student_id = i.student_id
        WHERE p.payment_id = ? FOR UPDATE`, [paymentId]
    );
    if (!rows.length || Number(rows[0].parent_user_id) !== parentUserId) {
      throw new HttpError(404, 'Pembayaran tidak ditemukan', 'PAYMENT_NOT_FOUND');
    }
    const payment = rows[0];
    if (!['initiated', 'rejected'].includes(payment.payment_status) || payment.invoice_status !== 'unpaid') {
      throw new HttpError(409, 'Pembayaran tidak dapat menerima bukti pada status ini', 'PAYMENT_NOT_SUBMITTABLE');
    }
    const [otherActive] = await connection.execute(
      `SELECT payment_id FROM payments
        WHERE invoice_id = ? AND payment_id <> ?
          AND payment_status IN ('initiated','submitted','pending_verification')
        LIMIT 1 FOR UPDATE`, [payment.invoice_id, paymentId]
    );
    if (otherActive.length) throw new HttpError(409, 'Tagihan memiliki instruksi pembayaran aktif lain', 'PAYMENT_ALREADY_ACTIVE');
    const paidAt = new Date().toISOString().slice(0, 19).replace('T', ' ');
    await connection.execute(
      `UPDATE payments SET payment_status = 'pending_verification', proof_file_name = ?,
              proof_storage_key = ?, paid_at = ?, rejection_reason = NULL
        WHERE payment_id = ?`, [fileName, storageKey, paidAt, paymentId]
    );
    await connection.execute(
      `UPDATE invoices SET invoice_status = 'pending_verification' WHERE invoice_id = ?`, [payment.invoice_id]
    );
    await audit(connection, parentUserId, 'payment.proof_submitted', paymentId, ['proof', 'paymentStatus']);
    await connection.commit();
    return { oldStorageKey: payment.proof_storage_key, paymentStatus: 'pending_verification' };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}

async function lockPayment(connection, paymentId) {
  const [rows] = await connection.execute(
    `SELECT p.payment_id, p.payment_reference, p.invoice_id, p.payment_status, p.rejection_reason,
            i.invoice_status
       FROM payments p JOIN invoices i ON i.invoice_id = p.invoice_id
      WHERE p.payment_id = ? FOR UPDATE`, [paymentId]
  );
  if (!rows.length) throw new HttpError(404, 'Pembayaran tidak ditemukan', 'PAYMENT_NOT_FOUND');
  return rows[0];
}

export async function approvePayment(paymentId, adminId) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const payment = await lockPayment(connection, paymentId);
    if (payment.payment_status === 'verified') {
      const [receipts] = await connection.execute(
        'SELECT receipt_number FROM receipts WHERE payment_id = ? LIMIT 1', [paymentId]
      );
      if (!receipts.length) throw new HttpError(409, 'Kuitansi pembayaran tidak tersedia', 'RECEIPT_MISSING');
      await connection.commit();
      return { paymentId, paymentReference: payment.payment_reference, paymentStatus: 'verified', invoiceId: Number(payment.invoice_id), invoiceStatus: 'paid', receiptNumber: receipts[0].receipt_number };
    }
    if (payment.payment_status !== 'pending_verification' || payment.invoice_status !== 'pending_verification') {
      throw new HttpError(409, 'Pembayaran tidak berada dalam antrean verifikasi', 'PAYMENT_NOT_PENDING');
    }
    const verifiedAt = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const receiptNumber = `EH-${new Date().getUTCFullYear()}-${randomBytes(5).toString('hex').toUpperCase()}`;
    await connection.execute(
      `UPDATE payments SET payment_status = 'verified', verified_by = ?, verified_at = ? WHERE payment_id = ?`,
      [adminId, verifiedAt, paymentId]
    );
    await connection.execute("UPDATE invoices SET invoice_status = 'paid' WHERE invoice_id = ?", [payment.invoice_id]);
    await connection.execute(
      'INSERT INTO receipts (receipt_number, payment_id, issued_at) VALUES (?, ?, ?)',
      [receiptNumber, paymentId, verifiedAt]
    );
    await audit(connection, adminId, 'payment.verified', paymentId, ['paymentStatus', 'invoiceStatus', 'receipt']);
    await connection.commit();
    return { paymentId, paymentReference: payment.payment_reference, paymentStatus: 'verified', invoiceId: Number(payment.invoice_id), invoiceStatus: 'paid', receiptNumber };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}

export async function rejectPayment(paymentId, adminId, reason) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const payment = await lockPayment(connection, paymentId);
    if (payment.payment_status === 'rejected' && payment.rejection_reason === reason) {
      await connection.commit();
      return { paymentId, paymentReference: payment.payment_reference, paymentStatus: 'rejected', invoiceId: Number(payment.invoice_id), invoiceStatus: 'unpaid', rejectionReason: reason };
    }
    if (payment.payment_status !== 'pending_verification' || payment.invoice_status !== 'pending_verification') {
      throw new HttpError(409, 'Pembayaran tidak berada dalam antrean verifikasi', 'PAYMENT_NOT_PENDING');
    }
    const verifiedAt = new Date().toISOString().slice(0, 19).replace('T', ' ');
    await connection.execute(
      `UPDATE payments SET payment_status = 'rejected', verified_by = ?, verified_at = ?, rejection_reason = ?
        WHERE payment_id = ?`, [adminId, verifiedAt, reason, paymentId]
    );
    await connection.execute("UPDATE invoices SET invoice_status = 'unpaid' WHERE invoice_id = ?", [payment.invoice_id]);
    await audit(connection, adminId, 'payment.rejected', paymentId, ['paymentStatus', 'rejectionReason', 'invoiceStatus']);
    await connection.commit();
    return { paymentId, paymentReference: payment.payment_reference, paymentStatus: 'rejected', invoiceId: Number(payment.invoice_id), invoiceStatus: 'unpaid', rejectionReason: reason };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}

export async function findPaymentProof(paymentId, { userId, isParent }) {
  const conditions = ['p.payment_id = ?'];
  const values = [paymentId];
  if (isParent) { conditions.push('s.parent_user_id = ?'); values.push(userId); }
  const [rows] = await pool.execute(
    `SELECT p.proof_storage_key FROM payments p JOIN invoices i ON i.invoice_id = p.invoice_id
       JOIN students s ON s.student_id = i.student_id WHERE ${conditions.join(' AND ')} LIMIT 1`, values
  );
  if (!rows.length) throw new HttpError(404, 'Pembayaran tidak ditemukan', 'PAYMENT_NOT_FOUND');
  if (!rows[0].proof_storage_key) throw new HttpError(404, 'Bukti pembayaran belum tersedia', 'PROOF_NOT_FOUND');
  return rows[0].proof_storage_key;
}
