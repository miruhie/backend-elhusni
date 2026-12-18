import { access, createReadStream } from 'node:fs';
import { promisify } from 'node:util';
import { getPayment, getPaymentProof, getPayments, initiatePayment, rejectPaymentRequest, submitProof, verifyPayment } from '../services/payments.service.js';
import { HttpError, success } from '../utils/http.js';
import { proofFilePath } from '../utils/proofStorage.js';

const accessFile = promisify(access);

export async function listPaymentsController(req, res, next) {
  try {
    const result = await getPayments(req.query, req.auth);
    return success(res, req, 'Daftar pembayaran', { items: result.items }, 200, result.meta);
  } catch (error) { return next(error); }
}

export async function getPaymentController(req, res, next) {
  try { return success(res, req, 'Data pembayaran', await getPayment(req.params.paymentId, req.auth)); }
  catch (error) { return next(error); }
}

export async function initiatePaymentController(req, res, next) {
  try { return success(res, req, 'Instruksi pembayaran dibuat', await initiatePayment(req.params.invoiceId, req.body, req.auth.userId), 201); }
  catch (error) { return next(error); }
}

export async function submitProofController(req, res, next) {
  try { return success(res, req, 'Bukti pembayaran dikirim untuk verifikasi', await submitProof(req.params.paymentId, req.auth.userId, req.file)); }
  catch (error) { return next(error); }
}

export async function verifyPaymentController(req, res, next) {
  try { return success(res, req, 'Pembayaran berhasil diverifikasi', await verifyPayment(req.params.paymentId, req.body, req.auth.userId)); }
  catch (error) { return next(error); }
}

export async function rejectPaymentController(req, res, next) {
  try { return success(res, req, 'Pembayaran ditolak', await rejectPaymentRequest(req.params.paymentId, req.body, req.auth.userId)); }
  catch (error) { return next(error); }
}

export async function downloadPaymentProofController(req, res, next) {
  try {
    const storageKey = await getPaymentProof(req.params.paymentId, req.auth);
    const extension = storageKey.split('.').at(-1);
    const contentType = { jpg: 'image/jpeg', png: 'image/png', pdf: 'application/pdf' }[extension];
    const path = proofFilePath(storageKey);
    try { await accessFile(path); }
    catch (error) {
      if (error.code === 'ENOENT') throw new HttpError(404, 'Berkas bukti tidak ditemukan', 'PROOF_NOT_FOUND');
      throw error;
    }
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `inline; filename="proof.${extension}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const stream = createReadStream(path);
    stream.on('error', next);
    return stream.pipe(res);
  } catch (error) { return next(error); }
}
