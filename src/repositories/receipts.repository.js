import { pool } from '../config/database.js';

function dateTime(value) {
  if (value instanceof Date) return value.toISOString();
  return new Date(`${String(value).replace(' ', 'T')}Z`).toISOString();
}

function mapReceipt(row) {
  return {
    receiptId: Number(row.receipt_id), receiptNumber: row.receipt_number,
    paymentReference: row.payment_reference, studentNumber: row.student_number,
    studentName: row.student_name, invoiceTitle: row.invoice_title,
    amountPaid: String(row.amount_paid), issuedAt: dateTime(row.issued_at)
  };
}

const receiptSelect = `SELECT r.receipt_id, r.receipt_number, r.issued_at,
                              p.payment_reference, p.amount_paid,
                              s.student_number, s.full_name AS student_name,
                              i.title AS invoice_title
                         FROM receipts r JOIN payments p ON p.payment_id = r.payment_id
                         JOIN invoices i ON i.invoice_id = p.invoice_id
                         JOIN students s ON s.student_id = i.student_id`;

export async function listReceipts({ studentId, from, to, userId, isParent, limit, offset }) {
  const conditions = [];
  const values = [];
  if (isParent) { conditions.push('s.parent_user_id = ?'); values.push(userId); }
  if (studentId !== undefined) { conditions.push('s.student_id = ?'); values.push(studentId); }
  if (from) { conditions.push('DATE(r.issued_at) >= ?'); values.push(from); }
  if (to) { conditions.push('DATE(r.issued_at) <= ?'); values.push(to); }
  const where = conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '';
  const [[count]] = await pool.execute(
    `SELECT COUNT(*) AS total_items FROM receipts r JOIN payments p ON p.payment_id = r.payment_id
       JOIN invoices i ON i.invoice_id = p.invoice_id JOIN students s ON s.student_id = i.student_id${where}`,
    values
  );
  const [rows] = await pool.execute(
    `${receiptSelect}${where} ORDER BY r.issued_at DESC, r.receipt_id DESC LIMIT ? OFFSET ?`,
    [...values, limit, offset]
  );
  return { items: rows.map(mapReceipt), totalItems: Number(count.total_items) };
}

export async function findReceipt(receiptId, { userId, isParent }) {
  const conditions = ['r.receipt_id = ?'];
  const values = [receiptId];
  if (isParent) { conditions.push('s.parent_user_id = ?'); values.push(userId); }
  const [rows] = await pool.execute(`${receiptSelect} WHERE ${conditions.join(' AND ')} LIMIT 1`, values);
  return rows[0] ? mapReceipt(rows[0]) : null;
}

