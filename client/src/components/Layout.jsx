import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../auth.jsx';

export function Logo() {
  return (
    <span className="logo">
      <svg width="28" height="28" viewBox="0 0 64 64" aria-hidden="true">
        <rect width="64" height="64" rx="16" fill="var(--accent)" />
        <path d="M22 38l20-12M22 26h6M36 38h6" stroke="#fff" strokeWidth="6" strokeLinecap="round" fill="none" />
      </svg>
      Linkly
    </span>
  );
}

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const isOverview = pathname === '/';
  const isLinkDetail = pathname.startsWith('/links/');
  const initials = user?.name
    ?.split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link to="/" className="sidebar-brand" aria-label="Linkly home"><Logo /></Link>
        <nav className="side-nav" aria-label="Main navigation">
          <Link to="/" className={`nav-item ${isOverview ? 'active' : ''}`} aria-current={isOverview ? 'page' : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13h6V4H4v9Zm0 7h6v-4H4v4Zm10 0h6v-9h-6v9Zm0-16v4h6V4h-6Z" /></svg>
            Overview
          </Link>
          <Link to="/" className={`nav-item ${isLinkDetail ? 'active' : ''}`} aria-current={isLinkDetail ? 'page' : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.59 13.41a2 2 0 0 0 2.82 0l3.18-3.18a4 4 0 0 0-5.66-5.66l-1.59 1.59M13.41 10.59a2 2 0 0 0-2.82 0l-3.18 3.18a4 4 0 0 0 5.66 5.66l1.59-1.59" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
            My links
          </Link>
        </nav>
        <div className="sidebar-account">
          <span className="avatar" aria-hidden="true">{initials || '?'}</span>
          <div className="account-copy">
            <strong>{user.name}</strong>
            <span>{user.email}</span>
          </div>
          <button className="icon-button" onClick={logout} aria-label="Sign out" title="Sign out">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 17l5-5-5-5M15 12H3M14 4h5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        </div>
      </aside>
      <div className="app-main">
        <header className="topbar">
          <Link to="/" className="mobile-brand" aria-label="Linkly home"><Logo /></Link>
          <nav className="topbar-context" aria-label="Breadcrumb">
            <Link to="/">Workspace</Link>
            <strong>{isLinkDetail ? 'Link details' : 'Personal'}</strong>
          </nav>
          <div className="topbar-actions">
            <span className="topbar-status"><span aria-hidden="true"></span> All systems ready</span>
            <button className="mobile-signout icon-button" onClick={logout} aria-label="Sign out">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 17l5-5-5-5M15 12H3M14 4h5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
          </div>
        </header>
        <main className="container">{children}</main>
        <footer className="app-footer">
          <span>© {new Date().getFullYear()} Linkly</span>
          <nav aria-label="Footer navigation">
            <Link to="/">Overview</Link>
            <Link to="/">My links</Link>
          </nav>
        </footer>
      </div>
    </div>
  );
}
