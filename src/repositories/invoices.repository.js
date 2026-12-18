import { randomBytes } from 'node:crypto';
import { pool } from '../config/database.js';
import { HttpError } from '../utils/http.js';

function dateOnly(value) {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

function dateTime(value) {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  return new Date(`${String(value).replace(' ', 'T')}Z`).toISOString();
}

function mapInvoice(row) {
  const paymentStatus = row.derived_payment_status || (row.invoice_status === 'paid' ? 'paid' : row.invoice_status === 'pending_verification' ? 'pending_verification' : row.invoice_status === 'cancelled' ? 'cancelled' : 'waiting');
  return {
    invoiceId: Number(row.invoice_id),
    invoiceNumber: row.invoice_number,
    student: {
      studentId: Number(row.student_id), studentNumber: row.student_number, fullName: row.student_name
    },
    title: row.title,
    billingPeriod: row.billing_period,
    academicYear: row.academic_year,
    amountDue: String(row.amount_due),
    dueDate: dateOnly(row.due_date),
    invoiceStatus: row.invoice_status,
    paymentStatus,
    paymentStatusLabel: ({ waiting: 'Menunggu', pending_verification: 'Menunggu Verifikasi', paid: 'Lunas', overdue: 'Menunggak', cancelled: 'Dibatalkan' })[paymentStatus]
  };
}

const invoiceSelect = `SELECT i.invoice_id, i.invoice_number, i.student_id, s.student_number,
                              s.full_name AS student_name, i.title, i.billing_period,
                              i.academic_year, i.amount_due, i.due_date, i.invoice_status,
                              CASE WHEN i.invoice_status = 'unpaid' AND i.due_date < UTC_DATE() THEN 'overdue'
                                   WHEN i.invoice_status = 'unpaid' THEN 'waiting'
                                   WHEN i.invoice_status = 'pending_verification' THEN 'pending_verification'
                                   WHEN i.invoice_status = 'paid' THEN 'paid' ELSE 'cancelled' END AS derived_payment_status
                         FROM invoices i JOIN students s ON s.student_id = i.student_id`;

export async function listInvoices({ studentId, status, period, from, to, userId, isParent, limit, offset }) {
  const conditions = [];
  const values = [];
  if (isParent) { conditions.push('s.parent_user_id = ?'); values.push(userId); }
  if (studentId !== undefined) { conditions.push('i.student_id = ?'); values.push(studentId); }
  if (status) { conditions.push('i.invoice_status = ?'); values.push(status); }
  if (period) { conditions.push('i.billing_period = ?'); values.push(period); }
  if (from) { conditions.push('i.due_date >= ?'); values.push(from); }
  if (to) { conditions.push('i.due_date <= ?'); values.push(to); }
  const where = conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '';
  const [[count]] = await pool.execute(
    `SELECT COUNT(*) AS total_items FROM invoices i JOIN students s ON s.student_id = i.student_id${where}`,
    values
  );
  const [rows] = await pool.execute(
    `${invoiceSelect}${where} ORDER BY i.due_date DESC, i.invoice_id DESC LIMIT ? OFFSET ?`,
    [...values, limit, offset]
  );
  return { items: rows.map(mapInvoice), totalItems: Number(count.total_items) };
}

export async function findInvoice(invoiceId, { userId, isParent }) {
  const conditions = ['i.invoice_id = ?'];
  const values = [invoiceId];
  if (isParent) { conditions.push('s.parent_user_id = ?'); values.push(userId); }
  const [rows] = await pool.execute(`${invoiceSelect} WHERE ${conditions.join(' AND ')} LIMIT 1`, values);
  return rows[0] ? mapInvoice(rows[0]) : null;
}

async function audit(connection, actorId, actionCode, invoiceId, changedFields) {
  await connection.execute(
    'INSERT INTO audit_logs (user_id, action_code, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
    [actorId, actionCode, 'invoice', invoiceId, JSON.stringify({ changedFields })]
  );
}

export async function createInvoice(input, actorId) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [students] = await connection.execute(
      'SELECT student_id, student_status FROM students WHERE student_id = ? FOR UPDATE', [input.studentId]
    );
    if (!students.length) throw new HttpError(422, 'Siswa tidak ditemukan', 'INVALID_STUDENT');
    if (students[0].student_status !== 'active') throw new HttpError(422, 'Tagihan hanya dapat dibuat untuk siswa aktif', 'STUDENT_NOT_ACTIVE');
    const year = new Date().getUTCFullYear();
    const invoiceNumber = `INV-${year}-${randomBytes(5).toString('hex').toUpperCase()}`;
    const [result] = await connection.execute(
      `INSERT INTO invoices (invoice_number, student_id, title, billing_period, academic_year, amount_due, due_date, invoice_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'unpaid')`,
      [invoiceNumber, input.studentId, input.title, input.billingPeriod, input.academicYear, input.amountDue, input.dueDate]
    );
    await audit(connection, actorId, 'invoice.created', result.insertId,
      ['studentId', 'title', 'billingPeriod', 'academicYear', 'amountDue', 'dueDate']);
    const [rows] = await connection.execute(`${invoiceSelect} WHERE i.invoice_id = ?`, [result.insertId]);
    await connection.commit();
    return mapInvoice(rows[0]);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}

export async function updateInvoice(invoiceId, changes, actorId) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      'SELECT invoice_status FROM invoices WHERE invoice_id = ? FOR UPDATE', [invoiceId]
    );
    if (!rows.length) throw new HttpError(404, 'Tagihan tidak ditemukan', 'INVOICE_NOT_FOUND');
    if (rows[0].invoice_status !== 'unpaid') {
      const code = rows[0].invoice_status === 'paid' ? 'INVOICE_ALREADY_PAID' : 'INVOICE_NOT_EDITABLE';
      throw new HttpError(409, rows[0].invoice_status === 'paid' ? 'Tagihan sudah lunas' : 'Status tagihan tidak dapat diubah', code);
    }
    const columns = { title: 'title', amountDue: 'amount_due', dueDate: 'due_date' };
    const keys = Object.keys(changes);
    const set = keys.map((key) => `${columns[key]} = ?`).join(', ');
    await connection.execute(`UPDATE invoices SET ${set} WHERE invoice_id = ?`, [...keys.map((key) => changes[key]), invoiceId]);
    await audit(connection, actorId, 'invoice.updated', invoiceId, keys);
    const [updated] = await connection.execute(`${invoiceSelect} WHERE i.invoice_id = ?`, [invoiceId]);
    await connection.commit();
    return mapInvoice(updated[0]);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}

export async function cancelInvoice(invoiceId, actorId) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      'SELECT invoice_status FROM invoices WHERE invoice_id = ? FOR UPDATE', [invoiceId]
    );
    if (!rows.length) throw new HttpError(404, 'Tagihan tidak ditemukan', 'INVOICE_NOT_FOUND');
    if (rows[0].invoice_status !== 'unpaid') {
      const code = rows[0].invoice_status === 'paid' ? 'INVOICE_ALREADY_PAID' : 'INVOICE_NOT_CANCELLABLE';
      throw new HttpError(409, rows[0].invoice_status === 'paid' ? 'Tagihan sudah lunas' : 'Status tagihan tidak dapat dibatalkan', code);
    }
    await connection.execute("UPDATE invoices SET invoice_status = 'cancelled' WHERE invoice_id = ?", [invoiceId]);
    await audit(connection, actorId, 'invoice.cancelled', invoiceId, ['invoiceStatus']);
    await connection.commit();
    return { invoiceId, invoiceStatus: 'cancelled' };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}

export async function listStudentPaymentHistory(studentId, { userId, isParent, limit, offset }) {
  const studentConditions = ['student_id = ?'];
  const studentValues = [studentId];
  if (isParent) { studentConditions.push('parent_user_id = ?'); studentValues.push(userId); }
  const [students] = await pool.execute(
    `SELECT student_id FROM students WHERE ${studentConditions.join(' AND ')} LIMIT 1`, studentValues
  );
  if (!students.length) throw new HttpError(404, 'Siswa tidak ditemukan', 'STUDENT_NOT_FOUND');
  const [[count]] = await pool.execute(
    `SELECT COUNT(*) AS total_items FROM invoices i LEFT JOIN payments p ON p.invoice_id = i.invoice_id
      WHERE i.student_id = ?`, [studentId]
  );
  const [rows] = await pool.execute(
    `SELECT i.invoice_id, i.invoice_number, i.title, i.billing_period, i.amount_due, i.invoice_status, i.due_date,
            CASE WHEN i.invoice_status = 'unpaid' AND i.due_date < UTC_DATE() THEN 'overdue'
                 WHEN i.invoice_status = 'unpaid' THEN 'waiting'
                 WHEN i.invoice_status = 'pending_verification' THEN 'pending_verification'
                 WHEN i.invoice_status = 'paid' THEN 'paid' ELSE 'cancelled' END AS derived_payment_status,
            p.payment_id, p.payment_reference, p.amount_paid, p.payment_status, p.paid_at
       FROM invoices i LEFT JOIN payments p ON p.invoice_id = i.invoice_id
      WHERE i.student_id = ?
      ORDER BY COALESCE(p.paid_at, p.created_at, i.created_at) DESC, i.invoice_id DESC, p.payment_id DESC
      LIMIT ? OFFSET ?`, [studentId, limit, offset]
  );
  return {
    items: rows.map((row) => ({
      invoiceId: Number(row.invoice_id), invoiceNumber: row.invoice_number, title: row.title,
      billingPeriod: row.billing_period, amountDue: String(row.amount_due), invoiceStatus: row.invoice_status,
      dueDate: dateOnly(row.due_date), paymentStatus: row.derived_payment_status,
      paymentStatusLabel: ({ waiting: 'Menunggu', pending_verification: 'Menunggu Verifikasi', paid: 'Lunas', overdue: 'Menunggak', cancelled: 'Dibatalkan' })[row.derived_payment_status],
      payment: row.payment_id === null ? null : {
        paymentId: Number(row.payment_id), paymentReference: row.payment_reference,
        amountPaid: String(row.amount_paid), paymentStatus: row.payment_status, paidAt: dateTime(row.paid_at)
      }
    })),
    totalItems: Number(count.total_items)
  };
}
