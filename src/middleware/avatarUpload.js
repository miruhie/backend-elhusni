import multer from 'multer';
import { env } from '../config/env.js';
import { HttpError } from '../utils/http.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.avatarMaxFileSizeBytes, files: 1, fields: 10 }
}).single('avatar');

export function receiveAvatar(req, res, next) {
  upload(req, res, (error) => {
    if (error?.code === 'LIMIT_FILE_SIZE') return next(new HttpError(413, 'Ukuran foto profil melebihi batas', 'AVATAR_TOO_LARGE'));
    if (error) return next(new HttpError(400, 'Permintaan unggah foto profil tidak valid', 'INVALID_UPLOAD'));
    next();
  });
}
