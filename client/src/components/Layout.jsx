import PropTypes from 'prop-types';
import { Link, NavLink, Outlet } from 'react-router-dom';

const navigation = [
  ['Events', '/events'],
  ['My bookings', '/bookings'],
  ['Admin', '/admin'],
];

export function Layout({ children }) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <Link className="text-lg font-bold tracking-tight" to="/">
            Event Ticket
          </Link>
          <nav aria-label="Main navigation" className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {navigation.map(([label, to]) => (
              <NavLink className="hover:text-blue-700" key={to} to={to}>
                {label}
              </NavLink>
            ))}
            <NavLink className="hover:text-blue-700" to="/login">
              Log in
            </NavLink>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:py-12">
        {children || <Outlet />}
      </main>
    </div>
  );
}

Layout.propTypes = {
  children: PropTypes.node,
};
