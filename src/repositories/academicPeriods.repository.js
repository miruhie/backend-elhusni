import { pool } from '../config/database.js';
import { HttpError } from '../utils/http.js';

function initialPeriods() {
  return Array.from({ length: 10 }, (_, index) => {
    const year = 2026 + index;
    return [`${year}/${year + 1}`, `${year}-12-01`, `${year + 1}-11-30`];
  });
}

export async function listAcademicPeriods() {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [existing] = await connection.execute('SELECT academic_period_id FROM academic_periods LIMIT 1 FOR UPDATE');
    if (!existing.length) {
      for (const period of initialPeriods()) {
        await connection.execute(
          'INSERT IGNORE INTO academic_periods (academic_year, start_date, end_date) VALUES (?, ?, ?)', period
        );
      }
    }
    const [rows] = await connection.execute(
      'SELECT academic_period_id, academic_year, start_date, end_date FROM academic_periods ORDER BY start_date'
    );
    await connection.commit();
    return rows.map(mapPeriod);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}

function mapPeriod(row) {
  const asDate = (value) => value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
  return {
    academicPeriodId: Number(row.academic_period_id), academicYear: row.academic_year,
    startDate: asDate(row.start_date), endDate: asDate(row.end_date)
  };
}

export async function createAcademicPeriod({ academicYear, startDate, endDate }, actorId) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      'SELECT academic_year, end_date FROM academic_periods ORDER BY end_date DESC LIMIT 1 FOR UPDATE'
    );
    if (!rows.length) throw new HttpError(409, 'Periode awal belum tersedia', 'ACADEMIC_PERIODS_NOT_INITIALIZED');
    const lastEnd = rows[0].end_date instanceof Date
      ? rows[0].end_date.toISOString().slice(0, 10) : String(rows[0].end_date).slice(0, 10);
    if (startDate <= lastEnd) throw new HttpError(422, 'Periode baru harus dimulai setelah periode terakhir', 'ACADEMIC_PERIOD_NOT_AFTER_LAST');
    await connection.execute(
      'INSERT INTO academic_periods (academic_year, start_date, end_date, created_by) VALUES (?, ?, ?, ?)',
      [academicYear, startDate, endDate, actorId]
    );
    const [created] = await connection.execute(
      'SELECT academic_period_id, academic_year, start_date, end_date FROM academic_periods WHERE academic_year = ?',
      [academicYear]
    );
    await connection.execute(
      'INSERT INTO audit_logs (user_id, action_code, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
      [actorId, 'academic_period.created', 'academic_period', created[0].academic_period_id, JSON.stringify({ academicYear, startDate, endDate })]
    );
    await connection.commit();
    return mapPeriod(created[0]);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}
