import { pool } from '../config/database.js';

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

export async function getPaymentsReport({ from, to, gradeName, paymentMethodId, status, limit, offset }) {
  const conditions = ['DATE(COALESCE(p.paid_at, p.created_at)) >= ?', 'DATE(COALESCE(p.paid_at, p.created_at)) <= ?'];
  const values = [from, to];
  if (gradeName) { conditions.push('s.grade_name = ?'); values.push(gradeName); }
  if (paymentMethodId !== undefined) { conditions.push('p.payment_method_id = ?'); values.push(paymentMethodId); }
  if (status) { conditions.push('p.payment_status = ?'); values.push(status); }
  const where = ` WHERE ${conditions.join(' AND ')}`;
  const fromTables = ` FROM payments p JOIN invoices i ON i.invoice_id = p.invoice_id
                       JOIN students s ON s.student_id = i.student_id
                       LEFT JOIN payment_methods pm ON pm.payment_method_id = p.payment_method_id`;
  const [[count]] = await pool.execute(`SELECT COUNT(*) AS total_items${fromTables}${where}`, values);
  const [rows] = await pool.execute(
    `SELECT p.payment_id, p.payment_reference, p.amount_paid, p.payment_status, p.paid_at,
            i.invoice_id, i.invoice_number, i.title AS invoice_title,
            s.student_id, s.student_number, s.full_name AS student_name, s.grade_name,
            pm.method_code, pm.display_name AS method_display_name, r.receipt_number
       ${fromTables} LEFT JOIN receipts r ON r.payment_id = p.payment_id${where}
      ORDER BY COALESCE(p.paid_at, p.created_at) DESC, p.payment_id DESC LIMIT ? OFFSET ?`,
    [...values, limit, offset]
  );
  const [aggregates] = await pool.execute(
    `SELECT p.payment_status, COUNT(*) AS transaction_count
       ${fromTables}${where} GROUP BY p.payment_status`, values
  );
  const [[verifiedTotal]] = await pool.execute(
    `SELECT CAST(COALESCE(SUM(CASE WHEN p.payment_status = 'verified' THEN p.amount_paid ELSE 0 END), 0) AS CHAR) AS total_verified_amount
       ${fromTables}${where}`, values
  );
  const [monthlyRows] = await pool.execute(
    `SELECT DATE_FORMAT(COALESCE(p.paid_at, p.created_at), '%Y-%m') AS period,
            CAST(SUM(p.amount_paid) AS CHAR) AS amount
       ${fromTables}${where} AND p.payment_status = 'verified'
      GROUP BY DATE_FORMAT(COALESCE(p.paid_at, p.created_at), '%Y-%m') ORDER BY period`, values
  );
  const [methodRows] = await pool.execute(
    `SELECT pm.method_code, pm.display_name, COUNT(*) AS transaction_count,
            CAST(SUM(p.amount_paid) AS CHAR) AS amount
       ${fromTables}${where} AND p.payment_status = 'verified' AND p.payment_method_id IS NOT NULL
      GROUP BY pm.payment_method_id, pm.method_code, pm.display_name ORDER BY pm.method_code`, values
  );
  const statusCounts = Object.fromEntries(aggregates.map((row) => [row.payment_status, Number(row.transaction_count)]));
  const verifiedCount = statusCounts.verified || 0;
  return {
    totalItems: Number(count.total_items),
    summary: {
      transactionCount: Number(count.total_items),
      totalVerifiedAmount: String(verifiedTotal.total_verified_amount),
      statusCounts,
      monthlyRevenue: monthlyRows.map((row) => ({ period: row.period, amount: String(row.amount) })),
      paymentMethodDistribution: methodRows.map((row) => ({
        methodCode: row.method_code, displayName: row.display_name,
        transactionCount: Number(row.transaction_count), amount: String(row.amount),
        sharePercent: verifiedCount ? Number((Number(row.transaction_count) * 100 / verifiedCount).toFixed(2)) : 0
      }))
    },
    items: rows.map((row) => ({
      paymentId: Number(row.payment_id), paymentReference: row.payment_reference,
      amountPaid: String(row.amount_paid), paymentStatus: row.payment_status,
      paidAt: dateTime(row.paid_at), receiptNumber: row.receipt_number,
      invoice: { invoiceId: Number(row.invoice_id), invoiceNumber: row.invoice_number, title: row.invoice_title },
      student: { studentId: Number(row.student_id), studentNumber: row.student_number, fullName: row.student_name, gradeName: row.grade_name },
      paymentMethod: row.method_code === null ? null : { methodCode: row.method_code, displayName: row.method_display_name }
    }))
  };
}

export async function getInvoicesReport({ from, to, gradeName, status, limit, offset }) {
  const conditions = [];
  const values = [];
  if (from) { conditions.push('i.due_date >= ?'); values.push(from); }
  if (to) { conditions.push('i.due_date <= ?'); values.push(to); }
  if (gradeName) { conditions.push('s.grade_name = ?'); values.push(gradeName); }
  if (status) { conditions.push('i.invoice_status = ?'); values.push(status); }
  const where = conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '';
  const fromTables = ' FROM invoices i JOIN students s ON s.student_id = i.student_id';
  const [[count]] = await pool.execute(`SELECT COUNT(*) AS total_items${fromTables}${where}`, values);
  const [rows] = await pool.execute(
    `SELECT i.invoice_id, i.invoice_number, i.title, i.billing_period, i.academic_year,
            i.amount_due, i.due_date, i.invoice_status, s.student_id, s.student_number,
            s.full_name AS student_name, s.grade_name
       ${fromTables}${where} ORDER BY i.due_date DESC, i.invoice_id DESC LIMIT ? OFFSET ?`,
    [...values, limit, offset]
  );
  const [aggregates] = await pool.execute(
    `SELECT i.invoice_status, COUNT(*) AS invoice_count,
            CAST(COALESCE(SUM(i.amount_due), 0) AS CHAR) AS total_amount
       ${fromTables}${where} GROUP BY i.invoice_status`, values
  );
  const aggregateByStatus = new Map(aggregates.map((row) => [row.invoice_status, row]));
  const statuses = ['unpaid', 'pending_verification', 'paid', 'cancelled'];
  return {
    totalItems: Number(count.total_items),
    summary: statuses.map((invoiceStatus) => {
      const row = aggregateByStatus.get(invoiceStatus);
      return { invoiceStatus, invoiceCount: row ? Number(row.invoice_count) : 0, totalAmount: row ? String(row.total_amount) : '0.00' };
    }),
    items: rows.map((row) => ({
      invoiceId: Number(row.invoice_id), invoiceNumber: row.invoice_number, title: row.title,
      billingPeriod: row.billing_period, academicYear: row.academic_year,
      amountDue: String(row.amount_due), dueDate: dateOnly(row.due_date), invoiceStatus: row.invoice_status,
      student: { studentId: Number(row.student_id), studentNumber: row.student_number, fullName: row.student_name, gradeName: row.grade_name }
    }))
  };
}
