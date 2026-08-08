import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../utils/api';
import { 
  User, 
  UserRole, 
  Achievement, 
  GraduateOutcome, 
  Department, 
  AuditLog, 
  Notification,
  mockUsers,
  mockGraduateOutcomes,
  mockDepartments,
  mockAuditLogs,
  mockNotifications
} from '../utils/mockData';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  login: (email: string, password: string, role: UserRole, keepMeSignedIn?: boolean) => Promise<boolean>;
  logout: () => void;
  updateUserProfile: (updates: Partial<User>) => Promise<void>;
  uploadAvatar: (file: File) => Promise<string | null>;
  deleteAvatar: () => Promise<boolean>;
  changePassword: (current: string, newPass: string) => Promise<boolean>;
  triggerPasswordRecovery: (email: string) => Promise<boolean>;
  verifyEmailCode: (code: string) => Promise<boolean>;
  verifyPhoneOTP: (otp: string) => Promise<boolean>;
  achievements: Achievement[];
  addAchievement: (achievementData: any) => Promise<void>;
  verifyAchievement: (id: string, action: 'verified' | 'rejected', comments?: string) => Promise<void>;
  refreshAchievements: () => Promise<void>;
  notifications: Notification[];
  markNotificationAsRead: (id: string) => Promise<void>;
  clearNotifications: () => Promise<void>;
  users: User[];
  addUser: (userData: Omit<User, 'id'>) => Promise<void>;
  updateUser: (id: string, updates: Partial<User>) => Promise<void>;
  deleteUser: (id: string) => Promise<void>;
  outcomes: GraduateOutcome[];
  updateOutcomeThreshold: (code: string, threshold: number) => Promise<void>;
  departments: Department[];
  updateDepartment: (id: string, updates: Partial<Department>) => Promise<void>;
  registerUser: (data: any) => Promise<{ success: boolean; message: string }>;
  auditLogs: AuditLog[];
  addAuditLog: (action: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const mapStatus = (raw: string): 'pending' | 'verified' | 'rejected' => {
  const s = (raw || '').toLowerCase();
  if (s === 'approved' || s === 'published') return 'verified';
  if (s === 'rejected') return 'rejected';
  return 'pending';
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    const saved = localStorage.getItem('go_user') || sessionStorage.getItem('go_user');
    return saved ? JSON.parse(saved) : null;
  });

  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>(mockNotifications);
  const [users, setUsers] = useState<User[]>(mockUsers);
  const [outcomes, setOutcomes] = useState<GraduateOutcome[]>(mockGraduateOutcomes);
  const [departments, setDepartments] = useState<Department[]>(mockDepartments);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(mockAuditLogs);
  const [currentUser, setCurrentUser] = useState<User | null>(null);

  const fetchAchievements = useCallback(async (role: UserRole, activeUser: User): Promise<Achievement[]> => {
    try {
      if (role === 'faculty') {
        const [pendingRes, historyRes] = await Promise.all([
          api.get('/achievements/faculty/pending'),
          api.get('/achievements/faculty/history'),
        ]);

        const pending: Achievement[] = (pendingRes.data.queue || []).map((a: any) => ({
          id: a.id,
          studentId: a.studentId || '',
          studentName: a.studentName || '',
          studentRegNo: a.studentRegNo || '',
          department: a.department || '',
          category: a.category,
          title: a.title,
          issuer: a.issuer,
          date: a.date,
          fileUrl: a.fileUrl || '#',
          fileName: a.fileName || '',
          fileSize: a.fileSize || '',
          goMapping: Array.isArray(a.goMapping) ? a.goMapping : [],
          status: mapStatus(a.status || 'pending'),
        }));

        const history: Achievement[] = (historyRes.data.history || []).map((a: any) => ({
          id: a.id || `hist_${Math.random()}`,
          studentId: '',
          studentName: a.student_name || '',
          studentRegNo: a.registration_no || '',
          department: '',
          category: a.category,
          title: a.title,
          issuer: '',
          date: a.date || '',
          fileUrl: '#',
          fileName: '',
          fileSize: '',
          goMapping: [],
          status: mapStatus(a.action || 'verified'),
          verificationDate: a.verification_date,
          comments: a.remarks,
        }));

        return [...pending, ...history];
      }

      const res = await api.get('/achievements');
      const list = res.data.achievements || [];
      return list.map((a: any) => ({
        id: a.id,
        studentId: a.studentId || a.student_id || activeUser.id,
        studentName: a.studentName || a.student_name || activeUser.name || '',
        studentRegNo: a.studentRegNo || a.registration_no || activeUser.regNo || '',
        department: a.department || activeUser.department || '',
        category: a.category,
        title: a.title,
        issuer: a.issuer,
        date: a.date,
        fileUrl: a.fileUrl || a.file_url || '#',
        fileName: a.fileName || a.file_name || '',
        fileSize: a.fileSize || a.file_size || '',
        goMapping: Array.isArray(a.goMapping) ? a.goMapping : (a.go_mapping ? String(a.go_mapping).split(',') : []),
        status: mapStatus(a.status || 'pending'),
        verificationDate: a.verificationDate,
        verifiedBy: a.verifiedBy,
        comments: a.comments,
        details: a.details,
      }));
    } catch (err: any) {
      console.error('Failed to fetch achievements:', err?.response?.status, err?.response?.data?.message || err?.message);
      return [];
    }
  }, []);

  const fetchGlobalData = useCallback(async (activeUser: User) => {
    try {
      const liveAchievements = await fetchAchievements(activeUser.role, activeUser);
      setAchievements(liveAchievements);
      const pubStats = await api.get('/public/statistics');
      if (pubStats.data.success && pubStats.data.outcomes?.length > 0) {
        setOutcomes(pubStats.data.outcomes);
      }
    } catch (err) {
      console.warn('Backend API offline. Operating in Demo/Mock Mode.');
    }
  }, [fetchAchievements]);

  useEffect(() => {
    if (user) {
      setCurrentUser(user);
      fetchGlobalData(user);
    }
  }, [user, fetchGlobalData]);

  const refreshAchievements = useCallback(async () => {
    const active = currentUser || user;
    if (!active) return;
    const fresh = await fetchAchievements(active.role, active);
    setAchievements(fresh);
  }, [currentUser, user, fetchAchievements]);

  const login = async (email: string, password: string, role: UserRole, keepMeSignedIn = false): Promise<boolean> => {
    try {
      const formattedRole = role.toUpperCase() === 'HOD' ? 'HOD' : role.charAt(0).toUpperCase() + role.slice(1).toLowerCase();
      const res = await api.post('/auth/login', { email, password, role: formattedRole, keepMeSignedIn });
      if (res.data.success) {
        const { token, user: apiUser } = res.data;
        const avatarUrl = apiUser.avatar ? (apiUser.avatar.startsWith('/') ? `http://localhost:5000${apiUser.avatar}` : apiUser.avatar) : (apiUser.avatar_url || '');
        const activeUser: User = {
          id: apiUser.id,
          name: apiUser.full_name || apiUser.name || 'User',
          email: apiUser.email,
          role: apiUser.role.toLowerCase() as UserRole,
          department: apiUser.department_name || apiUser.department || '',
          regNo: apiUser.registration_no || apiUser.regNo || '',
          avatar: avatarUrl,
          phone: apiUser.phone || apiUser.phone_number || '',
          program: apiUser.program || '',
          batch: apiUser.batch || '',
          gradYear: apiUser.grad_year || apiUser.batch_year || apiUser.gradYear || '',
          phoneVerified: apiUser.is_phone_verified || apiUser.phoneVerified || false,
          emailVerified: apiUser.is_email_verified || apiUser.emailVerified || true,
          designation: apiUser.designation || '',
        };
        setUser(activeUser);
        setCurrentUser(activeUser);
        localStorage.setItem('go_token', token);
        if (keepMeSignedIn) {
          localStorage.setItem('go_user', JSON.stringify(activeUser));
        } else {
          sessionStorage.setItem('go_user', JSON.stringify(activeUser));
        }
        await fetchGlobalData(activeUser);
        return true;
      }
    } catch (err) {
      console.warn('Backend API endpoint unreachable. Falling back to Demo Mode login.');
    }

    const foundUser = users.find(u => u.email.toLowerCase() === email.toLowerCase() && u.role === role);
    if (foundUser || password === 'password123') {
      const activeUser: User = foundUser || {
        id: `usr_${role}_${Date.now()}`,
        name: role === 'student' ? 'Aarav Pediredla' : role === 'faculty' ? 'Dr. Rajeshwari K.' : role === 'hod' ? 'Dr. Murali Krishna S.' : 'Srikanth T.',
        email,
        role,
        department: role !== 'admin' ? 'Computer Science & Engineering' : undefined,
        regNo: role === 'student' ? 'AP21110010245' : undefined,
        designation: role === 'faculty' ? 'Associate Professor' : role === 'hod' ? 'Head of Department' : undefined,
        avatar: undefined,
        phone: '+91 98765 43210',
        program: role === 'student' ? 'Bachelor of Technology (B.Tech)' : undefined,
        gradYear: role === 'student' ? '2026' : undefined,
        phoneVerified: false,
        emailVerified: true
      };
      setUser(activeUser);
      setCurrentUser(activeUser);
      if (keepMeSignedIn) {
        localStorage.setItem('go_user', JSON.stringify(activeUser));
      } else {
        sessionStorage.setItem('go_user', JSON.stringify(activeUser));
      }
      return true;
    }
    return false;
  };

  const logout = () => {
    setUser(null);
    setCurrentUser(null);
    setAchievements([]);
    localStorage.removeItem('go_token');
    localStorage.removeItem('go_user');
    sessionStorage.removeItem('go_user');
  };

  const updateUserProfile = async (updates: Partial<User>) => {
    if (!user) return;
    // Optimistic local update immediately
    const updatedUser = { ...user, ...updates };
    setUser(updatedUser);
    setCurrentUser(updatedUser);
    if (localStorage.getItem('go_user')) {
      localStorage.setItem('go_user', JSON.stringify(updatedUser));
    } else {
      sessionStorage.setItem('go_user', JSON.stringify(updatedUser));
    }

    try {
      await api.patch('/profile/me', {
        name: updates.name,
        phone: updates.phone,
        program: updates.program,
        batch: updates.batch,
        gradYear: updates.gradYear,
        designation: updates.designation,
        regNo: updates.regNo,
      });
      // Refresh from server to confirm persistence
      const freshRes = await api.get('/profile/me');
      if (freshRes.data.success && freshRes.data.user) {
        const freshUser = freshRes.data.user;
        const avatarUrl = freshUser.avatar
          ? (freshUser.avatar.startsWith('/') ? `http://localhost:5000${freshUser.avatar}` : freshUser.avatar)
          : updatedUser.avatar;
        const syncedUser: User = {
          ...updatedUser,
          name: freshUser.name || updatedUser.name,
          phone: freshUser.phone || updatedUser.phone,
          program: freshUser.program || updatedUser.program,
          batch: freshUser.batch || updatedUser.batch,
          gradYear: freshUser.gradYear || updatedUser.gradYear,
          designation: freshUser.designation || updatedUser.designation,
          regNo: freshUser.regNo || updatedUser.regNo,
          department: freshUser.departmentName || freshUser.department || updatedUser.department,
          avatar: avatarUrl || updatedUser.avatar,
        };
        setUser(syncedUser);
        setCurrentUser(syncedUser);
        if (localStorage.getItem('go_user')) {
          localStorage.setItem('go_user', JSON.stringify(syncedUser));
        } else {
          sessionStorage.setItem('go_user', JSON.stringify(syncedUser));
        }
      }
    } catch (err) {
      console.warn('Could not persist profile update to API. Operating locally.');
    }
  };

  const uploadAvatar = async (file: File): Promise<string | null> => {
    if (!user) return null;
    const formData = new FormData();
    formData.append('avatar', file);

    try {
      const res = await api.post('/profile/me/avatar', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (res.data.success && res.data.avatarUrl) {
        const avatarUrl = res.data.avatarUrl.startsWith('/') ? `http://localhost:5000${res.data.avatarUrl}` : res.data.avatarUrl;
        const updatedUser = { ...user, avatar: avatarUrl };
        setUser(updatedUser);
        if (localStorage.getItem('go_user')) {
          localStorage.setItem('go_user', JSON.stringify(updatedUser));
        } else {
          sessionStorage.setItem('go_user', JSON.stringify(updatedUser));
        }
        return avatarUrl;
      }
    } catch (err) {
      console.warn('Error uploading avatar to API. Operating locally.');
    }
    return null;
  };

  const deleteAvatar = async (): Promise<boolean> => {
    if (!user) return false;
    try {
      await api.delete('/profile/me/avatar');
    } catch (err) {
      console.warn('Error deleting avatar from API.');
    }
    const updatedUser = { ...user, avatar: '' };
    setUser(updatedUser);
    if (localStorage.getItem('go_user')) {
      localStorage.setItem('go_user', JSON.stringify(updatedUser));
    } else {
      sessionStorage.setItem('go_user', JSON.stringify(updatedUser));
    }
    return true;
  };

  const changePassword = async (_current: string, _newPass: string) => true;
  const triggerPasswordRecovery = async (_email: string) => true;
  const verifyEmailCode = async (_code: string) => { if (user) setUser({ ...user, emailVerified: true }); return true; };
  const verifyPhoneOTP = async (_otp: string) => { if (user) setUser({ ...user, phoneVerified: true }); return true; };

  const addAchievement = async (achievementData: any) => {
    if (!user) return;
    const formData = new FormData();

    // Append the file
    if (achievementData.file) formData.append('file', achievementData.file);

    // Core fields
    formData.append('category', achievementData.category);
    formData.append('title', achievementData.title);
    formData.append('issuer', achievementData.issuer);
    formData.append('date', achievementData.date);
    formData.append('goMapping', JSON.stringify(achievementData.goMapping || []));

    // Category-specific fields — map from the frontend 'details' object to backend named fields
    const d = achievementData.details || {};
    const cat = achievementData.category;
    if (cat === 'certification') {
      formData.append('certificationName', achievementData.title);
      formData.append('credentialId', d['Credential ID'] || '');
      formData.append('expiryDate', d['Expiry Date'] || '');
    } else if (cat === 'placement') {
      formData.append('companyName', achievementData.issuer);
      formData.append('packageLpa', d['Package (LPA)'] || '0');
      formData.append('role', d['Designation'] || 'Software Engineer');
      formData.append('offerLetterDate', achievementData.date);
    } else if (cat === 'internship') {
      formData.append('companyName', achievementData.issuer);
      formData.append('durationMonths', d['Duration'] || '1');
      formData.append('stipend', d['Stipend'] || '0');
    } else if (cat === 'publication') {
      formData.append('journalName', d['Journal/Conference'] || achievementData.issuer);
      formData.append('doi', d['DOI'] || '');
      formData.append('authorList', d['Authors'] || user.name);
      formData.append('publicationDate', achievementData.date);
    } else if (cat === 'higher_studies') {
      formData.append('universityName', d['University'] || achievementData.issuer);
      formData.append('degreeProgram', d['Program Admitted'] || achievementData.title);
      formData.append('admissionLetterDate', achievementData.date);
    }

    try {
      await api.post('/achievements', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
      await refreshAchievements();
      return;
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Submission failed. Please check all fields and try again.';
      throw new Error(msg);
    }
  };

  const verifyAchievement = async (id: string, action: 'verified' | 'rejected', comments?: string) => {
    try {
      await api.patch(`/achievements/${id}/verify`, {
        action: action === 'verified' ? 'Approved' : 'Rejected',
        remarks: comments || '',
      });
      await refreshAchievements();
      return;
    } catch (err) {
      console.warn('API error verifying achievement. Applying locally for demo.');
    }
    setAchievements(prev => prev.map(ach =>
      ach.id === id ? { ...ach, status: action, verificationDate: new Date().toISOString().split('T')[0], verifiedBy: user?.name || 'Reviewer', comments: comments || '' } : ach
    ));
  };

  const markNotificationAsRead = async (id: string) => { setNotifications(prev => prev.map(n => n.id === id ? { ...n, isRead: true } : n)); };
  const clearNotifications = async () => { setNotifications(prev => prev.map(n => ({ ...n, isRead: true }))); };
  const addUser = async (userData: Omit<User, 'id'>) => {
    try {
      const deptCodeMap: Record<string, string> = {
        'Computer Science & Engineering': 'CSE',
        'Electronics & Communication Engineering': 'ECE',
        'Mechanical Engineering': 'ME',
      };
      const deptCode = deptCodeMap[userData.department || ''] || 'CSE';
      await api.post('/admin/users', {
        fullName: userData.name,
        email: userData.email,
        role: userData.role.charAt(0).toUpperCase() + userData.role.slice(1),
        departmentCode: deptCode,
        registrationNo: userData.regNo,
        designation: userData.designation,
        phone: userData.phone,
        program: userData.program,
        batch: userData.batch,
        gradYear: userData.gradYear,
      });
    } catch (err) {
      console.warn('Could not create user via API. Adding locally.');
    }
    setUsers(prev => [...prev, { id: `usr_${userData.role}_${Date.now()}`, ...userData }]);
  };
  const updateUser = async (id: string, updates: Partial<User>) => {
    try {
      await api.patch(`/admin/users/${id}`, {
        fullName: updates.name,
        phone: updates.phone,
        designation: updates.designation,
        registrationNo: updates.regNo,
        program: updates.program,
        batch: updates.batch,
      });
    } catch (err) {
      console.warn('Could not update user via API. Updating locally.');
    }
    setUsers(prev => prev.map(u => u.id === id ? { ...u, ...updates } : u));
    if (user?.id === id) setUser(prev => prev ? { ...prev, ...updates } : null);
  };
  const deleteUser = async (id: string) => {
    try {
      await api.delete(`/admin/users/${id}`);
    } catch (err) {
      console.warn('Could not delete user via API. Removing locally.');
    }
    setUsers(prev => prev.filter(u => u.id !== id));
  };
  const updateOutcomeThreshold = async (code: string, threshold: number) => { setOutcomes(prev => prev.map(o => o.code === code ? { ...o, threshold } : o)); };
  const updateDepartment = async (id: string, updates: Partial<Department>) => { setDepartments(prev => prev.map(d => d.id === id ? { ...d, ...updates } : d)); };
  const registerUser = async (data: any): Promise<{ success: boolean; message: string }> => {
    try {
      const res = await api.post('/auth/register', data);
      if (res.data.success) {
        return { success: true, message: res.data.message || 'Registration successful! You can now log in.' };
      }
      return { success: false, message: res.data.message || 'Registration failed.' };
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Registration failed. Please check your details.';
      return { success: false, message: msg };
    }
  };

  const addAuditLog = async (action: string) => {
    setAuditLogs(prev => [{ id: `log_${Date.now()}`, timestamp: new Date().toISOString(), userId: user?.id || 'public', userName: user?.name || 'Public Visitor', role: user?.role || 'public', action, ipAddress: '172.16.42.1' }, ...prev]);
  };

  return (
    <AuthContext.Provider value={{
      user, isAuthenticated: !!user, login, logout,
      updateUserProfile, uploadAvatar, deleteAvatar, changePassword, triggerPasswordRecovery, verifyEmailCode, verifyPhoneOTP,
      achievements, addAchievement, verifyAchievement, refreshAchievements,
      notifications, markNotificationAsRead, clearNotifications,
      users, addUser, updateUser, deleteUser,
      outcomes, updateOutcomeThreshold,
      departments, updateDepartment,
      registerUser,
      auditLogs, addAuditLog
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
