import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthFrame } from '../AuthFrame.jsx';
import { friendlyAuthError } from '../auth-errors.js';
import { PasswordField } from '../PasswordField.jsx';
import { useAuth } from '../AuthContext.jsx';

export function ChangePasswordPage() {
  const { changePassword } = useAuth();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    if (newPassword.length < 8 || newPassword.length > 72 || !/[a-z]/i.test(newPassword) || !/\d/.test(newPassword)) {
      setError('Use 8–72 characters with at least one letter and one number.');
      return;
    }
    if (newPassword === currentPassword) {
      setError('Choose a new password that is different from your current one.');
      return;
    }
    setPending(true);
    try {
      await changePassword({ currentPassword, newPassword });
      navigate('/events', { replace: true });
    } catch (requestError) {
      setError(friendlyAuthError(requestError));
    } finally {
      setPending(false);
    }
  }
  return (
    <AuthFrame eyebrow="One quick step" title="Change your password" subtitle="Set a new password to secure your account and get back to your plans.">
      <form className="space-y-5" onSubmit={handleSubmit}>
        <PasswordField autoComplete="current-password" id="current-password" label="Current password" onChange={(event) => setCurrentPassword(event.target.value)} value={currentPassword} />
        <PasswordField autoComplete="new-password" id="new-password" label="New password" onChange={(event) => setNewPassword(event.target.value)} value={newPassword} />
        <p aria-live="polite" className="min-h-5 text-sm font-medium text-rose-700" role={error ? 'alert' : undefined}>{error}</p>
        <button className="w-full rounded-xl bg-slate-950 px-5 py-3.5 font-bold text-white hover:bg-fuchsia-800 disabled:cursor-wait disabled:opacity-60" disabled={pending} type="submit">{pending ? 'Saving…' : 'Save new password'}</button>
      </form>
    </AuthFrame>
  );
}
