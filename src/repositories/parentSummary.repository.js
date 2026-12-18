import { pool } from '../config/database.js';
import { HttpError } from '../utils/http.js';

export async function getParentAnnualSummary(parentUserId, academicYear) {
  const [[ownership]] = await pool.execute(
    'SELECT COUNT(*) AS student_count FROM students WHERE parent_user_id = ?', [parentUserId]
  );
  if (Number(ownership.student_count) === 0) throw new HttpError(404, 'Data siswa wali tidak ditemukan', 'PARENT_STUDENTS_NOT_FOUND');

  const [[invoiceTotals]] = await pool.execute(
    `SELECT COUNT(*) AS invoice_count,
            SUM(i.invoice_status = 'paid') AS paid_invoice_count,
            SUM(i.invoice_status IN ('unpaid','pending_verification')) AS pending_invoice_count,
            CAST(COALESCE(SUM(i.amount_due), 0) AS CHAR) AS billed_amount,
            CAST(COALESCE(SUM(CASE WHEN i.invoice_status IN ('unpaid','pending_verification') THEN i.amount_due ELSE 0 END), 0) AS CHAR) AS outstanding_amount
       FROM invoices i JOIN students s ON s.student_id = i.student_id
      WHERE s.parent_user_id = ? AND i.academic_year = ?`, [parentUserId, academicYear]
  );
  const [[paymentTotals]] = await pool.execute(
    `SELECT COUNT(*) AS payment_count,
            SUM(p.payment_status = 'verified') AS verified_payment_count,
            CAST(COALESCE(SUM(CASE WHEN p.payment_status = 'verified' THEN p.amount_paid ELSE 0 END), 0) AS CHAR) AS verified_amount
       FROM payments p JOIN invoices i ON i.invoice_id = p.invoice_id
       JOIN students s ON s.student_id = i.student_id
      WHERE s.parent_user_id = ? AND i.academic_year = ?`, [parentUserId, academicYear]
  );
  const [students] = await pool.execute(
    `SELECT s.student_id, s.student_number, s.full_name, s.grade_name, s.student_status,
            COALESCE(i.invoice_count, 0) AS invoice_count,
            COALESCE(i.paid_invoice_count, 0) AS paid_invoice_count,
            COALESCE(i.pending_invoice_count, 0) AS pending_invoice_count,
            COALESCE(i.billed_amount, '0.00') AS billed_amount,
            COALESCE(i.outstanding_amount, '0.00') AS outstanding_amount,
            COALESCE(p.payment_count, 0) AS payment_count,
            COALESCE(p.verified_payment_count, 0) AS verified_payment_count,
            COALESCE(p.verified_amount, '0.00') AS verified_amount
       FROM students s
       LEFT JOIN (
         SELECT i.student_id, COUNT(*) AS invoice_count,
                SUM(i.invoice_status = 'paid') AS paid_invoice_count,
                SUM(i.invoice_status IN ('unpaid','pending_verification')) AS pending_invoice_count,
                CAST(COALESCE(SUM(i.amount_due), 0) AS CHAR) AS billed_amount,
                CAST(COALESCE(SUM(CASE WHEN i.invoice_status IN ('unpaid','pending_verification') THEN i.amount_due ELSE 0 END), 0) AS CHAR) AS outstanding_amount
           FROM invoices i WHERE i.academic_year = ? GROUP BY i.student_id
       ) i ON i.student_id = s.student_id
       LEFT JOIN (
         SELECT i.student_id, COUNT(p.payment_id) AS payment_count,
                SUM(p.payment_status = 'verified') AS verified_payment_count,
                CAST(COALESCE(SUM(CASE WHEN p.payment_status = 'verified' THEN p.amount_paid ELSE 0 END), 0) AS CHAR) AS verified_amount
           FROM payments p JOIN invoices i ON i.invoice_id = p.invoice_id
          WHERE i.academic_year = ? GROUP BY i.student_id
       ) p ON p.student_id = s.student_id
      WHERE s.parent_user_id = ? ORDER BY s.student_id`, [academicYear, academicYear, parentUserId]
  );

  return {
    academicYear,
    studentCount: Number(ownership.student_count),
    invoiceCount: Number(invoiceTotals.invoice_count),
    paidInvoiceCount: Number(invoiceTotals.paid_invoice_count || 0),
    pendingInvoiceCount: Number(invoiceTotals.pending_invoice_count || 0),
    billedAmount: String(invoiceTotals.billed_amount),
    outstandingAmount: String(invoiceTotals.outstanding_amount),
    paymentCount: Number(paymentTotals.payment_count),
    verifiedPaymentCount: Number(paymentTotals.verified_payment_count || 0),
    verifiedAmount: String(paymentTotals.verified_amount),
    students: students.map((row) => ({
      studentId: Number(row.student_id), studentNumber: row.student_number,
      fullName: row.full_name, gradeName: row.grade_name, studentStatus: row.student_status,
      invoiceCount: Number(row.invoice_count), paidInvoiceCount: Number(row.paid_invoice_count),
      pendingInvoiceCount: Number(row.pending_invoice_count), billedAmount: String(row.billed_amount),
      outstandingAmount: String(row.outstanding_amount), paymentCount: Number(row.payment_count),
      verifiedPaymentCount: Number(row.verified_payment_count), verifiedAmount: String(row.verified_amount)
    }))
  };
}
