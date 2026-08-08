import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcrypt';
import { db } from '../config/db';
import { uploadService } from '../services/uploadService';
import { cryptoUtils } from '../utils/cryptoUtils';
import { notificationService } from '../services/notificationService';
import { auditService } from '../services/auditService';

export const profileController = {
  /**
   * Get authenticated user profile details
   */
  getProfile: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized.' });
      
      const { id, role } = req.user;

      const users = await db.query<any[]>(
        'SELECT id, full_name, email, role, phone, phone_verified, email_verified, created_at FROM users WHERE id = ?',
        [id]
      );

      if (users.length === 0) {
        return res.status(404).json({ success: false, message: 'User profile not found.' });
      }

      const user = users[0];
      let details: any = {};

      if (role === 'Student') {
        const students = await db.query<any[]>(
          `SELECT s.*, d.code as department_code, d.name as department_name, p.url as avatar 
           FROM students s
           JOIN departments d ON s.department_id = d.id
           LEFT JOIN profile_photos p ON s.user_id = p.user_id
           WHERE s.user_id = ?`,
          [id]
        );
        details = students[0] || {};
      } else if (role === 'Faculty' || role === 'HOD') {
        const faculties = await db.query<any[]>(
          `SELECT f.*, d.code as department_code, d.name as department_name, p.url as avatar 
           FROM faculty f
           JOIN departments d ON f.department_id = d.id
           LEFT JOIN profile_photos p ON f.user_id = p.user_id
           WHERE f.user_id = ?`,
          [id]
        );
        details = faculties[0] || {};
      } else {
        // Admin
        const photos = await db.query<any[]>(
          'SELECT url FROM profile_photos WHERE user_id = ?',
          [id]
        );
        details = { avatar: photos[0]?.url || '' };
      }

      const responseUser = {
        id: user.id,
        name: user.full_name,
        email: user.email,
        role: user.role.toLowerCase(),
        department: details.department_code || '',
        departmentName: details.department_name || '',
        regNo: details.registration_no || '',
        designation: details.designation || '',
        avatar: details.avatar || '',
        batch: details.batch || '',
        phone: user.phone || '',
        program: details.program || '',
        gradYear: details.grad_year || '',
        phoneVerified: !!user.phone_verified,
        emailVerified: !!user.email_verified,
        cgpa: details.cgpa || null,
      };

      return res.status(200).json({
        success: true,
        user: responseUser,
      });
    } catch (err) {
      next(err);
      return;
    }
  },

  /**
   * Update Profile info
   */
  updateProfile: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized.' });
      const { id, role } = req.user;
      const { name, phone, program, batch, gradYear, designation, regNo } = req.body;

      // Update base user
      await db.query(
        'UPDATE users SET full_name = COALESCE(?, full_name), phone = COALESCE(?, phone) WHERE id = ?',
        [name, phone, id]
      );

      // Update student fields if role is student
      if (role === 'Student') {
        await db.query(
          `UPDATE students 
           SET program = COALESCE(?, program), batch = COALESCE(?, batch), grad_year = COALESCE(?, grad_year), registration_no = COALESCE(?, registration_no)
           WHERE user_id = ?`,
          [program, batch, gradYear, regNo, id]
        );
      } else if (role === 'Faculty' || role === 'HOD') {
        await db.query(
          `UPDATE faculty 
           SET designation = COALESCE(?, designation) 
           WHERE user_id = ?`,
          [designation, id]
        );
      }

      await auditService.logAction({
        userId: id,
        userName: req.user.email,
        role: req.user.role,
        action: 'Updated profile information',
        ipAddress: req.ip || '127.0.0.1',
      });

      return res.status(200).json({
        success: true,
        message: 'Profile updated successfully.',
      });
    } catch (err) {
      next(err);
      return;
    }
  },

  /**
   * Upload Profile Photo
   */
  uploadPhoto: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized.' });
      if (!req.file) {
        return res.status(400).json({ success: false, message: 'Please upload a photo.' });
      }

      const { id } = req.user;

      // 1. Remove existing photo if any
      const existingPhotos = await db.query<any[]>(
        'SELECT id, url, public_id FROM profile_photos WHERE user_id = ?',
        [id]
      );

      if (existingPhotos.length > 0) {
        const photo = existingPhotos[0];
        await uploadService.deleteFile(photo.url, photo.public_id);
        await db.query('DELETE FROM profile_photos WHERE user_id = ?', [id]);
      }

      // 2. Upload new photo file
      const uploadResult = await uploadService.uploadFile(
        req.file.path,
        req.file.originalname,
        req.file.size
      );

      // 3. Save to database profile_photos
      const photoId = cryptoUtils.generateUUID();
      await db.query(
        'INSERT INTO profile_photos (id, user_id, url, public_id) VALUES (?, ?, ?, ?)',
        [photoId, id, uploadResult.url, uploadResult.publicId || null]
      );

      await auditService.logAction({
        userId: id,
        userName: req.user.email,
        role: req.user.role,
        action: 'Uploaded profile photo',
        ipAddress: req.ip || '127.0.0.1',
      });

      return res.status(200).json({
        success: true,
        message: 'Profile photo uploaded successfully.',
        avatarUrl: uploadResult.url,
      });
    } catch (err) {
      next(err);
      return;
    }
  },

  /**
   * Delete Profile Photo
   */
  deletePhoto: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized.' });

      const { id } = req.user;

      const existingPhotos = await db.query<any[]>(
        'SELECT id, url, public_id FROM profile_photos WHERE user_id = ?',
        [id]
      );

      if (existingPhotos.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'No profile photo found to delete.',
        });
      }

      const photo = existingPhotos[0];
      await uploadService.deleteFile(photo.url, photo.public_id);
      await db.query('DELETE FROM profile_photos WHERE user_id = ?', [id]);

      await auditService.logAction({
        userId: id,
        userName: req.user.email,
        role: req.user.role,
        action: 'Deleted profile photo',
        ipAddress: req.ip || '127.0.0.1',
      });

      return res.status(200).json({
        success: true,
        message: 'Profile photo deleted successfully.',
      });
    } catch (err) {
      next(err);
      return;
    }
  },

  /**
   * Change Password while logged in
   */
  changePassword: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized.' });

      const { id } = req.user;
      const { currentPassword, newPassword } = req.body;

      const users = await db.query<any[]>(
        'SELECT password_hash, full_name, role FROM users WHERE id = ?',
        [id]
      );

      if (users.length === 0) {
        return res.status(404).json({ success: false, message: 'User not found.' });
      }

      const user = users[0];

      // Compare current password
      const isMatch = await bcrypt.compare(currentPassword, user.password_hash);
      if (!isMatch) {
        return res.status(400).json({
          success: false,
          message: 'Current password provided is incorrect.',
        });
      }

      // Hash and update new password
      const salt = await bcrypt.genSalt(10);
      const passwordHash = await bcrypt.hash(newPassword, salt);

      await db.query(
        'UPDATE users SET password_hash = ? WHERE id = ?',
        [passwordHash, id]
      );

      await auditService.logAction({
        userId: id,
        userName: req.user.email,
        role: req.user.role,
        action: 'Changed password from settings',
        ipAddress: req.ip || '127.0.0.1',
      });

      return res.status(200).json({
        success: true,
        message: 'Password changed successfully.',
      });
    } catch (err) {
      next(err);
      return;
    }
  },

  /**
   * Send Phone verification OTP
   */
  sendPhoneOTP: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized.' });

      const { phone } = req.body;
      const { id } = req.user;

      if (!phone) {
        return res.status(400).json({ success: false, message: 'Phone number is required.' });
      }

      const otp = cryptoUtils.generateOTP();
      const otpExpiry = new Date();
      otpExpiry.setMinutes(otpExpiry.getMinutes() + 10);

      // Save phone + OTP temporarily to user record
      await db.query(
        'UPDATE users SET phone = ?, otp_code = ?, otp_expiry = ?, phone_verified = FALSE WHERE id = ?',
        [phone, otp, otpExpiry, id]
      );

      // Mock notification alert / email log (SMS simulation)
      console.log(`[SMS OTP Simulator] Sent to ${phone}: ${otp}`);

      return res.status(200).json({
        success: true,
        message: 'Verification OTP sent to your phone number.',
      });
    } catch (err) {
      next(err);
      return;
    }
  },

  /**
   * Verify Phone OTP
   */
  verifyPhoneOTP: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized.' });

      const { otp } = req.body;
      const { id } = req.user;

      const users = await db.query<any[]>(
        'SELECT otp_code, otp_expiry FROM users WHERE id = ?',
        [id]
      );

      const user = users[0];

      if (!user || !user.otp_code || user.otp_code !== otp) {
        return res.status(400).json({ success: false, message: 'Invalid OTP code.' });
      }

      if (new Date(user.otp_expiry) < new Date()) {
        return res.status(400).json({ success: false, message: 'OTP has expired.' });
      }

      // Mark phone verified
      await db.query(
        'UPDATE users SET phone_verified = TRUE, otp_code = NULL, otp_expiry = NULL WHERE id = ?',
        [id]
      );

      return res.status(200).json({
        success: true,
        message: 'Phone number verified successfully.',
      });
    } catch (err) {
      next(err);
      return;
    }
  },

  /**
   * Send Email verification code
   */
  sendEmailOTP: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized.' });

      const { id, email } = req.user;
      const otp = cryptoUtils.generateOTP();
      const otpExpiry = new Date();
      otpExpiry.setMinutes(otpExpiry.getMinutes() + 10);

      const users = await db.query<any[]>(
        'SELECT full_name FROM users WHERE id = ?',
        [id]
      );

      await db.query(
        'UPDATE users SET otp_code = ?, otp_expiry = ? WHERE id = ?',
        [otp, otpExpiry, id]
      );

      await notificationService.sendOTPEmail(email, users[0]?.full_name || 'User', otp);

      return res.status(200).json({
        success: true,
        message: 'Verification OTP sent to your registered email.',
      });
    } catch (err) {
      next(err);
      return;
    }
  },

  /**
   * Verify Email Code
   */
  verifyEmailOTP: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized.' });

      const { code } = req.body; // frontend sends as 'code'
      const { id } = req.user;

      const users = await db.query<any[]>(
        'SELECT otp_code, otp_expiry FROM users WHERE id = ?',
        [id]
      );

      const user = users[0];

      if (!user || !user.otp_code || user.otp_code !== code) {
        return res.status(400).json({ success: false, message: 'Invalid verification OTP.' });
      }

      if (new Date(user.otp_expiry) < new Date()) {
        return res.status(400).json({ success: false, message: 'Verification code has expired.' });
      }

      // Mark email verified
      await db.query(
        'UPDATE users SET email_verified = TRUE, otp_code = NULL, otp_expiry = NULL WHERE id = ?',
        [id]
      );

      return res.status(200).json({
        success: true,
        message: 'Email verified successfully.',
      });
    } catch (err) {
      next(err);
      return;
    }
  },
};
