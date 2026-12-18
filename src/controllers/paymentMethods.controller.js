import { addPaymentMethod, editPaymentMethod, listEnabledMethods } from '../services/paymentMethods.service.js';
import { success } from '../utils/http.js';

export async function listPaymentMethodsController(req, res, next) {
  try { return success(res, req, 'Metode pembayaran aktif', await listEnabledMethods()); }
  catch (error) { return next(error); }
}

export async function createPaymentMethodController(req, res, next) {
  try { return success(res, req, 'Metode pembayaran berhasil dibuat', await addPaymentMethod(req.body, req.auth.userId), 201); }
  catch (error) { return next(error); }
}

export async function updatePaymentMethodController(req, res, next) {
  try { return success(res, req, 'Metode pembayaran berhasil diperbarui', await editPaymentMethod(req.params.paymentMethodId, req.body, req.auth.userId)); }
  catch (error) { return next(error); }
}
