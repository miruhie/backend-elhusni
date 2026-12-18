import { pool } from '../config/database.js';
import { HttpError } from '../utils/http.js';
import { approvePayment } from './payments.repository.js';

const tables = {
  incomes: { table: 'income_entries', id: 'income_id', date: 'income_date' },
  expenses: { table: 'expenses', id: 'expense_id', date: 'expense_date' }
};

function mapEntry(row, type) {
  const dateValue = row[tables[type].date] instanceof Date
    ? row[tables[type].date].toISOString().slice(0, 10) : String(row[tables[type].date]).slice(0, 10);
  return {
    id: Number(row[tables[type].id]), name: row.name, category: row.category,
    amount: String(row.amount), date: dateValue,
    notes: row.notes, createdAt: row.created_at, updatedAt: row.updated_at
  };
}

export async function getAdminSummary(from, to, period) {
  const [[paid]] = await pool.execute(
    `SELECT CAST(COALESCE(SUM(amount_paid), 0) AS CHAR) AS amount FROM payments WHERE payment_status = 'verified'`
  );
  const [[manualIncome]] = await pool.execute(
    'SELECT CAST(COALESCE(SUM(amount), 0) AS CHAR) AS amount FROM income_entries'
  );
  const [[spp]] = await pool.execute(
    `SELECT COUNT(*) AS total FROM invoices
      WHERE UPPER(title) LIKE 'SPP%' AND invoice_status IN ('unpaid','pending_verification')`
  );
  const [[expenses]] = await pool.execute(
    'SELECT CAST(COALESCE(SUM(amount), 0) AS CHAR) AS amount FROM expenses WHERE expense_date >= ? AND expense_date < DATE_ADD(?, INTERVAL 1 DAY)',
    [from, to]
  );
  const [[students]] = await pool.execute("SELECT COUNT(*) AS total FROM students WHERE student_status = 'active'");
  const totalCents = (value) => BigInt(String(value).split('.')[0] || '0') * 100n + BigInt((String(value).split('.')[1] || '').padEnd(2, '0').slice(0, 2));
  const total = totalCents(paid.amount) + totalCents(manualIncome.amount);
  return {
    totalPemasukan: `${total / 100n}.${String(total % 100n).padStart(2, '0')}`,
    sppMenunggu: Number(spp.total), sppMenungguCount: Number(spp.total),
    pengeluaranBulanIni: String(expenses.amount),
    siswaAktif: Number(students.total), siswaAktifCount: Number(students.total),
    periodeAktif: period
  };
}

export async function listAdminEntries(type, { limit, offset }) {
  const config = tables[type];
  const [[count]] = await pool.execute(`SELECT COUNT(*) AS total FROM ${config.table}`);
  const [rows] = await pool.execute(`SELECT * FROM ${config.table} ORDER BY ${config.date} DESC, ${config.id} DESC LIMIT ? OFFSET ?`, [limit, offset]);
  return { items: rows.map((row) => mapEntry(row, type)), totalItems: Number(count.total) };
}

export async function addAdminEntry(type, value) {
  const c = tables[type];
  const [result] = await pool.execute(
    `INSERT INTO ${c.table} (name, category, amount, ${c.date}, notes) VALUES (?, ?, ?, ?, ?)`,
    [value.name, value.category, value.amount, value.date, value.notes]
  );
  return getAdminEntry(type, result.insertId);
}

export async function getAdminEntry(type, id) {
  const c = tables[type];
  const [rows] = await pool.execute(`SELECT * FROM ${c.table} WHERE ${c.id} = ? LIMIT 1`, [id]);
  if (!rows.length) throw new HttpError(404, 'Data tidak ditemukan', 'ENTRY_NOT_FOUND');
  return mapEntry(rows[0], type);
}

export async function editAdminEntry(type, id, changes) {
  const c = tables[type];
  const mapping = { name: 'name', category: 'category', amount: 'amount', date: c.date, notes: 'notes' };
  const keys = Object.keys(changes);
  const set = keys.map((key) => `${mapping[key]} = ?`).join(', ');
  const [result] = await pool.execute(`UPDATE ${c.table} SET ${set} WHERE ${c.id} = ?`, [...keys.map((key) => changes[key]), id]);
  if (!result.affectedRows) throw new HttpError(404, 'Data tidak ditemukan', 'ENTRY_NOT_FOUND');
  return getAdminEntry(type, id);
}

export async function removeAdminEntry(type, id) {
  const c = tables[type];
  const [result] = await pool.execute(`DELETE FROM ${c.table} WHERE ${c.id} = ?`, [id]);
  if (!result.affectedRows) throw new HttpError(404, 'Data tidak ditemukan', 'ENTRY_NOT_FOUND');
  return { id, deleted: true };
}

export async function listPendingSpp({ limit, offset }) {
  const condition = "UPPER(i.title) LIKE 'SPP%' AND i.invoice_status IN ('unpaid','pending_verification')";
  const [[count]] = await pool.execute(`SELECT COUNT(*) AS total FROM invoices i WHERE ${condition}`);
  const [rows] = await pool.execute(
    `SELECT i.invoice_id, i.invoice_number, i.title, i.amount_due, i.due_date, i.billing_period,
            i.academic_year, i.invoice_status, s.student_id, s.student_number, s.full_name
       FROM invoices i JOIN students s ON s.student_id = i.student_id
      WHERE ${condition} ORDER BY i.due_date, i.invoice_id LIMIT ? OFFSET ?`, [limit, offset]
  );
  return { items: rows.map((r) => ({ invoiceId: Number(r.invoice_id), invoiceNumber: r.invoice_number, title: r.title, amountDue: String(r.amount_due), dueDate: r.due_date ? (r.due_date instanceof Date ? r.due_date.toISOString().slice(0, 10) : String(r.due_date).slice(0, 10)) : null, billingPeriod: r.billing_period, academicYear: r.academic_year, invoiceStatus: r.invoice_status, student: { studentId: Number(r.student_id), studentNumber: r.student_number, fullName: r.full_name } })), totalItems: Number(count.total) };
}

export async function updateSppStatus(invoiceId, status, actorId) {
  if (status !== 'paid') throw new HttpError(422, 'Gunakan verifikasi pembayaran untuk mengubah status lunas', 'VERIFICATION_REQUIRED');
  const [rows] = await pool.execute(
    `SELECT p.payment_id FROM payments p JOIN invoices i ON i.invoice_id = p.invoice_id
      WHERE i.invoice_id = ? AND i.invoice_status = 'pending_verification' AND p.payment_status = 'pending_verification'
      ORDER BY p.payment_id DESC LIMIT 1`, [invoiceId]
  );
  if (!rows.length) throw new HttpError(409, 'Tidak ada pembayaran menunggu verifikasi untuk tagihan ini', 'PAYMENT_NOT_PENDING');
  return approvePayment(Number(rows[0].payment_id), actorId);
}
