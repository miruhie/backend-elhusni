import { pool } from '../config/database.js';

export async function getDashboardMetrics(from, to) {
  const [[income]] = await pool.execute(
    `SELECT CAST(COALESCE(SUM(amount_paid), 0) AS CHAR) AS total_income
       FROM payments WHERE payment_status = 'verified' AND paid_at >= ? AND paid_at < DATE_ADD(?, INTERVAL 1 DAY)`,
    [from, to]
  );
  const [[pending]] = await pool.execute(
    `SELECT COUNT(*) AS pending_count FROM payments WHERE payment_status = 'pending_verification'`
  );
  const [[students]] = await pool.execute(
    `SELECT COUNT(*) AS active_count FROM students WHERE student_status = 'active'`
  );
  const [monthlyRevenue] = await pool.execute(
    `SELECT DATE_FORMAT(paid_at, '%Y-%m') AS period, CAST(SUM(amount_paid) AS CHAR) AS amount
       FROM payments WHERE payment_status = 'verified' AND paid_at >= ? AND paid_at < DATE_ADD(?, INTERVAL 1 DAY)
      GROUP BY DATE_FORMAT(paid_at, '%Y-%m') ORDER BY period`,
    [from, to]
  );
  const [distribution] = await pool.execute(
    `SELECT pm.method_code, pm.display_name, COUNT(*) AS transaction_count
       FROM payments p JOIN payment_methods pm ON pm.payment_method_id = p.payment_method_id
      WHERE p.payment_status = 'verified' AND p.paid_at >= ? AND p.paid_at < DATE_ADD(?, INTERVAL 1 DAY)
      GROUP BY pm.payment_method_id, pm.method_code, pm.display_name ORDER BY pm.method_code`,
    [from, to]
  );
  const transactionTotal = distribution.reduce((sum, row) => sum + Number(row.transaction_count), 0);
  return {
    totalIncome: String(income.total_income),
    pendingVerificationCount: Number(pending.pending_count),
    activeStudentCount: Number(students.active_count),
    monthlyRevenue: monthlyRevenue.map((row) => ({ period: row.period, amount: row.amount })),
    paymentMethodDistribution: distribution.map((row) => ({
      methodCode: row.method_code,
      displayName: row.display_name,
      transactionCount: Number(row.transaction_count),
      sharePercent: transactionTotal ? Number((Number(row.transaction_count) * 100 / transactionTotal).toFixed(2)) : 0
    }))
  };
}

export async function listDashboardActivity(limit, offset) {
  const [[total]] = await pool.execute('SELECT COUNT(*) AS total_items FROM audit_logs');
  const [rows] = await pool.execute(
    `SELECT audit_log_id, action_code, entity_type, entity_id, created_at
       FROM audit_logs ORDER BY created_at DESC, audit_log_id DESC LIMIT ? OFFSET ?`,
    [limit, offset]
  );
  return { rows, totalItems: Number(total.total_items) };
}
