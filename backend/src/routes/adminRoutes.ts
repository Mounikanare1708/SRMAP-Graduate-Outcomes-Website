import { Router } from 'express';
import { adminController } from '../controllers/adminController';
import { authenticateJWT, requireRole } from '../middleware/auth';
import { userManagementValidator } from '../validations/validator';

const router = Router();

// Protect all routes under administrative block
router.use(authenticateJWT);
router.use(requireRole(['Admin']));

// User CRUD operations
router.get('/users', adminController.listUsers);
router.post('/users', userManagementValidator.createUser, adminController.createUser);
router.patch('/users/:id', userManagementValidator.updateUser, adminController.updateUser);
router.delete('/users/:id', adminController.deleteUser);

// Department Configuration
router.get('/departments', adminController.listDepartments);
router.patch('/departments/:id', adminController.updateDepartment);

// Graduate Outcomes Configurations (Strictly GO-1 to GO-4)
router.get('/outcomes', adminController.listOutcomes);
router.patch('/outcomes/:code', adminController.updateOutcomeThreshold);

// Broadcast Announcements
router.post('/announcements', adminController.sendAnnouncement);

// System Configs & Audit Log inspection
router.get('/settings', adminController.getSystemSettings);
router.get('/logs', adminController.getAuditLogs);

export default router;
