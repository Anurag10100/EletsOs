import { Link, NavLink, Outlet } from 'react-router-dom';
import { NotificationBell } from '../components/NotificationBell';
import { useAuth } from '../auth/AuthContext';
import { paths } from '../routes/paths';

/** Shared application chrome: header, primary navigation, and page outlet. */
export function AppLayout() {
  const { user, logout } = useAuth();

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header__brand">
          <Link to={paths.home} className="app-header__title">
            EletsOS
          </Link>
          <p className="app-header__tagline">The operating system for ecosystem businesses.</p>
        </div>
        <div className="app-header__actions">
          <nav className="app-nav" aria-label="Primary">
            <NavLink to={paths.home} className="app-nav__link">
              Home
            </NavLink>
            <NavLink to={paths.directory} className="app-nav__link">
              Directory
            </NavLink>
            <NavLink to={paths.library} className="app-nav__link">
              Library
            </NavLink>
            <NavLink to={paths.ask} className="app-nav__link">
              Ask
            </NavLink>
            <NavLink to={paths.opportunities} className="app-nav__link">
              Opportunities
            </NavLink>
            <NavLink to={paths.eventDrafts} className="app-nav__link">
              Events
            </NavLink>
            <NavLink to={paths.pipeline} className="app-nav__link">
              Pipeline
            </NavLink>
            <NavLink to={paths.forecast} className="app-nav__link">
              Forecast
            </NavLink>
            {user?.role === 'admin' || user?.role === 'manager' ? (
              <>
                <NavLink to={paths.portfolio} className="app-nav__link">
                  Portfolio
                </NavLink>
                <NavLink to={paths.briefings} className="app-nav__link">
                  Briefings
                </NavLink>
                <NavLink to={paths.duplicates} className="app-nav__link">
                  Duplicates
                </NavLink>
              </>
            ) : null}
            {user?.role === 'admin' ? (
              <>
                <NavLink to={paths.integrations} className="app-nav__link">
                  Integrations
                </NavLink>
                <NavLink to={paths.signalSources} className="app-nav__link">
                  Signals
                </NavLink>
              </>
            ) : null}
          </nav>
          {user ? <NotificationBell /> : null}
          {user ? (
            <div className="app-user">
              <span className="app-user__name">{user.displayName}</span>
              <button type="button" className="app-user__logout" onClick={() => void logout()}>
                Sign out
              </button>
            </div>
          ) : null}
        </div>
      </header>
      <main className="app-main">
        <Outlet />
      </main>
    </div>
  );
}
