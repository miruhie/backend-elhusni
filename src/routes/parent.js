import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { parentSummaryController } from '../controllers/parentSummary.controller.js';

export const parentRouter = Router();
parentRouter.use(requireAuth, requireRole('parent'));
parentRouter.get('/summary', parentSummaryController);
