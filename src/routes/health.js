import { Router } from 'express';
import { checkDatabase } from '../config/database.js';

export const healthRouter = Router();

healthRouter.get('/health', async (req, res) => {
  const databaseOk = await checkDatabase();
  const status = databaseOk ? 'ok' : 'degraded';
  res.status(databaseOk ? 200 : 503).json({
    success: databaseOk,
    message: databaseOk ? 'Layanan tersedia' : 'Layanan belum siap',
    data: { status, database: databaseOk ? 'ok' : 'unavailable', timestamp: new Date().toISOString() },
    meta: { requestId: req.requestId }
  });
});
