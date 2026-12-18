import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { createStudentController, deactivateStudentController, getStudentController, listStudentsController, updateStudentController } from '../controllers/students.controller.js';
import { cancelInvoiceController } from '../controllers/invoices.controller.js';
import {
  adminSummaryController, createEntryController, deleteEntryController, editSppController,
  listEntriesController, markSppPaidController, pendingSppController, remindSppController, updateEntryController
} from '../controllers/adminDashboard.controller.js';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole('admin'));
adminRouter.get('/summary', adminSummaryController);

function entries(type) {
  const router = Router();
  router.use((req, res, next) => { req.entryType = type; next(); });
  router.get('/', listEntriesController);
  router.post('/', createEntryController);
  router.patch('/:id', updateEntryController);
  router.delete('/:id', deleteEntryController);
  return router;
}
adminRouter.use('/incomes', entries('incomes'));
adminRouter.use('/expenses', entries('expenses'));

adminRouter.get('/spp/pending', pendingSppController);
adminRouter.get('/spp', pendingSppController);
adminRouter.patch('/spp/:id/status', markSppPaidController);
adminRouter.patch('/spp/:id', editSppController);
adminRouter.post('/spp/:id/remind', (req, res, next) => { req.params.invoiceId = req.params.id; remindSppController(req, res, next); });
adminRouter.delete('/spp/:id', (req, res, next) => { req.params.invoiceId = req.params.id; cancelInvoiceController(req, res, next); });

adminRouter.get('/students', listStudentsController);
adminRouter.post('/students', createStudentController);
adminRouter.get('/students/:studentId', getStudentController);
adminRouter.patch('/students/:studentId', updateStudentController);
adminRouter.delete('/students/:studentId', deactivateStudentController);
