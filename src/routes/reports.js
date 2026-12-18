import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { invoicesReportController, paymentsReportController } from '../controllers/reports.controller.js';

export const reportsRouter = Router();
reportsRouter.use(requireAuth, requireRole('admin'));
reportsRouter.get('/payments', paymentsReportController);
reportsRouter.get('/invoices', invoicesReportController);
