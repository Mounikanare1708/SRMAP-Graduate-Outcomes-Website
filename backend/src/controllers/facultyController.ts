import { Request, Response, NextFunction } from 'express';
import { db } from '../config/db';
import { notificationService } from '../services/notificationService';
import { cryptoUtils } from '../utils/cryptoUtils';
import { auditService } from '../services/auditService';

export const facultyController = {
  /**
   * Get Faculty Dashboard Stats
   */
  getDashboardData: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized.' });
      const { id } = req.user;

      // 1. Get faculty details
      const faculties = await db.query<any[]>(
        'SELECT id, department_id FROM faculty WHERE user_id = ?',
        [id]
      );
      if (faculties.length === 0) {
        return res.status(404).json({ success: false, message: 'Faculty profile not found.' });
      }
      const faculty = faculties[0];

      // 2. Count statistics for their department
      const stats = await db.query<any[]>(
        `SELECT 
          COUNT(*) as total,
          SUM(CASE WHEN a.status = 'Pending' THEN 1 ELSE 0 END) as pending,
          SUM(CASE WHEN a.status = 'Approved' OR a.status = 'Published' THEN 1 ELSE 0 END) as approved,
          SUM(CASE WHEN a.status = 'Rejected' THEN 1 ELSE 0 END) as rejected
         FROM achievements a
         JOIN students s ON a.student_id = s.id
         WHERE s.department_id = ?`,
        [faculty.department_id]
      );

      const departmentStats = stats[0] || { total: 0, pending: 0, approved: 0, rejected: 0 };

      // 3. Count categories for their department
      const categoryCounts = await db.query<any[]>(
        `SELECT a.category, COUNT(*) as count 
         FROM achievements a
         JOIN students s ON a.student_id = s.id
         WHERE s.department_id = ?
         GROUP BY a.category`,
         [faculty.department_id]
      );

      const categoryMap: Record<string, number> = {
        certification: 0,
        internship: 0,
        placement: 0,
        publication: 0,
        higher_studies: 0,
      };
      categoryCounts.forEach(c => {
        categoryMap[c.category] = c.count;
      });

      res.status(200).json({
        success: true,
        stats: {
          totalAchievements: departmentStats.total || 0,
          pendingReviews: departmentStats.pending || 0,
          verifiedReviews: departmentStats.approved || 0,
          rejectedReviews: departmentStats.rejected || 0,
          placements: categoryMap.placement || 0,
          internships: categoryMap.internship || 0,
          publications: categoryMap.publication || 0,
          certifications: categoryMap.certification || 0,
        }
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * List achievements pending verification for Faculty's department
   */
  listPendingQueue: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized.' });
      const { id } = req.user;

      const faculties = await db.query<any[]>(
        'SELECT department_id FROM faculty WHERE user_id = ?',
        [id]
      );
      if (faculties.length === 0) {
        return res.status(404).json({ success: false, message: 'Faculty details not found.' });
      }
      const departmentId = faculties[0].department_id;

      const queue = await db.query<any[]>(
        `SELECT a.*, u.full_name as student_name, s.registration_no, d.code as department_code, GROUP_CONCAT(go.go_code) as go_mapping
         FROM achievements a
         JOIN students s ON a.student_id = s.id
         JOIN users u ON s.user_id = u.id
         JOIN departments d ON s.department_id = d.id
         LEFT JOIN achievement_go_mapping agm ON a.id = agm.achievement_id
         LEFT JOIN graduate_outcomes go ON agm.go_id = go.id
         WHERE s.department_id = ? AND a.status = 'Pending'
         GROUP BY a.id
         ORDER BY a.created_at ASC`,
        [departmentId]
      );

      const formattedQueue = queue.map(ach => ({
        id: ach.id,
        studentId: ach.student_id,
        studentName: ach.student_name,
        studentRegNo: ach.registration_no,
        department: ach.department_code,
        category: ach.category,
        title: ach.title,
        issuer: ach.issuer,
        date: ach.date,
        fileUrl: ach.file_url,
        fileName: ach.file_name,
        fileSize: ach.file_size,
        goMapping: ach.go_mapping ? ach.go_mapping.split(',') : [],
        status: ach.status.toLowerCase(),
      }));

      res.status(200).json({
        success: true,
        queue: formattedQueue,
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * List verification history resolved by this Faculty member
   */
  listVerificationHistory: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized.' });
      const { id } = req.user;

      const faculties = await db.query<any[]>(
        'SELECT id FROM faculty WHERE user_id = ?',
        [id]
      );
      if (faculties.length === 0) {
        return res.status(404).json({ success: false, message: 'Faculty details not found.' });
      }
      const facultyId = faculties[0].id;

      const history = await db.query<any[]>(
        `SELECT vl.created_at as verification_date, vl.action, vl.remarks, 
                a.title, a.category, u.full_name as student_name, s.registration_no
         FROM verification_logs vl
         JOIN achievements a ON vl.achievement_id = a.id
         JOIN students s ON a.student_id = s.id
         JOIN users u ON s.user_id = u.id
         WHERE vl.faculty_id = ?
         ORDER BY vl.created_at DESC`,
        [facultyId]
      );

      res.status(200).json({
        success: true,
        history,
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Process achievement verification (Approve/Reject)
   */
  verifyAchievement: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized.' });
      const { id: userId } = req.user;
      const { id: achievementId } = req.params;
      const { action, remarks } = req.body; // action: Approved or Rejected

      // 1. Get faculty ID & department
      const faculties = await db.query<any[]>(
        'SELECT id, department_id FROM faculty WHERE user_id = ?',
        [userId]
      );
      if (faculties.length === 0) {
        return res.status(404).json({ success: false, message: 'Faculty member details not found.' });
      }
      const faculty = faculties[0];

      // 2. Fetch achievement details and verify department authorization
      const achievements = await db.query<any[]>(
        `SELECT a.*, s.user_id as student_user_id, u.full_name as student_name, u.email as student_email, s.department_id 
         FROM achievements a
         JOIN students s ON a.student_id = s.id
         JOIN users u ON s.user_id = u.id
         WHERE a.id = ?`,
        [achievementId]
      );

      if (achievements.length === 0) {
        return res.status(404).json({ success: false, message: 'Achievement not found.' });
      }

      const achievement = achievements[0];

      if (achievement.department_id !== faculty.department_id) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. Reviewers can only verify achievements within their department.',
        });
      }

      if (achievement.status !== 'Pending') {
        return res.status(400).json({
          success: false,
          message: `Achievement has already been processed (Current status: ${achievement.status}).`,
        });
      }

      // 3. Update achievement status
      // We automatically publish approved documents
      const newStatus = action === 'Approved' ? 'Published' : 'Rejected';
      await db.query(
        'UPDATE achievements SET status = ? WHERE id = ?',
        [newStatus, achievementId]
      );

      // 4. Create verification log entry
      const logId = cryptoUtils.generateUUID();
      await db.query(
        `INSERT INTO verification_logs (id, achievement_id, faculty_id, action, remarks) 
         VALUES (?, ?, ?, ?, ?)`,
        [logId, achievementId, faculty.id, action, remarks]
      );

      // 5. Create System Notification for the student
      await notificationService.createNotification({
        recipientId: achievement.student_user_id,
        recipientRole: 'Student',
        title: `Achievement Document ${action}`,
        message: `Your submitted achievement "${achievement.title}" has been ${action.toLowerCase()} by Faculty Reviewer. Remarks: ${remarks}`,
        category: 'verification',
      });

      // 6. Send email notification to Student
      await notificationService.sendAchievementStatusEmail(
        achievement.student_email,
        achievement.student_name,
        achievement.title,
        action,
        remarks
      );

      await auditService.logAction({
        userId,
        userName: req.user.email,
        role: req.user.role,
        action: `Processed achievement ${achievementId} -> status: ${newStatus}, remarks: ${remarks}`,
        ipAddress: req.ip || '127.0.0.1',
      });

      res.status(200).json({
        success: true,
        message: `Achievement successfully ${action.toLowerCase()}. Notification has been sent to the student.`,
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Search student profiles in faculty's department
   */
  searchStudents: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized.' });
      const { id } = req.user;
      const { query } = req.query; // Search keyword

      const faculties = await db.query<any[]>(
        'SELECT department_id FROM faculty WHERE user_id = ?',
        [id]
      );
      if (faculties.length === 0) {
        return res.status(404).json({ success: false, message: 'Faculty details not found.' });
      }
      const departmentId = faculties[0].department_id;

      let sql = `
        SELECT 
          u.id as id,
          s.id as studentId,
          u.full_name as name,
          s.registration_no as regNo,
          d.name as departmentName,
          d.code as department,
          s.program,
          s.batch,
          s.grad_year as gradYear,
          s.cgpa,
          u.email,
          u.phone,
          p.url as avatar,
          COUNT(a.id) as totalAchievements,
          SUM(CASE WHEN a.status = 'Pending' THEN 1 ELSE 0 END) as pendingAchievements,
          SUM(CASE WHEN a.status = 'Approved' OR a.status = 'Published' THEN 1 ELSE 0 END) as verifiedAchievements,
          SUM(CASE WHEN a.status = 'Rejected' THEN 1 ELSE 0 END) as rejectedAchievements
        FROM students s
        JOIN users u ON s.user_id = u.id
        JOIN departments d ON s.department_id = d.id
        LEFT JOIN profile_photos p ON u.id = p.user_id
        LEFT JOIN achievements a ON s.id = a.student_id
        WHERE s.department_id = ?`;

      const params: any[] = [departmentId];

      if (query) {
        sql += ' AND (u.full_name LIKE ? OR s.registration_no LIKE ? OR s.program LIKE ? OR s.batch LIKE ?)';
        const keyword = `%${query}%`;
        params.push(keyword, keyword, keyword, keyword);
      }

      sql += ' GROUP BY s.id, u.id, d.id, p.id';

      const list = await db.query<any[]>(sql, params);
      res.status(200).json({
        success: true,
        students: list,
      });
    } catch (err) {
      next(err);
    }
  },
};
