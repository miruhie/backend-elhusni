import { Router } from 'express';
import { activityLimiter } from '../middleware/loginRateLimit.js';
import { requireAuth } from '../middleware/auth.js';
import { loginController, logoutController, meController, updateMeController } from '../controllers/auth.controller.js';

export const authRouter = Router();
authRouter.post('/login', activityLimiter, loginController);
authRouter.post('/logout', requireAuth, logoutController);
authRouter.get('/me', requireAuth, meController);
authRouter.patch('/me', requireAuth, updateMeController);
