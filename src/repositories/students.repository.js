import { pool } from '../config/database.js';
import { HttpError } from '../utils/http.js';
import { randomBytes } from 'node:crypto';

const studentSelect = `SELECT s.student_id, s.student_number, s.full_name, s.grade_name, s.student_status,
    COALESCE(b.invoice_count, 0) AS invoice_count,
    COALESCE(b.unpaid_count, 0) AS unpaid_count,
    COALESCE(b.pending_count, 0) AS pending_count,
    COALESCE(b.paid_count, 0) AS paid_count,
    COALESCE(b.cancelled_count, 0) AS cancelled_count,
    COALESCE(b.overdue_count, 0) AS overdue_count,
    COALESCE(b.outstanding_amount, 0) AS outstanding_amount,
    CASE WHEN COALESCE(b.overdue_count, 0) > 0 THEN 'overdue'
         WHEN COALESCE(b.unpaid_count, 0) > 0 THEN 'waiting'
         WHEN COALESCE(b.pending_count, 0) > 0 THEN 'pending_verification'
         WHEN COALESCE(b.paid_count, 0) > 0 THEN 'paid'
         ELSE 'waiting' END AS payment_status
  FROM students s
  LEFT JOIN (
    SELECT student_id, COUNT(*) AS invoice_count,
           SUM(invoice_status = 'unpaid') AS unpaid_count,
           SUM(invoice_status = 'pending_verification') AS pending_count,
           SUM(invoice_status = 'paid') AS paid_count,
           SUM(invoice_status = 'cancelled') AS cancelled_count,
           SUM(invoice_status = 'unpaid' AND due_date < UTC_DATE()) AS overdue_count,
           SUM(CASE WHEN invoice_status IN ('unpaid','pending_verification') THEN amount_due ELSE 0 END) AS outstanding_amount
      FROM invoices GROUP BY student_id
  ) b ON b.student_id = s.student_id`;

function mapStudent(row) {
  const paymentStatus = row.payment_status || 'waiting';
  return {
    studentId: Number(row.student_id), studentNumber: row.student_number,
    fullName: row.full_name, gradeName: row.grade_name, studentStatus: row.student_status,
    paymentStatus,
    paymentStatusLabel: ({ waiting: 'Menunggu', pending_verification: 'Menunggu Verifikasi', paid: 'Lunas', overdue: 'Menunggak' })[paymentStatus],
    billingSummary: {
      invoiceCount: Number(row.invoice_count || 0), unpaidInvoiceCount: Number(row.unpaid_count || 0),
      pendingInvoiceCount: Number(row.pending_count || 0), paidInvoiceCount: Number(row.paid_count || 0),
      cancelledInvoiceCount: Number(row.cancelled_count || 0), overdueInvoiceCount: Number(row.overdue_count || 0),
      outstandingAmount: String(row.outstanding_amount ?? '0.00')
    }
  };
}

export async function listStudents({ q, gradeName, status, userId, isParent, limit, offset }) {
  const conditions = [];
  const values = [];
  if (isParent) { conditions.push('s.parent_user_id = ?'); values.push(userId); }
  if (q) { conditions.push('(s.student_number LIKE ? OR s.full_name LIKE ?)'); values.push(`%${q}%`, `%${q}%`); }
  if (gradeName) { conditions.push('s.grade_name = ?'); values.push(gradeName); }
  if (status) { conditions.push('s.student_status = ?'); values.push(status); }
  const where = conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '';
  const [[count]] = await pool.execute(`SELECT COUNT(*) AS total_items FROM students s${where}`, values);
  const [rows] = await pool.execute(
    `${studentSelect}${where} ORDER BY s.student_id DESC LIMIT ? OFFSET ?`,
    [...values, limit, offset]
  );
  return { items: rows.map(mapStudent), totalItems: Number(count.total_items) };
}

export async function findStudent(studentId, { userId, isParent }) {
  const conditions = ['s.student_id = ?'];
  const values = [studentId];
  if (isParent) { conditions.push('s.parent_user_id = ?'); values.push(userId); }
  const [rows] = await pool.execute(
    `${studentSelect} WHERE ${conditions.join(' AND ')} LIMIT 1`, values
  );
  return rows[0] ? mapStudent(rows[0]) : null;
}

async function validateParent(connection, parentUserId) {
  if (parentUserId === null) return;
  const [rows] = await connection.execute(
    "SELECT user_id FROM users WHERE user_id = ? AND role = 'parent' AND is_active = TRUE LIMIT 1",
    [parentUserId]
  );
  if (!rows.length) throw new HttpError(422, 'Akun wali tidak ditemukan atau tidak aktif', 'INVALID_PARENT');
}

async function audit(connection, actorId, actionCode, studentId, changedFields) {
  await connection.execute(
    'INSERT INTO audit_logs (user_id, action_code, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
    [actorId, actionCode, 'student', studentId, JSON.stringify({ changedFields })]
  );
}

export async function createStudent(input, actorId) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await validateParent(connection, input.parentUserId);
    const [result] = await connection.execute(
      `INSERT INTO students (student_number, full_name, grade_name, parent_user_id)
       VALUES (?, ?, ?, ?)`,
      [input.studentNumber, input.fullName, input.gradeName, input.parentUserId]
    );
    await audit(connection, actorId, 'student.created', result.insertId, ['studentNumber', 'fullName', 'gradeName', 'parentUserId']);
    if (input.initialInvoice) {
      const [settings] = await connection.execute('SELECT payment_due_days FROM bimbel_settings ORDER BY bimbel_setting_id LIMIT 1');
      const dueDays = settings.length ? Number(settings[0].payment_due_days) : 10;
      const invoiceNumber = `INV-${new Date().getUTCFullYear()}-${randomBytes(5).toString('hex').toUpperCase()}`;
      const [invoice] = await connection.execute(
        `INSERT INTO invoices (invoice_number, student_id, title, billing_period, academic_year, amount_due, due_date, invoice_status)
         VALUES (?, ?, ?, ?, ?, ?, COALESCE(?, DATE_ADD(UTC_DATE(), INTERVAL ? DAY)), 'unpaid')`,
        [invoiceNumber, result.insertId, input.initialInvoice.title, input.initialInvoice.billingPeriod,
          input.initialInvoice.academicYear, input.initialInvoice.amountDue, input.initialInvoice.dueDate, dueDays]
      );
      await audit(connection, actorId, 'invoice.created', invoice.insertId, ['initialInvoice']);
    }
    const [rows] = await connection.execute(`${studentSelect} WHERE s.student_id = ?`, [result.insertId]);
    await connection.commit();
    return mapStudent(rows[0]);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}

export async function updateStudent(studentId, changes, actorId) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [existing] = await connection.execute(
      'SELECT student_id FROM students WHERE student_id = ? FOR UPDATE', [studentId]
    );
    if (!existing.length) throw new HttpError(404, 'Siswa tidak ditemukan', 'STUDENT_NOT_FOUND');
    if (Object.hasOwn(changes, 'parentUserId')) await validateParent(connection, changes.parentUserId);
    const columns = {
      studentNumber: 'student_number', fullName: 'full_name', gradeName: 'grade_name',
      parentUserId: 'parent_user_id', studentStatus: 'student_status'
    };
    const keys = Object.keys(changes);
    const set = keys.map((key) => `${columns[key]} = ?`).join(', ');
    await connection.execute(`UPDATE students SET ${set} WHERE student_id = ?`, [...keys.map((key) => changes[key]), studentId]);
    await audit(connection, actorId, 'student.updated', studentId, keys);
    const [rows] = await connection.execute(
      `${studentSelect} WHERE s.student_id = ?`, [studentId]
    );
    await connection.commit();
    return mapStudent(rows[0]);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}

export async function deactivateStudent(studentId, actorId) {
  return updateStudent(studentId, { studentStatus: 'inactive' }, actorId);
}

export async function permanentlyDeleteStudent(studentId, actorId) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [students] = await connection.execute(
      'SELECT student_id FROM students WHERE student_id = ? FOR UPDATE', [studentId]
    );
    if (!students.length) throw new HttpError(404, 'Siswa tidak ditemukan', 'STUDENT_NOT_FOUND');
    const [[invoiceCount]] = await connection.execute(
      'SELECT COUNT(*) AS invoice_count FROM invoices WHERE student_id = ?', [studentId]
    );
    if (Number(invoiceCount.invoice_count) > 0) {
      throw new HttpError(409, 'Siswa memiliki histori tagihan dan tidak dapat dihapus permanen', 'STUDENT_HAS_FINANCIAL_HISTORY');
    }
    await connection.execute('DELETE FROM students WHERE student_id = ?', [studentId]);
    await audit(connection, actorId, 'student.deleted', studentId, ['student']);
    await connection.commit();
    return { studentId, studentStatus: 'deleted' };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}
