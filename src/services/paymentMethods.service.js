import { createPaymentMethod, listEnabledMethods, updatePaymentMethod } from '../repositories/paymentMethods.repository.js';
import { invalid, ensureObjectBody, rejectUnknownFields, requiredText, requirePositiveId } from '../utils/validation.js';

const methodTypes = ['virtual_account', 'qris', 'bank_transfer'];

export { listEnabledMethods };

function validateMethodFields(body, required) {
  ensureObjectBody(body);
  rejectUnknownFields(body, required ? ['methodCode', 'displayName', 'methodType', 'isEnabled'] : ['displayName', 'isEnabled']);
  const changes = {};
  if (required || Object.hasOwn(body, 'displayName')) changes.displayName = requiredText(body.displayName, 'displayName', 100);
  if (required) {
    const methodCode = requiredText(body.methodCode, 'methodCode', 40);
    if (!/^[a-z0-9_]+$/.test(methodCode)) invalid([{ field: 'methodCode', message: 'Gunakan huruf kecil, angka, atau garis bawah' }]);
    changes.methodCode = methodCode;
    if (!methodTypes.includes(body.methodType)) invalid([{ field: 'methodType', message: 'Jenis metode tidak valid' }]);
    changes.methodType = body.methodType;
  }
  if (required || Object.hasOwn(body, 'isEnabled')) {
    if (typeof body.isEnabled !== 'boolean') invalid([{ field: 'isEnabled', message: 'Harus berupa boolean' }]);
    changes.isEnabled = body.isEnabled;
  }
  if (!required && !Object.keys(changes).length) invalid([{ field: 'body', message: 'Minimal satu field harus diubah' }]);
  return changes;
}

export async function addPaymentMethod(body, actorId) {
  return createPaymentMethod(validateMethodFields(body, true), actorId);
}

export async function editPaymentMethod(id, body, actorId) {
  return updatePaymentMethod(requirePositiveId(id, 'paymentMethodId'), validateMethodFields(body, false), actorId);
}
