import PropTypes from 'prop-types';
import { useRef, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext.jsx';
import { ThemeToggle } from './ThemeToggle.jsx';

const cities = ['Mumbai', 'Delhi', 'Bengaluru', 'Jaipur', 'Pune'];

const primaryNavigation = [
  { label: 'Home', to: '/', icon: '⌂' },
  { label: 'Explore', to: '/events', icon: '⌕' },
  { label: 'Bookings', to: '/bookings', icon: '▤', protected: true },
];

export function Layout({ children }) {
  const { isAuthenticated, user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const cityButton = useRef(null);
  const [cityOpen, setCityOpen] = useState(false);
  const filters = new URLSearchParams(location.pathname === '/events' ? location.search : '');
  const city = cities.find((name) => name === filters.get('venue'));

  function selectCity(name) {
    if (name) filters.set('venue', name);
    else filters.delete('venue');
    filters.delete('page');
    navigate({ pathname: '/events', search: filters.toString() });
    setCityOpen(false);
    cityButton.current?.focus();
  }
  const links = isAuthenticated
    ? [
        ['Explore', '/events'],
        ['My bookings', '/bookings'],
        ...(user?.role === 'admin' ? [['Admin', '/admin']] : []),
      ]
    : [
        ['Explore', '/events'],
        ['Comedy', '/events?category=Comedy'],
        ['Movies', '/events?category=Cinema'],
      ];

  if (isAuthenticated && user?.mustChangePassword && location.pathname !== '/change-password') {
    return <Navigate replace to="/change-password" />;
  }

  const mobileLinks = primaryNavigation.filter((item) => !item.protected || isAuthenticated);

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="header-main">
          <Link aria-label="Event Ticket home" className="brand-lockup" to="/">
            <span aria-hidden="true" className="brand-mark">
              w.
            </span>
            <span>
              weekend<span className="brand-dot">.</span>
            </span>
          </Link>
          <div
            className="location-wrap"
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setCityOpen(false);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && cityOpen) {
                setCityOpen(false);
                cityButton.current?.focus();
              }
            }}
          >
            <button
              aria-expanded={cityOpen}
              className="location-button"
              ref={cityButton}
              onClick={() => setCityOpen(!cityOpen)}
              type="button"
            >
              <span aria-hidden="true">⌖</span>
              {city || 'All cities'}
              <span aria-hidden="true" className="location-chevron">
                ⌄
              </span>
            </button>
            {cityOpen && (
              <div aria-label="Choose a city" className="city-menu" role="group">
                {['', ...cities].map((name) => (
                  <button
                    aria-pressed={name === (city || '')}
                    key={name}
                    onClick={() => selectCity(name)}
                    type="button"
                  >
                    {name || 'All cities'}
                  </button>
                ))}
              </div>
            )}
          </div>
          <nav aria-label="Main navigation" className="desktop-navigation">
            {links.map(([label, to]) => (
              <NavLink
                className={({ isActive }) => `desktop-nav-link ${isActive ? 'is-active' : ''}`}
                key={label}
                to={to}
              >
                {label}
              </NavLink>
            ))}
            {isAuthenticated ? (
              <button className="header-action" onClick={logout} type="button">
                Log out
              </button>
            ) : (
              <Link className="header-action" to="/login">
                Log in <span aria-hidden="true">↗</span>
              </Link>
            )}
          </nav>
          <ThemeToggle />
          <div className="mobile-account">
            <Link
              aria-label={isAuthenticated ? 'My account' : 'Log in'}
              className="account-icon"
              to={isAuthenticated ? '/bookings' : '/login'}
            >
              ◉
            </Link>
          </div>
        </div>
        <nav aria-label="Explore categories" className="header-categories">
          <Link to="/events">For you</Link>
          <Link to="/events?category=Music">Live</Link>
          <Link to="/events?category=Comedy">Comedy</Link>
          <Link to="/events?category=Cinema">Movies</Link>
          <Link to="/events?category=Theatre">Theatre</Link>
          <Link to="/events?category=Nightlife">Nightlife</Link>
          {user?.role === 'admin' && <Link to="/admin">Manage events</Link>}
        </nav>
      </header>
      <main className="app-main">{children || <Outlet />}</main>
      <nav aria-label="Mobile navigation" className="mobile-bottom-nav">
        {mobileLinks.map((item) => (
          <NavLink
            className={({ isActive }) => `mobile-nav-item ${isActive ? 'is-active' : ''}`}
            key={item.label}
            to={item.to}
          >
            <span aria-hidden="true">{item.icon}</span>
            <span>{item.label}</span>
          </NavLink>
        ))}
        {isAuthenticated ? (
          <button type="button" className="mobile-nav-item" onClick={logout}>
            <span aria-hidden="true">↪</span>
            <span>Sign out</span>
          </button>
        ) : (
          <NavLink
            className={({ isActive }) => `mobile-nav-item ${isActive ? 'is-active' : ''}`}
            to="/login"
          >
            <span aria-hidden="true">◉</span>
            <span>Account</span>
          </NavLink>
        )}
      </nav>
    </div>
  );
}

Layout.propTypes = {
  children: PropTypes.node,
};
