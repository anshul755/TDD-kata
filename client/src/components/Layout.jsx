import PropTypes from 'prop-types';
import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext.jsx';
import { DropdownCheck, DropdownChevron, useDropdownMenu } from './SelectMenu.jsx';
import { SiteFooter } from './SiteFooter.jsx';
import { ThemeToggle } from './ThemeToggle.jsx';

const cities = ['Mumbai', 'Delhi', 'Bengaluru', 'Jaipur', 'Pune'];
const cityOptions = ['', ...cities];

const headerCategories = [
  { label: 'For you', category: '' },
  { label: 'Live', category: 'Music' },
  { label: 'Comedy', category: 'Comedy' },
  { label: 'Movies', category: 'Cinema' },
  { label: 'Theatre', category: 'Theatre' },
  { label: 'Nightlife', category: 'Nightlife' },
];

function userInitials(user) {
  const source = (user?.name || user?.email || 'U').trim();
  const parts = source.split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

function MobileNavIcon({ kind }) {
  const paths = {
    home: 'M3 8.5L9 3.5l6 5V15a1 1 0 0 1-1 1h-3.5v-4.5h-3V16H4a1 1 0 0 1-1-1V8.5Z',
    explore: 'M8.2 14a5.8 5.8 0 1 0 0-11.6 5.8 5.8 0 0 0 0 11.6Zm7.3 1.5-3.1-3.1',
    bookings: 'M4 4.5h10a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1Zm0 3h11',
    account: 'M9 9.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm-5.5 6a5.5 5.5 0 0 1 11 0',
    signout: 'M11 5.5l3.5 3.5-3.5 3.5M14.5 9H7m2.5 5.5H4.5a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h5',
  };
  return (
    <svg aria-hidden="true" fill="none" height="18" viewBox="0 0 18 18" width="18">
      <path
        d={paths[kind]}
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.65"
      />
    </svg>
  );
}

MobileNavIcon.propTypes = {
  kind: PropTypes.oneOf(['home', 'explore', 'bookings', 'account', 'signout']).isRequired,
};

const primaryNavigation = [
  { label: 'Home', to: '/', icon: 'home' },
  { label: 'Explore', to: '/events', icon: 'explore' },
  { label: 'Bookings', to: '/bookings', icon: 'bookings', protected: true },
];

export function Layout({ children }) {
  const { isAuthenticated, user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const locationWrap = useRef(null);
  const cityButton = useRef(null);
  const cityOptionRefs = useRef([]);
  const [cityOpen, setCityOpen] = useState(false);

  const accountWrap = useRef(null);
  const accountButton = useRef(null);
  const accountItemRefs = useRef([]);
  const [accountOpen, setAccountOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const filters = new URLSearchParams(location.pathname === '/events' ? location.search : '');
  const city = cities.find((name) => name === filters.get('venue'));
  const activeCategory = filters.get('category') || '';
  const selectedCityIndex = cityOptions.indexOf(city || '');

  useEffect(() => {
    function onScroll() {
      setScrolled(window.scrollY > 8);
    }
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const { handleBlur: handleCityBlur, handleKeyDown: handleCityKeyDown } = useDropdownMenu({
    open: cityOpen,
    setOpen: setCityOpen,
    itemCount: cityOptions.length,
    selectedIndex: selectedCityIndex,
    wrapRef: locationWrap,
    triggerRef: cityButton,
    itemRefs: cityOptionRefs,
  });

  const { handleBlur: handleAccountBlur, handleKeyDown: handleAccountKeyDown } = useDropdownMenu({
    open: accountOpen,
    setOpen: setAccountOpen,
    itemCount: 2,
    selectedIndex: 0,
    wrapRef: accountWrap,
    triggerRef: accountButton,
    itemRefs: accountItemRefs,
  });

  function selectCity(name) {
    if (name) filters.set('venue', name);
    else filters.delete('venue');
    filters.delete('page');
    navigate({ pathname: '/events', search: filters.toString() });
    setCityOpen(false);
    cityButton.current?.focus();
  }

  function categoryHref(category) {
    const next = new URLSearchParams();
    if (city) next.set('venue', city);
    if (category) next.set('category', category);
    const search = next.toString();
    return search ? `/events?${search}` : '/events';
  }

  if (isAuthenticated && user?.mustChangePassword && location.pathname !== '/change-password') {
    return <Navigate replace to="/change-password" />;
  }

  const desktopLinks = isAuthenticated
    ? [
        { label: 'Explore', to: '/events', isActive: location.pathname === '/events' },
        { label: 'My bookings', to: '/bookings', isActive: location.pathname === '/bookings' },
        ...(user?.role === 'admin'
          ? [{ label: 'Admin', to: '/admin', isActive: location.pathname === '/admin' }]
          : []),
      ]
    : [
        {
          label: 'Explore',
          to: '/events',
          isActive: location.pathname === '/events' && !activeCategory,
        },
        {
          label: 'Comedy',
          to: '/events?category=Comedy',
          isActive: location.pathname === '/events' && activeCategory === 'Comedy',
        },
        {
          label: 'Movies',
          to: '/events?category=Cinema',
          isActive: location.pathname === '/events' && activeCategory === 'Cinema',
        },
      ];

  const mobileLinks = primaryNavigation.filter((item) => !item.protected || isAuthenticated);
  const displayName = user?.name || user?.email || 'Account';

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>
      <header className={`site-header ${scrolled ? 'is-scrolled' : ''}`}>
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
            onBlur={handleCityBlur}
            onKeyDown={handleCityKeyDown}
            ref={locationWrap}
          >
            <button
              aria-expanded={cityOpen}
              aria-haspopup="true"
              className={`location-button ${cityOpen ? 'is-open' : ''}`}
              ref={cityButton}
              onClick={() => setCityOpen((open) => !open)}
              type="button"
            >
              <span aria-hidden="true">⌖</span>
              <span>{city || 'All cities'}</span>
              <DropdownChevron open={cityOpen} />
            </button>
            <div
              aria-hidden={!cityOpen}
              aria-label="Choose a city"
              className={`city-menu dropdown-menu dropdown-align-left ${cityOpen ? 'is-open' : ''}`}
              inert={!cityOpen}
              role="group"
            >
              {cityOptions.map((name, index) => {
                const isSelected = name === (city || '');
                return (
                  <button
                    aria-pressed={isSelected}
                    className={`dropdown-option ${isSelected ? 'is-selected' : ''}`}
                    key={name}
                    onClick={() => selectCity(name)}
                    ref={(el) => {
                      cityOptionRefs.current[index] = el;
                    }}
                    tabIndex={-1}
                    type="button"
                  >
                    <span>{name || 'All cities'}</span>
                    {isSelected && <DropdownCheck />}
                  </button>
                );
              })}
            </div>
          </div>
          <nav aria-label="Main navigation" className="desktop-navigation">
            {desktopLinks.map((item) => (
              <Link
                aria-current={item.isActive ? 'page' : undefined}
                className={`desktop-nav-link ${item.isActive ? 'is-active' : ''}`}
                key={item.label}
                to={item.to}
              >
                {item.label}
              </Link>
            ))}
            {isAuthenticated ? (
              <>
                <div
                  className="account-wrap"
                  onBlur={handleAccountBlur}
                  onKeyDown={handleAccountKeyDown}
                  ref={accountWrap}
                >
                  <button
                    aria-expanded={accountOpen}
                    aria-haspopup="true"
                    aria-label={`Account menu for ${displayName}`}
                    className={`account-trigger ${accountOpen ? 'is-open' : ''}`}
                    onClick={() => setAccountOpen((open) => !open)}
                    ref={accountButton}
                    type="button"
                  >
                    <span aria-hidden="true" className="account-avatar">
                      {userInitials(user)}
                    </span>
                    <span className="account-name">{displayName}</span>
                    <DropdownChevron open={accountOpen} />
                  </button>
                  <div
                    aria-hidden={!accountOpen}
                    aria-label="Account menu"
                    className={`account-menu dropdown-menu dropdown-align-right ${accountOpen ? 'is-open' : ''}`}
                    inert={!accountOpen}
                    role="group"
                  >
                    <Link
                      className="dropdown-option"
                      onClick={() => setAccountOpen(false)}
                      ref={(el) => {
                        accountItemRefs.current[0] = el;
                      }}
                      tabIndex={-1}
                      to="/bookings"
                    >
                      <span>Booking history</span>
                    </Link>
                    <Link
                      className="dropdown-option"
                      onClick={() => setAccountOpen(false)}
                      ref={(el) => {
                        accountItemRefs.current[1] = el;
                      }}
                      tabIndex={-1}
                      to="/change-password"
                    >
                      <span>Change password</span>
                    </Link>
                  </div>
                </div>
                <button className="header-action" onClick={logout} type="button">
                  Log out
                </button>
              </>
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
              <MobileNavIcon kind="account" />
            </Link>
          </div>
        </div>
        <nav aria-label="Explore categories" className="header-categories">
          {headerCategories.map((item) => {
            const isActive = location.pathname === '/events' && activeCategory === item.category;
            return (
              <Link
                aria-current={isActive ? 'page' : undefined}
                className={isActive ? 'is-active' : undefined}
                key={item.label}
                to={categoryHref(item.category)}
              >
                {item.label}
              </Link>
            );
          })}
          {user?.role === 'admin' && (
            <Link
              aria-current={location.pathname === '/admin' ? 'page' : undefined}
              className={location.pathname === '/admin' ? 'is-active' : undefined}
              to="/admin"
            >
              Manage events
            </Link>
          )}
        </nav>
      </header>
      <main className="app-main" id="main-content" tabIndex={-1}>
        {children || <Outlet />}
      </main>
      <SiteFooter
        cities={cities}
        currentCity={city}
        isAuthenticated={isAuthenticated}
        user={user}
      />
      <nav aria-label="Mobile navigation" className="mobile-bottom-nav">
        {mobileLinks.map((item) => (
          <NavLink
            className={({ isActive }) => `mobile-nav-item ${isActive ? 'is-active' : ''}`}
            key={item.label}
            to={item.to}
          >
            <MobileNavIcon kind={item.icon} />
            <span>{item.label}</span>
          </NavLink>
        ))}
        {isAuthenticated ? (
          <button type="button" className="mobile-nav-item" onClick={logout}>
            <MobileNavIcon kind="signout" />
            <span>Sign out</span>
          </button>
        ) : (
          <NavLink
            className={({ isActive }) => `mobile-nav-item ${isActive ? 'is-active' : ''}`}
            to="/login"
          >
            <MobileNavIcon kind="account" />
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
