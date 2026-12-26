import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  BarChart3,
  CalendarCheck,
  Clock3,
  CreditCard,
  FileHeart,
  HeartPulse,
  LayoutDashboard,
  ListPlus,
  LogOut,
  Menu,
  MessageCircle,
  Store,
  UserRound,
  UsersRound,
  X,
} from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { ThemeToggle } from './ui.jsx';
import { classNames, initials } from '../lib/format.js';
import { useTheme } from '../lib/theme.js';

const PAGE_META = {
  '/': { title: 'Overview', subtitle: 'Live snapshot of bookings, partners and revenue' },
  '/bookings': { title: 'Bookings & Allocation', subtitle: 'Allocate vendors and staff, update status and ETA' },
  '/services': { title: 'Services & Voice', subtitle: 'Manage the MedAlpha, Clean Care and Physio Care catalogue' },
  '/vendors': { title: 'Vendors', subtitle: 'Approve partners, manage subscriptions and access' },
  '/staff': { title: 'Staff', subtitle: 'Field staff, skills, availability and login access' },
  '/staff-activity': { title: 'Partner Work', subtitle: 'Staff app work history, reports and extra-hour requests' },
  '/customers': { title: 'Customers', subtitle: 'Everyone who books through the Trunestt app' },
  '/subscriptions': { title: 'Subscriptions & Plans', subtitle: 'Vendor plans, active subscriptions and payment history' },
  '/extra-hours': { title: 'Extra Hours', subtitle: 'Approve or reject staff requests for additional hours' },
  '/patient-reports': { title: 'Patient Reports', subtitle: 'Health updates submitted by staff after visits' },
  '/reports': { title: 'Reports & Analytics', subtitle: 'Revenue trend, category mix and booking status' },
  '/whatsapp': { title: 'WhatsApp Templates', subtitle: 'Messages sent for bookings, assignments, reminders and payments' },
};

const NAV = [
  {
    label: 'Main',
    items: [
      { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
      { to: '/bookings', label: 'Bookings & Allocation', icon: CalendarCheck },
    ],
  },
  {
    label: 'Catalogue & Partners',
    items: [
      { to: '/services', label: 'Services & Voice', icon: ListPlus },
      { to: '/vendors', label: 'Vendors', icon: Store, badge: 'vendors' },
      { to: '/staff', label: 'Staff', icon: UsersRound },
      { to: '/staff-activity', label: 'Partner Work', icon: FileHeart },
      { to: '/customers', label: 'Customers', icon: UserRound },
    ],
  },
  {
    label: 'Operations',
    items: [
      { to: '/subscriptions', label: 'Subscriptions', icon: CreditCard },
      { to: '/extra-hours', label: 'Extra Hours', icon: Clock3, badge: 'extra' },
      { to: '/patient-reports', label: 'Patient Reports', icon: FileHeart },
      { to: '/reports', label: 'Reports', icon: BarChart3 },
      { to: '/whatsapp', label: 'WhatsApp', icon: MessageCircle },
    ],
  },
];

export default function Layout() {
  const { profile, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [counts, setCounts] = useState({ vendors: 0, extra: 0 });

  const meta = PAGE_META[location.pathname] || PAGE_META['/'];
  const user = profile?.user;

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    let alive = true;
    api('/admin/stats')
      .then((data) => {
        if (!alive) return;
        setCounts({
          vendors: data?.totals?.pendingVendors || 0,
          extra: data?.totals?.pendingExtraRequests || 0,
        });
      })
      .catch(() => {
        /* badge counts are optional */
      });
    return () => {
      alive = false;
    };
  }, [location.pathname]);

  return (
    <div className="app-shell">
      <aside className={classNames('sidebar', menuOpen && 'open')} aria-label="Admin navigation">
        <div className="row between">
          <div className="brand">
            <span className="brand-logo">
              <HeartPulse size={20} />
            </span>
            <span>
              Trunestt
              <small>Admin Console</small>
            </span>
          </div>
          <button type="button" className="icon-btn sm" style={{ display: menuOpen ? 'inline-grid' : 'none' }} onClick={() => setMenuOpen(false)} aria-label="Close menu">
            <X size={16} />
          </button>
        </div>

        <nav>
          {NAV.map((section) => (
            <div className="nav-section" key={section.label}>
              <div className="nav-section-label">{section.label}</div>
              {section.items.map((item) => {
                const Icon = item.icon;
                const badge = item.badge === 'vendors' ? counts.vendors : item.badge === 'extra' ? counts.extra : 0;
                return (
                  <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => classNames('nav-link', isActive && 'active')}>
                    <Icon size={17} />
                    <span>{item.label}</span>
                    {badge > 0 && <span className="nav-count">{badge}</span>}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-foot">
          <div className="side-user">
            <span className="avatar">{initials(user?.name || 'Admin')}</span>
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="side-user-name">{user?.name || 'Admin'}</div>
              <div className="side-user-role">{user?.email || 'admin'}</div>
            </div>
          </div>
          <button type="button" className="btn btn-ghost" onClick={logout}>
            <LogOut size={16} /> Sign out
          </button>
        </div>
      </aside>

      <div className={classNames('sidebar-scrim', menuOpen && 'show')} onClick={() => setMenuOpen(false)} />

      <div className="main">
        <header className="topbar">
          <button type="button" className="icon-btn menu-btn" onClick={() => setMenuOpen(true)} aria-label="Open menu">
            <Menu size={18} />
          </button>
          <div className="topbar-title grow">
            <h1>{meta.title}</h1>
            <p>{meta.subtitle}</p>
          </div>
          <div className="topbar-actions">
            <ThemeToggle theme={theme} toggle={toggle} />
            <span className="badge green lg" style={{ paddingLeft: 10 }}>
              <span className="avatar sm" style={{ width: 24, height: 24, fontSize: 10 }}>
                {initials(user?.name || 'Admin')}
              </span>
              Admin
            </span>
          </div>
        </header>
        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
