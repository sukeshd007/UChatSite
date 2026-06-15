// src/pages/AdminPage.jsx
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Shield, Users, FileText, Flag, BarChart3, Crown,
  CheckCircle, XCircle, Ban, UserCheck, Trash2, Search,
  AlertTriangle, RefreshCw, ChevronRight
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  getPlatformStats, getAllReports, resolveReport,
  banUser, unbanUser, verifyUser, unverifyUser,
  setUserRole, getUserByUid, searchUsers, deletePost
} from '../firebase/firestoreService';
import Avatar from '../components/common/Avatar';
import toast from 'react-hot-toast';

const TABS = [
  { key: 'dashboard', label: 'Dashboard', icon: BarChart3 },
  { key: 'reports', label: 'Reports', icon: Flag },
  { key: 'users', label: 'Users', icon: Users },
  { key: 'verification', label: 'Verification', icon: CheckCircle },
];

export default function AdminPage() {
  const { isOwner, isAdmin } = useAuth();
  const [tab, setTab] = useState('dashboard');
  const [stats, setStats] = useState(null);
  const [reports, setReports] = useState([]);
  const [users, setUsers] = useState([]);
  const [userSearch, setUserSearch] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => { loadDashboard(); }, []);

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const [s, r] = await Promise.all([getPlatformStats(), getAllReports('pending')]);
      setStats(s);
      // Enrich reports
      const enriched = await Promise.all(r.map(async rep => ({
        ...rep,
        reporter: await getUserByUid(rep.reporterUid).catch(() => null)
      })));
      setReports(enriched);
    } finally {
      setLoading(false);
    }
  };

  const handleSearchUsers = async () => {
    if (!userSearch.trim()) return;
    setLoading(true);
    try {
      const results = await searchUsers(userSearch.trim().toLowerCase(), 20);
      setUsers(results);
    } finally {
      setLoading(false);
    }
  };

  const handleBan = async (uid, isBanned) => {
    try {
      if (isBanned) { await unbanUser(uid); toast.success('User unbanned'); }
      else { await banUser(uid); toast.success('User banned'); }
      setUsers(us => us.map(u => u.id === uid ? { ...u, banned: !isBanned } : u));
    } catch { toast.error('Action failed'); }
  };

  const handleVerify = async (uid, isVerified) => {
    try {
      if (isVerified) { await unverifyUser(uid); toast.success('Verification removed'); }
      else { await verifyUser(uid); toast.success('User verified ✓'); }
      setUsers(us => us.map(u => u.id === uid ? { ...u, verified: !isVerified } : u));
    } catch { toast.error('Action failed'); }
  };

  const handleSetRole = async (uid, role) => {
    if (!isOwner) { toast.error('Only the owner can change roles'); return; }
    try {
      await setUserRole(uid, role);
      toast.success(`Role set to ${role}`);
      setUsers(us => us.map(u => u.id === uid ? { ...u, role } : u));
    } catch { toast.error('Action failed'); }
  };

  const handleResolveReport = async (reportId, resolution) => {
    try {
      await resolveReport(reportId, resolution);
      setReports(rs => rs.filter(r => r.id !== reportId));
      toast.success('Report resolved');
    } catch { toast.error('Action failed'); }
  };

  return (
    <div style={{ maxWidth: 960, margin: '0 auto', minHeight: '100%' }}>
      {/* Header */}
      <div style={{
        position: 'sticky', top: 0, zIndex: 10,
        padding: '14px 20px',
        background: 'var(--nav-bg)', backdropFilter: 'blur(20px)',
        borderBottom: '1px solid var(--border-subtle)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
          <div style={{ width: 32, height: 32, borderRadius: 8, background: isOwner ? 'linear-gradient(135deg, #f59e0b, #ef4444)' : 'var(--brand-gradient)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {isOwner ? <Crown size={18} color="white" /> : <Shield size={18} color="white" />}
          </div>
          <div>
            <h2 style={{ fontSize: 17, fontWeight: 800 }}>{isOwner ? 'Owner Panel' : 'Admin Panel'}</h2>
            <p style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>UChat Management Console</p>
          </div>
          <button onClick={loadDashboard} style={{ marginLeft: 'auto', color: 'var(--text-tertiary)', display: 'flex', alignItems: 'center' }}>
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: 4, overflowX: 'auto', scrollbarWidth: 'none' }}>
          {TABS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '7px 14px', borderRadius: 'var(--radius-full)',
                fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap',
                background: tab === key ? 'var(--brand-primary)' : 'var(--surface-2)',
                color: tab === key ? 'white' : 'var(--text-secondary)',
                transition: 'all 0.15s'
              }}
            >
              <Icon size={14} />
              {label}
              {key === 'reports' && reports.length > 0 && (
                <span style={{
                  minWidth: 18, height: 18, borderRadius: 9,
                  background: tab === key ? 'rgba(255,255,255,0.25)' : 'var(--error-color)',
                  color: 'white', fontSize: 10, fontWeight: 700,
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '0 5px'
                }}>
                  {reports.length}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      <div style={{ padding: '20px 20px 80px' }}>
        <AnimatePresence mode="wait">
          {/* Dashboard */}
          {tab === 'dashboard' && (
            <motion.div key="dashboard" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              {stats ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 16, marginBottom: 24 }}>
                  {[
                    { label: 'Total Users', value: stats.users, icon: Users, color: '#7C3AED' },
                    { label: 'Total Posts', value: stats.posts, icon: FileText, color: '#2563EB' },
                    { label: 'Total Reels', value: stats.reels, icon: FileText, color: '#059669' },
                    { label: 'Pending Reports', value: stats.pendingReports, icon: Flag, color: '#ef4444', alert: stats.pendingReports > 0 }
                  ].map(stat => (
                    <div key={stat.label} style={{
                      padding: 20, borderRadius: 'var(--radius-xl)',
                      background: 'var(--surface-1)', border: `1px solid ${stat.alert ? 'rgba(239,68,68,0.3)' : 'var(--border-subtle)'}`,
                      display: 'flex', flexDirection: 'column', gap: 10
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 500 }}>{stat.label}</span>
                        <div style={{ width: 32, height: 32, borderRadius: 8, background: `${stat.color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <stat.icon size={16} color={stat.color} />
                        </div>
                      </div>
                      <p style={{ fontSize: 28, fontWeight: 800, color: stat.alert ? '#ef4444' : 'var(--text-primary)' }}>
                        {stat.value?.toLocaleString()}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 16 }}>
                  {[1,2,3,4].map(i => <div key={i} style={{ height: 100, borderRadius: 'var(--radius-xl)', ...skeletonStyle }} />)}
                </div>
              )}

              {/* Quick actions */}
              <div style={{ background: 'var(--surface-1)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-xl)', overflow: 'hidden' }}>
                <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--border-subtle)' }}>
                  <h3 style={{ fontSize: 15, fontWeight: 700 }}>Quick Actions</h3>
                </div>
                {[
                  { label: 'Review pending reports', sub: `${reports.length} awaiting review`, onClick: () => setTab('reports'), icon: Flag, color: '#ef4444' },
                  { label: 'Manage users', sub: 'Search, ban, or verify accounts', onClick: () => setTab('users'), icon: Users, color: '#7C3AED' },
                  { label: 'Verification requests', sub: 'Grant or remove verification badges', onClick: () => setTab('verification'), icon: CheckCircle, color: '#2563EB' },
                ].map((action, i) => (
                  <button
                    key={i}
                    onClick={action.onClick}
                    style={{
                      width: '100%', display: 'flex', alignItems: 'center', gap: 12,
                      padding: '14px 16px',
                      borderBottom: i < 2 ? '1px solid var(--border-subtle)' : 'none',
                      textAlign: 'left', transition: 'background 0.15s'
                    }}
                    onMouseEnter={e => e.currentTarget.style.background = 'var(--surface-2)'}
                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                  >
                    <div style={{ width: 36, height: 36, borderRadius: 10, background: `${action.color}15`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <action.icon size={18} color={action.color} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <p style={{ fontSize: 14, fontWeight: 600 }}>{action.label}</p>
                      <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{action.sub}</p>
                    </div>
                    <ChevronRight size={16} style={{ color: 'var(--text-tertiary)' }} />
                  </button>
                ))}
              </div>
            </motion.div>
          )}

          {/* Reports */}
          {tab === 'reports' && (
            <motion.div key="reports" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 14 }}>
                Pending Reports ({reports.length})
              </h3>
              {reports.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '60px 24px', color: 'var(--text-secondary)' }}>
                  <div style={{ fontSize: 48, marginBottom: 12 }}>✅</div>
                  <p style={{ fontSize: 16, fontWeight: 600, color: 'var(--text-primary)' }}>No pending reports</p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {reports.map(report => (
                    <ReportCard
                      key={report.id}
                      report={report}
                      onResolve={handleResolveReport}
                    />
                  ))}
                </div>
              )}
            </motion.div>
          )}

          {/* Users */}
          {tab === 'users' && (
            <motion.div key="users" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <div style={{ display: 'flex', gap: 10, marginBottom: 20 }}>
                <div style={{ flex: 1, position: 'relative' }}>
                  <Search size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                  <input
                    value={userSearch}
                    onChange={e => setUserSearch(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && handleSearchUsers()}
                    placeholder="Search by username…"
                    style={{ width: '100%', padding: '10px 12px 10px 36px', background: 'var(--input-bg)', border: '1px solid var(--input-border)', borderRadius: 'var(--radius-md)', color: 'var(--text-primary)', fontSize: 14 }}
                  />
                </div>
                <button
                  onClick={handleSearchUsers}
                  style={{ padding: '10px 18px', background: 'var(--brand-gradient)', color: 'white', borderRadius: 'var(--radius-md)', fontWeight: 600, fontSize: 14 }}
                >
                  Search
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {users.map(user => (
                  <UserManageCard
                    key={user.id}
                    user={user}
                    isOwner={isOwner}
                    onBan={handleBan}
                    onVerify={handleVerify}
                    onSetRole={handleSetRole}
                  />
                ))}
              </div>
            </motion.div>
          )}

          {/* Verification */}
          {tab === 'verification' && (
            <motion.div key="verification" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <div style={{
                background: 'var(--surface-1)', border: '1px solid var(--border-default)',
                borderRadius: 'var(--radius-xl)', padding: 20, marginBottom: 20
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                  <AlertTriangle size={18} style={{ color: 'var(--warning-color)' }} />
                  <h3 style={{ fontSize: 15, fontWeight: 700 }}>Verification Policy</h3>
                </div>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  Only verified public figures, celebrities, and brands should receive the blue checkmark.
                  Users cannot self-verify. Use the Users tab to search for a user and toggle their verification status.
                </p>
              </div>
              <p style={{ fontSize: 14, color: 'var(--text-secondary)', textAlign: 'center', padding: '20px 0' }}>
                Use the <button onClick={() => setTab('users')} style={{ color: 'var(--brand-secondary)', fontWeight: 600 }}>Users tab</button> to search for and verify accounts.
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

const ReportCard = ({ report, onResolve }) => (
  <div style={{
    background: 'var(--surface-1)', border: '1px solid var(--border-default)',
    borderRadius: 'var(--radius-xl)', padding: 16
  }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
      <div>
        <span style={{ fontSize: 12, padding: '3px 10px', borderRadius: 'var(--radius-full)', background: 'rgba(239,68,68,0.12)', color: '#ef4444', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
          {report.contentType}
        </span>
        <p style={{ fontSize: 13, fontWeight: 600, marginTop: 8 }}>{report.reason}</p>
        {report.description && <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4, lineHeight: 1.5 }}>{report.description}</p>}
      </div>
    </div>

    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 14, fontSize: 12, color: 'var(--text-tertiary)' }}>
      {report.reporter && <><Avatar src={report.reporter.profilePhoto} name={report.reporter.displayName} size={18} /> Reported by @{report.reporter.username}</>}
    </div>

    <div style={{ display: 'flex', gap: 8 }}>
      <button
        onClick={() => onResolve(report.id, 'dismissed')}
        style={{ flex: 1, padding: '8px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-default)', fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)' }}
      >
        Dismiss
      </button>
      <button
        onClick={() => onResolve(report.id, 'actioned')}
        style={{ flex: 1, padding: '8px', borderRadius: 'var(--radius-md)', background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.3)', fontSize: 13, fontWeight: 600, color: '#ef4444' }}
      >
        Take Action
      </button>
    </div>
  </div>
);

const UserManageCard = ({ user, isOwner, onBan, onVerify, onSetRole }) => (
  <div style={{
    background: 'var(--surface-1)', border: '1px solid var(--border-subtle)',
    borderRadius: 'var(--radius-xl)', padding: 16
  }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
      <Avatar src={user.profilePhoto} name={user.displayName} size={44} verified={user.verified} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 15, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user.displayName}</span>
          {user.verified && <span style={{ fontSize: 12, color: 'var(--verified-color)' }}>✓</span>}
          {user.banned && <span style={{ fontSize: 10, padding: '1px 6px', borderRadius: 'var(--radius-full)', background: 'rgba(239,68,68,0.12)', color: '#ef4444', fontWeight: 600 }}>BANNED</span>}
        </div>
        <p style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>@{user.username} · {user.role || 'user'}</p>
        <p style={{ fontSize: 12, color: 'var(--text-tertiary)', marginTop: 2 }}>{user.email}</p>
      </div>
    </div>

    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      <ActionBtn
        onClick={() => onVerify(user.id, user.verified)}
        icon={<CheckCircle size={14} />}
        label={user.verified ? 'Remove verify' : 'Verify'}
        color={user.verified ? '#f59e0b' : '#22c55e'}
      />
      <ActionBtn
        onClick={() => onBan(user.id, user.banned)}
        icon={<Ban size={14} />}
        label={user.banned ? 'Unban' : 'Ban'}
        color={user.banned ? '#22c55e' : '#ef4444'}
      />
      {isOwner && user.role !== 'owner' && (
        <ActionBtn
          onClick={() => onSetRole(user.id, user.role === 'admin' ? 'user' : 'admin')}
          icon={<Shield size={14} />}
          label={user.role === 'admin' ? 'Demote' : 'Make Admin'}
          color='#7C3AED'
        />
      )}
    </div>
  </div>
);

const ActionBtn = ({ onClick, icon, label, color }) => (
  <button
    onClick={onClick}
    style={{
      display: 'flex', alignItems: 'center', gap: 5,
      padding: '6px 12px', borderRadius: 'var(--radius-full)',
      background: `${color}15`, border: `1px solid ${color}30`,
      color, fontSize: 12, fontWeight: 600, transition: 'all 0.15s'
    }}
    onMouseEnter={e => { e.currentTarget.style.background = `${color}25`; }}
    onMouseLeave={e => { e.currentTarget.style.background = `${color}15`; }}
  >
    {icon}
    {label}
  </button>
);

const skeletonStyle = {
  background: 'linear-gradient(90deg, var(--surface-2) 25%, var(--surface-3) 50%, var(--surface-2) 75%)',
  backgroundSize: '200% 100%',
  animation: 'shimmer 1.5s infinite'
};
