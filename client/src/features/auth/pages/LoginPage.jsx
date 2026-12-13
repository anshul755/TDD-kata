import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AuthFrame } from '../AuthFrame.jsx';
import { friendlyAuthError } from '../auth-errors.js';
import { validateEmail } from '../auth-validation.js';
import { PasswordField } from '../PasswordField.jsx';
import { useAuth } from '../AuthContext.jsx';

export function LoginPage() {
  const { login, sessionExpired } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const emailRef = useRef(null);
  const passwordRef = useRef(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({ email: '', password: '' });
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
    const nextErrors = {
      email: validateEmail(email),
      password: password ? '' : 'Enter your password.',
    };
    setFieldErrors(nextErrors);
    if (nextErrors.email || nextErrors.password) {
      if (nextErrors.email) emailRef.current?.focus();
      else passwordRef.current?.focus();
      return;
    }

    setPending(true);
    try {
      const user = await login({ email: email.trim(), password });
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
      <form className="space-y-5" noValidate onSubmit={handleSubmit}>
        <div>
          <label className="mb-2 block text-sm font-semibold text-slate-800" htmlFor="login-email">
            Email
          </label>
          <input
            aria-describedby={fieldErrors.email ? 'login-email-error' : undefined}
            aria-invalid={Boolean(fieldErrors.email)}
            autoComplete="email"
            className={`form-input w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base transition ${fieldErrors.email ? 'is-invalid' : ''}`}
            id="login-email"
            onChange={(event) => {
              setEmail(event.target.value);
              if (fieldErrors.email) setFieldErrors((curr) => ({ ...curr, email: '' }));
            }}
            ref={emailRef}
            required
            type="email"
            value={email}
          />
          {fieldErrors.email && (
            <p className="form-field-error" id="login-email-error" role="alert">
              {fieldErrors.email}
            </p>
          )}
        </div>
        <PasswordField
          autoComplete="current-password"
          error={fieldErrors.password}
          id="login-password"
          inputRef={passwordRef}
          label="Password"
          onChange={(event) => {
            setPassword(event.target.value);
            if (fieldErrors.password) setFieldErrors((curr) => ({ ...curr, password: '' }));
          }}
          value={password}
        />
        {visibleError && (
          <p aria-live="polite" className="form-error-banner" role="alert">
            {visibleError}
          </p>
        )}
        <button
          className="auth-submit-button w-full rounded-xl bg-slate-950 px-5 py-3.5 font-bold text-white transition hover:bg-fuchsia-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fuchsia-700 disabled:cursor-wait disabled:opacity-60"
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
