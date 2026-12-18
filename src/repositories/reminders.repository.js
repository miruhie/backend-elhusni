import { pool } from '../config/database.js';
import { HttpError } from '../utils/http.js';

export async function createReminder(invoiceId, actorId) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [invoices] = await connection.execute(
      'SELECT invoice_status FROM invoices WHERE invoice_id = ? FOR UPDATE', [invoiceId]
    );
    if (!invoices.length) throw new HttpError(404, 'Tagihan tidak ditemukan', 'INVOICE_NOT_FOUND');
    if (invoices[0].invoice_status !== 'unpaid') {
      throw new HttpError(409, 'Pengingat hanya dapat dicatat untuk tagihan unpaid', 'INVOICE_NOT_REMINDABLE');
    }
    const createdAt = new Date().toISOString();
    const [result] = await connection.execute(
      `INSERT INTO audit_logs (user_id, action_code, entity_type, entity_id, details, created_at)
       VALUES (?, 'invoice.reminder_created', 'invoice', ?, ?, UTC_TIMESTAMP())`,
      [actorId, invoiceId, JSON.stringify({ deliveryStatus: 'not_sent' })]
    );
    await connection.commit();
    return { reminderId: Number(result.insertId), invoiceId, createdAt, deliveryStatus: 'not_sent' };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}
