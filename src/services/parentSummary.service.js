import { getParentAnnualSummary } from '../repositories/parentSummary.repository.js';
import { HttpError } from '../utils/http.js';
import { requiredText } from '../utils/validation.js';

function activeAcademicYear() {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jakarta', year: 'numeric', month: 'numeric' }).formatToParts(new Date());
  const year = Number(parts.find((part) => part.type === 'year').value);
  const month = Number(parts.find((part) => part.type === 'month').value);
  const first = month >= 12 ? year : year - 1;
  return `${first}/${first + 1}`;
}

export async function getParentSummary(query, parentUserId) {
  const unknown = Object.keys(query).filter((key) => key !== 'academicYear');
  if (unknown.length) throw new HttpError(400, 'Parameter tidak dikenal', 'INVALID_FILTER');
  const academicYear = query.academicYear === undefined ? activeAcademicYear() : requiredText(query.academicYear, 'academicYear', 20);
  if (!/^\d{4}\/\d{4}$/.test(academicYear)) {
    throw Object.assign(new HttpError(422, 'Tahun ajaran harus berformat YYYY/YYYY', 'VALIDATION_FAILED'), {
      errors: [{ field: 'academicYear', message: 'Tahun ajaran harus berformat YYYY/YYYY' }]
    });
  }
  return getParentAnnualSummary(parentUserId, academicYear);
}
