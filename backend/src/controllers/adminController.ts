import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcrypt';
import { db } from '../config/db';
import { cryptoUtils } from '../utils/cryptoUtils';
import { auditService } from '../services/auditService';
import { notificationService } from '../services/notificationService';

export const adminController = {
  /**
   * List all system users with search, role filters, and pagination
   */
  listUsers: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      const { search, role, page = 1, limit = 20 } = req.query;
      const offset = (Number(page) - 1) * Number(limit);

      let sql = `
        SELECT u.id, u.full_name as name, u.email, u.role, u.phone, u.phone_verified, u.email_verified, u.created_at,
               s.registration_no as regNo, s.batch, s.program, s.grad_year as gradYear,
               f.designation, d.code as department, p.url as avatar
        FROM users u
        LEFT JOIN students s ON u.id = s.user_id
        LEFT JOIN faculty f ON u.id = f.user_id
        LEFT JOIN departments d ON (s.department_id = d.id OR f.department_id = d.id)
        LEFT JOIN profile_photos p ON u.id = p.user_id
        WHERE 1=1
      `;
      const params: any[] = [];

      if (role) {
        sql += ' AND u.role = ?';
        params.push(role);
      }

      if (search) {
        sql += ' AND (u.full_name LIKE ? OR u.email LIKE ? OR s.registration_no LIKE ?)';
        const term = `%${search}%`;
        params.push(term, term, term);
      }

      sql += ' ORDER BY u.created_at DESC LIMIT ? OFFSET ?';
      params.push(Number(limit), offset);

      const list = await db.query<any[]>(sql, params);

      // Clean up response objects to match frontend User expectations
      const users = list.map(u => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role.toLowerCase(),
        department: u.department || '',
        regNo: u.regNo || '',
        designation: u.designation || '',
        batch: u.batch || '',
        phone: u.phone || '',
        program: u.program || '',
        gradYear: u.gradYear || '',
        phoneVerified: !!u.phone_verified,
        emailVerified: !!u.email_verified,
        avatar: u.avatar || '',
      }));

      res.status(200).json({
        success: true,
        users,
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Create a user by Administrator
   */
  createUser: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      const {
        fullName,
        email,
        role,
        departmentCode,
        
        // optional or role-based fields
        registrationNo,
        program,
        batch,
        gradYear,
        designation,
        phone,
      } = req.body;

      // Check duplicate email
      const existing = await db.query<any[]>('SELECT id FROM users WHERE email = ?', [email]);
      if (existing.length > 0) {
        return res.status(400).json({ success: false, message: 'Email is already registered.' });
      }

      // Default temporary password: Password@123
      const salt = await bcrypt.genSalt(10);
      const passwordHash = await bcrypt.hash('Password@123', salt);

      const userId = cryptoUtils.generateUUID();
      await db.query(
        `INSERT INTO users (id, full_name, email, password_hash, role, phone, phone_verified, email_verified) 
         VALUES (?, ?, ?, ?, ?, ?, FALSE, FALSE)`,
        [userId, fullName, email, passwordHash, role, phone || null]
      );

      // Resolve department
      let departmentId: string | null = null;
      if (departmentCode) {
        const depts = await db.query<any[]>('SELECT id FROM departments WHERE code = ?', [departmentCode]);
        if (depts.length > 0) {
          departmentId = depts[0].id;
        }
      }

      if (role === 'Student' && departmentId) {
        const studentId = cryptoUtils.generateUUID();
        await db.query(
          `INSERT INTO students (id, user_id, registration_no, department_id, program, batch, grad_year) 
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [studentId, userId, registrationNo || '', departmentId, program || '', batch || '', gradYear || new Date().getFullYear()]
        );
      } else if ((role === 'Faculty' || role === 'HOD') && departmentId) {
        const facultyId = cryptoUtils.generateUUID();
        await db.query(
          `INSERT INTO faculty (id, user_id, department_id, designation) 
           VALUES (?, ?, ?, ?, ?)`,
          [facultyId, userId, departmentId, designation || 'Assistant Professor']
        );
      }

      await auditService.logAction({
        userId: req.user?.id || null,
        userName: req.user?.email || 'System Admin',
        role: req.user?.role || 'Admin',
        action: `Created new user: ${email} with role ${role}`,
        ipAddress: req.ip || '127.0.0.1',
      });

      res.status(201).json({
        success: true,
        message: `User ${email} created successfully. Temporary password is: Password@123`,
        userId,
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Update User
   */
  updateUser: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      const { id } = req.params;
      const { fullName, phone, role } = req.body;

      const users = await db.query<any[]>('SELECT id, email, role FROM users WHERE id = ?', [id]);
      if (users.length === 0) {
        return res.status(404).json({ success: false, message: 'User not found.' });
      }

      await db.query(
        'UPDATE users SET full_name = COALESCE(?, full_name), phone = COALESCE(?, phone), role = COALESCE(?, role) WHERE id = ?',
        [fullName, phone, role, id]
      );

      await auditService.logAction({
        userId: req.user?.id || null,
        userName: req.user?.email || 'System Admin',
        role: req.user?.role || 'Admin',
        action: `Updated user profile details for ${users[0].email}`,
        ipAddress: req.ip || '127.0.0.1',
      });

      res.status(200).json({
        success: true,
        message: 'User updated successfully.',
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Delete User
   */
  deleteUser: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      const { id } = req.params;

      const users = await db.query<any[]>('SELECT id, email FROM users WHERE id = ?', [id]);
      if (users.length === 0) {
        return res.status(404).json({ success: false, message: 'User not found.' });
      }

      // Cascading drops will happen automatically due to foreign key ON DELETE CASCADE
      await db.query('DELETE FROM users WHERE id = ?', [id]);

      await auditService.logAction({
        userId: req.user?.id || null,
        userName: req.user?.email || 'System Admin',
        role: req.user?.role || 'Admin',
        action: `Deleted user ${users[0].email}`,
        ipAddress: req.ip || '127.0.0.1',
      });

      res.status(200).json({
        success: true,
        message: 'User deleted successfully.',
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * List Departments
   */
  listDepartments: async (_req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      const depts = await db.query<any[]>(`
        SELECT d.id, d.name, d.code, d.degree,
               (SELECT COUNT(*) FROM students s WHERE s.department_id = d.id) as studentCount,
               (SELECT COUNT(*) FROM faculty f WHERE f.department_id = d.id) as facultyCount
        FROM departments d
      `);

      const departments = depts.map(d => ({
        id: d.id,
        name: d.name,
        code: d.code,
        degree: d.degree,
        studentCount: d.studentCount,
        facultyCount: d.facultyCount,
        avgAttainment: 74.5, // Default/Mock avg department achievement attainment
      }));

      res.status(200).json({
        success: true,
        departments,
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Update Department details
   */
  updateDepartment: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      const { id } = req.params;
      const { name, code } = req.body;

      await db.query(
        'UPDATE departments SET name = COALESCE(?, name), code = COALESCE(?, code) WHERE id = ?',
        [name, code, id]
      );

      res.status(200).json({
        success: true,
        message: 'Department updated successfully.',
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * List Graduate Outcomes (strictly GO-1 to GO-4)
   */
  listOutcomes: async (_req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      const list = await db.query<any[]>('SELECT * FROM graduate_outcomes ORDER BY go_code ASC');
      
      // Pivot/mock attainment percentages for department targets as requested by frontend
      const outcomes = list.map(go => ({
        code: go.go_code,
        title: go.title,
        description: go.description,
        threshold: parseFloat(go.threshold),
        attainmentCSE: 78,
        attainmentECE: 71,
        attainmentME: 64,
      }));

      res.status(200).json({
        success: true,
        outcomes,
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Tweak Graduate Outcome threshold target value
   */
  updateOutcomeThreshold: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      const { code } = req.params; // go_code like GO-1, GO-2
      const { threshold } = req.body;

      await db.query(
        'UPDATE graduate_outcomes SET threshold = ? WHERE go_code = ?',
        [threshold, code]
      );

      res.status(200).json({
        success: true,
        message: `Threshold for ${code} updated successfully to ${threshold}%.`,
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Send Announcements globally
   */
  sendAnnouncement: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      const { title, message, recipientRole } = req.body; // recipientRole: Student, Faculty, HOD, all

      await notificationService.createNotification({
        recipientId: null,
        recipientRole,
        title,
        message,
        category: 'announcement',
      });

      res.status(200).json({
        success: true,
        message: 'Announcement broadcast successfully.',
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Get System configuration stats
   */
  getSystemSettings: async (_req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      res.status(200).json({
        success: true,
        settings: {
          universityName: 'SRM University AP',
          academicYear: '2025-2026',
          maintenanceMode: false,
          allowSubmissions: true,
          emailDomainRestriction: '@srmap.edu.in',
        },
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Get Paginated audit logs
   */
  getAuditLogs: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      const { search, page = 1, limit = 50 } = req.query;
      const offset = (Number(page) - 1) * Number(limit);

      const logsResult = await auditService.getLogs({
        search: search as string,
        limit: Number(limit),
        offset,
      });

      const formattedLogs = logsResult.logs.map((log: any) => ({
        id: log.id,
        timestamp: log.created_at,
        userId: log.user_id || 'system',
        userName: log.user_name,
        role: log.role.toLowerCase(),
        action: log.action,
        ipAddress: log.ip_address,
      }));

      res.status(200).json({
        success: true,
        logs: formattedLogs,
        total: logsResult.total,
      });
    } catch (err) {
      next(err);
    }
  },
};
