import { Router } from 'express';
import { profileController } from '../controllers/profileController';
import { authenticateJWT } from '../middleware/auth';
import { upload } from '../middleware/multer';
import { authValidator } from '../validations/validator';

const router = Router();

// Protect all profile management routes
router.use(authenticateJWT);

router.get('/me', profileController.getProfile);
router.patch('/me', profileController.updateProfile);
router.post('/me/avatar', upload.single('avatar'), profileController.uploadPhoto);
router.delete('/me/avatar', profileController.deletePhoto);
router.post('/me/change-password', authValidator.changePassword, profileController.changePassword);
router.post('/me/phone/send-otp', profileController.sendPhoneOTP);
router.post('/me/phone/verify-otp', profileController.verifyPhoneOTP);
router.post('/me/email/send-otp', profileController.sendEmailOTP);
router.post('/me/email/verify', profileController.verifyEmailOTP);

export default router;
