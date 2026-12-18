import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { activityController, summaryController } from '../controllers/dashboard.controller.js';

export const dashboardRouter = Router();
dashboardRouter.use(requireAuth, requireRole('admin'));
dashboardRouter.get('/summary', summaryController);
dashboardRouter.get('/activity', activityController);
