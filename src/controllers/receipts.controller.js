import { getReceipt, getReceipts } from '../services/receipts.service.js';
import { success } from '../utils/http.js';
import { renderReceiptPdf } from '../utils/receiptPdf.js';

export async function listReceiptsController(req, res, next) {
  try {
    const result = await getReceipts(req.query, req.auth);
    return success(res, req, 'Daftar kuitansi', { items: result.items }, 200, result.meta);
  } catch (error) { return next(error); }
}

export async function getReceiptController(req, res, next) {
  try { return success(res, req, 'Data kuitansi', await getReceipt(req.params.receiptId, req.auth)); }
  catch (error) { return next(error); }
}

export async function downloadReceiptController(req, res, next) {
  try {
    const receipt = await getReceipt(req.params.receiptId, req.auth);
    const pdf = renderReceiptPdf(receipt);
    const filename = `${receipt.receiptNumber.replace(/[^A-Za-z0-9_-]/g, '_')}.pdf`;
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Length': String(pdf.length),
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'private, no-store'
    });
    return res.status(200).send(pdf);
  } catch (error) { return next(error); }
}
