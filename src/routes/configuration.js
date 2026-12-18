import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { getConfigurationController, updateConfigurationController } from '../controllers/configuration.controller.js';

export const configurationRouter = Router();
configurationRouter.use(requireAuth);
configurationRouter.get('/', getConfigurationController);
configurationRouter.patch('/', requireRole('admin'), updateConfigurationController);
