import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AuthFrame } from '../AuthFrame.jsx';
import { friendlyAuthError } from '../auth-errors.js';
import { PasswordField } from '../PasswordField.jsx';
import { useAuth } from '../AuthContext.jsx';

export function LoginPage() {
  const { login, sessionExpired } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(
    location.state?.sessionExpired || sessionExpired ? 'Session expired. Please log in again.' : '',
  );
  const [pending, setPending] = useState(false);
  const visibleError = error || (sessionExpired ? 'Session expired. Please log in again.' : '');

  useEffect(() => {
    if (sessionExpired || location.state?.sessionExpired)
      setError('Session expired. Please log in again.');
  }, [location.state?.sessionExpired, sessionExpired]);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setPending(true);
    try {
      const user = await login({ email, password });
      const from = location.state?.from;
      const destination = user.mustChangePassword
        ? '/change-password'
        : { pathname: from?.pathname || '/events', search: from?.search };
      navigate(destination, { replace: true });
    } catch (requestError) {
      setError(friendlyAuthError(requestError));
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthFrame
      eyebrow="Welcome back"
      title="Log in"
      subtitle="Pick up where you left off and keep your plans all in one place."
    >
      <form className="space-y-5" onSubmit={handleSubmit}>
        <div>
          <label className="mb-2 block text-sm font-semibold text-slate-800" htmlFor="login-email">
            Email
          </label>
          <input
            autoComplete="email"
            className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-fuchsia-600 focus:ring-4 focus:ring-fuchsia-100"
            id="login-email"
            onChange={(event) => setEmail(event.target.value)}
            required
            type="email"
            value={email}
          />
        </div>
        <PasswordField
          autoComplete="current-password"
          id="login-password"
          label="Password"
          onChange={(event) => setPassword(event.target.value)}
          value={password}
        />
        <p
          aria-live="polite"
          className="min-h-5 text-sm font-medium text-rose-700"
          role={visibleError ? 'alert' : undefined}
        >
          {visibleError}
        </p>
        <button
          className="w-full rounded-xl bg-slate-950 px-5 py-3.5 font-bold text-white transition hover:bg-fuchsia-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fuchsia-700 disabled:cursor-wait disabled:opacity-60"
          disabled={pending}
          type="submit"
        >
          {pending ? 'Logging in…' : 'Log in'}
        </button>
        <p className="text-center text-sm text-slate-600">
          New around here?{' '}
          <Link
            className="font-bold text-fuchsia-800 underline-offset-4 hover:underline"
            to="/register"
          >
            Create account
          </Link>
        </p>
      </form>
    </AuthFrame>
  );
}
