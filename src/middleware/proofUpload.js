import multer from 'multer';
import { env } from '../config/env.js';
import { HttpError } from '../utils/http.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.proofMaxFileSizeBytes, files: 1, fields: 0 }
}).single('proof');

export function receiveProof(req, res, next) {
  upload(req, res, (error) => {
    if (error?.code === 'LIMIT_FILE_SIZE') return next(new HttpError(413, 'Ukuran bukti melebihi batas', 'PROOF_TOO_LARGE'));
    if (error) return next(new HttpError(400, 'Permintaan unggah bukti tidak valid', 'INVALID_UPLOAD'));
    if (!req.file) return next(new HttpError(400, 'Berkas bukti wajib dikirim pada field proof', 'PROOF_REQUIRED'));
    next();
  });
}
