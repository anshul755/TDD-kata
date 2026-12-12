import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';

export function Home() {
  return (
    <section className="overflow-hidden rounded-[2rem] bg-slate-950 px-6 py-12 text-white sm:px-12 sm:py-16">
      <p className="text-xs font-bold uppercase tracking-[.24em] text-fuchsia-300">Your city, switched on</p>
      <h1 className="mt-4 max-w-2xl text-4xl font-black tracking-tight sm:text-6xl">Make plans worth getting out for.</h1>
      <p className="mt-4 max-w-xl text-white/70">Live gigs, comedy, cinema and more. Find your next favourite night out.</p>
      <Link className="mt-7 inline-flex rounded-full bg-white px-6 py-3 font-bold text-slate-950 hover:bg-fuchsia-100" to="/events">Explore events</Link>
      <div aria-label="Event categories" className="mt-10 flex flex-wrap gap-2">
        {['Live music', 'Comedy', 'Cinema', 'Food & drink'].map((category) => <span className="rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm" key={category}>{category}</span>)}
      </div>
    </section>
  );
}

export function Events() {
  return <Page title="Upcoming events">Pick your next night out.</Page>;
}

export function MyBookings() {
  return <Page title="Your bookings">Your tickets and upcoming plans will appear here.</Page>;
}

export function Admin() {
  return <Page title="Admin">Manage events and inventory.</Page>;
}

export function NotFound() {
  return <Page title="Page not found">The page you requested does not exist.</Page>;
}

export function Forbidden() {
  return <Page title="Forbidden">You don’t have permission to view this page.</Page>;
}

function Page({ title, children }) {
  return (
    <section className="space-y-3 rounded-3xl border border-slate-200 bg-white p-7 shadow-sm sm:p-10">
      <h1 className="text-3xl font-black tracking-tight text-slate-950">{title}</h1>
      <p className="text-slate-600">{children}</p>
    </section>
  );
}

Page.propTypes = {
  title: PropTypes.string.isRequired,
  children: PropTypes.node,
};
