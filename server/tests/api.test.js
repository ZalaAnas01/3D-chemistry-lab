const http = require('http');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const app = require('../app');
const Equipment = require('../models/Equipment');
const Chemical = require('../models/Chemical');
const Experiment = require('../models/Experiment');
const PracticalReport = require('../models/PracticalReport');
const Message = require('../models/Message');
const UploadedFile = require('../models/UploadedFile');

const runTests = async () => {
  console.log('🧪 Starting 3D Chemistry Lab Automated API Tests...');

  const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/chemistry_lab_db';
  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });

  const server = http.createServer(app);
  await new Promise(resolve => server.listen(5099, '127.0.0.1', resolve));
  const baseUrl = 'http://127.0.0.1:5099/api';

  let studentToken = '';
  let teacherToken = '';
  let adminToken = '';
  let createdReportId = null;
  let createdEquipmentId = null;
  let createdChemicalId = null;
  let createdExperimentId = null;
  let createdMessageId = null;
  let createdUploadFilename = null;
  let passedCount = 0;
  let totalTests = 0;

  const test = async (name, fn) => {
    totalTests++;
    try {
      await fn();
      console.log(`  ✅ PASS: ${name}`);
      passedCount++;
    } catch (err) {
      console.error(`  ❌ FAIL: ${name} -> ${err.message}`);
    }
  };

  try {
    // Test 1: Health check endpoint
    await test('GET /api/health returns online status', async () => {
      const res = await fetch(`${baseUrl}/health`);
      const data = await res.json();
      if (res.status !== 200 || data.status !== 'online') {
        throw new Error(`Expected status 200 and online, got ${res.status}`);
      }
    });

    // Test 2: Student Login
    await test('POST /api/auth/login authenticates student', async () => {
      const res = await fetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'student@chemlab.edu', password: 'Student@123' })
      });
      const data = await res.json();
      if (res.status !== 200 || !data.token || data.user.role !== 'student') {
        throw new Error(`Login failed or invalid role: ${JSON.stringify(data)}`);
      }
      studentToken = data.token;
    });

    // Test 3: Teacher Login
    await test('POST /api/auth/login authenticates teacher', async () => {
      const res = await fetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'teacher@chemlab.edu', password: 'Teacher@123' })
      });
      const data = await res.json();
      if (res.status !== 200 || !data.token || data.user.role !== 'teacher') {
        throw new Error(`Teacher login failed: ${JSON.stringify(data)}`);
      }
      teacherToken = data.token;
    });

    // Test 4: Role-based Authorization test (student cannot create experiment)
    await test('POST /api/experiments rejects unauthorized student role (403)', async () => {
      const res = await fetch(`${baseUrl}/experiments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${studentToken}`
        },
        body: JSON.stringify({ title: 'Student Unauthorized Experiment' })
      });
      if (res.status !== 403) {
        throw new Error(`Expected 403 Forbidden, got ${res.status}`);
      }
    });

    // Test 5: Fetch Experiments public API
    await test('GET /api/experiments retrieves experiment library', async () => {
      const res = await fetch(`${baseUrl}/experiments`);
      const data = await res.json();
      if (res.status !== 200 || !Array.isArray(data.data) || data.data.length === 0) {
        throw new Error(`Expected experiments array, got count ${data.count}`);
      }
    });

    // Test 6: Fetch Chemicals library
    await test('GET /api/chemicals retrieves chemical inventory', async () => {
      const res = await fetch(`${baseUrl}/chemicals`);
      const data = await res.json();
      if (res.status !== 200 || !Array.isArray(data.data) || data.data.length === 0) {
        throw new Error(`Expected chemicals list, got count ${data.count}`);
      }
    });

    // Test 7: Fetch Equipment library
    await test('GET /api/equipment retrieves laboratory equipment', async () => {
      const res = await fetch(`${baseUrl}/equipment`);
      const data = await res.json();
      if (res.status !== 200 || !Array.isArray(data.data) || data.data.length === 0) {
        throw new Error(`Expected equipment list, got count ${data.count}`);
      }
    });

    // Test 8: Prevent Admin Registration via Public Endpoint
    await test('POST /api/auth/register blocks public registration with admin role (403)', async () => {
      const res = await fetch(`${baseUrl}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Hacker Admin',
          email: 'hacker@chemlab.edu',
          password: 'Password@123',
          role: 'admin'
        })
      });
      if (res.status !== 403) {
        throw new Error(`Expected 403 Forbidden for public admin registration, got ${res.status}`);
      }
    });

    // Test 9: Teacher can fetch students via GET /api/admin/users?role=student
    await test('GET /api/admin/users?role=student authorizes teacher to view student cohort', async () => {
      const res = await fetch(`${baseUrl}/admin/users?role=student`, {
        headers: { 'Authorization': `Bearer ${teacherToken}` }
      });
      const data = await res.json();
      if (res.status !== 200 || !Array.isArray(data.data)) {
        throw new Error(`Expected 200 and student array, got status ${res.status}: ${JSON.stringify(data)}`);
      }
      // Ensure all returned users have role student
      const nonStudents = data.data.filter(u => u.role !== 'student');
      if (nonStudents.length > 0) {
        throw new Error(`Teacher saw non-student records: ${JSON.stringify(nonStudents)}`);
      }
    });

    // Test 10: Teacher is blocked from admin-only stats
    await test('GET /api/admin/stats blocks teacher role with 403 Forbidden', async () => {
      const res = await fetch(`${baseUrl}/admin/stats`, {
        headers: { 'Authorization': `Bearer ${teacherToken}` }
      });
      if (res.status !== 403) {
        throw new Error(`Expected 403 Forbidden for teacher accessing admin stats, got ${res.status}`);
      }
    });

    // Test 11: Public Quizzes endpoint
    await test('GET /api/quizzes is publicly accessible without token', async () => {
      const res = await fetch(`${baseUrl}/quizzes`);
      const data = await res.json();
      if (res.status !== 200 || !Array.isArray(data.data)) {
        throw new Error(`Expected 200 and quizzes array, got ${res.status}`);
      }
    });

    // Test 12: Student saving report draft
    await test('POST /api/reports allows student to draft practical report', async () => {
      const expRes = await fetch(`${baseUrl}/experiments?limit=1`);
      const expData = await expRes.json();
      const expId = expData.data?.[0]?._id;

      const res = await fetch(`${baseUrl}/reports`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${studentToken}`
        },
        body: JSON.stringify({
          experimentId: expId,
          title: 'Automated Test Titration Report',
          aim: 'Verify titration concentration',
          observations: 'Initial 0.00mL, Final 25.10mL'
        })
      });
      const data = await res.json();
      if (res.status !== 200 || !data.success || !data.data?._id) {
        throw new Error(`Expected 200 and created draft, got ${res.status}: ${JSON.stringify(data)}`);
      }
      createdReportId = data.data._id;
    });

    // Test 13: Admin login + virtual user.id on /auth/me
    await test('GET /api/auth/me exposes both id and _id for session user', async () => {
      const loginRes = await fetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'admin@chemlab.edu', password: 'Admin@123' })
      });
      const loginData = await loginRes.json();
      if (loginRes.status !== 200 || !loginData.token || loginData.user.role !== 'admin') {
        throw new Error(`Admin login failed: ${JSON.stringify(loginData)}`);
      }
      adminToken = loginData.token;

      const meRes = await fetch(`${baseUrl}/auth/me`, {
        headers: { 'Authorization': `Bearer ${studentToken}` }
      });
      const meData = await meRes.json();
      if (meRes.status !== 200 || !meData.user?.id || meData.user.id !== meData.user._id) {
        throw new Error(`Expected /auth/me user.id === user._id, got: ${JSON.stringify(meData.user)}`);
      }
    });

    // Test 14: Block admin impersonation via /auth/google
    await test('POST /api/auth/google blocks admin email access without password (403)', async () => {
      const res = await fetch(`${baseUrl}/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'admin@chemlab.edu', name: 'Admin Spoof' })
      });
      if (res.status !== 403) {
        throw new Error(`Expected 403 Forbidden for google admin login attempt, got ${res.status}`);
      }
    });

    // Test 15: Admin role update validation rejects invalid roles
    await test('PUT /api/admin/users/:id/role validates allowed role enum', async () => {
      const meRes = await fetch(`${baseUrl}/auth/me`, {
        headers: { 'Authorization': `Bearer ${studentToken}` }
      });
      const meData = await meRes.json();
      const res = await fetch(`${baseUrl}/admin/users/${meData.user._id}/role`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${adminToken}`
        },
        body: JSON.stringify({ role: 'superadmin' })
      });
      if (res.status !== 400) {
        throw new Error(`Expected 400 Bad Request for invalid role enum, got ${res.status}`);
      }
    });

    // Test 16: Equipment creation with howUsed field
    await test('POST /api/equipment creates apparatus when required fields including howUsed are provided', async () => {
      const res = await fetch(`${baseUrl}/equipment`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${teacherToken}`
        },
        body: JSON.stringify({
          name: 'Automated Test Quartz Crucible',
          category: 'General Laboratory',
          purpose: 'High-temperature gravimetric ignition testing',
          howUsed: 'Heat gradually over Bunsen flame using crucible tongs.',
          precautions: 'Cool completely in desiccator before weighing.',
          availableQuantity: 5
        })
      });
      const data = await res.json();
      if (res.status !== 201 || !data.data?._id) {
        throw new Error(`Expected 201 Created for equipment, got ${res.status}: ${JSON.stringify(data)}`);
      }
      createdEquipmentId = data.data._id;
    });

    // Test 17: Experiment creation with expectedObservations & resultAndConclusion
    await test('POST /api/experiments creates practical with observations and conclusion', async () => {
      const res = await fetch(`${baseUrl}/experiments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${teacherToken}`
        },
        body: JSON.stringify({
          title: 'Automated Test Conductometric Check',
          category: 'Physical Chemistry',
          objective: 'Measure conductance endpoints during acid neutralization.',
          theory: 'Ionic mobility decreases until equivalence then rises sharply.',
          expectedObservations: 'V-shaped conductance curve with minimum at endpoint.',
          resultAndConclusion: 'Equivalence point accurately verified via ion mobility shift.',
          difficulty: 'Intermediate',
          durationMinutes: 25
        })
      });
      const data = await res.json();
      if (res.status !== 201 || !data.data?._id) {
        throw new Error(`Expected 201 Created for experiment, got ${res.status}: ${JSON.stringify(data)}`);
      }
      createdExperimentId = data.data._id;
    });

    // Test 18: Search with regex metacharacters (e.g. Fe(III), [Fe(SCN)]) does not throw 500
    await test('GET /api/chemicals?search=Fe(III) handles special regex characters safely', async () => {
      const res = await fetch(`${baseUrl}/chemicals?search=${encodeURIComponent('Fe(III) [Fe(SCN)]')}`);
      const data = await res.json();
      if (res.status !== 200 || !data.success) {
        throw new Error(`Expected 200 for special-character search, got ${res.status}: ${JSON.stringify(data)}`);
      }
    });

    // Test 19: Classroom REST fallback message creation works without Socket.IO
    await test('POST /api/classroom/CHEM01/messages persists classroom message via REST', async () => {
      const res = await fetch(`${baseUrl}/classroom/CHEM01/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${studentToken}`
        },
        body: JSON.stringify({ text: 'Automated REST fallback message check' })
      });
      const data = await res.json();
      if (res.status !== 201 || !data.success || !data.data?._id) {
        throw new Error(`Expected 201 for REST classroom message, got ${res.status}: ${JSON.stringify(data)}`);
      }
      createdMessageId = data.data._id;
    });

    // Test 20: Unknown /api/* route returns clean JSON 404
    await test('GET /api/nonexistent-endpoint returns JSON 404', async () => {
      const res = await fetch(`${baseUrl}/nonexistent-endpoint`);
      const data = await res.json();
      if (res.status !== 404 || data.success !== false) {
        throw new Error(`Expected 404 JSON response, got ${res.status}: ${JSON.stringify(data)}`);
      }
    });

    // Test 21: Health endpoint reports database connection state
    await test('GET /api/health includes connected database metadata', async () => {
      const res = await fetch(`${baseUrl}/health`);
      const data = await res.json();
      if (res.status !== 200 || !data.database?.connected || typeof data.realtime !== 'boolean' || !data.auth?.jwtConfigured) {
        throw new Error(`Expected database.connected true, realtime flag, and jwtConfigured in /api/health, got ${JSON.stringify(data)}`);
      }
    });

    // Test 22: Equipment full CRUD (Update, Filter by status/category, Delete)
    await test('PUT/GET/DELETE /api/equipment supports editing, status filter, and deletion', async () => {
      const updRes = await fetch(`${baseUrl}/equipment/${createdEquipmentId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${teacherToken}`
        },
        body: JSON.stringify({
          availableQuantity: 0,
          status: 'Maintenance',
          purpose: 'Updated gravimetric ignition purpose'
        })
      });
      const updData = await updRes.json();
      if (updRes.status !== 200 || updData.data?.status !== 'Maintenance' || updData.data?.availableQuantity !== 0) {
        throw new Error(`Equipment update failed: ${updRes.status} ${JSON.stringify(updData)}`);
      }

      const listRes = await fetch(`${baseUrl}/equipment?category=General+Laboratory&status=Maintenance&search=Quartz+Crucible`);
      const listData = await listRes.json();
      if (listRes.status !== 200 || !listData.data?.some(e => e._id === createdEquipmentId)) {
        throw new Error(`Filtered equipment lookup missed updated item: ${JSON.stringify(listData)}`);
      }

      const delRes = await fetch(`${baseUrl}/equipment/${createdEquipmentId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${teacherToken}` }
      });
      if (delRes.status !== 200) {
        throw new Error(`Equipment delete failed with status ${delRes.status}`);
      }
      createdEquipmentId = null;
    });

    // Test 23: Chemical full CRUD (Create, Edit, Search, Hazard Filter, Delete)
    await test('POST/PUT/GET/DELETE /api/chemicals persists all fields and filters', async () => {
      const createRes = await fetch(`${baseUrl}/chemicals`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${teacherToken}`
        },
        body: JSON.stringify({
          name: 'Automated Test Buffer Reagent',
          formula: 'NaC2H3O2',
          commonName: 'Test Acetate',
          description: 'Analytical buffer test chemical',
          category: 'Buffer Solution',
          physicalState: 'Crystalline',
          stockQuantity: '250 g',
          hazardLevel: 'Low',
          hazardSymbols: ['Irritant'],
          storageGuidance: 'Keep tightly sealed at room temperature.'
        })
      });
      const createData = await createRes.json();
      if (createRes.status !== 201 || !createData.data?._id) {
        throw new Error(`Chemical create failed: ${createRes.status} ${JSON.stringify(createData)}`);
      }
      createdChemicalId = createData.data._id;

      const updRes = await fetch(`${baseUrl}/chemicals/${createdChemicalId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${teacherToken}`
        },
        body: JSON.stringify({
          stockQuantity: '500 g',
          hazardLevel: 'Moderate',
          description: 'Updated buffer description'
        })
      });
      const updData = await updRes.json();
      if (updRes.status !== 200 || updData.data?.stockQuantity !== '500 g' || updData.data?.description !== 'Updated buffer description') {
        throw new Error(`Chemical update failed: ${updRes.status} ${JSON.stringify(updData)}`);
      }

      const searchRes = await fetch(`${baseUrl}/chemicals?category=Buffer+Solution&hazard=Irritant&search=Updated+buffer`);
      const searchData = await searchRes.json();
      if (searchRes.status !== 200 || !searchData.data?.some(c => c._id === createdChemicalId)) {
        throw new Error(`Chemical filtered search missed updated item: ${JSON.stringify(searchData)}`);
      }

      const delRes = await fetch(`${baseUrl}/chemicals/${createdChemicalId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${teacherToken}` }
      });
      if (delRes.status !== 200) {
        throw new Error(`Chemical delete failed with status ${delRes.status}`);
      }
      createdChemicalId = null;
    });

    // Test 24: Block teacher spoofing via /auth/google
    await test('POST /api/auth/google blocks teacher email access without password (403)', async () => {
      const res = await fetch(`${baseUrl}/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'teacher@chemlab.edu', name: 'Teacher Spoof' })
      });
      if (res.status !== 403) {
        throw new Error(`Expected 403 Forbidden for google teacher login attempt, got ${res.status}`);
      }
    });

    // Test 25: Prevent student self-grading reports via POST /api/reports
    await test('POST /api/reports blocks student from setting reviewed status (400)', async () => {
      const res = await fetch(`${baseUrl}/reports`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${studentToken}`
        },
        body: JSON.stringify({
          reportId: createdReportId,
          status: 'reviewed'
        })
      });
      if (res.status !== 400) {
        throw new Error(`Expected 400 Bad Request for student self-review status, got ${res.status}`);
      }
    });

    // Test 26: Report grading validates mark bounds
    await test('PUT /api/reports/:id/grade rejects out-of-range marks (400)', async () => {
      const res = await fetch(`${baseUrl}/reports/${createdReportId}/grade`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${teacherToken}`
        },
        body: JSON.stringify({ marksObtained: 999, teacherFeedback: 'Invalid score' })
      });
      if (res.status !== 400) {
        throw new Error(`Expected 400 Bad Request for out-of-range marks, got ${res.status}`);
      }
    });

    // Test 27: Persistent MongoDB-backed image upload and retrieval via /uploads/:filename
    await test('POST /api/upload stores file in MongoDB and serves via GET /uploads/:filename', async () => {
      const pngBytes = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        'base64'
      );
      const formData = new FormData();
      formData.append('file', new Blob([pngBytes], { type: 'image/png' }), 'test-pixel.png');

      const uploadRes = await fetch(`${baseUrl}/upload`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${teacherToken}` },
        body: formData
      });
      const uploadData = await uploadRes.json();
      if (uploadRes.status !== 201 || !uploadData.success || !uploadData.filename) {
        throw new Error(`Upload failed: ${uploadRes.status} ${JSON.stringify(uploadData)}`);
      }
      createdUploadFilename = uploadData.filename;

      const serveRes = await fetch(`http://127.0.0.1:5099/uploads/${createdUploadFilename}`);
      const contentType = serveRes.headers.get('content-type') || '';
      if (serveRes.status !== 200 || !contentType.includes('image/png')) {
        throw new Error(`Serving uploaded file failed: ${serveRes.status} ${contentType}`);
      }
    });

    // Test 28: Malformed JSON returns 400 JSON instead of 500
    await test('POST /api/auth/login returns 400 on malformed JSON payload', async () => {
      const res = await fetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{invalid json'
      });
      const data = await res.json();
      if (res.status !== 400 || data.success !== false) {
        throw new Error(`Expected 400 JSON error for malformed JSON, got ${res.status} ${JSON.stringify(data)}`);
      }
    });

    // Test 29: Pagination edge cases (negative / zero limit) do not crash
    await test('GET /api/equipment handles invalid pagination query params gracefully', async () => {
      const res = await fetch(`${baseUrl}/equipment?page=-3&limit=0`);
      const data = await res.json();
      if (res.status !== 200 || !Array.isArray(data.data)) {
        throw new Error(`Expected 200 with safe pagination, got ${res.status} ${JSON.stringify(data)}`);
      }
    });

    // Test 30: Admin stats endpoint returns all counts including equipment
    await test('GET /api/admin/stats authorizes admin and returns catalog metrics', async () => {
      const res = await fetch(`${baseUrl}/admin/stats`, {
        headers: { 'Authorization': `Bearer ${adminToken}` }
      });
      const data = await res.json();
      if (res.status !== 200 || typeof data.data?.totalEquipment !== 'number' || typeof data.data?.totalChemicals !== 'number') {
        throw new Error(`Expected admin stats with counts, got ${res.status} ${JSON.stringify(data)}`);
      }
    });

    console.log(`\n📊 Test Summary: ${passedCount}/${totalTests} Tests Passed successfully.`);
    if (passedCount !== totalTests) {
      throw new Error(`Only ${passedCount}/${totalTests} API tests passed`);
    }
  } finally {
    if (createdReportId) await PracticalReport.deleteOne({ _id: createdReportId }).catch(() => {});
    await PracticalReport.deleteMany({ title: 'Automated Test Titration Report' }).catch(() => {});
    if (createdEquipmentId) await Equipment.deleteOne({ _id: createdEquipmentId }).catch(() => {});
    if (createdChemicalId) await Chemical.deleteOne({ _id: createdChemicalId }).catch(() => {});
    if (createdExperimentId) await Experiment.deleteOne({ _id: createdExperimentId }).catch(() => {});
    if (createdMessageId) await Message.deleteOne({ _id: createdMessageId }).catch(() => {});
    if (createdUploadFilename) await UploadedFile.deleteOne({ filename: createdUploadFilename }).catch(() => {});
    server.close();
    await mongoose.connection.close();
  }
};

runTests()
  .then(() => process.exit(0))
  .catch(err => {
    console.error('Test runner failure:', err);
    process.exit(1);
  });
