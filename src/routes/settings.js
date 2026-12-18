import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { receiveAvatar } from '../middleware/avatarUpload.js';
import {
  getSettingsController, updateSettingsProfileController, updateSettingsPasswordController,
  updateSettingsPreferencesController, updateBimbelSettingsController, patchSettingsProfileController
} from '../controllers/settings.controller.js';

export const settingsRouter = Router();
settingsRouter.use(requireAuth);
settingsRouter.get('/', getSettingsController);
settingsRouter.put('/profile', receiveAvatar, updateSettingsProfileController);
settingsRouter.patch('/profile', patchSettingsProfileController);
settingsRouter.put('/password', updateSettingsPasswordController);
settingsRouter.put('/preferences', updateSettingsPreferencesController);
settingsRouter.put('/bimbel', updateBimbelSettingsController);
