import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  cancelInvoiceController, createInvoiceController, getInvoiceController,
  createInvoiceReminderController, listInvoicesController, updateInvoiceController
} from '../controllers/invoices.controller.js';
import { initiatePaymentController } from '../controllers/payments.controller.js';

export const invoicesRouter = Router();
invoicesRouter.use(requireAuth);
invoicesRouter.get('/', requireRole('admin', 'parent'), listInvoicesController);
invoicesRouter.post('/', requireRole('admin'), createInvoiceController);
invoicesRouter.post('/:invoiceId/payments', requireRole('parent'), initiatePaymentController);
invoicesRouter.post('/:invoiceId/reminders', requireRole('admin'), createInvoiceReminderController);
invoicesRouter.get('/:invoiceId', requireRole('admin', 'parent'), getInvoiceController);
invoicesRouter.patch('/:invoiceId', requireRole('admin'), updateInvoiceController);
invoicesRouter.delete('/:invoiceId', requireRole('admin'), cancelInvoiceController);
