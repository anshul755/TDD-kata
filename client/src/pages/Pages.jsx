import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';

const categories = [
  { label: 'Live music', caption: 'Concerts & gigs', icon: '♫', value: 'Music', tone: 'music' },
  { label: 'Comedy', caption: 'Stand-up & improv', icon: '☺', value: 'Comedy', tone: 'comedy' },
  { label: 'Movies', caption: 'Big screen nights', icon: '▣', value: 'Cinema', tone: 'cinema' },
  { label: 'Theatre', caption: 'Stories, live', icon: '✺', value: 'Theatre', tone: 'theatre' },
  { label: 'Nightlife', caption: 'Late plans', icon: '✧', value: 'Nightlife', tone: 'nightlife' },
];

export function Home() {
  return (
    <div className="home-page">
      <section aria-labelledby="home-heading" className="home-hero">
        <div className="home-hero-copy">
          <p className="home-eyebrow">
            <span /> THE CITY IS YOURS
          </p>
          <h1 id="home-heading">
            Make room
            <br />
            for <em>something</em>
            <br />
            memorable.
          </h1>
          <p className="home-intro">
            Concerts that give you chills. Comedy that hurts your cheeks. Little plans that turn
            into big nights.
          </p>
          <Link className="home-cta" to="/events">
            Find your next plan <span aria-hidden="true">↗</span>
          </Link>
          <p className="home-hero-note">Good nights start with a little curiosity.</p>
        </div>
        <div aria-hidden="true" className="home-hero-art">
          <div className="hero-sun" />
          <div className="hero-ring hero-ring-one" />
          <div className="hero-ring hero-ring-two" />
          <div className="hero-ticket">
            <span className="ticket-kicker">
              YOUR NEXT
              <br />
              GOOD TIME
            </span>
            <span className="ticket-glyph">♫</span>
            <span className="ticket-cta">
              PICK A PLAN <b>↗</b>
            </span>
          </div>
          <span className="hero-art-caption caption-one">LIVE A LITTLE</span>
          <span className="hero-art-caption caption-two">OUT TONIGHT?</span>
          <span className="hero-spark spark-one">✳</span>
          <span className="hero-spark spark-two">✦</span>
        </div>
        <div className="hero-bottom-line">
          <span>01 — FIND YOUR THING</span>
          <span>
            GOOD PLANS, CLOSE BY <b>↓</b>
          </span>
        </div>
      </section>

      <section aria-labelledby="category-heading" className="home-category-section">
        <div className="home-section-heading">
          <div>
            <p className="eyebrow">PICK YOUR MOOD</p>
            <h2 id="category-heading">What are we doing tonight?</h2>
          </div>
          <Link className="subtle-link" to="/events">
            See everything <span aria-hidden="true">→</span>
          </Link>
        </div>
        <div className="home-category-grid">
          {categories.map((category, index) => (
            <Link
              className={`home-category-card tone-${category.tone}`}
              key={category.value}
              to={`/events?category=${encodeURIComponent(category.value)}`}
            >
              <span className="home-category-index">0{index + 1}</span>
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

      <section aria-labelledby="home-discovery-heading" className="home-discovery-banner">
        <div>
          <p className="eyebrow">THE GOOD STUFF IS OUT THERE</p>
          <h2 id="home-discovery-heading">
            Your next story
            <br />
            is one plan away.
          </h2>
        </div>
        <Link className="home-discovery-link" to="/events">
          Explore upcoming events <span aria-hidden="true">↗</span>
        </Link>
        <span aria-hidden="true" className="banner-orbit" />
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
