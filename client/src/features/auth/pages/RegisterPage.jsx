import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthFrame } from '../AuthFrame.jsx';
import { friendlyAuthError } from '../auth-errors.js';
import { isValidPassword, validateEmail } from '../auth-validation.js';
import { PasswordChecklist, PasswordField } from '../PasswordField.jsx';
import { useAuth } from '../AuthContext.jsx';

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const nameRef = useRef(null);
  const emailRef = useRef(null);
  const passwordRef = useRef(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    const nextErrors = {
      name: name.trim() ? '' : 'Enter your name.',
      email: validateEmail(email),
      password: isValidPassword(password) ? '' : 'Choose a password that meets each requirement.',
    };
    setFieldErrors(nextErrors);
    if (nextErrors.name || nextErrors.email || nextErrors.password) {
      if (nextErrors.name) nameRef.current?.focus();
      else if (nextErrors.email) emailRef.current?.focus();
      else passwordRef.current?.focus();
      return;
    }

    setPending(true);
    try {
      const user = await register({ name: name.trim(), email: email.trim(), password });
      navigate(user.mustChangePassword ? '/change-password' : '/events', { replace: true });
    } catch (requestError) {
      setError(friendlyAuthError(requestError));
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthFrame
      eyebrow="Come on in"
      title="Make room for more fun."
      subtitle="Create your account and find the things everyone will be talking about."
    >
      <form className="space-y-4" noValidate onSubmit={handleSubmit}>
        <div>
          <label
            className="mb-2 block text-sm font-semibold text-slate-800"
            htmlFor="register-name"
          >
            Name
          </label>
          <input
            aria-describedby={fieldErrors.name ? 'register-name-error' : undefined}
            aria-invalid={Boolean(fieldErrors.name)}
            autoComplete="name"
            className={`form-input w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base transition ${fieldErrors.name ? 'is-invalid' : ''}`}
            id="register-name"
            onChange={(event) => {
              setName(event.target.value);
              if (fieldErrors.name) setFieldErrors((curr) => ({ ...curr, name: '' }));
            }}
            ref={nameRef}
            required
            value={name}
          />
          {fieldErrors.name && (
            <p className="form-field-error" id="register-name-error" role="alert">
              {fieldErrors.name}
            </p>
          )}
        </div>
        <div>
          <label
            className="mb-2 block text-sm font-semibold text-slate-800"
            htmlFor="register-email"
          >
            Email
          </label>
          <input
            aria-describedby={fieldErrors.email ? 'register-email-error' : undefined}
            aria-invalid={Boolean(fieldErrors.email)}
            autoComplete="email"
            className={`form-input w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base transition ${fieldErrors.email ? 'is-invalid' : ''}`}
            id="register-email"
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
            <p className="form-field-error" id="register-email-error" role="alert">
              {fieldErrors.email}
            </p>
          )}
        </div>
        <PasswordField
          autoComplete="new-password"
          error={fieldErrors.password}
          id="register-password"
          inputRef={passwordRef}
          label="Password"
          onChange={(event) => {
            setPassword(event.target.value);
            if (fieldErrors.password) setFieldErrors((curr) => ({ ...curr, password: '' }));
          }}
          value={password}
        />
        <PasswordChecklist password={password} />
        {error && (
          <p aria-live="polite" className="form-error-banner" role="alert">
            {error}
          </p>
        )}
        <button
          className="auth-submit-button w-full rounded-xl bg-slate-950 px-5 py-3.5 font-bold text-white transition hover:bg-fuchsia-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fuchsia-700 disabled:cursor-wait disabled:opacity-60"
          disabled={pending}
          type="submit"
        >
          {pending ? 'Creating account…' : 'Create account'}
        </button>
        <p className="text-center text-sm text-slate-600">
          Already have an account?{' '}
          <Link
            className="font-bold text-fuchsia-800 underline-offset-4 hover:underline"
            to="/login"
          >
            Log in
          </Link>
        </p>
      </form>
    </AuthFrame>
  );
}
