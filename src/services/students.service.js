import { createStudent, findStudent, listStudents, permanentlyDeleteStudent, updateStudent } from '../repositories/students.repository.js';
import { HttpError } from '../utils/http.js';
import { ensureObjectBody, invalid, optionalParentId, rejectUnknownFields, requiredText, requirePositiveId, validatePagination } from '../utils/validation.js';

const statuses = ['active', 'inactive', 'graduated'];

function queryText(value, field, maxLength) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || value.length > maxLength) throw new HttpError(400, `Filter ${field} tidak valid`, 'INVALID_FILTER');
  return value.trim() || undefined;
}

export async function getStudents(query, auth) {
  const unknown = Object.keys(query).filter((key) => !['q', 'gradeName', 'status', 'page', 'limit'].includes(key));
  if (unknown.length) throw new HttpError(400, 'Filter tidak dikenal', 'INVALID_FILTER');
  const { page, limit, offset } = validatePagination(query);
  const q = queryText(query.q, 'q', 100);
  const gradeName = queryText(query.gradeName, 'gradeName', 32);
  const status = queryText(query.status, 'status', 16);
  if (status && !statuses.includes(status)) throw new HttpError(400, 'Filter status tidak valid', 'INVALID_FILTER');
  const result = await listStudents({ q, gradeName, status, userId: auth.userId, isParent: auth.role === 'parent', limit, offset });
  return { items: result.items, meta: { page, limit, totalItems: result.totalItems, totalPages: Math.ceil(result.totalItems / limit) } };
}

export async function getStudent(id, auth) {
  const student = await findStudent(requirePositiveId(id, 'studentId'), { userId: auth.userId, isParent: auth.role === 'parent' });
  if (!student) throw new HttpError(404, 'Siswa tidak ditemukan', 'STUDENT_NOT_FOUND');
  return student;
}

function validateStudentFields(body, required) {
  ensureObjectBody(body);
  rejectUnknownFields(body, ['studentNumber', 'fullName', 'gradeName', 'parentUserId', 'studentStatus', ...(required ? ['initialInvoice'] : [])]);
  const changes = {};
  for (const field of ['studentNumber', 'fullName', 'gradeName']) {
    if (required || Object.hasOwn(body, field)) {
      const length = field === 'studentNumber' ? 32 : (field === 'fullName' ? 160 : 32);
      changes[field] = requiredText(body[field], field, length);
    }
  }
  if (required || Object.hasOwn(body, 'parentUserId')) changes.parentUserId = body.parentUserId === undefined ? null : optionalParentId(body.parentUserId);
  if (Object.hasOwn(body, 'studentStatus')) {
    if (!statuses.includes(body.studentStatus)) invalid([{ field: 'studentStatus', message: 'Status tidak valid' }]);
    changes.studentStatus = body.studentStatus;
  } else if (required) changes.studentStatus = 'active';
  if (required && Object.hasOwn(body, 'initialInvoice')) {
    const invoice = body.initialInvoice;
    if (!invoice || typeof invoice !== 'object' || Array.isArray(invoice)) invalid([{ field: 'initialInvoice', message: 'Harus berupa objek tagihan' }]);
    rejectUnknownFields(invoice, ['title', 'billingPeriod', 'academicYear', 'amountDue', 'dueDate']);
    const amountDue = invoice.amountDue;
    if (typeof amountDue !== 'string' || !/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(amountDue) || Number(amountDue) <= 0) {
      invalid([{ field: 'initialInvoice.amountDue', message: 'Nominal tagihan wajib lebih dari 0 dengan maksimal dua desimal' }]);
    }
    let dueDate = null;
    if (Object.hasOwn(invoice, 'dueDate') && invoice.dueDate !== null) {
      if (typeof invoice.dueDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(invoice.dueDate)) invalid([{ field: 'initialInvoice.dueDate', message: 'Gunakan format tanggal YYYY-MM-DD' }]);
      const parsed = new Date(`${invoice.dueDate}T00:00:00.000Z`);
      if (Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== invoice.dueDate) invalid([{ field: 'initialInvoice.dueDate', message: 'Tanggal jatuh tempo tidak valid' }]);
      dueDate = invoice.dueDate;
    }
    changes.initialInvoice = {
      title: requiredText(invoice.title, 'initialInvoice.title', 160),
      billingPeriod: requiredText(invoice.billingPeriod, 'initialInvoice.billingPeriod', 40),
      academicYear: requiredText(invoice.academicYear, 'initialInvoice.academicYear', 20),
      amountDue: `${amountDue.split('.')[0]}.${(amountDue.split('.')[1] || '').padEnd(2, '0')}`,
      dueDate
    };
  }
  if (!required && Object.keys(changes).length === 0) invalid([{ field: 'body', message: 'Minimal satu field harus diubah' }]);
  return changes;
}

export async function addStudent(body, actorId) {
  return createStudent(validateStudentFields(body, true), actorId);
}

export async function editStudent(id, body, actorId) {
  const studentId = requirePositiveId(id, 'studentId');
  return updateStudent(studentId, validateStudentFields(body, false), actorId);
}

export async function permanentlyRemoveStudent(id, actorId) {
  return permanentlyDeleteStudent(requirePositiveId(id, 'studentId'), actorId);
}
