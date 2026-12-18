import { addReminder } from '../services/reminders.service.js';
import { success } from '../utils/http.js';

export async function createReminderController(req, res, next) {
  try { return success(res, req, 'Catatan pengingat dibuat', await addReminder(req.params.invoiceId, req.auth.userId), 201); }
  catch (error) { return next(error); }
}
