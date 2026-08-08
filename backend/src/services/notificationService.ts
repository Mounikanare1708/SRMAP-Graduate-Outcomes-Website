import nodemailer from 'nodemailer';
import { db } from '../config/db';
import { cryptoUtils } from '../utils/cryptoUtils'; // We'll write this utility shortly

const SMTP_HOST = process.env.SMTP_HOST;
const SMTP_PORT = process.env.SMTP_PORT || '587';
const SMTP_USER = process.env.SMTP_USER;
const SMTP_PASS = process.env.SMTP_PASS;
const EMAIL_FROM = process.env.EMAIL_FROM || 'SRM Graduate Outcomes <no-reply@srmap.edu.in>';

// Simple SMTP Transporter setup
let transporter: nodemailer.Transporter | null = null;

if (SMTP_HOST && SMTP_USER && SMTP_PASS && !SMTP_USER.includes('mock_user')) {
  transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: parseInt(SMTP_PORT),
    secure: SMTP_PORT === '465', // true for 465, false for other ports
    auth: {
      user: SMTP_USER,
      password: SMTP_PASS,
    },
  } as any);
  console.log('Nodemailer Email Service Configured.');
} else {
  console.log('Nodemailer not configured or using mock user. Emails will be logged to console.');
}

interface CreateNotificationParams {
  recipientId?: string | null;
  recipientRole: 'Student' | 'Faculty' | 'HOD' | 'Admin' | 'all';
  title: string;
  message: string;
  category: 'verification' | 'announcement' | 'system';
}

export const notificationService = {
  /**
   * Save a system notification to the database
   */
  createNotification: async (params: CreateNotificationParams): Promise<string> => {
    const id = cryptoUtils.generateUUID();
    const { recipientId = null, recipientRole, title, message, category } = params;

    await db.query(
      `INSERT INTO notifications (id, recipient_id, recipient_role, title, message, category, is_read) 
       VALUES (?, ?, ?, ?, ?, ?, FALSE)`,
      [id, recipientId, recipientRole, title, message, category]
    );

    return id;
  },

  /**
   * Mark a notification as read
   */
  markAsRead: async (id: string, userId: string): Promise<boolean> => {
    const result = await db.query(
      `UPDATE notifications SET is_read = TRUE WHERE id = ? AND (recipient_id = ? OR recipient_role = 'all')`,
      [id, userId]
    );
    return result.affectedRows > 0;
  },

  /**
   * Mark all notifications as read for a user
   */
  markAllAsRead: async (userId: string, role: string): Promise<boolean> => {
    await db.query(
      `UPDATE notifications SET is_read = TRUE WHERE recipient_id = ? OR recipient_role = ? OR recipient_role = 'all'`,
      [userId, role]
    );
    return true;
  },

  /**
   * Get user notifications
   */
  getNotifications: async (userId: string, role: string) => {
    return db.query(
      `SELECT * FROM notifications 
       WHERE recipient_id = ? OR recipient_role = ? OR recipient_role = 'all'
       ORDER BY created_at DESC LIMIT 50`,
      [userId, role]
    );
  },

  /**
   * Send Email to user (Nodemailer wrapper)
   */
  sendEmail: async (to: string, subject: string, htmlContent: string): Promise<boolean> => {
    if (transporter) {
      try {
        await transporter.sendMail({
          from: EMAIL_FROM,
          to,
          subject,
          html: htmlContent,
        });
        return true;
      } catch (err) {
        console.error(`Failed to send email to ${to}:`, err);
        return false;
      }
    } else {
      console.log('================ MOCK EMAIL SENT ================');
      console.log(`To: ${to}`);
      console.log(`Subject: ${subject}`);
      console.log(`Content:\n${htmlContent}`);
      console.log('=================================================');
      return true;
    }
  },

  /**
   * Send verification code / OTP email
   */
  sendOTPEmail: async (email: string, fullName: string, otpCode: string): Promise<boolean> => {
    const subject = 'Your Verification OTP Code';
    const htmlContent = `
      <div style="font-family: Arial, sans-serif; padding: 20px; border: 1px solid #eee; border-radius: 5px; max-width: 600px;">
        <h2 style="color: #1e3a8a;">SRM University AP - Graduate Outcomes</h2>
        <p>Dear ${fullName},</p>
        <p>You requested a verification code. Please find your One-Time Password (OTP) below:</p>
        <div style="font-size: 24px; font-weight: bold; background-color: #f3f4f6; color: #1e3a8a; padding: 15px; border-radius: 5px; text-align: center; margin: 20px 0; letter-spacing: 5px;">
          ${otpCode}
        </div>
        <p>This code will expire in 10 minutes. If you did not make this request, you can safely ignore this email.</p>
        <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;" />
        <p style="font-size: 12px; color: #6b7280;">This is an automated email. Please do not reply directly.</p>
      </div>
    `;
    return notificationService.sendEmail(email, subject, htmlContent);
  },

  /**
   * Send Password Reset link / OTP email
   */
  sendPasswordResetEmail: async (email: string, fullName: string, otpCode: string): Promise<boolean> => {
    const subject = 'Password Reset Request';
    const htmlContent = `
      <div style="font-family: Arial, sans-serif; padding: 20px; border: 1px solid #eee; border-radius: 5px; max-width: 600px;">
        <h2 style="color: #1e3a8a;">SRM University AP - Graduate Outcomes</h2>
        <p>Dear ${fullName},</p>
        <p>We received a request to reset your password. Use the following OTP code to proceed with resetting your password:</p>
        <div style="font-size: 24px; font-weight: bold; background-color: #f3f4f6; color: #dc2626; padding: 15px; border-radius: 5px; text-align: center; margin: 20px 0; letter-spacing: 5px;">
          ${otpCode}
        </div>
        <p>This OTP will expire in 10 minutes. If you did not request a password reset, please change your credentials immediately or contact support.</p>
        <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;" />
        <p style="font-size: 12px; color: #6b7280;">This is an automated email. Please do not reply directly.</p>
      </div>
    `;
    return notificationService.sendEmail(email, subject, htmlContent);
  },

  /**
   * Send Achievement Status Update email
   */
  sendAchievementStatusEmail: async (
    email: string,
    fullName: string,
    achievementTitle: string,
    status: 'Approved' | 'Rejected',
    remarks?: string
  ): Promise<boolean> => {
    const subject = `Document Status Updated: ${status}`;
    const color = status === 'Approved' ? '#10b981' : '#ef4444';
    const htmlContent = `
      <div style="font-family: Arial, sans-serif; padding: 20px; border: 1px solid #eee; border-radius: 5px; max-width: 600px;">
        <h2 style="color: #1e3a8a;">SRM University AP - Graduate Outcomes</h2>
        <p>Dear ${fullName},</p>
        <p>The status of your submitted achievement has been updated by the Faculty Reviewer:</p>
        <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
          <tr>
            <td style="font-weight: bold; padding: 8px 0; border-bottom: 1px solid #eee; width: 120px;">Achievement:</td>
            <td style="padding: 8px 0; border-bottom: 1px solid #eee;">${achievementTitle}</td>
          </tr>
          <tr>
            <td style="font-weight: bold; padding: 8px 0; border-bottom: 1px solid #eee;">New Status:</td>
            <td style="padding: 8px 0; border-bottom: 1px solid #eee; font-weight: bold; color: ${color};">${status}</td>
          </tr>
          ${remarks ? `
          <tr>
            <td style="font-weight: bold; padding: 8px 0; border-bottom: 1px solid #eee; vertical-align: top;">Remarks:</td>
            <td style="padding: 8px 0; border-bottom: 1px solid #eee; font-style: italic;">${remarks}</td>
          </tr>
          ` : ''}
        </table>
        <p>Log in to your student dashboard to view full details.</p>
        <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;" />
        <p style="font-size: 12px; color: #6b7280;">This is an automated email. Please do not reply directly.</p>
      </div>
    `;
    return notificationService.sendEmail(email, subject, htmlContent);
  },
};
