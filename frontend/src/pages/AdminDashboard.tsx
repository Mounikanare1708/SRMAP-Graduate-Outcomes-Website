import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { User, UserRole, GraduateOutcome, Department } from '../utils/mockData';
import { Button } from '../components/common/Button';
import { Input, Select } from '../components/common/Input';
import { Table } from '../components/common/Table';
import { Modal } from '../components/common/Modal';
import { 
  Users, Building2, ShieldCheck, ScrollText, Plus, Edit2, 
  Trash2, FileCheck2, Database, AlertCircle, RefreshCw 
} from 'lucide-react';

interface AdminDashboardProps {
  defaultTab: 'overview' | 'users' | 'outcomes' | 'logs';
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ defaultTab }) => {
  const { 
    user, users, addUser, updateUser, deleteUser, 
    outcomes, updateOutcomeThreshold, 
    departments, updateDepartment,
    auditLogs
  } = useAuth();

  const [activeTab, setActiveTab] = useState<'overview' | 'users' | 'outcomes' | 'logs'>(defaultTab);
  const [apiUsers, setApiUsers] = useState<any[]>([]);
  const [apiStats, setApiStats] = useState({ students: 0, faculty: 0, depts: 0, logs: 0 });
  const [apiLoaded, setApiLoaded] = useState(false);

  // Load real users from backend API
  useEffect(() => {
    const loadData = async () => {
      try {
        const { default: api } = await import('../utils/api');
        const [usersRes, logsRes] = await Promise.allSettled([
          api.get('/admin/users?limit=500'),
          api.get('/admin/logs?limit=10'),
        ]);

        if (usersRes.status === 'fulfilled' && usersRes.value.data.success) {
          const fetched = usersRes.value.data.users || [];
          setApiUsers(fetched);
          setApiStats(prev => ({
            ...prev,
            students: fetched.filter((u: any) => u.role === 'student').length,
            faculty: fetched.filter((u: any) => u.role === 'faculty' || u.role === 'hod').length,
          }));
          setApiLoaded(true);
        }
        if (logsRes.status === 'fulfilled' && logsRes.value.data.success) {
          setApiStats(prev => ({ ...prev, logs: logsRes.value.data.total || logsRes.value.data.logs?.length || 0 }));
        }
      } catch (err) {
        console.warn('Admin API unavailable, using local state.');
      }
    };
    loadData();
  }, []);

  // Sync tab state when route updates
  React.useEffect(() => {
    setActiveTab(defaultTab);
  }, [defaultTab]);

  const [tableFilter, setTableFilter] = useState('all');

  // Modal open states
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [isOutcomeModalOpen, setIsOutcomeModalOpen] = useState(false);

  // Add User Form States
  const [userName, setUserName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [userRole, setUserRole] = useState<UserRole>('student');
  const [userDept, setUserDept] = useState('Computer Science & Engineering');
  const [userRegNo, setUserRegNo] = useState('');
  const [userDesignation, setUserDesignation] = useState('');

  // Outcome Config Form States
  const [selectedOutcomeCode, setSelectedOutcomeCode] = useState('');
  const [outcomeThreshold, setOutcomeThreshold] = useState<number>(75);

  // Edit User Form States
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('student');
  const [editDept, setEditDept] = useState('');
  const [editRegNo, setEditRegNo] = useState('');
  const [editDesignation, setEditDesignation] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editBatch, setEditBatch] = useState('');
  const [editProgram, setEditProgram] = useState('');

  const handleOpenEditUser = (u: User) => {
    setEditingUser(u);
    setEditName(u.name || '');
    setEditEmail(u.email || '');
    setEditRole(u.role || 'student');
    setEditDept(u.department || 'Computer Science & Engineering');
    setEditRegNo(u.regNo || '');
    setEditDesignation(u.designation || '');
    setEditPhone(u.phone || '');
    setEditBatch(u.batch || '');
    setEditProgram(u.program || '');
  };

  const handleSaveUserEdits = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    updateUser(editingUser.id, {
      name: editName,
      email: editEmail,
      role: editRole,
      department: editDept,
      regNo: editRegNo,
      designation: editDesignation,
      phone: editPhone,
      batch: editBatch,
      program: editProgram
    });
    setEditingUser(null);
  };

  // Use API data if loaded, fallback to local state
  const displayUsers = apiLoaded ? apiUsers : users;
  const studentCount = apiLoaded ? apiStats.students : users.filter(u => u.role === 'student').length;
  const facultyCount = apiLoaded ? apiStats.faculty : users.filter(u => u.role === 'faculty').length;
  const totalDepts = departments.length;
  const totalSystemLogs = apiLoaded ? apiStats.logs : auditLogs.length;

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!userName.trim() || !userEmail.trim()) return;

    addUser({
      name: userName,
      email: userEmail,
      role: userRole,
      department: userRole !== 'admin' ? userDept : undefined,
      regNo: userRole === 'student' ? userRegNo || `AP211100${Math.floor(Math.random()*800000+100000)}` : undefined,
      designation: userRole === 'faculty' || userRole === 'hod' ? userDesignation || 'Assistant Professor' : undefined,
    });

    // Reset fields
    setUserName('');
    setUserEmail('');
    setUserRegNo('');
    setUserDesignation('');
    setIsUserModalOpen(false);
  };

  const handleUpdateOutcome = (e: React.FormEvent) => {
    e.preventDefault();
    updateOutcomeThreshold(selectedOutcomeCode, outcomeThreshold);
    setIsOutcomeModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="glass-panel p-6 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4 text-left">
        <div>
          <h2 className="text-xl font-bold font-heading text-primary-text flex items-center">
            System Administrator Center
          </h2>
          <p className="text-xs text-secondary-text mt-1 font-medium">
            Active Session: <span className="font-bold text-primary-text">{user?.name}</span> • System Integrity: <span className="text-success font-bold">Secured & Encrypted</span>
          </p>
        </div>

        <Button
          variant="outline"
          icon={<Plus size={14} />}
          onClick={() => setIsUserModalOpen(true)}
        >
          Create User Account
        </Button>
      </div>

      {/* Admin metrics grid — each card is clickable and navigates to the relevant tab */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Registered Students', value: studentCount, icon: <Users size={20} className="text-mocha" />, tab: 'users' as const, filter: 'student' },
          { label: 'Faculty Members', value: facultyCount, icon: <ShieldCheck size={20} className="text-taupe" />, tab: 'users' as const, filter: 'faculty' },
          { label: 'Total Departments', value: totalDepts, icon: <Building2 size={20} className="text-walnut" />, tab: 'outcomes' as const, filter: '' },
          { label: 'System Action Logs', value: totalSystemLogs, icon: <ScrollText size={20} className="text-pending" />, tab: 'logs' as const, filter: '' },
        ].map((w, index) => (
          <button
            key={index}
            onClick={() => {
              setActiveTab(w.tab);
              if (w.filter) setTableFilter(w.filter);
            }}
            className="p-4 rounded-xl border border-taupe/20 bg-white shadow-sm flex items-center justify-between text-left w-full cursor-pointer hover:shadow-md hover:border-walnut/30 transition-all duration-200 group"
          >
            <div>
              <p className="text-[10px] text-secondary-text uppercase font-bold tracking-wider">{w.label}</p>
              <p className="text-xl font-bold font-heading text-primary-text mt-1.5 group-hover:text-walnut transition-colors">{w.value}</p>
            </div>
            <div className="p-2.5 rounded-lg bg-bg-base border border-taupe/15 group-hover:bg-cream/50 transition-colors">
              {w.icon}
            </div>
          </button>
        ))}
      </div>

      {/* Overview Tab (Dashboard) */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Quick Logs Summary */}
          <div className="bg-white p-6 rounded-xl border border-taupe/20 shadow-sm lg:col-span-2 flex flex-col justify-between text-left">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-primary-text flex items-center">
                  <Database size={16} className="text-walnut mr-2" /> Live Security Audit Logs
                </h3>
                <p className="text-[10px] text-secondary-text mt-0.5">Real-time tracking of portal operations and credentials authentication.</p>
              </div>
              <button 
                onClick={() => setActiveTab('logs')}
                className="text-xs text-walnut font-bold hover:underline cursor-pointer"
              >
                Inspect All Logs
              </button>
            </div>

            <div className="mt-4 flex-1 space-y-3.5">
              {auditLogs.slice(0, 4).map((log) => {
                const date = new Date(log.timestamp);
                const formatTime = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
                return (
                  <div key={log.id} className="flex items-start space-x-3 p-2 hover:bg-bg-base/40 rounded-lg transition-colors text-xs border border-transparent hover:border-taupe/15">
                    <div className="p-2 rounded-lg bg-cream/30 text-walnut shrink-0">
                      <ScrollText size={14} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-primary-text">{log.action}</p>
                      <p className="text-[10px] text-secondary-text mt-0.5">
                        By: <span className="font-bold">{log.userName}</span> ({log.role}) • IP: {log.ipAddress}
                      </p>
                    </div>
                    <div className="text-[9px] text-secondary-text whitespace-nowrap self-center font-bold">
                      {formatTime}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Configuration Parameters summary */}
          <div className="bg-white p-6 rounded-xl border border-taupe/20 shadow-sm text-left flex flex-col justify-between">
            <div>
              <h3 className="text-sm font-bold text-primary-text">NBA Attainment Thresholds</h3>
              <p className="text-[10px] text-secondary-text mt-0.5">Current target thresholds set for outcome mapping metrics.</p>
            </div>

            <div className="mt-4 flex-1 space-y-4">
              {outcomes.slice(0, 4).map((o) => (
                <div key={o.code} className="flex items-center justify-between">
                  <div className="min-w-0 text-left">
                    <p className="text-xs font-bold text-primary-text">{o.code}</p>
                    <p className="text-[9px] text-secondary-text truncate max-w-[150px]">{o.title}</p>
                  </div>
                  <div className="flex items-center space-x-3">
                    <span className="text-xs font-bold text-walnut">{o.threshold}%</span>
                    <button
                      onClick={() => {
                        setSelectedOutcomeCode(o.code);
                        setOutcomeThreshold(o.threshold);
                        setIsOutcomeModalOpen(true);
                      }}
                      className="p-1 rounded hover:bg-taupe/15 text-mocha cursor-pointer"
                      title="Adjust threshold"
                    >
                      <Edit2 size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Users Tab (User Directory CRUD) */}
      {activeTab === 'users' && (
        <div className="bg-white p-6 rounded-xl border border-taupe/20 shadow-sm">
          <div className="flex items-center justify-between mb-6">
            <div className="text-left">
              <h3 className="text-sm font-bold text-primary-text">System Users Directory</h3>
              <p className="text-[10px] text-secondary-text mt-0.5">Manage and audit student, faculty, HOD, and admin credentials.</p>
            </div>
            <Button
              variant="outline"
              icon={<Plus size={12} />}
              onClick={() => setIsUserModalOpen(true)}
            >
              Add User
            </Button>
          </div>

          <Table
            data={displayUsers}
            searchPlaceholder="Search users by name/email..."
            searchField={(row) => row.name + ' ' + row.email}
            filterField={(row) => row.role}
            defaultFilterValue={tableFilter}
            onFilterChange={(val) => setTableFilter(val)}
            filterOptions={[
              { value: 'student', label: 'Students' },
              { value: 'faculty', label: 'Faculty' },
              { value: 'hod', label: 'HODs' },
              { value: 'admin', label: 'Administrators' }
            ]}
            columns={[
              {
                header: 'User details',
                accessor: (row) => (
                  <div className="flex items-center space-x-2.5 text-left">
                    {row.avatar ? (
                      <img
                        src={row.avatar}
                        alt={row.name}
                        className="w-8.5 h-8.5 rounded-full object-cover border border-taupe/30"
                      />
                    ) : (
                      <div className="w-8.5 h-8.5 rounded-full border border-taupe/30 bg-cream flex items-center justify-center">
                        <span className="text-sm font-extrabold text-walnut">{row.name?.charAt(0)}</span>
                      </div>
                    )}
                    <div>
                      <p className="font-bold text-primary-text">{row.name}</p>
                      <p className="text-[10px] text-secondary-text">{row.email}</p>
                    </div>
                  </div>
                )
              },
              {
                header: 'Role Class',
                accessor: (row) => (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-bg-base border border-taupe/30 text-mocha capitalize">
                    {row.role}
                  </span>
                )
              },
              {
                header: 'Department Branch',
                accessor: (row) => <span className="text-xs text-secondary-text font-medium">{row.department || 'All / Global'}</span>
              },
              {
                header: 'Index/Register ID',
                accessor: (row) => <span className="text-xs text-primary-text font-bold">{row.regNo || row.designation || 'System Admin'}</span>
              },
              {
                header: 'Actions',
                accessor: (row) => (
                  <div className="flex space-x-1">
                    <button
                      onClick={() => handleOpenEditUser(row)}
                      className="p-1.5 rounded hover:bg-taupe/20 text-walnut transition-colors cursor-pointer"
                      title="Edit user details"
                    >
                      <Edit2 size={14} />
                    </button>
                    <button
                      onClick={() => {
                        if (confirm(`Are you sure you want to delete user ${row.name}?`)) {
                          deleteUser(row.id);
                        }
                      }}
                      className="p-1.5 rounded hover:bg-rejected-light text-rejected transition-colors cursor-pointer"
                      title="Delete user"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                )
              }
            ]}
          />
        </div>
      )}

      {/* GO Config Tab (Adjust thresholds) */}
      {activeTab === 'outcomes' && (
        <div className="bg-white p-6 rounded-xl border border-taupe/20 shadow-sm text-left">
          <div className="mb-6">
            <h3 className="text-sm font-bold text-primary-text">Graduate Outcomes (GO) Configurations</h3>
            <p className="text-[10px] text-secondary-text mt-0.5">Manage parameters and outcome benchmarks in compliance with NBA requirements.</p>
          </div>

          <div className="space-y-4">
            {outcomes.map((o) => (
              <div key={o.code} className="p-4 rounded-lg bg-[#FAF8F5] border border-taupe/15 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div className="space-y-1 max-w-2xl text-left">
                  <div className="flex items-center space-x-2">
                    <span className="px-2 py-0.5 rounded bg-cream text-walnut font-bold text-xs tracking-wider border border-walnut/20">
                      {o.code}
                    </span>
                    <h4 className="text-xs font-bold text-primary-text">{o.title}</h4>
                  </div>
                  <p className="text-[11px] text-secondary-text leading-relaxed mt-1.5">{o.description}</p>
                </div>

                <div className="flex items-center space-x-6 shrink-0 w-full md:w-auto justify-between md:justify-end">
                  <div className="text-left md:text-right">
                    <span className="text-[9px] uppercase font-bold text-secondary-text">Target Threshold</span>
                    <p className="text-sm font-bold text-walnut">{o.threshold}%</p>
                  </div>
                  
                  <Button
                    variant="outline"
                    icon={<Edit2 size={12} />}
                    onClick={() => {
                      setSelectedOutcomeCode(o.code);
                      setOutcomeThreshold(o.threshold);
                      setIsOutcomeModalOpen(true);
                    }}
                  >
                    Adjust
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Logs Tab */}
      {activeTab === 'logs' && (
        <div className="bg-white p-6 rounded-xl border border-taupe/20 shadow-sm">
          <div className="text-left mb-6">
            <h3 className="text-sm font-bold text-primary-text">Live Audit Trail</h3>
            <p className="text-[10px] text-secondary-text mt-0.5">Read-only digital audit logs mapping system operations for compliance inspections.</p>
          </div>

          <Table
            data={auditLogs}
            searchPlaceholder="Search audit events..."
            searchField={(row) => row.action + ' ' + row.userName}
            columns={[
              {
                header: 'Timestamp',
                accessor: (row) => (
                  <span className="text-xs text-secondary-text font-medium">
                    {new Date(row.timestamp).toLocaleString()}
                  </span>
                )
              },
              {
                header: 'User identity',
                accessor: (row) => (
                  <div className="text-left">
                    <p className="font-bold text-primary-text">{row.userName}</p>
                    <p className="text-[10px] text-secondary-text uppercase tracking-wide font-medium">{row.role}</p>
                  </div>
                )
              },
              {
                header: 'Action Executed',
                accessor: (row) => (
                  <span className="text-xs text-primary-text font-semibold">{row.action}</span>
                )
              },
              {
                header: 'Network IP Address',
                accessor: (row) => (
                  <code className="text-xs bg-[#FAF8F5] border border-taupe/20 px-2 py-0.5 rounded text-primary-text">
                    {row.ipAddress}
                  </code>
                )
              }
            ]}
          />
        </div>
      )}

      {/* ======================================= */}
      {/* MODAL: CREATE USER ACCOUNT */}
      {/* ======================================= */}
      <Modal
        isOpen={isUserModalOpen}
        onClose={() => setIsUserModalOpen(false)}
        title="Create New User Account"
      >
        <form onSubmit={handleCreateUser} className="space-y-4 text-left">
          <Input
            label="Full Name"
            placeholder="E.g., Dr. Ramesh K."
            value={userName}
            onChange={(e) => setUserName(e.target.value)}
            required
          />

          <Input
            label="Institutional Email Address"
            type="email"
            placeholder="email@srmap.edu.in"
            value={userEmail}
            onChange={(e) => setUserEmail(e.target.value)}
            required
          />

          <div className="grid grid-cols-2 gap-4">
            <Select
              label="User Role Class"
              value={userRole}
              onChange={(e) => setUserRole(e.target.value as UserRole)}
              options={[
                { value: 'student', label: 'Student' },
                { value: 'faculty', label: 'Faculty Verifier' },
                { value: 'hod', label: 'Head of Department' },
                { value: 'admin', label: 'System Administrator' }
              ]}
            />
            
            <Select
              label="Department Branch"
              value={userDept}
              onChange={(e) => setUserDept(e.target.value)}
              disabled={userRole === 'admin'}
              options={[
                { value: 'Computer Science & Engineering', label: 'CSE' },
                { value: 'Electronics & Communication Engineering', label: 'ECE' },
                { value: 'Mechanical Engineering', label: 'ME' }
              ]}
            />
          </div>

          {userRole === 'student' && (
            <Input
              label="Register ID Number"
              placeholder="E.g., AP21110010245"
              value={userRegNo}
              onChange={(e) => setUserRegNo(e.target.value)}
            />
          )}

          {(userRole === 'faculty' || userRole === 'hod') && (
            <Input
              label="Academic Designation"
              placeholder="E.g., Assistant Professor / HOD"
              value={userDesignation}
              onChange={(e) => setUserDesignation(e.target.value)}
            />
          )}

          <div className="flex justify-end space-x-2 pt-4 border-t border-taupe/15">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsUserModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit">Create Account</Button>
          </div>
        </form>
      </Modal>

      {/* ======================================= */}
      {/* MODAL: EDIT USER DETAILS */}
      {/* ======================================= */}
      <Modal
        isOpen={!!editingUser}
        onClose={() => setEditingUser(null)}
        title={`Edit Details - ${editingUser?.name}`}
      >
        <form onSubmit={handleSaveUserEdits} className="space-y-4 text-left">
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Full Name"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              required
            />
            <Input
              label="Email Address"
              type="email"
              value={editEmail}
              onChange={(e) => setEditEmail(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Select
              label="User Role"
              value={editRole}
              onChange={(e) => setEditRole(e.target.value as UserRole)}
              options={[
                { value: 'student', label: 'Student' },
                { value: 'faculty', label: 'Faculty' },
                { value: 'hod', label: 'HOD' },
                { value: 'admin', label: 'Administrator' },
              ]}
            />
            <Select
              label="Department"
              value={editDept}
              onChange={(e) => setEditDept(e.target.value)}
              options={departments.map((d) => ({ value: d.name, label: d.name }))}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Registration / Employee ID"
              value={editRegNo}
              onChange={(e) => setEditRegNo(e.target.value)}
            />
            <Input
              label="Phone Number"
              value={editPhone}
              onChange={(e) => setEditPhone(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Batch / Year"
              value={editBatch}
              onChange={(e) => setEditBatch(e.target.value)}
            />
            <Input
              label="Program / Designation"
              value={editRole === 'student' ? editProgram : editDesignation}
              onChange={(e) => editRole === 'student' ? setEditProgram(e.target.value) : setEditDesignation(e.target.value)}
            />
          </div>

          <div className="flex justify-end space-x-2 pt-4 border-t border-taupe/15">
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditingUser(null)}
            >
              Cancel
            </Button>
            <Button type="submit">Save User Edits</Button>
          </div>
        </form>
      </Modal>

      {/* ======================================= */}
      {/* MODAL: EDIT OUTCOME TARGET THRESHOLD */}
      {/* ======================================= */}
      <Modal
        isOpen={isOutcomeModalOpen}
        onClose={() => setIsOutcomeModalOpen(false)}
        title={`Adjust Target Attainment - ${selectedOutcomeCode}`}
      >
        <form onSubmit={handleUpdateOutcome} className="space-y-4 text-left">
          <p className="text-xs text-secondary-text">
            Adjusting the target threshold updates the benchmark attainment criteria. Outcomes charts will adjust across HOD dashboards.
          </p>

          <Input
            label="Target Threshold Percentage (%)"
            type="number"
            min={50}
            max={100}
            value={outcomeThreshold}
            onChange={(e) => setOutcomeThreshold(parseInt(e.target.value) || 75)}
            required
          />

          <div className="flex justify-end space-x-2 pt-4 border-t border-taupe/15">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsOutcomeModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit">Confirm Adjust</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default AdminDashboard;
