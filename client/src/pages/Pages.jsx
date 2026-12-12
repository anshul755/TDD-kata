export function Home() {
  return <Page title="Find your next event">Discover live events and book your tickets.</Page>;
}

export function Login() {
  return <Page title="Log in">Access your account and bookings.</Page>;
}

export function Register() {
  return <Page title="Create an account">Join us to book event tickets.</Page>;
}

export function Events() {
  return <Page title="Events">Browse upcoming events.</Page>;
}

export function MyBookings() {
  return <Page title="My bookings">Your bookings will appear here.</Page>;
}

export function Admin() {
  return <Page title="Admin">Manage events and inventory.</Page>;
}

export function NotFound() {
  return <Page title="Page not found">The page you requested does not exist.</Page>;
}

function Page({ title, children }) {
  return (
    <section className="space-y-3">
      <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
      <p className="text-slate-600">{children}</p>
    </section>
  );
}
import PropTypes from 'prop-types';


Page.propTypes = {
  title: PropTypes.string.isRequired,
  children: PropTypes.node,
};
