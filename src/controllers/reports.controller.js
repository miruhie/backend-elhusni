import { invoiceReport, paymentReport } from '../services/reports.service.js';
import { success } from '../utils/http.js';

export async function paymentsReportController(req, res, next) {
  try {
    const result = await paymentReport(req.query);
    return success(res, req, 'Laporan pembayaran', { items: result.items, summary: result.summary }, 200, result.meta);
  } catch (error) { return next(error); }
}

export async function invoicesReportController(req, res, next) {
  try {
    const result = await invoiceReport(req.query);
    return success(res, req, 'Laporan tagihan', { items: result.items, summary: result.summary }, 200, result.meta);
  } catch (error) { return next(error); }
}
