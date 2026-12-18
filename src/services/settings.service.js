import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { deleteAvatar, storeAvatar } from '../utils/avatarStorage.js';
import { ensureObjectBody, invalid, rejectUnknownFields, requiredText } from '../utils/validation.js';
import { HttpError } from '../utils/http.js';
import {
  readSettingsUser, readLinkedStudents, readBimbelSettings, updateProfile,
  readPasswordHash, updatePassword, updatePreferences, updateBimbelSettings
} from '../repositories/settings.repository.js';

function parseNotifications(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid([{ field: 'notifications', message: 'Harus berupa objek' }]);
  rejectUnknownFields(value, ['email', 'whatsapp', 'push']);
  const result = {};
  for (const key of Object.keys(value)) {
    if (typeof value[key] !== 'boolean') invalid([{ field: `notifications.${key}`, message: 'Harus berupa boolean' }]);
    result[key] = value[key];
  }
  return result;
}

export async function getSettings(userId) {
  const user = await readSettingsUser(userId);
  const notifications = typeof user.notification_preferences === 'string'
    ? JSON.parse(user.notification_preferences || '{}') : (user.notification_preferences || {});
  const notificationsEnabled = typeof notifications.enabled === 'boolean'
    ? notifications.enabled : Object.entries(notifications).some(([key, value]) => key !== 'enabled' && value === true);
  const data = {
    id: Number(user.user_id), name: user.full_name, email: user.email,
    phone: user.phone, avatar_url: user.avatar ? `${env.avatarPublicBaseUrl}${user.avatar}` : null,
    role: user.role === 'parent' ? 'orang_tua' : user.role,
    theme: user.theme_preference || user.theme, notifications_enabled: notificationsEnabled,
    notifications
  };
  if (user.role === 'admin') {
    const b = await readBimbelSettings();
    data.bimbel_settings = {
      bimbel_name: b.bimbel_name, bimbel_address: b.bimbel_address, bimbel_phone: b.bimbel_phone,
      payment_due_days: Number(b.payment_due_days), late_fee_amount: String(b.late_fee_amount),
      default_spp_amount: String(b.default_spp_amount), due_day: Number(b.due_day),
      bank_account_info: b.bank_account_info,
      auto_reminder_enabled: Boolean(b.auto_reminder_enabled)
    };
  } else {
    data.students = (await readLinkedStudents(userId)).map((s) => {
      const paymentStatus = Number(s.overdue_count) > 0 ? 'overdue'
        : Number(s.unpaid_count) > 0 ? 'waiting'
          : Number(s.pending_invoice_count) > 0 ? 'pending_verification'
            : Number(s.paid_count) > 0 ? 'paid' : 'waiting';
      return {
        paymentStatus,
        paymentStatusLabel: ({ overdue: 'Menunggak', waiting: 'Menunggu', pending_verification: 'Menunggu Verifikasi', paid: 'Lunas' })[paymentStatus],
        studentId: Number(s.student_id), studentNumber: s.student_number,
        name: s.full_name, gradeName: s.grade_name, studentStatus: s.student_status,
        billingSummary: {
        invoiceCount: Number(s.invoice_count), unpaidInvoiceCount: Number(s.unpaid_count),
        pendingInvoiceCount: Number(s.pending_invoice_count), paidInvoiceCount: Number(s.paid_count),
        cancelledInvoiceCount: Number(s.cancelled_count), overdueInvoiceCount: Number(s.overdue_count),
        outstandingAmount: String(s.outstanding_amount),
        paymentCount: Number(s.payment_count), initiatedPaymentCount: Number(s.initiated_payment_count),
        pendingPaymentCount: Number(s.pending_payment_count), verifiedPaymentCount: Number(s.verified_payment_count),
        rejectedPaymentCount: Number(s.rejected_payment_count), failedPaymentCount: Number(s.failed_payment_count)
        }
      };
    });
  }
  return data;
}

export async function changeProfile(body, file, userId) {
  ensureObjectBody(body);
  rejectUnknownFields(body, ['fullName', 'email', 'phone']);
  const changes = {};
  if (Object.hasOwn(body, 'fullName')) changes.fullName = requiredText(body.fullName, 'fullName', 160);
  if (Object.hasOwn(body, 'email')) {
    const email = requiredText(body.email, 'email', 254);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) invalid([{ field: 'email', message: 'Format email tidak valid' }]);
    changes.email = email;
  }
  if (Object.hasOwn(body, 'phone')) {
    if (body.phone === '') changes.phone = null;
    else if (body.phone === null) changes.phone = null;
    else {
      const phone = requiredText(body.phone, 'phone', 32);
      if (!/^[+\d().\-\s]+$/.test(phone)) invalid([{ field: 'phone', message: 'Format nomor telepon tidak valid' }]);
      changes.phone = phone;
    }
  }
  if (!Object.keys(changes).length && !file) invalid([{ field: 'body', message: 'Minimal satu field atau foto harus dikirim' }]);
  const oldUser = file ? await readSettingsUser(userId) : null;
  const newAvatar = file ? await storeAvatar(file) : null;
  if (newAvatar) changes.avatar = newAvatar;
  try { await updateProfile(userId, changes); }
  catch (error) {
    if (newAvatar) await deleteAvatar(newAvatar);
    if (changes.email && error.code === 'ER_DUP_ENTRY') {
      throw Object.assign(new HttpError(422, 'Email sudah digunakan oleh akun lain', 'VALIDATION_FAILED'), {
        errors: [{ field: 'email', message: 'Email sudah digunakan oleh akun lain' }]
      });
    }
    throw error;
  }
  if (newAvatar && oldUser.avatar) await deleteAvatar(oldUser.avatar);
  return getSettings(userId);
}

export async function patchProfile(body, userId) {
  ensureObjectBody(body);
  rejectUnknownFields(body, ['fullName', 'name', 'email', 'phone', 'noHp']);
  const normalized = { ...body };
  if (!Object.hasOwn(normalized, 'fullName') && Object.hasOwn(normalized, 'name')) normalized.fullName = normalized.name;
  if (!Object.hasOwn(normalized, 'phone') && Object.hasOwn(normalized, 'noHp')) normalized.phone = normalized.noHp;
  delete normalized.name;
  delete normalized.noHp;
  const changes = {};
  if (Object.hasOwn(normalized, 'fullName')) changes.fullName = requiredText(normalized.fullName, 'fullName', 160);
  if (Object.hasOwn(normalized, 'email')) {
    const email = requiredText(normalized.email, 'email', 254);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) invalid([{ field: 'email', message: 'Format email tidak valid' }]);
    changes.email = email;
  }
  if (Object.hasOwn(normalized, 'phone')) {
    if (normalized.phone === null || normalized.phone === '') changes.phone = null;
    else {
      const phone = requiredText(normalized.phone, 'phone', 32);
      if (!/^[+\d().\-\s]+$/.test(phone)) invalid([{ field: 'phone', message: 'Format nomor telepon tidak valid' }]);
      changes.phone = phone;
    }
  }
  if (!Object.keys(changes).length) invalid([{ field: 'body', message: 'Minimal satu field harus diubah' }]);
  try {
    const user = await updateProfile(userId, changes);
    return { id: Number(user.user_id), name: user.full_name, email: user.email, phone: user.phone };
  } catch (error) {
    if (changes.email && error.code === 'ER_DUP_ENTRY') {
      throw Object.assign(new HttpError(422, 'Email sudah digunakan oleh akun lain', 'VALIDATION_FAILED'), {
        errors: [{ field: 'email', message: 'Email sudah digunakan oleh akun lain' }]
      });
    }
    throw error;
  }
}

export async function changePassword(body, userId) {
  ensureObjectBody(body);
  rejectUnknownFields(body, ['current_password', 'new_password']);
  if (typeof body.current_password !== 'string' || !body.current_password || body.current_password.length > 1024) invalid([{ field: 'current_password', message: 'Wajib berupa teks maksimal 1024 karakter' }]);
  if (typeof body.new_password !== 'string' || !body.new_password || body.new_password.length > 1024) invalid([{ field: 'new_password', message: 'Wajib berupa teks maksimal 1024 karakter' }]);
  const current = body.current_password;
  const next = body.new_password;
  if (next.length < 8) invalid([{ field: 'new_password', message: 'Minimal 8 karakter' }]);
  const hash = await readPasswordHash(userId);
  if (!hash || hash.includes('REPLACE_WITH_REAL') || !(await bcrypt.compare(current, hash))) {
    throw Object.assign(new HttpError(422, 'Kata sandi saat ini tidak sesuai', 'CURRENT_PASSWORD_INVALID'), {
      errors: [{ field: 'current_password', message: 'Kata sandi saat ini tidak sesuai' }]
    });
  }
  await updatePassword(userId, await bcrypt.hash(next, 12));
  return { updated: true };
}

export async function changePreferences(body, userId) {
  ensureObjectBody(body);
  rejectUnknownFields(body, ['theme', 'notifications', 'notifications_enabled']);
  const changes = {};
  if (Object.hasOwn(body, 'theme')) {
    if (!['light', 'dark', 'system'].includes(body.theme)) invalid([{ field: 'theme', message: "Harus 'light', 'dark', atau 'system'" }]);
    changes.theme = body.theme;
  }
  if (Object.hasOwn(body, 'notifications')) changes.notifications = parseNotifications(body.notifications);
  if (Object.hasOwn(body, 'notifications_enabled')) {
    if (typeof body.notifications_enabled !== 'boolean') invalid([{ field: 'notifications_enabled', message: 'Harus berupa true atau false' }]);
    changes.notifications_enabled = body.notifications_enabled;
  }
  if (!Object.keys(changes).length) invalid([{ field: 'body', message: 'Minimal satu field harus diubah' }]);
  await updatePreferences(userId, changes);
  return getSettings(userId);
}

export async function changeBimbel(body, userId) {
  ensureObjectBody(body);
  const allowed = ['bimbel_name', 'bimbel_address', 'bimbel_phone', 'payment_due_days', 'late_fee_amount', 'bank_account_info', 'auto_reminder_enabled', 'default_spp_amount', 'due_day'];
  rejectUnknownFields(body, allowed);
  const changes = {};
  for (const key of ['bimbel_name', 'bimbel_address', 'bank_account_info']) {
    if (Object.hasOwn(body, key)) {
      if (key === 'bank_account_info' && typeof body[key] === 'string' && body[key].length <= 2000) changes[key] = body[key].trim();
      else changes[key] = requiredText(body[key], key, key === 'bank_account_info' ? 2000 : 500);
    }
  }
  if (Object.hasOwn(body, 'bimbel_phone')) {
    if (body.bimbel_phone === null || body.bimbel_phone === '') changes.bimbel_phone = null;
    else {
      changes.bimbel_phone = requiredText(body.bimbel_phone, 'bimbel_phone', 32);
      if (!/^[+\d().\-\s]+$/.test(changes.bimbel_phone)) invalid([{ field: 'bimbel_phone', message: 'Format nomor telepon tidak valid' }]);
    }
  }
  if (Object.hasOwn(body, 'payment_due_days')) {
    const n = Number(body.payment_due_days);
    if (!Number.isInteger(n) || n < 1 || n > 365) invalid([{ field: 'payment_due_days', message: 'Harus bilangan bulat 1 sampai 365' }]);
    changes.payment_due_days = n;
  }
  if (Object.hasOwn(body, 'late_fee_amount')) {
    const n = Number(body.late_fee_amount);
    if (!Number.isFinite(n) || n < 0 || n > 999999999999.99 || !/^\d+(\.\d{1,2})?$/.test(String(body.late_fee_amount))) invalid([{ field: 'late_fee_amount', message: 'Nominal harus angka non-negatif dengan maksimal 2 desimal' }]);
    changes.late_fee_amount = n;
  }
  if (Object.hasOwn(body, 'auto_reminder_enabled')) {
    if (typeof body.auto_reminder_enabled !== 'boolean') invalid([{ field: 'auto_reminder_enabled', message: 'Harus berupa boolean' }]);
    changes.auto_reminder_enabled = body.auto_reminder_enabled;
  }
  if (Object.hasOwn(body, 'default_spp_amount')) {
    const n = Number(body.default_spp_amount);
    if (!Number.isFinite(n) || n < 0 || n > 999999999999.99 || !/^\d+(\.\d{1,2})?$/.test(String(body.default_spp_amount))) invalid([{ field: 'default_spp_amount', message: 'Nominal harus angka non-negatif dengan maksimal 2 desimal' }]);
    changes.default_spp_amount = n;
  }
  if (Object.hasOwn(body, 'due_day')) {
    const n = Number(body.due_day);
    if (!Number.isInteger(n) || n < 1 || n > 31) invalid([{ field: 'due_day', message: 'Harus bilangan bulat 1 sampai 31' }]);
    changes.due_day = n;
  }
  if (!Object.keys(changes).length) invalid([{ field: 'body', message: 'Minimal satu field harus diubah' }]);
  await updateBimbelSettings(changes, userId);
  return getSettings(userId);
}

