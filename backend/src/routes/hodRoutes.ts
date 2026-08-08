import { Router } from 'express';
import { hodController } from '../controllers/hodController';
import { authenticateJWT, requireRole } from '../middleware/auth';

const router = Router();

// HOD scoped endpoints
router.use(authenticateJWT);
router.use(requireRole(['HOD']));

router.get('/dashboard', hodController.getDashboardAnalytics);
router.get('/batch-trends', hodController.getBatchAnalytics);
router.get('/departments-compare', hodController.compareDepartments);
router.get('/report-export', hodController.exportDepartmentReport);
router.get('/students', hodController.getEnrolledStudents);

export default router;
