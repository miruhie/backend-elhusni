import { createReminder } from '../repositories/reminders.repository.js';
import { requirePositiveId } from '../utils/validation.js';

export function addReminder(invoiceId, actorId) {
  return createReminder(requirePositiveId(invoiceId, 'invoiceId'), actorId);
}
