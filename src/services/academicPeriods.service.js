import { createAcademicPeriod, listAcademicPeriods } from '../repositories/academicPeriods.repository.js';
import { ensureObjectBody, invalid, rejectUnknownFields, requiredText } from '../utils/validation.js';

export function validatePeriodDate(value, field) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    invalid([{ field, message: 'Tanggal harus berformat YYYY-MM-DD' }]);
  }
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    invalid([{ field, message: 'Tanggal tidak valid menurut kalender' }]);
  }
  return value;
}

export async function getAcademicPeriods() {
  return listAcademicPeriods();
}

export async function addAcademicPeriod(body, actorId) {
  ensureObjectBody(body);
  rejectUnknownFields(body, ['academicYear', 'startDate', 'endDate']);
  const academicYear = requiredText(body.academicYear, 'academicYear', 20);
  const startDate = validatePeriodDate(body.startDate, 'startDate');
  const endDate = validatePeriodDate(body.endDate, 'endDate');
  if (endDate <= startDate) invalid([{ field: 'endDate', message: 'Harus setelah tanggal mulai' }]);
  return createAcademicPeriod({ academicYear, startDate, endDate }, actorId);
}
