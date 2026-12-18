import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { findLoginUser, findPublicUserById, listLinkedStudents, updateOwnProfile } from '../repositories/users.repository.js';
import { HttpError } from '../utils/http.js';
import { ensureObjectBody, invalid, rejectUnknownFields, requiredText } from '../utils/validation.js';

function publicProfile(user) {
  return { userId: Number(user.user_id), fullName: user.full_name, email: user.email, username: user.username, phone: user.phone, role: user.role };
}

export async function login(identifier, password) {
  if (env.jwtSecret.length < 32) throw new HttpError(503, 'Autentikasi belum dikonfigurasi', 'AUTH_UNAVAILABLE');
  const user = await findLoginUser(identifier);
  if (!user || !user.password_hash || user.password_hash.includes('REPLACE_WITH_REAL')) {
    throw new HttpError(401, 'Kredensial tidak valid', 'INVALID_CREDENTIALS');
  }
  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) throw new HttpError(401, 'Kredensial tidak valid', 'INVALID_CREDENTIALS');
  const accessToken = jwt.sign({ role: user.role }, env.jwtSecret, {
    algorithm: 'HS256', subject: String(user.user_id), expiresIn: env.jwtExpiresInSeconds
  });
  return {
    accessToken,
    tokenType: 'Bearer',
    expiresIn: env.jwtExpiresInSeconds,
    user: { userId: Number(user.user_id), fullName: user.full_name, role: user.role }
  };
}

export async function getCurrentUser(userId) {
  const user = await findPublicUserById(userId);
  if (!user) throw new HttpError(401, 'Akun tidak aktif atau tidak ditemukan', 'ACCOUNT_UNAVAILABLE');
  const result = publicProfile(user);
  if (user.role === 'parent') {
    result.students = (await listLinkedStudents(userId)).map((student) => ({
      studentId: Number(student.student_id), studentNumber: student.student_number,
      fullName: student.full_name, gradeName: student.grade_name, studentStatus: student.student_status
    }));
  }
  return result;
}

export async function updateCurrentUserProfile(body, userId) {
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
    if (body.phone === null) changes.phone = null;
    else {
      const phone = requiredText(body.phone, 'phone', 32);
      if (!/^[+\d().\-\s]+$/.test(phone)) invalid([{ field: 'phone', message: 'Format nomor telepon tidak valid' }]);
      changes.phone = phone;
    }
  }
  if (!Object.keys(changes).length) invalid([{ field: 'body', message: 'Minimal satu field harus diubah' }]);
  return publicProfile(await updateOwnProfile(userId, changes));
}
