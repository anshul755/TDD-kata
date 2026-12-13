import PropTypes from 'prop-types';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext.jsx';
import { Forbidden } from '../pages/Pages.jsx';

export function ProtectedRoute({ children, adminOnly = false }) {
  const { isAuthenticated, user, recovery, recover } = useAuth();
  const location = useLocation();
  if (recovery === 'pending')
    return (
      <div className="session-loading" role="status">
        <span aria-hidden="true" className="loading-spinner" />
        <span>Checking your session…</span>
      </div>
    );
  if (recovery === 'failed')
    return (
      <div role="alert">
        <p>We couldn’t check your session.</p>
        <button type="button" className="primary-button" onClick={recover}>
          Retry
        </button>
      </div>
    );
  if (!isAuthenticated) return <Navigate replace state={{ from: location }} to="/login" />;
  if (user?.mustChangePassword && location.pathname !== '/change-password') {
    return <Navigate replace to="/change-password" />;
  }
  if (adminOnly && user?.role !== 'admin') return <Forbidden />;
  return children;
}

ProtectedRoute.propTypes = {
  children: PropTypes.node.isRequired,
  adminOnly: PropTypes.bool,
};
