import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Achievement, User } from '../utils/mockData';
import { Button } from '../components/common/Button';
import { TextArea } from '../components/common/Input';
import { StatusBadge, CategoryBadge, GOBadge } from '../components/common/Badge';
import { Modal } from '../components/common/Modal';
import { EmptyState } from '../components/common/EmptyState';
import { Breadcrumb } from '../components/common/Breadcrumb';
import { StatsDetailDrawer } from '../components/common/StatsDetailDrawer';
import { GOProgressBars } from '../components/common/GOProgressBars';
import { mockGraduateOutcomes } from '../utils/mockData';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CheckCircle, XCircle, Clock, FileText, Search, UserCheck,
  Users, Eye, ChevronRight, Activity, BarChart3, TrendingUp, Award, FileSpreadsheet, Download
} from 'lucide-react';

import { Input } from '../components/common/Input';
import { Edit3 } from 'lucide-react';

interface FacultyDashboardProps {
  defaultTab: 'overview' | 'queue' | 'history';
}

type DrawerType = 'pending' | 'verified' | 'rejected' | 'all' | null;

export const FacultyDashboard: React.FC<FacultyDashboardProps> = ({ defaultTab }) => {
  const { user, achievements, verifyAchievement, users, updateUser } = useAuth();
  const [activeTab, setActiveTab] = useState<'overview' | 'queue' | 'history'>(defaultTab);
  React.useEffect(() => { setActiveTab(defaultTab); }, [defaultTab]);

  const [selectedAch, setSelectedAch] = useState<Achievement | null>(null);
  const [rejectComment, setRejectComment] = useState('');
  const [showRejectInput, setShowRejectInput] = useState(false);
  const [drawerType, setDrawerType] = useState<DrawerType>(null);
  const [searchQ, setSearchQ] = useState('');

  // Editing Student details
  const [editingStudent, setEditingStudent] = useState<User | null>(null);
  const [stuName, setStuName] = useState('');
  const [stuEmail, setStuEmail] = useState('');
  const [stuRegNo, setStuRegNo] = useState('');
  const [stuPhone, setStuPhone] = useState('');
  const [stuBatch, setStuBatch] = useState('');

  const handleOpenEditStudent = (s: User) => {
    setEditingStudent(s);
    setStuName(s.name || '');
    setStuEmail(s.email || '');
    setStuRegNo(s.regNo || '');
    setStuPhone(s.phone || '');
    setStuBatch(s.batch || '');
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

  const facultyDept = user?.department || 'Computer Science & Engineering';
  const deptAchievements = achievements; // Backend already filters this for Faculty
  const pendingQueue = deptAchievements.filter(a => a.status === 'pending');
  const actionHistory = deptAchievements.filter(a => a.status !== 'pending');
  const verifiedCount = deptAchievements.filter(a => a.status === 'verified').length;
  const rejectedCount = deptAchievements.filter(a => a.status === 'rejected').length;

  const handleApprove = (id: string) => {
    verifyAchievement(id, 'verified');
    if (selectedAch?.id === id) setSelectedAch(null);
  };

  const handleReject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAch || !rejectComment.trim()) return;
    verifyAchievement(selectedAch.id, 'rejected', rejectComment);
    setSelectedAch(null);
    setRejectComment('');
    setShowRejectInput(false);
  };

  // Student monitoring
  const studentsList = users.filter(u => u.role === 'student' && u.department === facultyDept);
  const studentProgressData = studentsList.map(s => {
    const achs = achievements.filter(a => a.studentId === s.id);
    return { ...s, total: achs.length, verified: achs.filter(a => a.status === 'verified').length, pending: achs.filter(a => a.status === 'pending').length };
  });

  // GO scores for department — ONLY from verified achievements. Shows 0% until faculty approves submissions.
  const verifiedAchievements = achievements.filter(a => a.status === 'verified');
  const goScores = mockGraduateOutcomes.map(go => {
    const verifiedMappers = verifiedAchievements.filter(a => (a.goMapping || []).includes(go.code));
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

  const filteredQueue = pendingQueue.filter(a =>
    !searchQ || a.studentName.toLowerCase().includes(searchQ.toLowerCase()) ||
    a.title.toLowerCase().includes(searchQ.toLowerCase()) ||
    a.studentRegNo.toLowerCase().includes(searchQ.toLowerCase())
  );

  const drawerConfig: Record<NonNullable<DrawerType>, { title: string; subtitle: string; status?: 'pending' | 'verified' | 'rejected' }> = {
    all:      { title: 'All Department Records', subtitle: `All submissions from ${facultyDept}` },
    pending:  { title: 'Pending Verification Queue', subtitle: 'Awaiting your review and approval', status: 'pending' },
    verified: { title: 'Verified Achievements', subtitle: 'Documents you have approved', status: 'verified' },
    rejected: { title: 'Returned / Rejected', subtitle: 'Documents returned for revision', status: 'rejected' },
  };

  const StatCard: React.FC<{
    label: string; value: number; icon: React.ReactNode;
    color: string; bgColor: string; borderColor: string; type: DrawerType;
  }> = ({ label, value, icon, color, bgColor, borderColor, type }) => (
    <motion.button
      whileHover={{ y: -3, scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      onClick={() => setDrawerType(type)}
      className="p-4 bg-white rounded-2xl border text-left w-full cursor-pointer transition-all duration-200 hover:shadow-lg group"
      style={{ borderColor }}
    >
      <div className="flex items-start justify-between mb-3">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ backgroundColor: bgColor }}>
          <span style={{ color }}>{icon}</span>
        </div>
        <ChevronRight size={14} className="text-[#CCBEB1] group-hover:text-[#997E67] transition-colors mt-1" />
      </div>
      <p className="text-2xl font-extrabold font-heading" style={{ color }}>{value}</p>
      <p className="text-xs font-semibold text-[#6B7280] mt-0.5">{label}</p>
    </motion.button>
  );

  // Export Attainment Report Function
  const handleExportReport = () => {
    const reportWindow = window.open('', '_blank');
    if (!reportWindow) return;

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
        <title>Faculty Attainment & Verification Report - ${facultyDept}</title>
        <style>
          body { font-family: 'Helvetica Neue', Arial, sans-serif; color: #2F2A26; margin: 40px; line-height: 1.5; }
          .header { text-align: center; border-bottom: 3px solid #664930; padding-bottom: 15px; margin-bottom: 25px; }
          .logo { font-size: 24px; font-weight: 800; color: #664930; letter-spacing: 1.5px; }
          .sub-logo { font-size: 13px; text-transform: uppercase; letter-spacing: 2px; color: #997E67; margin-top: 4px; font-weight: 600; }
          .title { font-size: 17px; font-weight: bold; margin-top: 15px; color: #2F2A26; background: #FAF8F5; padding: 8px; border-radius: 6px; border: 1px solid #CCBEB1; }
          .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; font-size: 12px; background: #FAF8F5; padding: 16px; border-radius: 8px; margin-bottom: 25px; border: 1px solid #CCBEB1; }
          .section-title { font-size: 14px; font-weight: bold; color: #664930; margin-top: 25px; margin-bottom: 12px; border-bottom: 2px solid #CCBEB1; padding-bottom: 4px; uppercase; letter-spacing: 0.5px; }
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
          <div class="sub-logo">Faculty Assessment & Outcome Verification System</div>
          <div class="title">FACULTY ATTAINMENT & VERIFICATION SUMMARY REPORT</div>
        </div>

        <div class="meta-grid">
          <div><strong>Department:</strong> ${facultyDept}</div>
          <div><strong>Report Date:</strong> ${todayDate}</div>
          <div><strong>Faculty Evaluator:</strong> ${user?.name || 'Faculty Member'}</div>
          <div><strong>Academic Year:</strong> ${academicYear}</div>
        </div>

        <div class="section-title">1. Department Verification Summary</div>
        <div class="stats-flex">
          <div class="stat-box">
            <div class="stat-num">${deptAchievements.length}</div>
            <div style="font-size:11px;color:#6B7280;margin-top:2px;">Total Submissions</div>
          </div>
          <div class="stat-box">
            <div class="stat-num">${pendingQueue.length}</div>
            <div style="font-size:11px;color:#6B7280;margin-top:2px;">Pending Reviews</div>
          </div>
          <div class="stat-box">
            <div class="stat-num">${verifiedCount}</div>
            <div style="font-size:11px;color:#6B7280;margin-top:2px;">Approved</div>
          </div>
          <div class="stat-box">
            <div class="stat-num">${rejectedCount}</div>
            <div style="font-size:11px;color:#6B7280;margin-top:2px;">Returned / Rejected</div>
          </div>
        </div>

        <div class="section-title">2. Graduate Outcome Attainment Summary</div>
        <table>
          <thead>
            <tr>
              <th>GO Code</th>
              <th>Outcome Name</th>
              <th>Target Threshold (%)</th>
              <th>Current Attainment (%)</th>
            </tr>
          </thead>
          <tbody>
            ${goScores.map(go => `
              <tr>
                <td><strong>${go.code}</strong></td>
                <td>${go.title}</td>
                <td>${go.threshold}%</td>
                <td><strong>${go.score}%</strong></td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        <div class="footer-sig">
          <div class="sig-box">
            Evaluated By<br/><strong>${user?.name || 'Faculty Member'}</strong><br/>Faculty Reviewer
          </div>
          <div class="sig-box">
            Verified By<br/><strong>Head of Department</strong><br/>${facultyDept}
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

  const breadcrumbItems = [
    { label: 'Faculty', path: '/faculty/dashboard' },
    { label: activeTab === 'overview' ? 'Dashboard' : activeTab === 'queue' ? 'Verification Queue' : 'History' }
  ];

  return (
    <div className="p-6">
      <Breadcrumb items={breadcrumbItems} />

      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-extrabold font-heading text-[#2F2A26]">Faculty Dashboard</h1>
          <p className="text-sm text-[#6B7280] mt-0.5">{user?.name} · {facultyDept}</p>
        </div>
        <div className="flex items-center space-x-3">
          <Button
            variant="outline"
            icon={<FileSpreadsheet size={14} />}
            onClick={handleExportReport}
          >
            Export Attainment Report
          </Button>
          {pendingQueue.length > 0 && (
            <span className="flex items-center space-x-1.5 px-3 py-1.5 bg-amber-50 border border-amber-200 text-amber-700 rounded-xl text-xs font-bold">
              <Clock size={13} /><span>{pendingQueue.length} pending review</span>
            </span>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex space-x-1 bg-[#FAF8F5] border border-[#CCBEB1]/20 rounded-xl p-1 mb-6 w-fit">
        {([
          { id: 'overview', label: 'Overview', icon: <Activity size={14} /> },
          { id: 'queue', label: 'Pending Queue', icon: <Clock size={14} /> },
          { id: 'history', label: 'History', icon: <BarChart3 size={14} /> },
        ] as { id: typeof activeTab; label: string; icon: React.ReactNode }[]).map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center space-x-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-all duration-200 cursor-pointer ${
              activeTab === tab.id
                ? 'bg-white text-[#664930] shadow-sm border border-[#CCBEB1]/20'
                : 'text-[#6B7280] hover:text-[#2F2A26]'
            }`}
          >
            {tab.icon}<span>{tab.label}</span>
            {tab.id === 'queue' && pendingQueue.length > 0 && (
              <span className="w-4 h-4 rounded-full bg-amber-500 text-white text-[9px] font-extrabold flex items-center justify-center">{pendingQueue.length}</span>
            )}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        {/* OVERVIEW */}
        {activeTab === 'overview' && (
          <motion.div key="overview" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
              <StatCard label="Total Submissions" value={deptAchievements.length} icon={<FileText size={20} />} color="#664930" bgColor="#FFDBBB50" borderColor="#FFDBBB" type="all" />
              <StatCard label="Pending Review" value={pendingQueue.length} icon={<Clock size={20} />} color="#D97706" bgColor="#FEFAF2" borderColor="#F59E0B40" type="pending" />
              <StatCard label="Verified" value={verifiedCount} icon={<CheckCircle size={20} />} color="#059669" bgColor="#EFFAF5" borderColor="#10B98140" type="verified" />
              <StatCard label="Returned" value={rejectedCount} icon={<XCircle size={20} />} color="#DC2626" bgColor="#FDF4F4" borderColor="#EF444440" type="rejected" />
            </div>

            {/* GO Attainment */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-5">
              <div className="bg-white rounded-2xl border border-[#CCBEB1]/20 shadow-sm p-5">
                <GOProgressBars scores={goScores} title={`${facultyDept.split(' ')[0]} GO Attainment`} />
              </div>

              {/* Student monitoring */}
              <div className="bg-white rounded-2xl border border-[#CCBEB1]/20 shadow-sm p-5">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-sm font-extrabold font-heading text-[#2F2A26]">Student Monitor</h2>
                  <span className="text-[10px] font-semibold text-[#6B7280] bg-[#FAF8F5] px-2 py-1 rounded-lg">{studentsList.length} students</span>
                </div>
                {studentProgressData.length === 0 ? (
                  <EmptyState icon={<Users size={24} />} title="No students found" description="No students assigned to your department yet." />
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {studentProgressData.map(s => (
                      <div key={s.id} className="p-2.5 rounded-xl border border-[#CCBEB1]/20 bg-[#FAF8F5]">
                        <div className="flex items-center justify-between mb-1.5">
                          <div className="flex items-center space-x-2">
                            <div>
                              <p className="text-xs font-bold text-[#2F2A26]">{s.name}</p>
                              <p className="text-[10px] text-[#6B7280]">{s.regNo}</p>
                            </div>
                            <button
                              onClick={() => handleOpenEditStudent(s)}
                              className="p-1 text-[#997E67] hover:text-[#664930] hover:bg-cream/40 rounded transition-colors"
                              title="Edit student details"
                            >
                              <Edit3 size={12} />
                            </button>
                          </div>
                          <div className="flex space-x-2 text-[10px] font-semibold">
                            <span className="text-green-600 bg-green-50 px-1.5 py-0.5 rounded">{s.verified}✓</span>
                            <span className="text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded">{s.pending}⏳</span>
                          </div>
                        </div>
                        <div className="w-full h-1.5 bg-[#CCBEB1]/20 rounded-full">
                          <div className="h-full bg-[#664930] rounded-full transition-all" style={{ width: `${s.total > 0 ? (s.verified / s.total) * 100 : 0}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}

        {/* QUEUE */}
        {activeTab === 'queue' && (
          <motion.div key="queue" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <div className="bg-white rounded-2xl border border-[#CCBEB1]/20 shadow-sm p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-extrabold font-heading text-[#2F2A26]">Pending Verification Queue</h2>
                <div className="relative">
                  <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#CCBEB1]" />
                  <input
                    value={searchQ}
                    onChange={e => setSearchQ(e.target.value)}
                    placeholder="Search..."
                    className="pl-8 pr-3 py-2 text-xs border border-[#CCBEB1]/30 rounded-xl bg-[#FAF8F5] focus:outline-none focus:border-[#997E67]"
                  />
                </div>
              </div>

              {filteredQueue.length === 0 ? (
                <EmptyState
                  icon={<CheckCircle size={28} />}
                  title={searchQ ? 'No results found' : 'Queue is clear!'}
                  description={searchQ ? 'Try different search terms.' : 'All submitted achievements have been reviewed. Great work!'}
                />
              ) : (
                <div className="space-y-3">
                  {filteredQueue.map(ach => (
                    <motion.div
                      key={ach.id}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="p-4 rounded-xl border border-[#CCBEB1]/20 hover:border-amber-300 hover:shadow-md transition-all"
                    >
                      <div className="flex items-start justify-between mb-2">
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-bold text-[#2F2A26]">{ach.title}</p>
                          <p className="text-xs text-[#6B7280] mt-0.5">{ach.studentName} · {ach.studentRegNo}</p>
                          <p className="text-xs text-[#997E67] mt-0.5">{ach.issuer} · {new Date(ach.date).toLocaleDateString('en-IN')}</p>
                        </div>
                        <CategoryBadge category={ach.category} />
                      </div>
                      <div className="flex items-center justify-between">
                        <div className="flex space-x-1">
                          {ach.goMapping.map(go => <GOBadge key={go} code={go} showTooltip={false} />)}
                        </div>
                        <div className="flex space-x-2">
                          <button
                            onClick={() => setSelectedAch(ach)}
                            className="p-1.5 rounded-lg bg-[#FAF8F5] border border-[#CCBEB1]/30 text-[#997E67] hover:bg-[#FFDBBB]/30 transition-colors cursor-pointer"
                            title="View Details"
                          >
                            <Eye size={14} />
                          </button>
                          <button
                            onClick={() => handleApprove(ach.id)}
                            className="flex items-center space-x-1 px-3 py-1.5 bg-green-50 border border-green-200 text-green-700 rounded-lg text-xs font-bold hover:bg-green-100 transition-colors cursor-pointer"
                          >
                            <CheckCircle size={13} /><span>Approve</span>
                          </button>
                          <button
                            onClick={() => { setSelectedAch(ach); setShowRejectInput(true); }}
                            className="flex items-center space-x-1 px-3 py-1.5 bg-red-50 border border-red-200 text-red-600 rounded-lg text-xs font-bold hover:bg-red-100 transition-colors cursor-pointer"
                          >
                            <XCircle size={13} /><span>Return</span>
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        )}

        {/* HISTORY */}
        {activeTab === 'history' && (
          <motion.div key="history" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <div className="bg-white rounded-2xl border border-[#CCBEB1]/20 shadow-sm p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-extrabold font-heading text-[#2F2A26]">Verification History</h2>
                <button onClick={() => setDrawerType('all')} className="text-xs font-semibold text-[#664930] hover:underline flex items-center space-x-1 cursor-pointer">
                  <span>Open in drawer</span><ChevronRight size={12} />
                </button>
              </div>
              {actionHistory.length === 0 ? (
                <EmptyState icon={<FileText size={28} />} title="No history yet" description="Verification actions will appear here once you approve or return submissions." />
              ) : (
                <div className="space-y-3">
                  {actionHistory.slice(0, 10).map(ach => (
                    <div key={ach.id} className="flex items-center justify-between p-3 rounded-xl border border-[#CCBEB1]/15 bg-[#FAF8F5]">
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-[#2F2A26] truncate">{ach.title}</p>
                        <p className="text-[10px] text-[#6B7280]">{ach.studentName} · {new Date(ach.date).toLocaleDateString('en-IN')}</p>
                      </div>
                      <StatusBadge status={ach.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Stats Detail Drawer */}
      <StatsDetailDrawer
        isOpen={drawerType !== null}
        onClose={() => setDrawerType(null)}
        title={drawerType ? drawerConfig[drawerType].title : ''}
        subtitle={drawerType ? drawerConfig[drawerType].subtitle : ''}
        achievements={deptAchievements}
        filterStatus={drawerType ? (drawerConfig[drawerType].status || null) : null}
        showActions={true}
      />

      {/* Achievement Detail / Reject Modal */}
      <AnimatePresence>
        {selectedAch && (
          <Modal isOpen={!!selectedAch} onClose={() => { setSelectedAch(null); setShowRejectInput(false); }} title="Achievement Details">
            <div className="space-y-3 max-h-[55vh] overflow-y-auto pr-1">
              <div className="flex items-center justify-between">
                <CategoryBadge category={selectedAch.category} />
                <StatusBadge status={selectedAch.status} />
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 bg-[#FAF8F5] rounded-lg"><span className="text-[#6B7280]">Student: </span><span className="font-bold text-[#2F2A26]">{selectedAch.studentName}</span></div>
                <div className="p-2.5 bg-[#FAF8F5] rounded-lg"><span className="text-[#6B7280]">Reg No: </span><span className="font-bold text-[#2F2A26]">{selectedAch.studentRegNo}</span></div>
                <div className="p-2.5 bg-[#FAF8F5] rounded-lg"><span className="text-[#6B7280]">Issuer: </span><span className="font-bold text-[#2F2A26]">{selectedAch.issuer}</span></div>
                <div className="p-2.5 bg-[#FAF8F5] rounded-lg"><span className="text-[#6B7280]">Date: </span><span className="font-bold text-[#2F2A26]">{new Date(selectedAch.date).toLocaleDateString('en-IN')}</span></div>
              </div>
              <div className="p-2.5 bg-[#FAF8F5] rounded-lg">
                <p className="text-[10px] text-[#6B7280] font-semibold mb-1.5">GO Mappings</p>
                <div className="flex flex-wrap gap-1.5">{selectedAch.goMapping.map(go => <GOBadge key={go} code={go} />)}</div>
              </div>
              <div className="p-2.5 bg-[#FAF8F5] rounded-lg mt-2">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#997E67] mb-2">Uploaded Document</p>
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <div className="w-9 h-9 rounded-lg bg-[#FFDBBB]/40 flex items-center justify-center">
                      <FileText size={16} className="text-[#664930]" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-[#2F2A26]">{selectedAch.fileName}</p>
                      <p className="text-[10px] text-[#6B7280]">{selectedAch.fileSize}</p>
                    </div>
                  </div>
                  <div className="flex space-x-2">
                    <button 
                      type="button"
                      onClick={() => window.open(`http://localhost:5000${selectedAch.fileUrl}`, '_blank')}
                      className="p-1.5 rounded-lg bg-[#FFDBBB]/40 hover:bg-[#FFDBBB] text-[#664930] transition-colors cursor-pointer" 
                      title="Preview"
                    >
                      <Eye size={14} />
                    </button>
                    <button 
                      type="button"
                      onClick={() => {
                        const link = document.createElement('a');
                        link.href = `http://localhost:5000${selectedAch.fileUrl}`;
                        link.download = selectedAch.fileName;
                        document.body.appendChild(link);
                        link.click();
                        document.body.removeChild(link);
                      }}
                      className="p-1.5 rounded-lg bg-[#FFDBBB]/40 hover:bg-[#FFDBBB] text-[#664930] transition-colors cursor-pointer" 
                      title="Download"
                    >
                      <Download size={14} />
                    </button>
                  </div>
                </div>
              </div>

              {selectedAch.status === 'pending' && !showRejectInput && (
                <div className="flex space-x-2 pt-2">
                  <Button variant="primary" icon={<CheckCircle size={14} />} className="flex-1" onClick={() => handleApprove(selectedAch.id)}>Approve</Button>
                  <Button variant="danger" icon={<XCircle size={14} />} className="flex-1" onClick={() => setShowRejectInput(true)}>Return</Button>
                </div>
              )}

              {showRejectInput && (
                <form onSubmit={handleReject} className="space-y-3 pt-2">
                  <TextArea label="Rejection Reason (required)" value={rejectComment} onChange={e => setRejectComment(e.target.value)} placeholder="Explain why this is being returned..." rows={3} />
                  <div className="flex space-x-2">
                    <Button type="submit" variant="danger" icon={<XCircle size={14} />} className="flex-1">Confirm Return</Button>
                    <Button type="button" variant="ghost" className="flex-1" onClick={() => setShowRejectInput(false)}>Cancel</Button>
                  </div>
                </form>
              )}
            </div>
          </Modal>
        )}
        {/* Edit Student Modal */}
        {editingStudent && (
          <Modal isOpen={!!editingStudent} onClose={() => setEditingStudent(null)} title={`Edit Student - ${editingStudent.name}`}>
            <form onSubmit={handleSaveStudentEdits} className="space-y-4 text-left">
              <div className="grid grid-cols-2 gap-4">
                <Input label="Student Name" value={stuName} onChange={e => setStuName(e.target.value)} required />
                <Input label="Email" type="email" value={stuEmail} onChange={e => setStuEmail(e.target.value)} required />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <Input label="Registration Number" value={stuRegNo} onChange={e => setStuRegNo(e.target.value)} />
                <Input label="Phone Number" value={stuPhone} onChange={e => setStuPhone(e.target.value)} />
              </div>
              <Input label="Batch / Year" value={stuBatch} onChange={e => setStuBatch(e.target.value)} />
              <div className="flex space-x-2 pt-2">
                <Button type="submit" className="flex-1">Save Changes</Button>
                <Button type="button" variant="ghost" className="flex-1" onClick={() => setEditingStudent(null)}>Cancel</Button>
              </div>
            </form>
          </Modal>
        )}
      </AnimatePresence>
    </div>
  );
};

export default FacultyDashboard;
