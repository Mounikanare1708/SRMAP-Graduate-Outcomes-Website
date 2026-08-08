import { Request, Response, NextFunction } from 'express';
import { db } from '../config/db';
import { reportService } from '../services/reportService';
import { auditService } from '../services/auditService';

export const hodController = {
  /**
   * Get HOD Department Dashboard Analytics
   */
  getDashboardAnalytics: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized.' });
      const { id } = req.user;

      // 1. Get HOD's department ID
      const faculties = await db.query<any[]>(
        'SELECT department_id FROM faculty WHERE user_id = ?',
        [id]
      );
      if (faculties.length === 0) {
        return res.status(404).json({ success: false, message: 'HOD details not found.' });
      }
      const departmentId = faculties[0].department_id;

      // 2. Counts
      const counts = await db.query<any[]>(
        `SELECT 
          (SELECT COUNT(*) FROM students WHERE department_id = ?) as studentCount,
          (SELECT COUNT(*) FROM faculty WHERE department_id = ?) as facultyCount,
          (SELECT COUNT(*) FROM achievements a JOIN students s ON a.student_id = s.id WHERE s.department_id = ?) as totalAchievements,
          (SELECT COUNT(*) FROM achievements a JOIN students s ON a.student_id = s.id WHERE s.department_id = ? AND a.status = 'Pending') as pendingReviews`
        , [departmentId, departmentId, departmentId, departmentId]
      );

      const countsData = counts[0] || { studentCount: 0, facultyCount: 0, totalAchievements: 0, pendingReviews: 0 };

      // 3. Get GO Attainment for this Department:
      // Percentage of graduates attaining threshold accomplishments mapped to each GO code
      const goAttainments = await db.query<any[]>(
        `SELECT go.go_code, go.title, COUNT(DISTINCT a.id) as count
         FROM graduate_outcomes go
         LEFT JOIN achievement_go_mapping agm ON go.id = agm.go_id
         LEFT JOIN achievements a ON agm.achievement_id = a.id AND (a.status = 'Approved' OR a.status = 'Published')
         LEFT JOIN students s ON a.student_id = s.id AND s.department_id = ?
         GROUP BY go.id`,
        [departmentId]
      );

      const attainmentPercentage = goAttainments.map(go => {
        const studentBase = countsData.studentCount || 1;
        // Map quantity of approved mappings to percentage based on department student count
        const percentage = Math.min(100, Math.round((go.count / studentBase) * 100));
        return {
          code: go.go_code,
          title: go.title,
          attainment: percentage,
        };
      });

      res.status(200).json({
        success: true,
        analytics: {
          studentCount: countsData.studentCount,
          facultyCount: countsData.facultyCount,
          totalAchievements: countsData.totalAchievements,
          pendingReviews: countsData.pendingReviews,
          attainment: attainmentPercentage,
        }
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Get Batch attainment trends for charting
   */
  getBatchAnalytics: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized.' });
      const { id } = req.user;

      const faculties = await db.query<any[]>(
        'SELECT department_id FROM faculty WHERE user_id = ?',
        [id]
      );
      if (faculties.length === 0) {
        return res.status(404).json({ success: false, message: 'HOD details not found.' });
      }
      const departmentId = faculties[0].department_id;

      // Group achievements by batch and category type
      const batchStats = await db.query<any[]>(
        `SELECT s.batch, a.category, COUNT(*) as count 
         FROM achievements a
         JOIN students s ON a.student_id = s.id
         WHERE s.department_id = ? AND (a.status = 'Approved' OR a.status = 'Published')
         GROUP BY s.batch, a.category
         ORDER BY s.batch ASC`,
        [departmentId]
      );

      // Pivot batch statistics for Recharts consumption
      const pivoted: Record<string, any> = {};
      batchStats.forEach(row => {
        if (!pivoted[row.batch]) {
          pivoted[row.batch] = {
            batch: row.batch,
            placement: 0,
            internship: 0,
            publication: 0,
            certification: 0,
            higher_studies: 0,
          };
        }
        pivoted[row.batch][row.category] = row.count;
      });

      res.status(200).json({
        success: true,
        batchData: Object.values(pivoted),
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Compare Departments - CSE vs ECE vs ME achievement ratios
   */
  compareDepartments: async (_req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      // Aggregate total accomplishments for each department
      const departmentComparison = await db.query<any[]>(
        `SELECT d.code as department,
          SUM(CASE WHEN a.category = 'placement' THEN 1 ELSE 0 END) as Placements,
          SUM(CASE WHEN a.category = 'internship' THEN 1 ELSE 0 END) as Internships,
          SUM(CASE WHEN a.category = 'publication' THEN 1 ELSE 0 END) as Publications,
          SUM(CASE WHEN a.category = 'certification' THEN 1 ELSE 0 END) as Certifications
         FROM departments d
         LEFT JOIN students s ON d.id = s.department_id
         LEFT JOIN achievements a ON s.id = a.student_id AND (a.status = 'Approved' OR a.status = 'Published')
         GROUP BY d.id`
      );

      res.status(200).json({
        success: true,
        comparison: departmentComparison,
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Export Department outcomes Report (CSV file stream)
   */
  exportDepartmentReport: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized.' });
      const { id } = req.user;

      const faculties = await db.query<any[]>(
        'SELECT f.department_id, d.code as department_code FROM faculty f JOIN departments d ON f.department_id = d.id WHERE f.user_id = ?',
        [id]
      );
      if (faculties.length === 0) {
        return res.status(404).json({ success: false, message: 'HOD details not found.' });
      }
      const { department_id, department_code } = faculties[0];

      // Fetch achievements with details
      const list = await db.query<any[]>(
        `SELECT a.title, a.category, a.issuer, a.date, a.status, a.file_size,
                u.full_name as student_name, s.registration_no, s.batch,
                GROUP_CONCAT(go.go_code) as go_mapping
         FROM achievements a
         JOIN students s ON a.student_id = s.id
         JOIN users u ON s.user_id = u.id
         LEFT JOIN achievement_go_mapping agm ON a.id = agm.achievement_id
         LEFT JOIN graduate_outcomes go ON agm.go_id = go.id
         WHERE s.department_id = ?
         GROUP BY a.id
         ORDER BY a.created_at DESC`,
        [department_id]
      );

      const columns = [
        { header: 'Student Name', key: 'student_name' },
        { header: 'Registration No', key: 'registration_no' },
        { header: 'Batch', key: 'batch' },
        { header: 'Achievement Title', key: 'title' },
        { header: 'Category', key: 'category' },
        { header: 'Organization', key: 'issuer' },
        { header: 'Date', key: 'date', transform: (v: any) => v ? new Date(v).toISOString().split('T')[0] : '' },
        { header: 'Status', key: 'status' },
        { header: 'Mapped Outcomes', key: 'go_mapping' },
      ];

      const csvContent = reportService.generateCSV(list, columns);

      await auditService.logAction({
        userId: id,
        userName: req.user.email,
        role: req.user.role,
        action: `Exported department outcomes report for ${department_code}`,
        ipAddress: req.ip || '127.0.0.1',
      });

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename=department_${department_code}_report.csv`);
      res.status(200).send(csvContent);
    } catch (err) {
      next(err);
    }
  },

  /**
   * Get all enrolled students in HOD's department with submission stats
   */
  getEnrolledStudents: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized.' });
      const { id } = req.user;

      // HOD is stored in faculty table; find their department
      const faculties = await db.query<any[]>(
        'SELECT f.department_id, d.code as department_code, d.name as department_name FROM faculty f JOIN departments d ON f.department_id = d.id WHERE f.user_id = ?',
        [id]
      );
      if (faculties.length === 0) {
        return res.status(404).json({ success: false, message: 'HOD details not found.' });
      }
      const { department_id, department_name } = faculties[0];

      const students = await db.query<any[]>(
        `SELECT
           u.id,
           s.id as studentId,
           u.full_name as name,
           s.registration_no as regNo,
           d.name as department,
           s.program,
           s.batch,
           s.grad_year as gradYear,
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
         WHERE s.department_id = ?
         GROUP BY s.id
         ORDER BY u.full_name ASC`,
        [department_id]
      );

      const formattedStudents = students.map(s => ({
        id: s.id,
        studentId: s.studentId,
        name: s.name,
        regNo: s.regNo || '',
        department: s.department || department_name,
        program: s.program || '',
        batch: s.batch || '',
        gradYear: s.gradYear || '',
        email: s.email,
        phone: s.phone || '',
        avatar: s.avatar || '',
        totalAchievements: Number(s.totalAchievements) || 0,
        pendingAchievements: Number(s.pendingAchievements) || 0,
        verifiedAchievements: Number(s.verifiedAchievements) || 0,
        rejectedAchievements: Number(s.rejectedAchievements) || 0,
      }));

      res.status(200).json({
        success: true,
        students: formattedStudents,
      });
    } catch (err) {
      next(err);
    }
  },
};
