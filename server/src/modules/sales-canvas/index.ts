import { Router } from 'express';
import adminRoutes from './routes/admin.js';
import reportRoutes from './routes/reports.js';
import operationRoutes from './routes/operations.js';
const router = Router();
router.use(adminRoutes);
router.use(reportRoutes);
router.use(operationRoutes);
export default router;
