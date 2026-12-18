import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  createPaymentMethodController, listPaymentMethodsController, updatePaymentMethodController
} from '../controllers/paymentMethods.controller.js';

export const paymentMethodsRouter = Router();
paymentMethodsRouter.use(requireAuth);
paymentMethodsRouter.get('/', requireRole('admin', 'parent'), listPaymentMethodsController);
paymentMethodsRouter.post('/', requireRole('admin'), createPaymentMethodController);
paymentMethodsRouter.patch('/:paymentMethodId', requireRole('admin'), updatePaymentMethodController);
