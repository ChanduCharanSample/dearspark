import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  LayoutDashboard,
  PenLine,
  Inbox,
  User,
  Shield,
  Users,
  Mail,
  BarChart3,
  Flag,
  Settings,
  LogOut,
  Menu,
  X,
  Sparkles,
  Search,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useNotifications } from '../../context/NotificationsContext.jsx';
import { NotificationBell } from './NotificationBell.jsx';
import { Avatar } from '../ui/Avatar.jsx';
import { CursorGlow, ScrollProgress } from '../motion/Ambient.jsx';

/**
 * The signed-in shell: sidebar navigation + top bar + content outlet.
 * The sidebar collapses into a drawer below 960px.
 */
export function AppShell({ variant = 'app' }) {
  const { user, isAdmin, logout } = useAuth();
  const { unread } = useNotifications();
  const location = useLocation();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const isAdminShell = variant === 'admin';

  const appLinks = [
    { to: '/dashboard', icon: LayoutDashboard, label: 'Overview', end: true },
    { to: '/dashboard/sparks', icon: PenLine, label: 'My Sparks' },
    { to: '/dashboard/received', icon: Inbox, label: 'Received' },
    { to: '/profile', icon: User, label: 'Profile' },
  ];

  const adminLinks = [
    { to: '/admin', icon: LayoutDashboard, label: 'Dashboard', end: true },
    { to: '/admin/users', icon: Users, label: 'Users' },
    { to: '/admin/letters', icon: Mail, label: 'Sparks' },
    { to: '/admin/reports', icon: Flag, label: 'Reports' },
    { to: '/admin/analytics', icon: BarChart3, label: 'Analytics' },
    { to: '/admin/settings', icon: Settings, label: 'Settings' },
  ];

  const links = isAdminShell ? adminLinks : appLinks;

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <div className="shell">
      <ScrollProgress />
      <CursorGlow />
      <a className="skip-link" href="#shell-main">
        Skip to content
      </a>

      {drawerOpen ? <div className="sidebar-scrim" onClick={() => setDrawerOpen(false)} aria-hidden="true" /> : null}

      <aside className={`sidebar${drawerOpen ? ' is-open' : ''}`} aria-label="Application navigation">
        <NavLink to="/" className="brand" style={{ padding: '4px 10px 18px' }}>
          <span className="brand__mark" aria-hidden="true">
            <Sparkles size={17} />
          </span>
          <span className="brand__word">
            Dear<em>Spark</em>
          </span>
          {isAdminShell ? (
            <span
              style={{
                marginLeft: 6,
                fontSize: '0.62rem',
                letterSpacing: '0.14em',
                textTransform: 'uppercase',
                color: 'var(--gold)',
                border: '1px solid var(--line-strong)',
                padding: '2px 7px',
                borderRadius: 999,
              }}
            >
              Admin
            </span>
          ) : null}
        </NavLink>

        <nav style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) => `sidebar__link${isActive ? ' is-active' : ''}`}
            >
              <link.icon size={17} aria-hidden="true" />
              {link.label}
              {link.label === 'Received' && unread > 0 ? (
                <span className="sidebar__badge">{unread}</span>
              ) : null}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar__spacer" />

        <div className="sidebar__section">{isAdminShell ? 'Platform' : 'Write'}</div>

        <NavLink to="/write" className={({ isActive }) => `sidebar__link${isActive ? ' is-active' : ''}`}>
          <PenLine size={17} aria-hidden="true" />
          Write a Spark
        </NavLink>
        <NavLink to="/discover" className={({ isActive }) => `sidebar__link${isActive ? ' is-active' : ''}`}>
          <Search size={17} aria-hidden="true" />
          Discover
        </NavLink>

        {isAdminShell ? (
          <NavLink to="/dashboard" className="sidebar__link">
            <User size={17} aria-hidden="true" />
            My account
          </NavLink>
        ) : isAdmin ? (
          <NavLink to="/admin" className="sidebar__link">
            <Shield size={17} aria-hidden="true" />
            Control Centre
          </NavLink>
        ) : null}

        <button type="button" className="sidebar__link" onClick={handleLogout} style={{ width: '100%' }}>
          <LogOut size={17} aria-hidden="true" />
          Sign out
        </button>
      </aside>

      <div className="main">
        <header className="topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
            <button
              type="button"
              className="mobile-nav-toggle"
              onClick={() => setDrawerOpen((v) => !v)}
              aria-label="Toggle navigation"
            >
              {drawerOpen ? <X size={19} /> : <Menu size={19} />}
            </button>
            <div style={{ minWidth: 0 }}>
              <span className="topbar__subtitle" style={{ display: 'block', fontSize: '0.74rem', letterSpacing: '0.16em', textTransform: 'uppercase' }}>
                {isAdminShell ? 'Control Centre' : 'Your desk'}
              </span>
            </div>
          </div>

          <div className="topbar__actions">
            <NotificationBell />
            <NavLink to="/profile" aria-label="Your profile" style={{ display: 'flex' }}>
              <Avatar name={user?.name} palette={user?.avatarColor} src={user?.avatar} size={40} />
            </NavLink>
          </div>
        </header>

        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            id="shell-main"
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

export default AppShell;
