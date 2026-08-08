import { Router } from 'express';
import { authController } from '../controllers/authController';
import { authValidator } from '../validations/validator';

const router = Router();

router.post('/register', authValidator.register, authController.register);
router.post('/login', authValidator.login, authController.login);
router.post('/logout', authController.logout);
router.post('/refresh', authController.refresh);
router.post('/forgot-password', authValidator.forgotPassword, authController.forgotPassword);
router.post('/verify-otp', authController.verifyOtp);
router.post('/reset-password', authValidator.resetPassword, authController.resetPassword);

export default router;
