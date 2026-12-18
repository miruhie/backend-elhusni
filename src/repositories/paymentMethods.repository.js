import { pool } from '../config/database.js';
import { HttpError } from '../utils/http.js';

function mapMethod(row) {
  return {
    paymentMethodId: Number(row.payment_method_id), methodCode: row.method_code,
    displayName: row.display_name, methodType: row.method_type, isEnabled: Boolean(row.is_enabled)
  };
}

export async function listEnabledMethods() {
  const [rows] = await pool.execute(
    `SELECT payment_method_id, method_code, display_name, method_type, is_enabled
       FROM payment_methods WHERE is_enabled = TRUE ORDER BY payment_method_id`
  );
  return rows.map(mapMethod);
}

async function audit(connection, actorId, actionCode, methodId, changedFields) {
  await connection.execute(
    'INSERT INTO audit_logs (user_id, action_code, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
    [actorId, actionCode, 'payment_method', methodId, JSON.stringify({ changedFields })]
  );
}

export async function createPaymentMethod(input, actorId) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [result] = await connection.execute(
      `INSERT INTO payment_methods (method_code, display_name, method_type, is_enabled)
       VALUES (?, ?, ?, ?)`,
      [input.methodCode, input.displayName, input.methodType, input.isEnabled]
    );
    await audit(connection, actorId, 'payment_method.created', result.insertId, ['methodCode', 'displayName', 'methodType', 'isEnabled']);
    const [rows] = await connection.execute(
      `SELECT payment_method_id, method_code, display_name, method_type, is_enabled
         FROM payment_methods WHERE payment_method_id = ?`, [result.insertId]
    );
    await connection.commit();
    return mapMethod(rows[0]);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}

export async function updatePaymentMethod(methodId, changes, actorId) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [existing] = await connection.execute(
      'SELECT payment_method_id FROM payment_methods WHERE payment_method_id = ? FOR UPDATE', [methodId]
    );
    if (!existing.length) throw new HttpError(404, 'Metode pembayaran tidak ditemukan', 'PAYMENT_METHOD_NOT_FOUND');
    const columns = { displayName: 'display_name', isEnabled: 'is_enabled' };
    const keys = Object.keys(changes);
    const set = keys.map((key) => `${columns[key]} = ?`).join(', ');
    await connection.execute(
      `UPDATE payment_methods SET ${set} WHERE payment_method_id = ?`,
      [...keys.map((key) => changes[key]), methodId]
    );
    await audit(connection, actorId, 'payment_method.updated', methodId, keys);
    const [rows] = await connection.execute(
      `SELECT payment_method_id, method_code, display_name, method_type, is_enabled
         FROM payment_methods WHERE payment_method_id = ?`, [methodId]
    );
    await connection.commit();
    return mapMethod(rows[0]);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}
