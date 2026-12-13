import PropTypes from 'prop-types';
import { Link, useLocation } from 'react-router-dom';

const discoverLinks = [
  { label: 'All events', to: '/events' },
  { label: 'Concerts & gigs', to: '/events?category=Music' },
  { label: 'Stand-up & comedy', to: '/events?category=Comedy' },
  { label: 'Cinema & screenings', to: '/events?category=Cinema' },
  { label: 'Theatre & arts', to: '/events?category=Theatre' },
];

export function SiteFooter({ cities, currentCity, isAuthenticated, user }) {
  const location = useLocation();
  const currentParams = new URLSearchParams(location.pathname === '/events' ? location.search : '');
  const currentCategory = currentParams.get('category') || '';

  function cityHref(name) {
    const next = new URLSearchParams();
    if (currentCategory) next.set('category', currentCategory);
    if (name) next.set('venue', name);
    const search = next.toString();
    return search ? `/events?${search}` : '/events';
  }

  function scrollToTop() {
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  }

  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <div className="footer-grid">
          <div className="footer-brand">
            <Link className="brand-lockup" to="/">
              <span aria-hidden="true" className="brand-mark">
                w.
              </span>
              <span>
                weekend<span className="brand-dot">.</span>
              </span>
            </Link>
            <p className="footer-tagline">
              Discover live music, stand-up, theatre and screenings across India with instant seat
              reservations.
            </p>
            <Link className="footer-status-pill" to={cityHref(currentCity || '')}>
              <span aria-hidden="true" className="count-dot" />
              {currentCity ? `Exploring ${currentCity}` : 'Exploring all cities'}
            </Link>
          </div>

          <div className="footer-column">
            <h2>Discover</h2>
            <ul>
              {discoverLinks.map((item) => (
                <li key={item.label}>
                  <Link className="footer-link" to={item.to}>
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="footer-column">
            <h2>Cities</h2>
            <div className="footer-city-pills">
              <Link
                aria-current={location.pathname === '/events' && !currentCity ? 'page' : undefined}
                className={`footer-city-pill ${location.pathname === '/events' && !currentCity ? 'is-active' : ''}`}
                to={cityHref('')}
              >
                All India
              </Link>
              {cities.map((name) => {
                const isActive = currentCity === name;
                return (
                  <Link
                    aria-current={isActive ? 'page' : undefined}
                    className={`footer-city-pill ${isActive ? 'is-active' : ''}`}
                    key={name}
                    to={cityHref(name)}
                  >
                    {name}
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="footer-column">
            <h2>Account</h2>
            <ul>
              {isAuthenticated ? (
                <>
                  <li>
                    <Link className="footer-link" to="/bookings">
                      Booking history
                    </Link>
                  </li>
                  <li>
                    <Link className="footer-link" to="/change-password">
                      Change password
                    </Link>
                  </li>
                  {user?.role === 'admin' && (
                    <li>
                      <Link className="footer-link" to="/admin">
                        Event management
                      </Link>
                    </li>
                  )}
                </>
              ) : (
                <>
                  <li>
                    <Link className="footer-link" to="/login">
                      Sign in
                    </Link>
                  </li>
                  <li>
                    <Link className="footer-link" to="/register">
                      Create an account
                    </Link>
                  </li>
                </>
              )}
            </ul>
          </div>
        </div>

        <div className="footer-bottom">
          <p>© {new Date().getFullYear()} weekend. Live events &amp; ticket bookings.</p>
          <button className="footer-top-button" onClick={scrollToTop} type="button">
            Back to top <span aria-hidden="true">↑</span>
          </button>
        </div>
      </div>
    </footer>
  );
}

SiteFooter.propTypes = {
  cities: PropTypes.arrayOf(PropTypes.string).isRequired,
  currentCity: PropTypes.string,
  isAuthenticated: PropTypes.bool.isRequired,
  user: PropTypes.shape({
    name: PropTypes.string,
    email: PropTypes.string,
    role: PropTypes.string,
  }),
};
