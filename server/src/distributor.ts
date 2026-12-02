import { Router } from 'express';
import authRoutes from './modules/auth/router.js';
import salesCanvasRoutes from './modules/sales-canvas/index.js';
export { authMiddleware, ownerMiddleware } from './middleware/auth.js';
const router = Router();
router.use(authRoutes);
router.use(salesCanvasRoutes);
export default router;
