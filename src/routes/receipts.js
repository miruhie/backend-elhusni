import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { downloadReceiptController, getReceiptController, listReceiptsController } from '../controllers/receipts.controller.js';

export const receiptsRouter = Router();
receiptsRouter.use(requireAuth, requireRole('admin', 'parent'));
receiptsRouter.get('/', listReceiptsController);
receiptsRouter.get('/:receiptId/download', downloadReceiptController);
receiptsRouter.get('/:receiptId', getReceiptController);
