import { Request, Response, NextFunction } from 'express';
import { db } from '../config/db';
import { uploadService } from '../services/uploadService';
import { cryptoUtils } from '../utils/cryptoUtils';
import { notificationService } from '../services/notificationService';
import { auditService } from '../services/auditService';

export const studentController = {
  /**
   * Get Student Dashboard Analytics & Summary Cards
   */
  getDashboardData: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized.' });
      const { id } = req.user;

      // 1. Get student ID
      const students = await db.query<any[]>(
        'SELECT id FROM students WHERE user_id = ?',
        [id]
      );
      if (students.length === 0) {
        return res.status(404).json({ success: false, message: 'Student profile not found.' });
      }
      const studentId = students[0].id;

      // 2. Count statuses
      const cardCounts = await db.query<any[]>(
        `SELECT 
          COUNT(*) as total,
          SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) as pending,
          SUM(CASE WHEN status = 'Approved' OR status = 'Published' THEN 1 ELSE 0 END) as approved,
          SUM(CASE WHEN status = 'Rejected' THEN 1 ELSE 0 END) as rejected
         FROM achievements 
         WHERE student_id = ?`,
        [studentId]
      );

      const counts = cardCounts[0] || { total: 0, pending: 0, approved: 0, rejected: 0 };

      // 3. Count achievements by category type
      const categoryCounts = await db.query<any[]>(
        `SELECT category, COUNT(*) as count 
         FROM achievements 
         WHERE student_id = ? 
         GROUP BY category`,
        [studentId]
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

      // 4. Calculate GO Attainment progress:
      // Percentage of Approved achievements mapping to each GO (GO-1 to GO-4)
      const goAttainments = await db.query<any[]>(
        `SELECT go.go_code, COUNT(agm.achievement_id) as count
         FROM graduate_outcomes go
         LEFT JOIN achievement_go_mapping agm ON go.id = agm.go_id
         LEFT JOIN achievements a ON agm.achievement_id = a.id AND a.student_id = ? AND (a.status = 'Approved' OR a.status = 'Published')
         GROUP BY go.go_code`,
        [studentId]
      );

      // Construct JSON structure for Recharts/Dashboard
      const radarDistribution = goAttainments.map(go => ({
        subject: go.go_code,
        value: go.count * 25, // Scale count to percentage (e.g. 4 approved = 100%)
        fullMark: 100,
      }));

      return res.status(200).json({
        success: true,
        cards: {
          totalAchievements: counts.total || 0,
          pendingDocuments: counts.pending || 0,
          verifiedDocuments: counts.approved || 0,
          rejectedDocuments: counts.rejected || 0,
          placements: categoryMap.placement || 0,
          internships: categoryMap.internship || 0,
          publications: categoryMap.publication || 0,
          certifications: categoryMap.certification || 0,
        },
        attainment: radarDistribution,
      });
    } catch (err) {
      next(err);
      return;
    }
  },

  /**
   * Submit an achievement
   */
  submitAchievement: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized.' });
      if (!req.file) {
        return res.status(400).json({ success: false, message: 'Proof document file upload is required.' });
      }

      const { id: userId } = req.user;
      
      const {
        category,
        title,
        issuer,
        date,
        goMapping, // e.g. ["GO-1", "GO-3"] - parsed as JSON or string array
        
        // Category details
        certificationName,
        credentialId,
        expiryDate,
        
        companyName,
        packageLpa,
        role,
        offerLetterDate,
        
        durationMonths,
        stipend,
        
        journalName,
        doi,
        authorList,
        publicationDate,
        
        universityName,
        degreeProgram,
        admissionLetterDate,
      } = req.body;

      // 1. Get student ID & Department
      const students = await db.query<any[]>(
        'SELECT id, department_id, registration_no FROM students WHERE user_id = ?',
        [userId]
      );
      if (students.length === 0) {
        return res.status(404).json({ success: false, message: 'Student details not found.' });
      }
      const student = students[0];

      // Parse goMapping if it came as stringified JSON
      let goCodes: string[] = [];
      if (typeof goMapping === 'string') {
        try {
          goCodes = JSON.parse(goMapping);
        } catch {
          goCodes = [goMapping];
        }
      } else if (Array.isArray(goMapping)) {
        goCodes = goMapping;
      }

      if (goCodes.length === 0) {
        return res.status(400).json({ success: false, message: 'At least one GO code mapping is required.' });
      }

      // Check standard Graduate Outcomes restriction: ONLY GO-1, GO-2, GO-3, GO-4
      const invalidGo = goCodes.filter(code => !['GO-1', 'GO-2', 'GO-3', 'GO-4'].includes(code));
      if (invalidGo.length > 0) {
        return res.status(400).json({
          success: false,
          message: 'Invalid GO code detected. Only GO-1, GO-2, GO-3, GO-4 are permitted.',
        });
      }

      // 2. Upload file
      const uploadResult = await uploadService.uploadFile(
        req.file.path,
        req.file.originalname,
        req.file.size
      );

      // 3. Save Base Achievement record
      const achievementId = cryptoUtils.generateUUID();
      await db.query(
        `INSERT INTO achievements (id, student_id, category, title, issuer, date, file_url, file_name, file_size, status) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending')`,
        [
          achievementId,
          student.id,
          category,
          title,
          issuer,
          date,
          uploadResult.url,
          uploadResult.fileName,
          uploadResult.fileSize,
        ]
      );

      // 4. Save GO mappings
      for (const goCode of goCodes) {
        const goRecords = await db.query<any[]>(
          'SELECT id FROM graduate_outcomes WHERE go_code = ?',
          [goCode]
        );
        if (goRecords.length > 0) {
          const mapId = cryptoUtils.generateUUID();
          await db.query(
            'INSERT INTO achievement_go_mapping (id, achievement_id, go_id) VALUES (?, ?, ?)',
            [mapId, achievementId, goRecords[0].id]
          );
        }
      }

      // 5. Save Category Details
      const detailsId = cryptoUtils.generateUUID();
      if (category === 'certification') {
        await db.query(
          `INSERT INTO certificates (id, achievement_id, certification_name, credential_id, expiry_date) 
           VALUES (?, ?, ?, ?, ?)`,
          [detailsId, achievementId, certificationName, credentialId || null, expiryDate || null]
        );
      } else if (category === 'placement') {
        await db.query(
          `INSERT INTO placements (id, achievement_id, company_name, package_lpa, role, offer_letter_date) 
           VALUES (?, ?, ?, ?, ?, ?)`,
          [detailsId, achievementId, companyName, parseFloat(packageLpa), role, offerLetterDate || null]
        );
      } else if (category === 'internship') {
        await db.query(
          `INSERT INTO internships (id, achievement_id, company_name, duration_months, stipend) 
           VALUES (?, ?, ?, ?, ?)`,
          [detailsId, achievementId, companyName, parseInt(durationMonths), stipend ? parseFloat(stipend) : null]
        );
      } else if (category === 'publication') {
        await db.query(
          `INSERT INTO publications (id, achievement_id, journal_name, doi, author_list, publication_date) 
           VALUES (?, ?, ?, ?, ?, ?)`,
          [detailsId, achievementId, journalName, doi || null, authorList, publicationDate || null]
        );
      } else if (category === 'higher_studies') {
        await db.query(
          `INSERT INTO higher_studies (id, achievement_id, university_name, degree_program, admission_letter_date) 
           VALUES (?, ?, ?, ?, ?)`,
          [detailsId, achievementId, universityName, degreeProgram, admissionLetterDate || null]
        );
      }

      // 6. Notify Department Faculty Reviewers
      // Find all faculty users in student's department
      const facultyUsers = await db.query<any[]>(
        `SELECT u.id 
         FROM users u
         JOIN faculty f ON u.id = f.user_id
         WHERE f.department_id = ? AND u.role = 'Faculty'`,
        [student.department_id]
      );

      for (const reviewer of facultyUsers) {
        await notificationService.createNotification({
          recipientId: reviewer.id,
          recipientRole: 'Faculty',
          title: 'New Achievement Submitted',
          message: `Student registration no. ${student.registration_no} has submitted a new ${category} for verification.`,
          category: 'verification',
        });
      }

      await auditService.logAction({
        userId,
        userName: req.user.email,
        role: req.user.role,
        action: `Submitted achievement category: ${category}, title: ${title}`,
        ipAddress: req.ip || '127.0.0.1',
      });

      return res.status(201).json({
        success: true,
        message: 'Achievement document submitted successfully and is pending faculty verification.',
        achievementId,
      });
    } catch (err) {
      next(err);
      return;
    }
  },

  /**
   * List student's achievements
   */
  listAchievements: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized.' });
      const { id } = req.user;

      // 1. Get student ID
      const students = await db.query<any[]>(
        'SELECT id FROM students WHERE user_id = ?',
        [id]
      );
      if (students.length === 0) {
        return res.status(404).json({ success: false, message: 'Student profile not found.' });
      }
      const studentId = students[0].id;

      // 2. Fetch base achievements with student details
      const achievements = await db.query<any[]>(
        `SELECT a.*, 
                GROUP_CONCAT(go.go_code) as go_mapping,
                u.full_name as student_name,
                s.registration_no
         FROM achievements a
         JOIN students s ON a.student_id = s.id
         JOIN users u ON s.user_id = u.id
         LEFT JOIN achievement_go_mapping agm ON a.id = agm.achievement_id
         LEFT JOIN graduate_outcomes go ON agm.go_id = go.id
         WHERE a.student_id = ?
         GROUP BY a.id
         ORDER BY a.created_at DESC`,
        [studentId]
      );

      // 3. For each achievement, fetch detail fields
      const formattedAchievements = [];
      for (const ach of achievements) {
        let details: any = {};
        
        if (ach.category === 'certification') {
          const detailRows = await db.query<any[]>('SELECT * FROM certificates WHERE achievement_id = ?', [ach.id]);
          details = detailRows[0] || {};
        } else if (ach.category === 'placement') {
          const detailRows = await db.query<any[]>('SELECT * FROM placements WHERE achievement_id = ?', [ach.id]);
          details = detailRows[0] || {};
        } else if (ach.category === 'internship') {
          const detailRows = await db.query<any[]>('SELECT * FROM internships WHERE achievement_id = ?', [ach.id]);
          details = detailRows[0] || {};
        } else if (ach.category === 'publication') {
          const detailRows = await db.query<any[]>('SELECT * FROM publications WHERE achievement_id = ?', [ach.id]);
          details = detailRows[0] || {};
        } else if (ach.category === 'higher_studies') {
          const detailRows = await db.query<any[]>('SELECT * FROM higher_studies WHERE achievement_id = ?', [ach.id]);
          details = detailRows[0] || {};
        }

        formattedAchievements.push({
          id: ach.id,
          studentId: ach.student_id,
          studentName: ach.student_name || '',
          studentRegNo: ach.registration_no || '',
          category: ach.category,
          title: ach.title,
          issuer: ach.issuer,
          date: ach.date,
          fileUrl: ach.file_url,
          fileName: ach.file_name,
          fileSize: ach.file_size,
          goMapping: ach.go_mapping ? ach.go_mapping.split(',') : [],
          status: ach.status.toLowerCase(), // Frontend expects lowercase status
          details: details,
        });
      }

      return res.status(200).json({
        success: true,
        achievements: formattedAchievements,
      });
    } catch (err) {
      next(err);
      return;
    }
  },

  /**
   * Get single achievement by ID
   */
  getAchievementById: async (req: Request, res: Response, next: NextFunction): Promise<any> => {
    try {
      const { id } = req.params;

      const baseRows = await db.query<any[]>(
        `SELECT a.*, s.registration_no, u.full_name as student_name, GROUP_CONCAT(go.go_code) as go_mapping
         FROM achievements a
         JOIN students s ON a.student_id = s.id
         JOIN users u ON s.user_id = u.id
         LEFT JOIN achievement_go_mapping agm ON a.id = agm.achievement_id
         LEFT JOIN graduate_outcomes go ON agm.go_id = go.id
         WHERE a.id = ?
         GROUP BY a.id`,
        [id]
      );

      if (baseRows.length === 0) {
        return res.status(404).json({ success: false, message: 'Achievement not found.' });
      }

      const ach = baseRows[0];
      let details: any = {};

      if (ach.category === 'certification') {
        const detailRows = await db.query<any[]>('SELECT * FROM certificates WHERE achievement_id = ?', [ach.id]);
        details = detailRows[0] || {};
      } else if (ach.category === 'placement') {
        const detailRows = await db.query<any[]>('SELECT * FROM placements WHERE achievement_id = ?', [ach.id]);
        details = detailRows[0] || {};
      } else if (ach.category === 'internship') {
        const detailRows = await db.query<any[]>('SELECT * FROM internships WHERE achievement_id = ?', [ach.id]);
        details = detailRows[0] || {};
      } else if (ach.category === 'publication') {
        const detailRows = await db.query<any[]>('SELECT * FROM publications WHERE achievement_id = ?', [ach.id]);
        details = detailRows[0] || {};
      } else if (ach.category === 'higher_studies') {
        const detailRows = await db.query<any[]>('SELECT * FROM higher_studies WHERE achievement_id = ?', [ach.id]);
        details = detailRows[0] || {};
      }

      return res.status(200).json({
        success: true,
        achievement: {
          id: ach.id,
          studentId: ach.student_id,
          studentName: ach.student_name,
          studentRegNo: ach.registration_no,
          category: ach.category,
          title: ach.title,
          issuer: ach.issuer,
          date: ach.date,
          fileUrl: ach.file_url,
          fileName: ach.file_name,
          fileSize: ach.file_size,
          goMapping: ach.go_mapping ? ach.go_mapping.split(',') : [],
          status: ach.status.toLowerCase(),
          details: details,
        },
      });
    } catch (err) {
      next(err);
      return;
    }
  },
};
