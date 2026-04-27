import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { roleLabel, roleColor, canEdit } from '../../utils/helpers';
import {
  LayoutDashboard, FileText, Users, Upload, ClipboardEdit,
  ScrollText, LogOut, Fingerprint, ChevronRight, Moon, Sun, Shield
} from 'lucide-react';

export default function Layout() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const links = [
    { to: '/', icon: LayoutDashboard, label: 'Dashboard', show: true },
    { to: '/logs', icon: FileText, label: 'Raw Logs', show: true },
    { to: '/team', icon: Users, label: 'Team View', show: canEdit(user!.role) },
    { to: '/edit-requests', icon: ClipboardEdit, label: 'Edit Requests', show: true },
    { to: '/upload', icon: Upload, label: 'Upload Data', show: canEdit(user!.role) },
    { to: '/audit', icon: ScrollText, label: 'Audit Logs', show: canEdit(user!.role) },
    { to: '/admin', icon: Shield, label: 'Admin Panel', show: user!.role === 'DIRECTOR' },
  ].filter(l => l.show);

  return (
    <div className="min-h-screen flex bg-surface-50 dark:bg-[#0f1419]">
      {/* Sidebar */}
      <aside className="w-[272px] bg-surface-900 text-white flex flex-col fixed h-screen z-30 dark:bg-[#16202f] border-r border-surface-800/50 dark:border-[#2d3748]">
        {/* Logo */}
        <div className="px-6 py-6 border-b border-white/10 dark:border-[#2d3748]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-500 flex items-center justify-center">
              <Fingerprint className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="font-display font-bold text-lg tracking-tight text-white">AstraGlobal</h1>
              <p className="text-[11px] text-white/80 dark:text-[#8b95a5] tracking-wide uppercase">Attendance Management System By AstraGlobal</p>
            </div>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 group text-white ${isActive
                  ? 'bg-brand-600 shadow-lg shadow-brand-600/20 dark:bg-brand-600 dark:shadow-brand-600/20 [&_span]:!text-white dark:[&_span]:!text-white'
                  : 'hover:bg-white/5 dark:hover:bg-white/5 [&_span]:!text-white dark:[&_span]:!text-white'
                }`
              }
            >
              <link.icon className="w-[18px] h-[18px] shrink-0" />
              <span>{link.label}</span>
              <ChevronRight className="w-3.5 h-3.5 ml-auto opacity-0 group-hover:opacity-50 transition-opacity" />
            </NavLink>
          ))}
        </nav>

        {/* User card */}
        <div className="px-4 py-4 border-t border-white/10 dark:border-[#2d3748]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-brand-500/20 flex items-center justify-center text-brand-300 font-semibold text-sm">
              {user!.name.split(' ').map(n => n[0]).join('')}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate text-white">{user!.name}</p>
              <p className="flex items-center gap-1.5">
                <span className={`text-[10px] px-1.5 py-0.5 rounded-md font-medium ${roleColor(user!.role)}`}>
                  {roleLabel(user!.role)}
                </span>
                <span className="text-[11px] text-white/70 dark:text-[#6b7280] font-mono">{user!.employeeId}</span>
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={toggleTheme}
                className="p-2 rounded-lg hover:bg-white/10 dark:hover:bg-white/5 text-white/70 dark:text-[#8b95a5] hover:text-white dark:hover:text-[#a8b3c1] transition-all duration-200 hover:scale-110"
                title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
              >
                {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </button>
              <button
                onClick={handleLogout}
                className="p-2 rounded-lg hover:bg-white/10 dark:hover:bg-white/5 text-white/70 dark:text-[#8b95a5] hover:text-white dark:hover:text-[#a8b3c1] transition-all duration-200 hover:scale-110"
                title="Logout"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 ml-[272px] min-h-screen">
        <div className="p-8 max-w-[1400px] mx-auto">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
