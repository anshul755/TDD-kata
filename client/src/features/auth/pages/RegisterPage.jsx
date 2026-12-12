import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthFrame } from '../AuthFrame.jsx';
import { friendlyAuthError } from '../auth-errors.js';
import { PasswordField } from '../PasswordField.jsx';
import { useAuth } from '../AuthContext.jsx';

const rules = [
  ['length', 'At least 8 characters', (value) => value.length >= 8 && value.length <= 72],
  ['letter', 'At least one letter', (value) => /[a-z]/i.test(value)],
  ['digit', 'At least one number', (value) => /\d/.test(value)],
];

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const validPassword = rules.every(([, , passes]) => passes(password));

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    if (!validPassword) {
      setError('Choose a password that meets each requirement.');
      return;
    }
    setPending(true);
    try {
      const user = await register({ name, email, password });
      navigate(user.mustChangePassword ? '/change-password' : '/events', { replace: true });
    } catch (requestError) {
      setError(friendlyAuthError(requestError));
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthFrame eyebrow="Come on in" title="Make room for more fun." subtitle="Create your account and find the things everyone will be talking about.">
      <form className="space-y-4" onSubmit={handleSubmit}>
        <div>
          <label className="mb-2 block text-sm font-semibold text-slate-800" htmlFor="register-name">Name</label>
          <input autoComplete="name" className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-fuchsia-600 focus:ring-4 focus:ring-fuchsia-100" id="register-name" onChange={(event) => setName(event.target.value)} required value={name} />
        </div>
        <div>
          <label className="mb-2 block text-sm font-semibold text-slate-800" htmlFor="register-email">Email</label>
          <input autoComplete="email" className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-fuchsia-600 focus:ring-4 focus:ring-fuchsia-100" id="register-email" onChange={(event) => setEmail(event.target.value)} required type="email" value={email} />
        </div>
        <PasswordField autoComplete="new-password" id="register-password" label="Password" onChange={(event) => setPassword(event.target.value)} value={password} />
        <ul className="grid gap-1 text-xs text-slate-600 sm:grid-cols-2">
          {rules.map(([key, label, passes]) => <li className={passes(password) ? 'font-semibold text-emerald-700' : ''} key={key}>{passes(password) ? '✓' : '•'} {label}</li>)}
        </ul>
        <p aria-live="polite" className="min-h-5 text-sm font-medium text-rose-700" role={error ? 'alert' : undefined}>{error}</p>
        <button className="w-full rounded-xl bg-slate-950 px-5 py-3.5 font-bold text-white transition hover:bg-fuchsia-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fuchsia-700 disabled:cursor-wait disabled:opacity-60" disabled={pending} type="submit">{pending ? 'Creating account…' : 'Create account'}</button>
        <p className="text-center text-sm text-slate-600">Already have an account? <Link className="font-bold text-fuchsia-800 underline-offset-4 hover:underline" to="/login">Log in</Link></p>
      </form>
    </AuthFrame>
  );
}
