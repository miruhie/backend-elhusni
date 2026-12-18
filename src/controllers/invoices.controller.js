import { addInvoice, editInvoice, getInvoice, getInvoices, removeInvoice } from '../services/invoices.service.js';
import { addReminder } from '../services/reminders.service.js';
import { success } from '../utils/http.js';

export async function listInvoicesController(req, res, next) {
  try {
    const result = await getInvoices(req.query, req.auth);
    return success(res, req, 'Daftar tagihan', { items: result.items }, 200, result.meta);
  } catch (error) { return next(error); }
}

export async function getInvoiceController(req, res, next) {
  try { return success(res, req, 'Data tagihan', await getInvoice(req.params.invoiceId, req.auth)); }
  catch (error) { return next(error); }
}

export async function createInvoiceController(req, res, next) {
  try { return success(res, req, 'Tagihan berhasil dibuat', await addInvoice(req.body, req.auth.userId), 201); }
  catch (error) { return next(error); }
}

export async function updateInvoiceController(req, res, next) {
  try { return success(res, req, 'Tagihan berhasil diperbarui', await editInvoice(req.params.invoiceId, req.body, req.auth.userId)); }
  catch (error) { return next(error); }
}

export async function cancelInvoiceController(req, res, next) {
  try { return success(res, req, 'Tagihan berhasil dibatalkan', await removeInvoice(req.params.invoiceId, req.auth.userId)); }
  catch (error) { return next(error); }
}

export async function createInvoiceReminderController(req, res, next) {
  try { return success(res, req, 'Catatan pengingat dibuat', await addReminder(req.params.invoiceId, req.auth.userId), 201); }
  catch (error) { return next(error); }
}
