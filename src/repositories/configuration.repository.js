import { pool } from '../config/database.js';
import { HttpError } from '../utils/http.js';

function mapConfiguration(row) {
  return {
    schoolName: row.school_name, academicYear: row.academic_year,
    currencyCode: row.currency_code, timezone: row.timezone_name
  };
}

export async function getConfiguration() {
  const [rows] = await pool.execute(
    `SELECT school_name, academic_year, currency_code, timezone_name
       FROM school_configuration ORDER BY configuration_id LIMIT 1`
  );
  if (!rows.length) throw new HttpError(503, 'Konfigurasi sekolah belum tersedia', 'CONFIGURATION_UNAVAILABLE');
  return mapConfiguration(rows[0]);
}

export async function updateConfiguration(changes, actorId) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      'SELECT configuration_id FROM school_configuration ORDER BY configuration_id LIMIT 1 FOR UPDATE'
    );
    if (!rows.length) throw new HttpError(503, 'Konfigurasi sekolah belum tersedia', 'CONFIGURATION_UNAVAILABLE');
    const columns = { schoolName: 'school_name', academicYear: 'academic_year' };
    const keys = Object.keys(changes);
    const set = keys.map((key) => `${columns[key]} = ?`).join(', ');
    await connection.execute(
      `UPDATE school_configuration SET ${set} WHERE configuration_id = ?`,
      [...keys.map((key) => changes[key]), rows[0].configuration_id]
    );
    await connection.execute(
      'INSERT INTO audit_logs (user_id, action_code, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
      [actorId, 'configuration.updated', 'school_configuration', rows[0].configuration_id, JSON.stringify({ changedFields: keys })]
    );
    const [updated] = await connection.execute(
      'SELECT school_name, academic_year, currency_code, timezone_name FROM school_configuration WHERE configuration_id = ?',
      [rows[0].configuration_id]
    );
    await connection.commit();
    return mapConfiguration(updated[0]);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}
