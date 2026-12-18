import { getConfiguration, updateConfiguration } from '../repositories/configuration.repository.js';
import { ensureObjectBody, invalid, rejectUnknownFields, requiredText } from '../utils/validation.js';

export { getConfiguration };

export async function editConfiguration(body, actorId) {
  ensureObjectBody(body);
  rejectUnknownFields(body, ['schoolName', 'academicYear']);
  const changes = {};
  if (Object.hasOwn(body, 'schoolName')) changes.schoolName = requiredText(body.schoolName, 'schoolName', 160);
  if (Object.hasOwn(body, 'academicYear')) changes.academicYear = requiredText(body.academicYear, 'academicYear', 20);
  if (!Object.keys(changes).length) invalid([{ field: 'body', message: 'Minimal satu field harus diubah' }]);
  return updateConfiguration(changes, actorId);
}
