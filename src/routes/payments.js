import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { receiveProof } from '../middleware/proofUpload.js';
import {
  downloadPaymentProofController, getPaymentController, listPaymentsController,
  rejectPaymentController, submitProofController, verifyPaymentController
} from '../controllers/payments.controller.js';

export const paymentsRouter = Router();
paymentsRouter.use(requireAuth);
paymentsRouter.get('/', requireRole('admin', 'parent'), listPaymentsController);
paymentsRouter.get('/:paymentId/proof', requireRole('admin', 'parent'), downloadPaymentProofController);
paymentsRouter.post('/:paymentId/proof', requireRole('parent'), receiveProof, submitProofController);
paymentsRouter.post('/:paymentId/verify', requireRole('admin'), verifyPaymentController);
paymentsRouter.post('/:paymentId/reject', requireRole('admin'), rejectPaymentController);
paymentsRouter.get('/:paymentId', requireRole('admin', 'parent'), getPaymentController);
