import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { createAcademicPeriodController, listAcademicPeriodsController } from '../controllers/academicPeriods.controller.js';

export const academicPeriodsRouter = Router();
academicPeriodsRouter.use(requireAuth);
academicPeriodsRouter.get('/', listAcademicPeriodsController);
academicPeriodsRouter.post('/', requireRole('admin'), createAcademicPeriodController);
