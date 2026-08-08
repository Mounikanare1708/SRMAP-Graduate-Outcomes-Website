import { db } from '../config/db';
import { cryptoUtils } from '../utils/cryptoUtils';

export const auditService = {
  /**
   * Log a user action to the audit logs table
   */
  logAction: async (params: {
    userId: string | null;
    userName: string;
    role: string;
    action: string;
    ipAddress: string;
  }): Promise<void> => {
    try {
      const id = cryptoUtils.generateUUID();
      const { userId, userName, role, action, ipAddress } = params;

      await db.query(
        `INSERT INTO audit_logs (id, user_id, user_name, role, action, ip_address) 
         VALUES (?, ?, ?, ?, ?, ?)`,
        [id, userId, userName, role, action, ipAddress]
      );
    } catch (err) {
      console.error('Failed to write audit log:', err);
    }
  },

  /**
   * Fetch all audit logs with pagination and search filtering
   */
  getLogs: async (params: {
    search?: string;
    limit?: number;
    offset?: number;
  }) => {
    const limit = params.limit || 50;
    const offset = params.offset || 0;
    const search = params.search ? `%${params.search}%` : null;

    let query = 'SELECT * FROM audit_logs';
    let countQuery = 'SELECT COUNT(*) as total FROM audit_logs';
    const queryParams: any[] = [];

    if (search) {
      const whereClause = ' WHERE user_name LIKE ? OR role LIKE ? OR action LIKE ? OR ip_address LIKE ?';
      query += whereClause;
      countQuery += whereClause;
      queryParams.push(search, search, search, search);
    }

    query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
    const results = await db.query(query, [...queryParams, limit, offset]);
    const counts = await db.query(countQuery, queryParams);

    return {
      logs: results,
      total: counts[0]?.total || 0,
    };
  },
};
