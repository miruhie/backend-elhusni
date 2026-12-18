import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import { requestId } from './middleware/requestId.js';
import { errorHandler, notFound } from './middleware/errors.js';
import { healthRouter } from './routes/health.js';
import { authRouter } from './routes/auth.js';
import { dashboardRouter } from './routes/dashboard.js';
import { studentsRouter } from './routes/students.js';
import { configurationRouter } from './routes/configuration.js';
import { paymentMethodsRouter } from './routes/paymentMethods.js';
import { invoicesRouter } from './routes/invoices.js';
import { paymentsRouter } from './routes/payments.js';
import { receiptsRouter } from './routes/receipts.js';
import { reportsRouter } from './routes/reports.js';
import { settingsRouter } from './routes/settings.js';
import { academicPeriodsRouter } from './routes/academicPeriods.js';
import { adminRouter } from './routes/admin.js';
import { parentRouter } from './routes/parent.js';

export const app = express();
app.use(requestId);
const corsOrigins = new Set([...env.corsOrigins, 'http://localhost:5173']);
app.use(cors({
  origin(origin, callback) {
    if (!origin || corsOrigins.has(origin)) return callback(null, true);
    const error = new Error('Origin tidak diizinkan oleh CORS');
    error.statusCode = 403;
    return callback(error);
  },
  credentials: true
}));
app.use(express.json({ limit: '1mb' }));
app.use('/uploads/avatars', express.static(env.avatarStorageDir, { fallthrough: false, index: false }));
app.use('/api/v1', healthRouter);
app.use('/api/v1/auth', authRouter);
app.use('/api/v1/dashboard', dashboardRouter);
app.use('/api/v1/students', studentsRouter);
app.use('/api/v1/configuration', configurationRouter);
app.use('/api/v1/payment-methods', paymentMethodsRouter);
app.use('/api/v1/invoices', invoicesRouter);
app.use('/api/v1/payments', paymentsRouter);
app.use('/api/v1/receipts', receiptsRouter);
app.use('/api/v1/reports', reportsRouter);
app.use('/api/v1/settings', settingsRouter);
app.use('/api/v1/academic-periods', academicPeriodsRouter);
app.use('/api/admin', adminRouter);
app.use('/api/v1/parent', parentRouter);
app.use('/api/settings', settingsRouter);
app.use(notFound);
app.use(errorHandler);
