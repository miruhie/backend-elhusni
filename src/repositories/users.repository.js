import { pool } from '../config/database.js';
import { HttpError } from '../utils/http.js';

export async function findLoginUser(identifier) {
  const [rows] = await pool.execute(
    `SELECT u.user_id, u.full_name, u.email, u.username, u.password_hash, u.role
       FROM users u
       LEFT JOIN students s ON s.parent_user_id = u.user_id
      WHERE u.is_active = TRUE
        AND (u.username = ? OR u.email = ? OR (u.role = 'parent' AND s.student_number = ?))
      LIMIT 1`,
    [identifier, identifier, identifier]
  );
  return rows[0] || null;
}

export async function findPublicUserById(userId) {
  const [rows] = await pool.execute(
    'SELECT user_id, full_name, email, username, phone, role FROM users WHERE user_id = ? AND is_active = TRUE LIMIT 1',
    [userId]
  );
  return rows[0] || null;
}

export async function updateOwnProfile(userId, changes) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [users] = await connection.execute(
      'SELECT user_id FROM users WHERE user_id = ? AND is_active = TRUE FOR UPDATE', [userId]
    );
    if (!users.length) throw new HttpError(404, 'Pengguna tidak ditemukan', 'USER_NOT_FOUND');
    const columns = { fullName: 'full_name', email: 'email', phone: 'phone' };
    const keys = Object.keys(changes);
    const set = keys.map((key) => `${columns[key]} = ?`).join(', ');
    await connection.execute(`UPDATE users SET ${set} WHERE user_id = ?`, [...keys.map((key) => changes[key]), userId]);
    await connection.execute(
      'INSERT INTO audit_logs (user_id, action_code, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
      [userId, 'user.profile_updated', 'user', userId, JSON.stringify({ changedFields: keys })]
    );
    const [updated] = await connection.execute(
      'SELECT user_id, full_name, email, username, phone, role FROM users WHERE user_id = ? AND is_active = TRUE', [userId]
    );
    await connection.commit();
    return updated[0];
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}

export async function listLinkedStudents(userId) {
  const [rows] = await pool.execute(
    `SELECT student_id, student_number, full_name, grade_name, student_status
       FROM students WHERE parent_user_id = ? ORDER BY student_id`,
    [userId]
  );
  return rows;
}
