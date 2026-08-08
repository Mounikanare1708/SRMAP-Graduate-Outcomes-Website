import { Router } from 'express';
import { studentController } from '../controllers/studentController';
import { facultyController } from '../controllers/facultyController';
import { authenticateJWT, requireRole } from '../middleware/auth';
import { upload } from '../middleware/multer';
import { achievementValidator } from '../validations/validator';

const router = Router();

// Require authenticated user for all achievement endpoints
router.use(authenticateJWT);

// Student Submissions
router.post(
  '/',
  requireRole(['Student']),
  upload.single('file'), // Matches file upload field name in form
  achievementValidator.submit,
  studentController.submitAchievement
);

router.get(
  '/dashboard',
  requireRole(['Student']),
  studentController.getDashboardData
);

router.get(
  '/',
  requireRole(['Student', 'Faculty', 'HOD']),
  studentController.listAchievements
);

// Faculty / HOD Review Verification Workflow
// IMPORTANT: These MUST be defined BEFORE the /:id catch-all route below,
// otherwise Express matches "faculty" as an :id parameter and routes to getAchievementById.
router.get(
  '/faculty/dashboard',
  requireRole(['Faculty']),
  facultyController.getDashboardData
);

router.get(
  '/faculty/pending',
  requireRole(['Faculty']),
  facultyController.listPendingQueue
);

router.get(
  '/faculty/history',
  requireRole(['Faculty']),
  facultyController.listVerificationHistory
);

router.get(
  '/faculty/search',
  requireRole(['Faculty', 'HOD']),
  facultyController.searchStudents
);

router.patch(
  '/:id/verify',
  requireRole(['Faculty']),
  achievementValidator.verify,
  facultyController.verifyAchievement
);

// Single achievement by ID — MUST be LAST (catch-all for /:id)
router.get(
  '/:id',
  requireRole(['Student', 'Faculty', 'HOD', 'Admin']),
  studentController.getAchievementById
);

export default router;

