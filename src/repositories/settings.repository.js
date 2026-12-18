import { pool } from '../config/database.js';
import { HttpError } from '../utils/http.js';

const profileFields = 'user_id, full_name, email, username, phone, avatar, theme, theme_preference, notification_preferences, role';

export async function readSettingsUser(userId) {
  const [rows] = await pool.execute(`SELECT ${profileFields} FROM users WHERE user_id = ? AND is_active = TRUE LIMIT 1`, [userId]);
  if (!rows.length) throw new HttpError(401, 'Akun tidak aktif atau tidak ditemukan', 'ACCOUNT_UNAVAILABLE');
  return rows[0];
}

export async function readLinkedStudents(userId) {
  const [rows] = await pool.execute(
    `SELECT s.student_id, s.student_number, s.full_name, s.grade_name, s.student_status,
            COALESCE(i.invoice_count, 0) AS invoice_count,
            COALESCE(i.unpaid_count, 0) AS unpaid_count,
            COALESCE(i.pending_invoice_count, 0) AS pending_invoice_count,
            COALESCE(i.paid_count, 0) AS paid_count,
            COALESCE(i.cancelled_count, 0) AS cancelled_count,
            COALESCE(i.overdue_count, 0) AS overdue_count,
            COALESCE(i.outstanding_amount, 0) AS outstanding_amount,
            COALESCE(p.payment_count, 0) AS payment_count,
            COALESCE(p.initiated_payment_count, 0) AS initiated_payment_count,
            COALESCE(p.pending_payment_count, 0) AS pending_payment_count,
            COALESCE(p.verified_payment_count, 0) AS verified_payment_count,
            COALESCE(p.rejected_payment_count, 0) AS rejected_payment_count,
            COALESCE(p.failed_payment_count, 0) AS failed_payment_count
       FROM students s
       LEFT JOIN (
         SELECT student_id, COUNT(*) AS invoice_count,
                SUM(invoice_status = 'unpaid') AS unpaid_count,
                SUM(invoice_status = 'pending_verification') AS pending_invoice_count,
                SUM(invoice_status = 'paid') AS paid_count,
                SUM(invoice_status = 'cancelled') AS cancelled_count,
                SUM(invoice_status = 'unpaid' AND due_date < UTC_DATE()) AS overdue_count,
                SUM(CASE WHEN invoice_status IN ('unpaid','pending_verification') THEN amount_due ELSE 0 END) AS outstanding_amount
           FROM invoices GROUP BY student_id
       ) i ON i.student_id = s.student_id
       LEFT JOIN (
         SELECT i.student_id, COUNT(p.payment_id) AS payment_count,
                SUM(p.payment_status = 'initiated') AS initiated_payment_count,
                SUM(p.payment_status IN ('submitted','pending_verification')) AS pending_payment_count,
                SUM(p.payment_status = 'verified') AS verified_payment_count,
                SUM(p.payment_status = 'rejected') AS rejected_payment_count,
                SUM(p.payment_status = 'failed') AS failed_payment_count
           FROM payments p JOIN invoices i ON i.invoice_id = p.invoice_id GROUP BY i.student_id
       ) p ON p.student_id = s.student_id
      WHERE s.parent_user_id = ? ORDER BY s.student_id`, [userId]
  );
  return rows;
}

export async function readBimbelSettings() {
  const [rows] = await pool.execute(
    `SELECT bimbel_name, bimbel_address, bimbel_phone, payment_due_days, late_fee_amount, default_spp_amount, due_day,
            bank_account_info, auto_reminder_enabled FROM bimbel_settings ORDER BY bimbel_setting_id LIMIT 1`
  );
  if (!rows.length) throw new HttpError(503, 'Pengaturan bimbel belum tersedia', 'BIMBEL_SETTINGS_UNAVAILABLE');
  return rows[0];
}

export async function updateProfile(userId, changes) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [users] = await connection.execute('SELECT user_id FROM users WHERE user_id = ? AND is_active = TRUE FOR UPDATE', [userId]);
    if (!users.length) throw new HttpError(401, 'Akun tidak aktif atau tidak ditemukan', 'ACCOUNT_UNAVAILABLE');
    const columns = { fullName: 'full_name', email: 'email', phone: 'phone', avatar: 'avatar' };
    const keys = Object.keys(changes);
    const set = keys.map((key) => `${columns[key]} = ?`).join(', ');
    await connection.execute(`UPDATE users SET ${set} WHERE user_id = ?`, [...keys.map((key) => changes[key]), userId]);
    await connection.execute('INSERT INTO audit_logs (user_id, action_code, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
      [userId, 'user.profile_updated', 'user', userId, JSON.stringify({ changedFields: keys })]);
    const [rows] = await connection.execute('SELECT user_id, full_name, email, phone, role FROM users WHERE user_id = ?', [userId]);
    await connection.commit();
    return rows[0];
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
}

export async function updatePassword(userId, passwordHash) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute('SELECT user_id FROM users WHERE user_id = ? AND is_active = TRUE FOR UPDATE', [userId]);
    if (!rows.length) throw new HttpError(401, 'Akun tidak aktif atau tidak ditemukan', 'ACCOUNT_UNAVAILABLE');
    await connection.execute('UPDATE users SET password_hash = ? WHERE user_id = ?', [passwordHash, userId]);
    await connection.execute('INSERT INTO audit_logs (user_id, action_code, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
      [userId, 'user.password_updated', 'user', userId, JSON.stringify({ changedFields: ['password'] })]);
    await connection.commit();
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
}

export async function readPasswordHash(userId) {
  const [rows] = await pool.execute('SELECT password_hash FROM users WHERE user_id = ? AND is_active = TRUE LIMIT 1', [userId]);
  if (!rows.length) throw new HttpError(401, 'Akun tidak aktif atau tidak ditemukan', 'ACCOUNT_UNAVAILABLE');
  return rows[0].password_hash;
}

export async function updatePreferences(userId, changes) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute('SELECT theme, theme_preference, notification_preferences FROM users WHERE user_id = ? AND is_active = TRUE FOR UPDATE', [userId]);
    if (!rows.length) throw new HttpError(401, 'Akun tidak aktif atau tidak ditemukan', 'ACCOUNT_UNAVAILABLE');
    const currentNotifications = typeof rows[0].notification_preferences === 'string'
      ? JSON.parse(rows[0].notification_preferences || '{}') : (rows[0].notification_preferences || {});
    const theme = changes.theme ?? rows[0].theme_preference ?? rows[0].theme;
    const notifications = {
      ...currentNotifications,
      ...(Object.hasOwn(changes, 'notifications_enabled') ? { enabled: changes.notifications_enabled } : {}),
      ...(changes.notifications || {})
    };
    await connection.execute('UPDATE users SET theme_preference = ?, notification_preferences = ? WHERE user_id = ?', [theme, JSON.stringify(notifications), userId]);
    await connection.execute('INSERT INTO audit_logs (user_id, action_code, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
      [userId, 'user.preferences_updated', 'user', userId, JSON.stringify({ changedFields: Object.keys(changes) })]);
    await connection.commit();
    return { theme, notifications };
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
}

export async function updateBimbelSettings(changes, actorId) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute('SELECT bimbel_setting_id FROM bimbel_settings ORDER BY bimbel_setting_id LIMIT 1 FOR UPDATE');
    if (!rows.length) throw new HttpError(503, 'Pengaturan bimbel belum tersedia', 'BIMBEL_SETTINGS_UNAVAILABLE');
    const columns = {
      bimbel_name: 'bimbel_name', bimbel_address: 'bimbel_address', bimbel_phone: 'bimbel_phone',
      payment_due_days: 'payment_due_days', late_fee_amount: 'late_fee_amount', default_spp_amount: 'default_spp_amount', due_day: 'due_day',
      bank_account_info: 'bank_account_info', auto_reminder_enabled: 'auto_reminder_enabled'
    };
    const keys = Object.keys(changes);
    const set = keys.map((key) => `${columns[key]} = ?`).join(', ');
    await connection.execute(`UPDATE bimbel_settings SET ${set} WHERE bimbel_setting_id = ?`, [...keys.map((key) => changes[key]), rows[0].bimbel_setting_id]);
    await connection.execute('INSERT INTO audit_logs (user_id, action_code, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
      [actorId, 'bimbel_settings.updated', 'bimbel_settings', rows[0].bimbel_setting_id, JSON.stringify({ changedFields: keys })]);
    const [updated] = await connection.execute(
      `SELECT bimbel_name, bimbel_address, bimbel_phone, payment_due_days, late_fee_amount, default_spp_amount, due_day, bank_account_info, auto_reminder_enabled FROM bimbel_settings WHERE bimbel_setting_id = ?`,
      [rows[0].bimbel_setting_id]);
    await connection.commit();
    return updated[0];
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
}
