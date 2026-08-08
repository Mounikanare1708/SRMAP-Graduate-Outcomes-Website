import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  AreaChart, Area, PieChart, Pie, Cell, LineChart, Line
} from 'recharts';
import { Table } from '../components/common/Table';
import { Button } from '../components/common/Button';
import { 
  mockGraduateOutcomes, 
  mockDepartments,
  placementStats,
  mockAchievements
} from '../utils/mockData';
import { Modal } from '../components/common/Modal';
import { Input } from '../components/common/Input';
import { StatusBadge, CategoryBadge, GOBadge } from '../components/common/Badge';
import { 
  TrendingUp, Award, Users, FileText, AlertTriangle, 
  BarChart3, Compass, CheckCircle2, FileSpreadsheet, Sparkles, Edit3,
  Search, Eye, Download, Mail, Phone, GraduationCap, CheckCircle, Clock, XCircle
} from 'lucide-react';
import { User } from '../utils/mockData';

interface HODDashboardProps {
  defaultTab: 'overview' | 'analytics' | 'comparison';
}

export const HODDashboard: React.FC<HODDashboardProps> = ({ defaultTab }) => {
  const { user, achievements, users, updateUser } = useAuth();
  const [activeTab, setActiveTab] = useState<'overview' | 'analytics' | 'comparison'>(defaultTab);

  // Sync tab state when route changes
  React.useEffect(() => {
    setActiveTab(defaultTab);
  }, [defaultTab]);

  // Edit student modal state
  const [editingStudent, setEditingStudent] = useState<User | null>(null);
  const [stuName, setStuName] = useState('');
  const [stuEmail, setStuEmail] = useState('');
  const [stuRegNo, setStuRegNo] = useState('');
  const [stuPhone, setStuPhone] = useState('');
  const [stuBatch, setStuBatch] = useState('');

  // Enrolled students modal state
  const [showEnrolledModal, setShowEnrolledModal] = useState(false);
  const [showFacultyModal, setShowFacultyModal] = useState(false);
  const [showVerifiedModal, setShowVerifiedModal] = useState(false);
  const [selectedStudentDetail, setSelectedStudentDetail] = useState<any | null>(null);
  const [enrolledStudentsList, setEnrolledStudentsList] = useState<any[]>([]);
  const [studentSearch, setStudentSearch] = useState('');

  const hodDept = user?.department || 'Computer Science & Engineering';
  const deptCode = hodDept.includes('Electronics') ? 'ECE' : hodDept.includes('Mechanical') ? 'ME' : 'CSE';

  // Metrics calculation
  const deptStudents = users.filter(u => u.role === 'student' && (u.department === hodDept || u.department === deptCode));
  const deptAchs = achievements;
  const verifiedCount = deptAchs.filter(a => a.status === 'verified').length;
  
  // Dynamic GO scores for department — calculated EXCLUSIVELY from verified achievements (excluding pending & rejected)
  const verifiedAchievements = achievements.filter(a => a.status === 'verified');
  const goScores = mockGraduateOutcomes.map(go => {
    const verifiedMappers = verifiedAchievements.filter(a => (a.goMapping || []).includes(go.code));
    // Only count verified achievements — 0% if none verified yet (no mock fallback)
    const score = verifiedAchievements.length > 0
      ? Math.min(100, Math.round((verifiedMappers.length / Math.max(1, verifiedAchievements.length)) * 100))
      : 0;

    return {
      code: go.code,
      title: go.title.split(':')[0].trim(),
      score,
      threshold: go.threshold,
    };
  });
  
  const selectedDeptObj = mockDepartments.find(d => d.code === deptCode) || mockDepartments[0];
  const avgAttainment = selectedDeptObj.avgAttainment;

  // Load enrolled students directly from HOD's department via dedicated API
  useEffect(() => {
    const fetchStudents = async () => {
      try {
        const res = await api.get('/hod/students');
        if (res.data.success && Array.isArray(res.data.students)) {
          setEnrolledStudentsList(res.data.students);
          return;
        }
      } catch (err) {
        console.warn('HOD students API not available. Falling back to local data.');
      }
      // Fallback: use local users list (demo mode)
      const mapped = users.filter(u => u.role === 'student').map(s => {
        const achs = achievements.filter(a => a.studentId === s.id || a.studentName === s.name);
        return {
          id: s.id,
          name: s.name,
          regNo: s.regNo || '',
          email: s.email,
          phone: s.phone || '',
          department: s.department || hodDept,
          program: s.program || '',
          batch: s.batch || '',
          avatar: s.avatar,
          totalAchievements: achs.length,
          pendingAchievements: achs.filter(a => a.status === 'pending').length,
          verifiedAchievements: achs.filter(a => a.status === 'verified').length,
          rejectedAchievements: achs.filter(a => a.status === 'rejected').length,
        };
      });
      setEnrolledStudentsList(mapped);
    };

    fetchStudents();
  }, [hodDept]);

  // Export Attainment Report Function
  const handleExportReport = () => {
    const todayDate = new Date().toLocaleDateString('en-IN', {
      day: '2-digit', month: 'long', year: 'numeric'
    });
    const now = new Date();
    const yr = now.getFullYear();
    const academicYear = now.getMonth() >= 5 ? `${yr}–${yr + 1}` : `${yr - 1}–${yr}`;

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Graduate Outcome Attainment Report - ${hodDept}</title>
        <style>
          body { font-family: 'Helvetica Neue', Arial, sans-serif; color: #2F2A26; margin: 40px; line-height: 1.5; }
          .header { text-align: center; border-bottom: 3px solid #664930; padding-bottom: 15px; margin-bottom: 25px; }
          .logo { font-size: 24px; font-weight: 800; color: #664930; letter-spacing: 1.5px; }
          .sub-logo { font-size: 13px; text-transform: uppercase; letter-spacing: 2px; color: #997E67; margin-top: 4px; font-weight: 600; }
          .title { font-size: 17px; font-weight: bold; margin-top: 15px; color: #2F2A26; background: #FAF8F5; padding: 8px; border-radius: 6px; border: 1px solid #CCBEB1; }
          .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; font-size: 12px; background: #FAF8F5; padding: 16px; border-radius: 8px; margin-bottom: 25px; border: 1px solid #CCBEB1; }
          .section-title { font-size: 14px; font-weight: bold; color: #664930; margin-top: 25px; margin-bottom: 12px; border-bottom: 2px solid #CCBEB1; padding-bottom: 4px; text-transform: uppercase; letter-spacing: 0.5px; }
          table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 12px; }
          th, td { border: 1px solid #CCBEB1; padding: 10px 12px; text-align: left; }
          th { background-color: #664930; color: #ffffff; font-weight: bold; }
          tr:nth-child(even) { background-color: #FAF8F5; }
          .stats-flex { display: flex; justify-content: space-between; margin-top: 15px; font-size: 12px; }
          .stat-box { flex: 1; margin: 0 6px; padding: 12px; background: #FAF8F5; border: 1px solid #CCBEB1; border-radius: 8px; text-align: center; }
          .stat-num { font-size: 20px; font-weight: bold; color: #664930; }
          .footer-sig { margin-top: 70px; display: flex; justify-content: space-between; font-size: 12px; }
          .sig-box { text-align: center; border-top: 1px dashed #664930; width: 220px; padding-top: 10px; }
          @media print { body { margin: 20px; } button { display: none; } }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="logo">SRM UNIVERSITY AP</div>
          <div class="sub-logo">NBA Graduate Outcomes & Attainment Evaluation System</div>
          <div class="title">OFFICIAL GRADUATE OUTCOME ATTAINMENT REPORT</div>
        </div>

        <div class="meta-grid">
          <div><strong>Department:</strong> ${hodDept}</div>
          <div><strong>Report Generated:</strong> ${todayDate}</div>
          <div><strong>Head of Department:</strong> ${user?.name || 'Dr. Murali Krishna S.'}</div>
          <div><strong>Evaluation Cycle:</strong> Academic Year ${academicYear}</div>
        </div>

        <div class="section-title">1. Graduate Outcome (GO) Attainment Summary</div>
        <table>
          <thead>
            <tr>
              <th>GO Code</th>
              <th>Outcome Description</th>
              <th>Target Threshold (%)</th>
              <th>Current Attainment (%)</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${goScores.map(go => `
              <tr>
                <td><strong>${go.code}</strong></td>
                <td>${go.title}</td>
                <td>${go.threshold}%</td>
                <td><strong>${go.score}%</strong></td>
                <td>${go.score >= go.threshold ? '<span style="color:green;font-weight:bold;">ATTAINED</span>' : '<span style="color:#d97706;font-weight:bold;">NEAR TARGET</span>'}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        <div class="section-title">2. Department Verification & Submissions Statistics</div>
        <div class="stats-flex">
          <div class="stat-box">
            <div class="stat-num">${enrolledStudentsList.length || selectedDeptObj.studentCount || 45}</div>
            <div style="font-size:11px;color:#6B7280;margin-top:2px;">Enrolled Students</div>
          </div>
          <div class="stat-box">
            <div class="stat-num">${achievements.length}</div>
            <div style="font-size:11px;color:#6B7280;margin-top:2px;">Total Submissions</div>
          </div>
          <div class="stat-box">
            <div class="stat-num">${verifiedCount}</div>
            <div style="font-size:11px;color:#6B7280;margin-top:2px;">Verified Records</div>
          </div>
          <div class="stat-box">
            <div class="stat-num">${avgAttainment}%</div>
            <div style="font-size:11px;color:#6B7280;margin-top:2px;">Avg Department Score</div>
          </div>
        </div>

        <div class="footer-sig">
          <div class="sig-box">
            Prepared By<br/><strong>Department Assessment Committee</strong>
          </div>
          <div class="sig-box">
            Approved By<br/><strong>${user?.name || 'Head of Department'}</strong><br/>HOD, ${deptCode} Department
          </div>
        </div>

        <script>
          window.onload = function() { window.print(); }
        </script>
      </body>
      </html>
    `;

    reportWindow.document.write(htmlContent);
    reportWindow.document.close();
  };

  const handleOpenEditStudent = (studentId: string) => {
    const target = users.find(u => u.id === studentId);
    if (target) {
      setEditingStudent(target);
      setStuName(target.name || '');
      setStuEmail(target.email || '');
      setStuRegNo(target.regNo || '');
      setStuPhone(target.phone || '');
      setStuBatch(target.batch || '');
    }
  };

  const handleSaveStudentEdits = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent) return;
    updateUser(editingStudent.id, {
      name: stuName,
      email: stuEmail,
      regNo: stuRegNo,
      phone: stuPhone,
      batch: stuBatch,
    });
    setEditingStudent(null);
  };

  // Chart colors matching Neutral Elegance palette
  const COLORS = ['#664930', '#997E67', '#CCBEB1', '#FFDBBB', '#2F2A26'];

  const customTooltipStyle = {
    contentStyle: { 
      backgroundColor: 'rgba(47, 42, 38, 0.95)', 
      border: 'none', 
      borderRadius: '8px', 
      color: '#FFFFFF',
      fontSize: '11px',
      fontFamily: 'Inter, sans-serif'
    },
    labelStyle: { fontWeight: 'bold', color: '#FFDBBB', marginBottom: '4px' }
  };

  // Compile Early Warning indicators: students who have uploaded <= 1 verified achievements
  const earlyWarnings = deptStudents.map(stud => {
    const studAchs = achievements.filter(a => (a.studentId === stud.id || a.studentName === stud.name) && a.status === 'verified');
    return {
      id: stud.id,
      name: stud.name,
      regNo: stud.regNo || 'N/A',
      verifiedCount: studAchs.length,
      status: studAchs.length === 0 ? 'Critical' : 'Warning'
    };
  }).filter(item => item.verifiedCount <= 1);

  // Certifications distribution data
  const certData = [
    { name: 'AWS Cloud', count: 48 },
    { name: 'Google Cloud', count: 32 },
    { name: 'Microsoft Azure', count: 28 },
    { name: 'Oracle Java', count: 18 },
    { name: 'Cisco Networking', count: 14 }
  ];

  // Placements sectors data
  const sectorData = [
    { name: 'Software Product', value: 45 },
    { name: 'Fintech', value: 25 },
    { name: 'Cloud Infrastructure', value: 15 },
    { name: 'Core VLSI/VLSI', value: 10 },
    { name: 'Consulting', value: 5 }
  ];

  // Research outputs trends
  const researchData = [
    { year: '2023', journals: 14, patents: 2 },
    { year: '2024', journals: 19, patents: 4 },
    { year: '2025', journals: 28, patents: 5 },
    { year: '2026', journals: 34, patents: 8 }
  ];

  // Batch comparison data
  const batchData = [
    { batch: 'Class of 2023', attainment: 74 },
    { batch: 'Class of 2024', attainment: 78 },
    { batch: 'Class of 2025', attainment: 80 },
    { batch: 'Class of 2026', attainment: 81.3 }
  ];

  // Filtered enrolled students for search inside directory modal
  const filteredEnrolledStudents = enrolledStudentsList.filter(s =>
    !studentSearch ||
    s.name?.toLowerCase().includes(studentSearch.toLowerCase()) ||
    s.regNo?.toLowerCase().includes(studentSearch.toLowerCase()) ||
    s.email?.toLowerCase().includes(studentSearch.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="glass-panel p-6 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4 text-left">
        <div>
          <h2 className="text-xl font-bold font-heading text-primary-text flex items-center">
            Welcome back, {user?.name}! <Sparkles size={16} className="text-walnut ml-1.5" />
          </h2>
          <p className="text-xs text-secondary-text mt-1 font-medium">
            Designation: <span className="font-bold text-primary-text">{user?.designation}</span> • Department: <span className="font-bold text-primary-text">{hodDept}</span>
          </p>
        </div>

        <Button
          variant="outline"
          icon={<FileSpreadsheet size={14} />}
          onClick={handleExportReport}
        >
          Export Attainment Report
        </Button>
      </div>

      {/* Widgets Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Average Attainment', value: `${avgAttainment}%`, icon: <TrendingUp size={20} className="text-walnut" />, bg: 'bg-[#FAF8F5] border border-walnut/20', onClick: null },
          { label: 'Enrolled Students', value: enrolledStudentsList.length || selectedDeptObj.studentCount, icon: <Users size={20} className="text-mocha" />, bg: 'bg-white hover:border-[#997E67] hover:shadow-md cursor-pointer', onClick: () => setShowEnrolledModal(true) },
          { label: 'Department Verifiers', value: selectedDeptObj.facultyCount, icon: <Compass size={20} className="text-taupe" />, bg: 'bg-white hover:border-[#997E67] hover:shadow-md cursor-pointer', onClick: () => setShowFacultyModal(true) },
          { label: 'Verified Achievements', value: verifiedCount, icon: <Award size={20} className="text-success" />, bg: 'bg-white hover:border-[#997E67] hover:shadow-md cursor-pointer', onClick: () => setShowVerifiedModal(true) }
        ].map((w, index) => (
          <div 
            key={index} 
            onClick={() => w.onClick && w.onClick()}
            className={`p-4 rounded-xl border border-taupe/20 shadow-sm flex items-center justify-between text-left transition-all ${w.bg}`}
          >
            <div>
              <p className="text-[10px] text-secondary-text uppercase font-bold tracking-wider">{w.label}</p>
              <p className="text-xl font-bold font-heading text-primary-text mt-1.5 flex items-center">
                {w.value}
                {w.clickable && <span className="text-[10px] text-[#664930] ml-2 font-normal hover:underline">(Click to view)</span>}
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-bg-base border border-taupe/15">
              {w.icon}
            </div>
          </div>
        ))}
      </div>

      {/* Overview Tab */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Chart: GO Attainment Trends */}
          <div className="bg-white p-6 rounded-xl border border-taupe/20 shadow-sm lg:col-span-2 flex flex-col justify-between text-left">
            <div>
              <h3 className="text-sm font-bold text-primary-text flex items-center">
                <BarChart3 size={16} className="text-walnut mr-2" /> batch-wise Attainment Trends
              </h3>
              <p className="text-[10px] text-secondary-text mt-0.5">Average overall Graduate Outcome score evolution across consecutive years.</p>
            </div>
            <div className="h-64 mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={batchData} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorAttain" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#664930" stopOpacity={0.8}/>
                      <stop offset="95%" stopColor="#664930" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                  <XAxis dataKey="batch" tick={{ fontSize: 10 }} stroke="#997E67" />
                  <YAxis tick={{ fontSize: 10 }} stroke="#997E67" unit="%" />
                  <Tooltip {...customTooltipStyle} />
                  <Area type="monotone" dataKey="attainment" stroke="#664930" fillOpacity={1} fill="url(#colorAttain)" name="Avg Outcome Score (%)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* List: Early Warning Indicators */}
          <div className="bg-white p-6 rounded-xl border border-taupe/20 shadow-sm flex flex-col justify-between text-left">
            <div>
              <h3 className="text-sm font-bold text-primary-text flex items-center">
                <AlertTriangle size={16} className="text-rejected mr-2" /> Early Warning Indicators
              </h3>
              <p className="text-[10px] text-secondary-text mt-0.5">Students flagging low verified achievements (Risk of outcomes deficit).</p>
            </div>

            <div className="mt-4 flex-1 overflow-y-auto max-h-[220px] space-y-3.5 pr-1">
              {earlyWarnings.map((item) => (
                <div key={item.id} className="flex items-center justify-between p-2.5 bg-rejected-light border border-rejected/15 rounded-lg text-xs">
                  <div className="text-left">
                    <p className="font-bold text-primary-text">{item.name}</p>
                    <p className="text-[10px] text-secondary-text">{item.regNo}</p>
                  </div>
                  <div className="flex items-center space-x-2">
                    <div className="text-right">
                      <span className="px-2 py-0.5 rounded bg-rejected/10 text-rejected font-extrabold text-[9px] uppercase">
                        {item.status}
                      </span>
                      <p className="text-[9px] text-secondary-text mt-1">{item.verifiedCount} Verified Record</p>
                    </div>
                    <button
                      onClick={() => handleOpenEditStudent(item.id)}
                      className="p-1 rounded text-mocha hover:bg-taupe/20 transition-colors"
                      title="Edit student details"
                    >
                      <Edit3 size={13} />
                    </button>
                  </div>
                </div>
              ))}
              {earlyWarnings.length === 0 && (
                <div className="py-12 text-center text-xs text-secondary-text font-medium">
                  No early warnings. All students are hitting verified benchmarks!
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Analytics Tab */}
      {activeTab === 'analytics' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 text-left">
          {/* Placements package distribution */}
          <div className="bg-white p-6 rounded-xl border border-taupe/20 shadow-sm flex flex-col justify-between">
            <div>
              <h3 className="text-sm font-bold text-primary-text">Placement CTC Packages distribution</h3>
              <p className="text-[10px] text-secondary-text mt-0.5">Salary packages spread (LPA) for department students.</p>
            </div>
            <div className="h-60 mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={placementStats.packagesRange} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                  <XAxis dataKey="range" tick={{ fontSize: 9 }} stroke="#997E67" />
                  <YAxis tick={{ fontSize: 9 }} stroke="#997E67" />
                  <Tooltip {...customTooltipStyle} />
                  <Bar dataKey="count" fill="#664930" name="Students" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Certifications providers analysis */}
          <div className="bg-white p-6 rounded-xl border border-taupe/20 shadow-sm flex flex-col justify-between">
            <div>
              <h3 className="text-sm font-bold text-primary-text">Popular Certification Tracks</h3>
              <p className="text-[10px] text-secondary-text mt-0.5">Top technical credentials acquired by students.</p>
            </div>
            <div className="h-60 mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={certData} layout="vertical" margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 9 }} stroke="#997E67" />
                  <YAxis dataKey="name" type="category" tick={{ fontSize: 8 }} stroke="#997E67" width={75} />
                  <Tooltip {...customTooltipStyle} />
                  <Bar dataKey="count" fill="#997E67" name="Certifications" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Research Publications output */}
          <div className="bg-white p-6 rounded-xl border border-taupe/20 shadow-sm flex flex-col justify-between">
            <div>
              <h3 className="text-sm font-bold text-primary-text">Research Publications Trends</h3>
              <p className="text-[10px] text-secondary-text mt-0.5">IEEE/Springer journal publications & patents verified.</p>
            </div>
            <div className="h-60 mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={researchData} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                  <XAxis dataKey="year" tick={{ fontSize: 9 }} stroke="#997E67" />
                  <YAxis tick={{ fontSize: 9 }} stroke="#997E67" />
                  <Tooltip {...customTooltipStyle} />
                  <Legend verticalAlign="top" height={36} wrapperStyle={{ fontSize: 10 }} />
                  <Bar dataKey="journals" fill="#664930" name="Journals" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="patents" fill="#CCBEB1" name="Patents" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Comparison Tab */}
      {activeTab === 'comparison' && (
        <div className="bg-white p-6 rounded-xl border border-taupe/20 shadow-sm text-left">
          <div className="mb-6">
            <h3 className="text-sm font-bold text-primary-text flex items-center">
              <Compass size={16} className="text-walnut mr-2" /> Inter-Departmental Attainment Comparison
            </h3>
            <p className="text-[10px] text-secondary-text mt-0.5">Benchmarking graduate outcomes progress between Computer Science, Electronics, and Mechanical Engineering.</p>
          </div>

          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={mockGraduateOutcomes} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                <XAxis dataKey="code" tick={{ fontSize: 10 }} stroke="#997E67" />
                <YAxis tick={{ fontSize: 10 }} stroke="#997E67" unit="%" />
                <Tooltip {...customTooltipStyle} />
                <Legend verticalAlign="top" height={36} iconType="circle" wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="attainmentCSE" fill="#664930" name="CSE Attainment" radius={[3, 3, 0, 0]} />
                <Bar dataKey="attainmentECE" fill="#997E67" name="ECE Attainment" radius={[3, 3, 0, 0]} />
                <Bar dataKey="attainmentME" fill="#CCBEB1" name="ME Attainment" radius={[3, 3, 0, 0]} />
                <Bar dataKey="threshold" fill="#2F2A26" name="Target Threshold" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Enrolled Students Directory Modal */}
      {showEnrolledModal && (
        <Modal 
          isOpen={showEnrolledModal} 
          onClose={() => setShowEnrolledModal(false)} 
          title={`Enrolled Students — ${hodDept}`}
        >
          <div className="space-y-4 text-left">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#CCBEB1]" />
              <input
                type="text"
                placeholder="Search students by name, registration number, or email..."
                value={studentSearch}
                onChange={e => setStudentSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2 text-xs bg-[#FAF8F5] border border-[#CCBEB1]/30 rounded-xl text-[#2F2A26] placeholder:text-[#CCBEB1] focus:outline-none focus:border-[#997E67]"
              />
            </div>

            <div className="space-y-2.5 max-h-[60vh] overflow-y-auto pr-1">
              {filteredEnrolledStudents.length === 0 ? (
                <div className="text-center py-8 text-xs text-[#6B7280]">No students found matching search.</div>
              ) : (
                filteredEnrolledStudents.map(student => (
                  <div
                    key={student.id || student.regNo}
                    onClick={() => {
                      const studentCerts = achievements.filter(a => a.studentId === student.id || a.studentName === student.name);
                      setSelectedStudentDetail({ ...student, certificates: studentCerts });
                    }}
                    className="p-3.5 bg-white rounded-xl border border-[#CCBEB1]/20 hover:border-[#997E67] hover:shadow-md transition-all cursor-pointer flex items-center justify-between"
                  >
                    <div className="flex items-center space-x-3">
                      <div className="w-10 h-10 rounded-xl bg-[#FFDBBB] overflow-hidden border border-[#CCBEB1]/30 flex-shrink-0 flex items-center justify-center font-bold text-[#664930] text-sm">
                        {student.avatar ? (
                          <img src={student.avatar} alt={student.name} className="w-full h-full object-cover" />
                        ) : (
                          student.name?.charAt(0) || 'S'
                        )}
                      </div>
                      <div>
                        <p className="text-xs font-bold text-[#2F2A26]">{student.name}</p>
                        <p className="text-[10px] text-[#6B7280]">{student.regNo} · {student.program || 'B.Tech CSE'} ({student.batch || '2024-2028'})</p>
                        <p className="text-[10px] text-[#997E67] mt-0.5">{student.email} · {student.phone}</p>
                      </div>
                    </div>

                    <div className="flex items-center space-x-2 text-[10px] font-bold text-right">
                      <div className="flex flex-col items-end space-y-1">
                        <span className="text-[#664930] bg-[#FFDBBB]/40 px-2 py-0.5 rounded">
                          {student.totalAchievements || 0} Total
                        </span>
                        <div className="flex space-x-1 text-[9px]">
                          <span className="text-green-600 bg-green-50 px-1 py-0.2 rounded">{student.verifiedAchievements || 0}✓</span>
                          <span className="text-amber-600 bg-amber-50 px-1 py-0.2 rounded">{student.pendingAchievements || 0}⏳</span>
                          <span className="text-red-600 bg-red-50 px-1 py-0.2 rounded">{student.rejectedAchievements || 0}✗</span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* Selected Student Detail & Submitted Certificates Drill-Down Modal */}
      {selectedStudentDetail && (
        <Modal
          isOpen={!!selectedStudentDetail}
          onClose={() => setSelectedStudentDetail(null)}
          title={`Student Profile — ${selectedStudentDetail.name}`}
        >
          <div className="space-y-4 text-left max-h-[70vh] overflow-y-auto pr-1">
            {/* Student Header */}
            <div className="p-4 bg-[#FAF8F5] rounded-xl border border-[#CCBEB1]/30 flex items-center space-x-3">
              <div className="w-12 h-12 rounded-xl bg-[#FFDBBB] overflow-hidden border border-[#CCBEB1]/30 flex-shrink-0 flex items-center justify-center font-bold text-[#664930] text-base">
                {selectedStudentDetail.avatar ? (
                  <img src={selectedStudentDetail.avatar} alt={selectedStudentDetail.name} className="w-full h-full object-cover" />
                ) : (
                  selectedStudentDetail.name?.charAt(0) || 'S'
                )}
              </div>
              <div className="flex-1 min-w-0">
                <h4 className="text-sm font-bold text-[#2F2A26]">{selectedStudentDetail.name}</h4>
                <p className="text-xs text-[#6B7280]">Reg No: <span className="font-semibold text-[#2F2A26]">{selectedStudentDetail.regNo}</span></p>
                <div className="flex flex-wrap gap-2 text-[10px] text-[#997E67] mt-1">
                  <span>✉ {selectedStudentDetail.email}</span>
                  <span>📞 {selectedStudentDetail.phone}</span>
                </div>
              </div>
            </div>

            {/* Department Info */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 bg-[#FAF8F5] rounded-lg border border-[#CCBEB1]/20"><span className="text-[#6B7280]">Program: </span><span className="font-bold text-[#2F2A26]">{selectedStudentDetail.program || 'B.Tech'}</span></div>
              <div className="p-2.5 bg-[#FAF8F5] rounded-lg border border-[#CCBEB1]/20"><span className="text-[#6B7280]">Batch / Year: </span><span className="font-bold text-[#2F2A26]">{selectedStudentDetail.batch || '2024-2028'}</span></div>
            </div>

            {/* Submitted Certificates Header */}
            <div className="pt-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#664930] mb-2 flex items-center justify-between">
                <span>Submitted Certificates & Achievements</span>
                <span className="text-[10px] font-normal text-[#6B7280]">{(selectedStudentDetail.certificates || []).length} items</span>
              </h4>

              {(!selectedStudentDetail.certificates || selectedStudentDetail.certificates.length === 0) ? (
                <div className="p-4 bg-[#FAF8F5] rounded-xl text-center text-xs text-[#6B7280]">No certificates submitted by this student yet.</div>
              ) : (
                <div className="space-y-2.5">
                  {selectedStudentDetail.certificates.map((ach: any) => (
                    <div key={ach.id} className="p-3 bg-white rounded-xl border border-[#CCBEB1]/20 space-y-2">
                      <div className="flex items-start justify-between">
                        <div>
                          <p className="text-xs font-bold text-[#2F2A26]">{ach.title}</p>
                          <p className="text-[10px] text-[#6B7280]">{ach.issuer} · {new Date(ach.date).toLocaleDateString('en-IN')}</p>
                        </div>
                        <StatusBadge status={ach.status} />
                      </div>

                      <div className="flex items-center justify-between">
                        <div className="flex space-x-1">
                          {ach.goMapping.map((go: string) => <GOBadge key={go} code={go} />)}
                        </div>

                        {ach.fileUrl && (
                          <div className="flex space-x-1.5">
                            <button
                              type="button"
                              onClick={() => window.open(ach.fileUrl.startsWith('/') ? `http://localhost:5000${ach.fileUrl}` : ach.fileUrl, '_blank')}
                              className="p-1 rounded bg-[#FFDBBB]/40 text-[#664930] hover:bg-[#FFDBBB] text-[10px] font-bold flex items-center space-x-1 cursor-pointer"
                              title="Preview document"
                            >
                              <Eye size={12} /><span>Preview</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const link = document.createElement('a');
                                link.href = ach.fileUrl.startsWith('/') ? `http://localhost:5000${ach.fileUrl}` : ach.fileUrl;
                                link.download = ach.fileName || 'certificate.pdf';
                                document.body.appendChild(link);
                                link.click();
                                document.body.removeChild(link);
                              }}
                              className="p-1 rounded bg-[#FFDBBB]/40 text-[#664930] hover:bg-[#FFDBBB] text-[10px] font-bold flex items-center space-x-1 cursor-pointer"
                              title="Download document"
                            >
                              <Download size={12} /><span>Download</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* Edit Student Modal */}
      {editingStudent && (
        <Modal isOpen={!!editingStudent} onClose={() => setEditingStudent(null)} title={`Edit Student Details - ${editingStudent.name}`}>
          <form onSubmit={handleSaveStudentEdits} className="space-y-4 text-left">
            <div className="grid grid-cols-2 gap-4">
              <Input label="Student Name" value={stuName} onChange={e => setStuName(e.target.value)} required />
              <Input label="Email Address" type="email" value={stuEmail} onChange={e => setStuEmail(e.target.value)} required />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Input label="Registration Number" value={stuRegNo} onChange={e => setStuRegNo(e.target.value)} />
              <Input label="Phone Number" value={stuPhone} onChange={e => setStuPhone(e.target.value)} />
            </div>
            <Input label="Batch / Year" value={stuBatch} onChange={e => setStuBatch(e.target.value)} />
            <div className="flex space-x-2 pt-2">
              <Button type="submit" className="flex-1">Save Student Details</Button>
              <Button type="button" variant="ghost" className="flex-1" onClick={() => setEditingStudent(null)}>Cancel</Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Faculty / Verifiers Modal */}
      <Modal isOpen={showFacultyModal} onClose={() => setShowFacultyModal(false)} title={`Department Verifiers — ${hodDept}`}>
        <div className="space-y-3 mt-2">
          {users.filter(u => (u.role === 'faculty' || u.role === 'hod') && u.department === hodDept).length === 0 ? (
            <p className="text-xs text-secondary-text text-center py-6">No faculty members found for this department.</p>
          ) : (
            users.filter(u => (u.role === 'faculty' || u.role === 'hod') && u.department === hodDept).map(f => (
              <div key={f.id} className="flex items-center space-x-3 p-3 bg-[#FAF8F5] rounded-xl border border-[#CCBEB1]/20">
                <div className="w-9 h-9 rounded-full bg-[#FFDBBB] flex items-center justify-center">
                  {f.avatar ? (
                    <img src={f.avatar} alt={f.name} className="w-9 h-9 rounded-full object-cover" />
                  ) : (
                    <span className="text-sm font-extrabold text-[#664930]">{f.name?.charAt(0)}</span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-[#2F2A26] truncate">{f.name}</p>
                  <p className="text-[10px] text-[#6B7280]">{f.designation || f.role} · {f.email}</p>
                </div>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${f.role === 'hod' ? 'bg-amber-50 text-amber-700' : 'bg-blue-50 text-blue-700'}`}>
                  {f.role === 'hod' ? 'HOD' : 'Faculty'}
                </span>
              </div>
            ))
          )}
        </div>
      </Modal>

      {/* Verified Achievements Modal */}
      <Modal isOpen={showVerifiedModal} onClose={() => setShowVerifiedModal(false)} title={`Verified Achievements — ${hodDept}`}>
        <div className="space-y-3 mt-2 max-h-96 overflow-y-auto">
          {achievements.filter(a => a.status === 'verified').length === 0 ? (
            <p className="text-xs text-secondary-text text-center py-6">No verified achievements yet. Faculty must approve student submissions first.</p>
          ) : (
            achievements.filter(a => a.status === 'verified').map(a => (
              <div key={a.id} className="p-3 bg-[#FAF8F5] rounded-xl border border-[#CCBEB1]/20">
                <div className="flex items-start justify-between">
                  <div className="flex-1 min-w-0 mr-2">
                    <p className="text-xs font-bold text-[#2F2A26] truncate">{a.title}</p>
                    <p className="text-[10px] text-[#6B7280] mt-0.5">{a.studentName} · {a.category}</p>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-green-50 text-green-700 whitespace-nowrap">✓ Verified</span>
                </div>
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {(a.goMapping || []).map((go: string) => <GOBadge key={go} code={go} />)}
                </div>
              </div>
            ))
          )}
        </div>
      </Modal>
    </div>
  );
};

export default HODDashboard;

