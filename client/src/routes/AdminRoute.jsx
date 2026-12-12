import PropTypes from 'prop-types';
import { ProtectedRoute } from './ProtectedRoute.jsx';

export function AdminRoute({ children }) {
  return <ProtectedRoute adminOnly>{children}</ProtectedRoute>;
}

AdminRoute.propTypes = { children: PropTypes.node.isRequired };
