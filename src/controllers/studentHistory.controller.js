import { getStudentPaymentHistory } from '../services/invoices.service.js';
import { success } from '../utils/http.js';

export async function studentPaymentHistoryController(req, res, next) {
  try {
    const result = await getStudentPaymentHistory(req.params.studentId, req.query, req.auth);
    return success(res, req, 'Riwayat tagihan dan pembayaran siswa', { items: result.items }, 200, result.meta);
  } catch (error) { return next(error); }
}
