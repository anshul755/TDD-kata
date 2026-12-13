import PropTypes from 'prop-types';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { EventArtwork } from '../components/EventArtwork.jsx';

const categories = [
  { label: 'Live music', caption: 'Concerts & gigs', icon: '♫', value: 'Music', tone: 'music' },
  { label: 'Comedy', caption: 'Stand-up & improv', icon: '☺', value: 'Comedy', tone: 'comedy' },
  { label: 'Movies', caption: 'Big screen nights', icon: '▣', value: 'Cinema', tone: 'cinema' },
  { label: 'Theatre', caption: 'Stories, live', icon: '✺', value: 'Theatre', tone: 'theatre' },
  { label: 'Nightlife', caption: 'Late plans', icon: '✧', value: 'Nightlife', tone: 'nightlife' },
];

export function Home() {
  const [name, setName] = useState('');
  const navigate = useNavigate();

  function searchEvents(event) {
    event.preventDefault();
    const search = name.trim() ? new URLSearchParams({ name: name.trim() }).toString() : '';
    navigate({ pathname: '/events', search });
  }

  return (
    <div className="home-page">
      <section aria-labelledby="home-heading" className="home-hero">
        <div className="home-hero-copy">
          <h1 id="home-heading">
            Find your next <em>night out.</em>
          </h1>
          <p className="home-intro">
            Explore live music, stand-up, theatre and more. Find an event and book your tickets.
          </p>
          <form className="home-search" onSubmit={searchEvents} role="search">
            <label className="sr-only" htmlFor="home-event-name">
              Event name
            </label>
            <input
              id="home-event-name"
              type="search"
              placeholder="Search by event name"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <button type="submit">Search</button>
          </form>
          <Link className="home-browse" to="/events">
            Browse all events <span aria-hidden="true">↗</span>
          </Link>
        </div>
        <img className="home-concert-photo" src="/concert-night.jpg" alt="" fetchPriority="high" />
      </section>

      <section aria-labelledby="category-heading" className="home-category-section">
        <div className="home-section-heading">
          <div>
            <h2 id="category-heading">Browse by category</h2>
          </div>
          <Link className="subtle-link" to="/events">
            See everything <span aria-hidden="true">→</span>
          </Link>
        </div>
        <div className="home-category-grid">
          {categories.map((category) => (
            <Link
              className={`home-category-card tone-${category.tone}`}
              key={category.value}
              to={`/events?category=${encodeURIComponent(category.value)}`}
            >
              <EventArtwork event={{ category: category.value }} />
              <span aria-hidden="true" className="home-category-icon">
                {category.icon}
              </span>
              <span className="home-category-title">{category.label}</span>
              <span className="home-category-caption">{category.caption}</span>
              <span aria-hidden="true" className="home-category-arrow">
                ↗
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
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
Page.propTypes = { title: PropTypes.string.isRequired, children: PropTypes.node };
