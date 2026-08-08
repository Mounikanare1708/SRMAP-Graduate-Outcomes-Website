import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { db } from '../config/db';
import { cryptoUtils } from '../utils/cryptoUtils';
import { notificationService } from '../services/notificationService';
import { auditService } from '../services/auditService';

const JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'srm_graduate_outcomes_access_token_secret_2026_super_secure';
const JWT_ACCESS_EXPIRY = process.env.JWT_ACCESS_EXPIRY || '30d';

export const authController = {
  /**
   * Register a new user
   */
  register: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      const {
        fullName,
        email,
        password,
        role,
        phone = null,
        
        // Student fields
        registrationNo,
        departmentCode,
        program,
        batch,
        gradYear,
        cgpa = null,
        
        // Faculty fields
        designation,
      } = req.body;

      // 1. Check if user already exists
      const existingUsers = await db.query<any[]>(
        'SELECT id FROM users WHERE email = ?',
        [email]
      );
      if (existingUsers.length > 0) {
        return res.status(400).json({
          success: false,
          message: 'A user with this email address already exists.',
        });
      }

      // If Student, check registration number uniqueness
      if (role === 'Student') {
        const existingStudent = await db.query<any[]>(
          'SELECT id FROM students WHERE registration_no = ?',
          [registrationNo]
        );
        if (existingStudent.length > 0) {
          return res.status(400).json({
            success: false,
            message: 'A student with this registration number already exists.',
          });
        }
      }

      // 2. Fetch department details
      let departmentId: string | null = null;
      if (role === 'Student' || role === 'Faculty') {
        const departments = await db.query<any[]>(
          'SELECT id FROM departments WHERE code = ?',
          [departmentCode]
        );
        if (departments.length === 0) {
          return res.status(400).json({
            success: false,
            message: `Department with code "${departmentCode}" does not exist.`,
          });
        }
        departmentId = departments[0].id;
      }

      // 3. Hash password
      const salt = await bcrypt.genSalt(10);
      const passwordHash = await bcrypt.hash(password, salt);

      // 4. Create User (UUID)
      const userId = cryptoUtils.generateUUID();
      await db.query(
        `INSERT INTO users (id, full_name, email, password_hash, role, phone, phone_verified, email_verified) 
         VALUES (?, ?, ?, ?, ?, ?, FALSE, FALSE)`,
        [userId, fullName, email, passwordHash, role, phone]
      );

      // 5. Create Role specific table records
      if (role === 'Student' && departmentId) {
        const studentId = cryptoUtils.generateUUID();
        await db.query(
          `INSERT INTO students (id, user_id, registration_no, department_id, program, batch, grad_year, cgpa) 
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [studentId, userId, registrationNo, departmentId, program, batch, gradYear, cgpa]
        );
      } else if (role === 'Faculty' && departmentId) {
        const facultyId = cryptoUtils.generateUUID();
        await db.query(
          `INSERT INTO faculty (id, user_id, department_id, designation) 
           VALUES (?, ?, ?, ?)`,
          [facultyId, userId, departmentId, designation]
        );
      }

      // Send Welcome Notification
      await notificationService.createNotification({
        recipientId: userId,
        recipientRole: role,
        title: 'Welcome to SRM Graduate Outcomes System!',
        message: `Hello ${fullName}, your account has been successfully created. Please verify your email and complete your profile.`,
        category: 'system',
      });

      // Audit Log
      await auditService.logAction({
        userId,
        userName: fullName,
        role,
        action: 'User registration completed',
        ipAddress: req.ip || '127.0.0.1',
      });

      return res.status(201).json({
        success: true,
        message: 'Registration successful. You can now login.',
      });
    } catch (err) {
      next(err);
      return;
    }
  },

  /**
   * Login user
   */
  login: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      const { email, password, role, keepMeSignedIn = false } = req.body;

      // 1. Fetch user by email and verify role
      const users = await db.query<any[]>(
        'SELECT * FROM users WHERE email = ?',
        [email]
      );

      if (users.length === 0) {
        return res.status(401).json({
          success: false,
          message: 'Invalid email or password.',
        });
      }

      const user = users[0];

      if (user.role.toLowerCase() !== role.toLowerCase()) {
        return res.status(401).json({
          success: false,
          message: `Access denied. Selected role does not match user account.`,
        });
      }

      // 2. Verify password hash
      const isMatch = await bcrypt.compare(password, user.password_hash);
      if (!isMatch) {
        return res.status(401).json({
          success: false,
          message: 'Invalid email or password.',
        });
      }

      // 3. Retrieve student or faculty profile details if applicable
      let profileDetails: any = {};
      if (role === 'Student') {
        const students = await db.query<any[]>(
          `SELECT s.*, d.code as department_code, d.name as department_name, p.url as avatar 
           FROM students s
           JOIN departments d ON s.department_id = d.id
           LEFT JOIN profile_photos p ON s.user_id = p.user_id
           WHERE s.user_id = ?`,
          [user.id]
        );
        profileDetails = students[0] || {};
      } else if (role === 'Faculty' || role === 'HOD') {
        const faculties = await db.query<any[]>(
          `SELECT f.*, d.code as department_code, d.name as department_name, p.url as avatar 
           FROM faculty f
           JOIN departments d ON f.department_id = d.id
           LEFT JOIN profile_photos p ON f.user_id = p.user_id
           WHERE f.user_id = ?`,
          [user.id]
        );
        profileDetails = faculties[0] || {};
      }

      // 4. Generate JWT tokens
      const tokenPayload = {
        id: user.id,
        email: user.email,
        role: user.role,
      };

      const accessToken = jwt.sign(tokenPayload, JWT_ACCESS_SECRET, {
        expiresIn: JWT_ACCESS_EXPIRY,
      } as any);

      const refreshTokenString = cryptoUtils.generateRandomToken();
      
      // Calculate token expiration (e.g. 7 days)
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + 7);

      // Save refresh token in DB
      await db.query(
        `INSERT INTO refresh_tokens (id, user_id, token, expires_at) VALUES (?, ?, ?, ?)`,
        [cryptoUtils.generateUUID(), user.id, refreshTokenString, expiresAt]
      );

      // Save session
      await db.query(
        `INSERT INTO sessions (id, user_id, ip_address, user_agent) VALUES (?, ?, ?, ?)`,
        [cryptoUtils.generateUUID(), user.id, req.ip || '127.0.0.1', req.headers['user-agent'] || 'unknown']
      );

      // Set cookie if remember me is set
      const cookieOptions = {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict' as const,
        maxAge: keepMeSignedIn ? 7 * 24 * 60 * 60 * 1000 : undefined, // 7 days if checked
      };

      res.cookie('refreshToken', refreshTokenString, cookieOptions);

      // Audit Log
      await auditService.logAction({
        userId: user.id,
        userName: user.full_name,
        role: user.role,
        action: 'User login success',
        ipAddress: req.ip || '127.0.0.1',
      });

      // Construct frontend User schema
      const clientUser = {
        id: user.id,
        name: user.full_name,
        email: user.email,
        role: user.role.toLowerCase(), // Frontend expects lowercase roles
        department: profileDetails.department_code,
        regNo: profileDetails.registration_no,
        designation: profileDetails.designation,
        avatar: profileDetails.avatar || '',
        batch: profileDetails.batch,
        phone: user.phone || '',
        program: profileDetails.program,
        gradYear: profileDetails.grad_year,
        phoneVerified: !!user.phone_verified,
        emailVerified: !!user.email_verified,
      };

      return res.status(200).json({
        success: true,
        message: 'Login successful.',
        token: accessToken,
        user: clientUser,
      });
    } catch (err) {
      next(err);
      return;
    }
  },

  /**
   * Logout user
   */
  logout: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      const refreshToken = req.cookies.refreshToken || req.body.refreshToken;

      if (refreshToken) {
        // Delete refresh token from DB
        await db.query('DELETE FROM refresh_tokens WHERE token = ?', [refreshToken]);
      }

      // Clear cookie
      res.clearCookie('refreshToken', {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
      });

      if (req.user) {
        await auditService.logAction({
          userId: req.user.id,
          userName: req.user.email,
          role: req.user.role,
          action: 'User logout success',
          ipAddress: req.ip || '127.0.0.1',
        });
      }

      return res.status(200).json({
        success: true,
        message: 'Logged out successfully.',
      });
    } catch (err) {
      next(err);
      return;
    }
  },

  /**
   * Refresh JWT access token
   */
  refresh: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      const refreshToken = req.cookies.refreshToken || req.body.refreshToken;

      if (!refreshToken) {
        return res.status(401).json({
          success: false,
          message: 'Refresh token missing. Please login again.',
        });
      }

      // 1. Verify token exists in database and is not expired
      const tokens = await db.query<any[]>(
        `SELECT r.*, u.email, u.role, u.full_name 
         FROM refresh_tokens r
         JOIN users u ON r.user_id = u.id
         WHERE r.token = ? AND r.expires_at > NOW()`,
        [refreshToken]
      );

      if (tokens.length === 0) {
        return res.status(403).json({
          success: false,
          message: 'Refresh token is invalid or expired. Please login again.',
        });
      }

      const activeToken = tokens[0];

      // 2. Generate new access token
      const tokenPayload = {
        id: activeToken.user_id,
        email: activeToken.email,
        role: activeToken.role,
      };

      const newAccessToken = jwt.sign(tokenPayload, JWT_ACCESS_SECRET, {
        expiresIn: JWT_ACCESS_EXPIRY,
      } as any);

      return res.status(200).json({
        success: true,
        token: newAccessToken,
      });
    } catch (err) {
      next(err);
      return;
    }
  },

  /**
   * Forgot Password - generate OTP and send email
   */
  forgotPassword: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      const { email } = req.body;

      const users = await db.query<any[]>(
        'SELECT id, full_name, email FROM users WHERE email = ?',
        [email]
      );

      if (users.length === 0) {
        // Return 200 to prevent user enumeration
        return res.status(200).json({
          success: true,
          message: 'If a matching user exists, a password reset code has been sent.',
        });
      }

      const user = users[0];
      const otpCode = cryptoUtils.generateOTP();
      
      // OTP expires in 10 minutes
      const otpExpiry = new Date();
      otpExpiry.setMinutes(otpExpiry.getMinutes() + 10);

      // Save OTP to DB
      await db.query(
        'UPDATE users SET otp_code = ?, otp_expiry = ? WHERE id = ?',
        [otpCode, otpExpiry, user.id]
      );

      // Send Email
      await notificationService.sendPasswordResetEmail(user.email, user.full_name, otpCode);

      return res.status(200).json({
        success: true,
        message: 'Password reset code has been sent to your email.',
      });
    } catch (err) {
      next(err);
      return;
    }
  },

  /**
   * Verify Reset OTP Code
   */
  verifyOtp: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      const { email, otp } = req.body;

      const users = await db.query<any[]>(
        'SELECT id, otp_code, otp_expiry FROM users WHERE email = ?',
        [email]
      );

      if (users.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Invalid email or OTP code.',
        });
      }

      const user = users[0];

      if (!user.otp_code || user.otp_code !== otp) {
        return res.status(400).json({
          success: false,
          message: 'Invalid OTP code.',
        });
      }

      if (!user.otp_expiry || new Date(user.otp_expiry) < new Date()) {
        return res.status(400).json({
          success: false,
          message: 'OTP code has expired. Please request a new one.',
        });
      }

      return res.status(200).json({
        success: true,
        message: 'OTP verified successfully. You can now reset your password.',
      });
    } catch (err) {
      next(err);
      return;
    }
  },

  /**
   * Reset Password
   */
  resetPassword: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      const { email, otp, newPassword } = req.body;

      const users = await db.query<any[]>(
        'SELECT id, otp_code, otp_expiry, full_name, role FROM users WHERE email = ?',
        [email]
      );

      if (users.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Invalid email or OTP.',
        });
      }

      const user = users[0];

      if (!user.otp_code || user.otp_code !== otp) {
        return res.status(400).json({
          success: false,
          message: 'Invalid OTP code.',
        });
      }

      if (!user.otp_expiry || new Date(user.otp_expiry) < new Date()) {
        return res.status(400).json({
          success: false,
          message: 'OTP code has expired.',
        });
      }

      // Hash new password
      const salt = await bcrypt.genSalt(10);
      const passwordHash = await bcrypt.hash(newPassword, salt);

      // Update password and clear OTP
      await db.query(
        'UPDATE users SET password_hash = ?, otp_code = NULL, otp_expiry = NULL WHERE id = ?',
        [passwordHash, user.id]
      );

      // Notify user
      await notificationService.createNotification({
        recipientId: user.id,
        recipientRole: user.role,
        title: 'Password Reset Successful',
        message: 'Your password has been successfully updated. If you did not do this, please secure your account immediately.',
        category: 'system',
      });

      // Audit Log
      await auditService.logAction({
        userId: user.id,
        userName: user.full_name,
        role: user.role,
        action: 'Password reset via OTP completed',
        ipAddress: req.ip || '127.0.0.1',
      });

      return res.status(200).json({
        success: true,
        message: 'Password reset successful. You can now login with your new password.',
      });
    } catch (err) {
      next(err);
      return;
    }
  },
};
