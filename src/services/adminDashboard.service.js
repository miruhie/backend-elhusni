import { editInvoice, removeInvoice } from './invoices.service.js';
import { getAdminSummary, listAdminEntries, addAdminEntry, editAdminEntry, removeAdminEntry, listPendingSpp, updateSppStatus } from '../repositories/adminDashboard.repository.js';
import { ensureObjectBody, invalid, rejectUnknownFields, requiredText, requirePositiveId, validatePagination } from '../utils/validation.js';

function currentMonth() {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit' }).formatToParts(new Date());
  const year = parts.find((part) => part.type === 'year').value;
  const month = parts.find((part) => part.type === 'month').value;
  const lastDay = new Date(Date.UTC(Number(year), Number(month), 0)).getUTCDate();
  const names = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  return { from: `${year}-${month}-01`, to: `${year}-${month}-${String(lastDay).padStart(2, '0')}`, period: { bulan: Number(month), tahun: Number(year), label: `${names[Number(month) - 1]} ${year}` } };
}

export async function adminSummary() {
  const range = currentMonth();
  return getAdminSummary(range.from, range.to, range.period);
}

function validateDate(value, field) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) invalid([{ field, message: 'Gunakan format tanggal YYYY-MM-DD' }]);
  const [year, month, day] = value.split('-').map(Number);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (year < 1000 || check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) invalid([{ field, message: 'Tanggal tidak valid sesuai kalender' }]);
  return value;
}

export function validateAdminEntry(body, partial = false) {
  ensureObjectBody(body);
  rejectUnknownFields(body, ['name', 'category', 'amount', 'date', 'notes']);
  const result = {};
  for (const field of ['name', 'category']) if (!partial || Object.hasOwn(body, field)) result[field] = requiredText(body[field], field, field === 'name' ? 160 : 80);
  if (!partial || Object.hasOwn(body, 'amount')) {
    const amount = typeof body.amount === 'number' ? String(body.amount) : body.amount;
    if (typeof amount !== 'string' || !/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(amount)) invalid([{ field: 'amount', message: 'Nominal harus angka valid minimal 0 dengan maksimal 2 desimal' }]);
    result.amount = `${amount.split('.')[0]}.${(amount.split('.')[1] || '').padEnd(2, '0')}`;
  }
  if (!partial || Object.hasOwn(body, 'date')) result.date = validateDate(body.date, 'date');
  if (Object.hasOwn(body, 'notes')) {
    if (body.notes !== null && (typeof body.notes !== 'string' || body.notes.length > 1000)) invalid([{ field: 'notes', message: 'Catatan harus teks maksimal 1000 karakter atau null' }]);
    result.notes = body.notes === null ? null : body.notes.trim();
  }
  if (!partial && !Object.hasOwn(result, 'notes')) result.notes = null;
  if (partial && !Object.keys(result).length) invalid([{ field: 'body', message: 'Minimal satu field harus diubah' }]);
  return result;
}

export async function listEntries(type, query) {
  const { page, limit, offset } = validatePagination(query);
  const result = await listAdminEntries(type, { limit, offset });
  return { ...result, meta: { page, limit, totalItems: result.totalItems, totalPages: Math.ceil(result.totalItems / limit) } };
}
export async function createEntry(type, body) { return addAdminEntry(type, validateAdminEntry(body)); }
export async function updateEntry(type, id, body) { return editAdminEntry(type, requirePositiveId(id, 'id'), validateAdminEntry(body, true)); }
export async function deleteEntry(type, id) { return removeAdminEntry(type, requirePositiveId(id, 'id')); }
export async function pendingSpp(query) {
  const { page, limit, offset } = validatePagination(query);
  const result = await listPendingSpp({ limit, offset });
  return { ...result, meta: { page, limit, totalItems: result.totalItems, totalPages: Math.ceil(result.totalItems / limit) } };
}
export async function editSpp(id, body, actorId) { return editInvoice(id, body, actorId); }
export async function markSppPaid(id, body, actorId) {
  ensureObjectBody(body);
  rejectUnknownFields(body, ['status']);
  if (body.status !== 'paid') invalid([{ field: 'status', message: 'Status yang dapat diproses melalui verifikasi adalah paid' }]);
  return updateSppStatus(requirePositiveId(id, 'invoiceId'), 'paid', actorId);
}
export async function deleteSpp(id, actorId) { return removeInvoice(id, actorId); }
