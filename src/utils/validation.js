import { HttpError } from './http.js';

export function invalid(fields) {
  throw Object.assign(new HttpError(422, 'Validasi gagal', 'VALIDATION_FAILED'), { errors: fields });
}

export function requirePositiveId(value, field = 'id') {
  if (!/^\d+$/.test(String(value)) || !Number.isSafeInteger(Number(value)) || Number(value) < 1) {
    invalid([{ field, message: 'Harus berupa bilangan bulat positif' }]);
  }
  return Number(value);
}

export function validatePagination(query) {
  const page = query.page === undefined ? 1 : Number(query.page);
  const limit = query.limit === undefined ? 20 : Number(query.limit);
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100 || !Number.isSafeInteger((page - 1) * limit)) {
    throw new HttpError(400, 'page atau limit tidak valid', 'INVALID_PAGINATION');
  }
  return { page, limit, offset: (page - 1) * limit };
}

export function ensureObjectBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'Body harus berupa objek JSON', 'INVALID_BODY');
  }
  return body;
}

export function rejectUnknownFields(body, allowed) {
  const unknown = Object.keys(body).filter((key) => !allowed.includes(key));
  if (unknown.length) invalid(unknown.map((field) => ({ field, message: 'Field tidak dikenal' })));
}

export function requiredText(value, field, maxLength) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > maxLength) {
    invalid([{ field, message: `Wajib berupa teks 1 sampai ${maxLength} karakter` }]);
  }
  return value.trim();
}

export function optionalParentId(value) {
  if (value === null) return null;
  if (!Number.isSafeInteger(Number(value)) || Number(value) < 1) {
    invalid([{ field: 'parentUserId', message: 'Harus berupa ID wali positif atau null' }]);
  }
  return Number(value);
}
