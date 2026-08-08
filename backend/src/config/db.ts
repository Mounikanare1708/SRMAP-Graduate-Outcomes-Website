import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

dotenv.config();

const {
  DB_HOST = '127.0.0.1',
  DB_PORT = '3306',
  DB_USER = 'root',
  DB_PASSWORD = '',
  DB_NAME = 'graduate_outcomes',
} = process.env;

let pool: mysql.Pool;

export async function initializeDatabase() {
  console.log('Connecting to MySQL server...');
  
  // First, connect to MySQL without database context to verify/create DB
  const initialConnection = await mysql.createConnection({
    host: DB_HOST,
    port: parseInt(DB_PORT),
    user: DB_USER,
    password: DB_PASSWORD,
    multipleStatements: true,
  });

  await initialConnection.query(`CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\`;`);
  await initialConnection.end();

  // Create connection pool with database selected
  pool = mysql.createPool({
    host: DB_HOST,
    port: parseInt(DB_PORT),
    user: DB_USER,
    password: DB_PASSWORD,
    database: DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000,
  });

  console.log(`Database pool created for database "${DB_NAME}".`);

  // Check if tables exist. If not, seed from schema_v2.sql
  const [rows] = await pool.query<mysql.RowDataPacket[]>(`
    SELECT COUNT(*) as count 
    FROM information_schema.tables 
    WHERE table_schema = ? AND table_name = 'users'
  `, [DB_NAME]);

  const tablesExist = rows[0]?.count > 0;

  if (!tablesExist) {
    console.log('Database tables not found. Initializing database schema...');
    try {
      // Look for schema_v2.sql in workspace. Try paths relative to backend root.
      const possibleSchemaPaths = [
        path.join(__dirname, '../../../../database/schema_v2.sql'),
        path.join(__dirname, '../../../database/schema_v2.sql'),
        path.join(__dirname, '../../database/schema_v2.sql'),
        path.join(process.cwd(), '../database/schema_v2.sql'),
        path.join(process.cwd(), 'database/schema_v2.sql'),
      ];

      let schemaSql = '';
      for (const p of possibleSchemaPaths) {
        if (fs.existsSync(p)) {
          schemaSql = fs.readFileSync(p, 'utf8');
          console.log(`Found schema file at: ${p}`);
          break;
        }
      }

      if (!schemaSql) {
        throw new Error('schema_v2.sql file could not be located in any standard paths.');
      }

      // Execute SQL. Since we have multipleStatements: true on connection, we can run it.
      // However, to keep it clean and robust, we can run using a dedicated single connection.
      const conn = await pool.getConnection();
      try {
        console.log('Executing database migrations...');
        // Split file by ';' but handle comment/newline lines gracefully, or execute as multi-statements
        // Since schema_v2.sql has multiple statements, we can run them in one go if multipleStatements: true.
        // We will execute using a separate connection configured with multipleStatements: true.
        const migrationConn = await mysql.createConnection({
          host: DB_HOST,
          port: parseInt(DB_PORT),
          user: DB_USER,
          password: DB_PASSWORD,
          database: DB_NAME,
          multipleStatements: true,
        });
        await migrationConn.query(schemaSql);
        await migrationConn.end();
        console.log('Database schema successfully initialized and seeded.');
      } finally {
        conn.release();
      }
    } catch (err) {
      console.error('Failed to initialize database schema:', err);
      throw err;
    }
  } else {
    console.log('Database tables verified. Skipping schema initialization.');
  }
}

export const db = {
  query: async <T = any>(sql: string, params?: any[]): Promise<T> => {
    if (!pool) {
      throw new Error('Database pool has not been initialized. Call initializeDatabase() first.');
    }
    const [results] = await pool.query(sql, params);
    return results as T;
  },
  execute: async <T = any>(sql: string, params?: any[]): Promise<T> => {
    if (!pool) {
      throw new Error('Database pool has not been initialized. Call initializeDatabase() first.');
    }
    const [results] = await pool.execute(sql, params);
    return results as T;
  },
  getPool: () => pool,
};
