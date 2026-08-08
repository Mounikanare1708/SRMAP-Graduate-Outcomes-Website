import http from 'http';
import app from '../app';
import { db, initializeDatabase } from '../config/db';

const PORT = 5001;
let server: http.Server;

// Simple helper to send HTTP requests to local server
function sendRequest(
  method: string,
  path: string,
  headers: Record<string, string>,
  body?: any
): Promise<{ status: number; data: any }> {
  return new Promise((resolve, reject) => {
    const postData = body ? (typeof body === 'string' ? body : JSON.stringify(body)) : '';
    
    const options = {
      hostname: '127.0.0.1',
      port: PORT,
      path,
      method,
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      } as any,
    };

    if (body && typeof body !== 'string' && !headers['Content-Type']?.includes('multipart')) {
      options.headers['Content-Length'] = String(Buffer.byteLength(postData));
    }

    const req = http.request(options, (res) => {
      let responseBody = '';
      res.on('data', (chunk) => {
        responseBody += chunk;
      });
      res.on('end', () => {
        let parsedData = responseBody;
        try {
          parsedData = JSON.parse(responseBody);
        } catch {}
        resolve({
          status: res.statusCode || 0,
          data: parsedData,
        });
      });
    });

    req.on('error', (err) => {
      reject(err);
    });

    if (body) {
      req.write(postData);
    }
    req.end();
  });
}

// Multi-part simulated boundary body sender helper for document upload
function sendMultipartRequest(
  path: string,
  headers: Record<string, string>,
  fields: Record<string, string>
): Promise<{ status: number; data: any }> {
  return new Promise((resolve, reject) => {
    const boundary = '----TestBoundary' + Math.random().toString(16);
    let body = '';

    for (const [key, value] of Object.entries(fields)) {
      body += `--${boundary}\r\n`;
      body += `Content-Disposition: form-data; name="${key}"\r\n\r\n`;
      body += `${value}\r\n`;
    }

    // Append mock file
    body += `--${boundary}\r\n`;
    body += `Content-Disposition: form-data; name="file"; filename="offer_letter.pdf"\r\n`;
    body += `Content-Type: application/pdf\r\n\r\n`;
    body += `%PDF-1.4 Mock PDF file content for verification\r\n`;
    body += `--${boundary}--\r\n`;

    const options = {
      hostname: '127.0.0.1',
      port: PORT,
      path,
      method: 'POST',
      headers: {
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
        'Content-Length': String(Buffer.byteLength(body)),
        ...headers,
      },
    };

    const req = http.request(options, (res) => {
      let responseBody = '';
      res.on('data', (chunk) => {
        responseBody += chunk;
      });
      res.on('end', () => {
        let parsed = responseBody;
        try {
          parsed = JSON.parse(responseBody);
        } catch {}
        resolve({
          status: res.statusCode || 0,
          data: parsed,
        });
      });
    });

    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

async function runTests() {
  console.log('=== STARTING BACKEND E2E VERIFICATION SUITE ===');

  try {
    // 1. Setup DB
    await initializeDatabase();

    // 2. Clear old verification test accounts to make tests idempotent
    console.log('Cleaning up old test accounts...');
    await db.query("DELETE FROM users WHERE email IN ('testadmin@srmap.edu.in', 'testhod@srmap.edu.in', 'testfaculty@srmap.edu.in', 'teststudent@srmap.edu.in')");

    // 3. Launch server on test port 5001
    server = app.listen(PORT, () => {
      console.log(`Test server active on http://localhost:${PORT}`);
    });

    // 4. Test Public Statistics endpoints (Access without token)
    console.log('\nTesting Public Statistics Endpoints...');
    const publicStats = await sendRequest('GET', '/api/public/placement-stats', {});
    console.log(`- GET /api/public/placement-stats: Status ${publicStats.status}`);
    if (publicStats.status !== 200 || !publicStats.data.success) {
      throw new Error('Public placement stats test failed.');
    }

    const publicOutcomes = await sendRequest('GET', '/api/public/outcomes', {});
    console.log(`- GET /api/public/outcomes: Status ${publicOutcomes.status}`);
    if (publicOutcomes.status !== 200 || !publicOutcomes.data.success) {
      throw new Error('Public graduate outcomes test failed.');
    }

    // 5. Test Registrations for Student, Faculty, HOD, and Admin
    console.log('\nTesting Role Registration Endpoints...');
    
    // Register Admin
    const regAdmin = await sendRequest('POST', '/api/auth/register', {}, {
      fullName: 'Test System Admin',
      email: 'testadmin@srmap.edu.in',
      password: 'password123',
      role: 'Admin',
    });
    console.log(`- Register Admin: Status ${regAdmin.status} (${regAdmin.data.message})`);
    if (regAdmin.status !== 201) throw new Error('Admin registration failed');

    // Register Faculty
    const regFaculty = await sendRequest('POST', '/api/auth/register', {}, {
      fullName: 'Test CSE Faculty',
      email: 'testfaculty@srmap.edu.in',
      password: 'password123',
      role: 'Faculty',
      departmentCode: 'CSE',
      designation: 'Assistant Professor',
    });
    console.log(`- Register Faculty: Status ${regFaculty.status} (${regFaculty.data.message})`);
    if (regFaculty.status !== 201) throw new Error('Faculty registration failed');

    // Register HOD
    const regHOD = await sendRequest('POST', '/api/auth/register', {}, {
      fullName: 'Test CSE HOD',
      email: 'testhod@srmap.edu.in',
      password: 'password123',
      role: 'HOD',
      departmentCode: 'CSE',
      designation: 'Head of Department',
    });
    console.log(`- Register HOD: Status ${regHOD.status} (${regHOD.data.message})`);
    if (regHOD.status !== 201) throw new Error('HOD registration failed');

    // Register Student
    const regStudent = await sendRequest('POST', '/api/auth/register', {}, {
      fullName: 'Test CSE Student',
      email: 'teststudent@srmap.edu.in',
      password: 'password123',
      role: 'Student',
      departmentCode: 'CSE',
      registrationNo: 'AP20110010001',
      program: 'B.Tech',
      batch: '2020-2024',
      gradYear: 2024,
    });
    console.log(`- Register Student: Status ${regStudent.status} (${regStudent.data.message})`);
    if (regStudent.status !== 201) throw new Error('Student registration failed');

    // 6. Login as Student
    console.log('\nTesting Student Login...');
    const loginStudent = await sendRequest('POST', '/api/auth/login', {}, {
      email: 'teststudent@srmap.edu.in',
      password: 'password123',
      role: 'Student',
    });
    console.log(`- Login Student: Status ${loginStudent.status}`);
    if (loginStudent.status !== 200) throw new Error('Student login failed');
    const studentToken = loginStudent.data.token;
    console.log(`  Token acquired: ${studentToken.substring(0, 15)}...`);

    // 7. Student: Submit Achievement
    console.log('\nTesting Student Achievement Submission...');
    const submitAch = await sendMultipartRequest('/api/achievements', {
      'Authorization': `Bearer ${studentToken}`,
    }, {
      category: 'placement',
      title: 'Amazon Software Engineer placement offer',
      issuer: 'Amazon India',
      date: '2026-07-14',
      goMapping: JSON.stringify(['GO-1', 'GO-3']),
      companyName: 'Amazon',
      packageLpa: '44.0',
      role: 'SDE-1',
      offerLetterDate: '2026-07-14',
    });
    console.log(`- Submit Achievement: Status ${submitAch.status} (${submitAch.data.message})`);
    if (submitAch.status !== 201) throw new Error('Achievement submission failed');
    const achievementId = submitAch.data.achievementId;

    // 8. Student dashboard stats
    const studentDash = await sendRequest('GET', '/api/achievements/dashboard', {
      'Authorization': `Bearer ${studentToken}`,
    });
    console.log(`- GET /api/achievements/dashboard: Status ${studentDash.status}`);
    console.log(`  Dashboard stats cards:`, studentDash.data.cards);

    // 9. Login as Faculty
    console.log('\nTesting Faculty Login & Review Queue...');
    const loginFaculty = await sendRequest('POST', '/api/auth/login', {}, {
      email: 'testfaculty@srmap.edu.in',
      password: 'password123',
      role: 'Faculty',
    });
    console.log(`- Login Faculty: Status ${loginFaculty.status}`);
    const facultyToken = loginFaculty.data.token;

    // View Pending queue
    const facultyQueue = await sendRequest('GET', '/api/achievements/faculty/pending', {
      'Authorization': `Bearer ${facultyToken}`,
    });
    console.log(`- GET /api/achievements/faculty/pending: Status ${facultyQueue.status} (Queue length: ${facultyQueue.data.queue?.length})`);

    // Approve the achievement
    const verifyAch = await sendRequest('PATCH', `/api/achievements/${achievementId}/verify`, {
      'Authorization': `Bearer ${facultyToken}`,
    }, {
      action: 'Approved',
      remarks: 'Excellent work! Verified Amazon offer letter.',
    });
    console.log(`- PATCH /api/achievements/:id/verify: Status ${verifyAch.status} (${verifyAch.data.message})`);
    if (verifyAch.status !== 200) throw new Error('Verification review failed');

    // 10. Login as HOD and check department analytical dashboards
    console.log('\nTesting HOD Login & Dashboards...');
    const loginHOD = await sendRequest('POST', '/api/auth/login', {}, {
      email: 'testhod@srmap.edu.in',
      password: 'password123',
      role: 'HOD',
    });
    console.log(`- Login HOD: Status ${loginHOD.status}`);
    const hodToken = loginHOD.data.token;

    const hodDash = await sendRequest('GET', '/api/hod/dashboard', {
      'Authorization': `Bearer ${hodToken}`,
    });
    console.log(`- GET /api/hod/dashboard: Status ${hodDash.status}`);
    console.log(`  HOD analytics:`, hodDash.data.analytics);

    // Compare CSE, ECE, ME
    const hodCompare = await sendRequest('GET', '/api/hod/departments-compare', {
      'Authorization': `Bearer ${hodToken}`,
    });
    console.log(`- GET /api/hod/departments-compare: Status ${hodCompare.status}`);

    // 11. Login as Admin and view logs
    console.log('\nTesting Admin Login & Audit Logs...');
    const loginAdmin = await sendRequest('POST', '/api/auth/login', {}, {
      email: 'testadmin@srmap.edu.in',
      password: 'password123',
      role: 'Admin',
    });
    console.log(`- Login Admin: Status ${loginAdmin.status}`);
    const adminToken = loginAdmin.data.token;

    const adminLogs = await sendRequest('GET', '/api/admin/logs', {
      'Authorization': `Bearer ${adminToken}`,
    });
    console.log(`- GET /api/admin/logs: Status ${adminLogs.status} (Total logs count: ${adminLogs.data.total})`);

    console.log('\n=== BACKEND SYSTEM VERIFIED SUCCESSFULLY! ALL TESTS PASSED ===');
    cleanupAndExit(0);
  } catch (error) {
    console.error('\nE2E VERIFICATION SUITE FAILED:', error);
    cleanupAndExit(1);
  }
}

function cleanupAndExit(code: number) {
  if (server) {
    server.close(() => {
      console.log('Test server closed.');
      process.exit(code);
    });
  } else {
    process.exit(code);
  }
}

runTests();
