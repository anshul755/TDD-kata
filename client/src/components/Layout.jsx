import { useState } from 'react';
import PropTypes from 'prop-types';
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext.jsx';

export function Layout({ children }) {
  const { isAuthenticated, user, logout } = useAuth();
  const location = useLocation();
  const [cityOpen, setCityOpen] = useState(false);
  const [city, setCity] = useState('Mumbai');
  const links = isAuthenticated
    ? [['Explore', '/events'], ['My bookings', '/bookings'], ...(user?.role === 'admin' ? [['Admin', '/admin']] : [])]
    : [['Explore', '/'], ['Live', '/#live'], ['Comedy', '/#comedy']];

  if (isAuthenticated && user?.mustChangePassword && location.pathname !== '/change-password') {
    return <Navigate replace to="/change-password" />;
  }

  return (
    <div className="min-h-screen bg-[#f7f7f9] text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link aria-label="Event Ticket home" className="flex shrink-0 items-center gap-2 text-lg font-black tracking-tight" to="/">
            <span aria-hidden="true" className="grid size-9 place-items-center rounded-xl bg-fuchsia-700 text-sm text-white">ET</span>
            <span>event<span className="text-fuchsia-700">ticket</span></span>
          </Link>
          <div className="relative hidden sm:block">
            <button aria-expanded={cityOpen} className="rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold hover:border-slate-400" onClick={() => setCityOpen(!cityOpen)} type="button">⌖ {city} <span aria-hidden="true">⌄</span></button>
            {cityOpen && <div className="absolute right-0 top-12 z-30 w-44 rounded-xl border border-slate-200 bg-white p-2 shadow-xl" role="group" aria-label="Choose a city">
              {['Mumbai', 'Delhi', 'Bengaluru', 'Pune'].map((name) => <button className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-fuchsia-50" key={name} onClick={() => { setCity(name); setCityOpen(false); }} type="button">{name}</button>)}
            </div>}
          </div>
          <nav aria-label="Main navigation" className="flex items-center gap-1 text-sm sm:gap-2">
            {links.map(([label, to]) => <NavLink className={({ isActive }) => `rounded-full px-3 py-2 font-semibold transition hover:bg-slate-100 ${isActive ? 'text-fuchsia-800' : 'text-slate-600'}`} key={label} to={to}>{label}</NavLink>)}
            {isAuthenticated ? (
              <button className="ml-1 rounded-full bg-slate-950 px-4 py-2 font-bold text-white hover:bg-fuchsia-800" onClick={logout} type="button">Log out</button>
            ) : <Link className="ml-1 rounded-full bg-slate-950 px-4 py-2 font-bold text-white hover:bg-fuchsia-800" to="/login">Log in</Link>}
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-8">
        {children || <Outlet />}
      </main>
    </div>
  );
}

Layout.propTypes = {
  children: PropTypes.node,
};
