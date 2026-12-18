import { addReminder } from '../services/reminders.service.js';
import { adminSummary, createEntry, deleteEntry, updateEntry, editSpp, listEntries, markSppPaid, pendingSpp } from '../services/adminDashboard.service.js';
import { success } from '../utils/http.js';

export async function adminSummaryController(req, res, next) {
  try { return success(res, req, 'Ringkasan admin', await adminSummary()); }
  catch (error) { return next(error); }
}
export async function listEntriesController(req, res, next) {
  try { const result = await listEntries(req.entryType, req.query); return success(res, req, 'Daftar data', { items: result.items }, 200, result.meta); }
  catch (error) { return next(error); }
}
export async function createEntryController(req, res, next) {
  try { return success(res, req, 'Data berhasil ditambahkan', await createEntry(req.entryType, req.body), 201); }
  catch (error) { return next(error); }
}
export async function updateEntryController(req, res, next) {
  try { return success(res, req, 'Data berhasil diperbarui', await updateEntry(req.entryType, req.params.id, req.body)); }
  catch (error) { return next(error); }
}
export async function deleteEntryController(req, res, next) {
  try { return success(res, req, 'Data berhasil dihapus', await deleteEntry(req.entryType, req.params.id)); }
  catch (error) { return next(error); }
}
export async function pendingSppController(req, res, next) {
  try { const result = await pendingSpp(req.query); return success(res, req, 'Daftar SPP menunggu', { items: result.items }, 200, result.meta); }
  catch (error) { return next(error); }
}
export async function editSppController(req, res, next) {
  try { return success(res, req, 'Tagihan SPP berhasil diperbarui', await editSpp(req.params.id, req.body, req.auth.userId)); }
  catch (error) { return next(error); }
}
export async function markSppPaidController(req, res, next) {
  try { return success(res, req, 'Pembayaran SPP berhasil diverifikasi', await markSppPaid(req.params.id, req.body, req.auth.userId)); }
  catch (error) { return next(error); }
}
export async function remindSppController(req, res, next) {
  try { return success(res, req, 'Catatan pengingat dibuat', await addReminder(req.params.id, req.auth.userId), 201); }
  catch (error) { return next(error); }
}
