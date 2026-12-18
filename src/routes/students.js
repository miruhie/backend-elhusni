import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  createStudentController, getStudentController,
  listStudentsController, permanentlyDeleteStudentController, updateStudentController
} from '../controllers/students.controller.js';
import { studentPaymentHistoryController } from '../controllers/studentHistory.controller.js';

export const studentsRouter = Router();
studentsRouter.use(requireAuth);
studentsRouter.get('/', requireRole('admin', 'parent'), listStudentsController);
studentsRouter.post('/', requireRole('admin'), createStudentController);
studentsRouter.get('/:studentId/payments/history', requireRole('admin', 'parent'), studentPaymentHistoryController);
studentsRouter.delete('/:studentId/permanent', requireRole('admin'), permanentlyDeleteStudentController);
studentsRouter.delete('/:studentId', requireRole('admin'), permanentlyDeleteStudentController);
studentsRouter.get('/:studentId', requireRole('admin', 'parent'), getStudentController);
studentsRouter.patch('/:studentId', requireRole('admin'), updateStudentController);
