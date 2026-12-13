import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthFrame } from '../AuthFrame.jsx';
import { friendlyAuthError } from '../auth-errors.js';
import { isValidPassword } from '../auth-validation.js';
import { PasswordChecklist, PasswordField } from '../PasswordField.jsx';
import { useAuth } from '../AuthContext.jsx';

export function ChangePasswordPage() {
  const { changePassword } = useAuth();
  const navigate = useNavigate();
  const currentRef = useRef(null);
  const newRef = useRef(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({ currentPassword: '', newPassword: '' });
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    let newPasswordError = '';
    if (!newPassword) {
      newPasswordError = 'Enter a new password.';
    } else if (!isValidPassword(newPassword)) {
      newPasswordError = 'Use 8–72 characters with at least one letter and one number.';
    } else if (newPassword === currentPassword) {
      newPasswordError = 'Choose a new password that is different from your current one.';
    }

    const nextErrors = {
      currentPassword: currentPassword ? '' : 'Enter your current password.',
      newPassword: newPasswordError,
    };
    setFieldErrors(nextErrors);

    if (nextErrors.currentPassword || nextErrors.newPassword) {
      if (nextErrors.currentPassword) currentRef.current?.focus();
      else newRef.current?.focus();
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
    <AuthFrame
      eyebrow="One quick step"
      title="Change your password"
      subtitle="Set a new password to secure your account and get back to your plans."
    >
      <form className="space-y-5" noValidate onSubmit={handleSubmit}>
        <PasswordField
          autoComplete="current-password"
          error={fieldErrors.currentPassword}
          id="current-password"
          inputRef={currentRef}
          label="Current password"
          onChange={(event) => {
            setCurrentPassword(event.target.value);
            if (fieldErrors.currentPassword)
              setFieldErrors((curr) => ({ ...curr, currentPassword: '' }));
          }}
          value={currentPassword}
        />
        <PasswordField
          autoComplete="new-password"
          error={fieldErrors.newPassword}
          id="new-password"
          inputRef={newRef}
          label="New password"
          onChange={(event) => {
            setNewPassword(event.target.value);
            if (fieldErrors.newPassword) setFieldErrors((curr) => ({ ...curr, newPassword: '' }));
          }}
          value={newPassword}
        />
        <PasswordChecklist password={newPassword} />
        {error && (
          <p aria-live="polite" className="form-error-banner" role="alert">
            {error}
          </p>
        )}
        <button
          className="auth-submit-button w-full rounded-xl bg-slate-950 px-5 py-3.5 font-bold text-white transition hover:bg-fuchsia-800 disabled:cursor-wait disabled:opacity-60"
          disabled={pending}
          type="submit"
        >
          {pending ? 'Saving…' : 'Save new password'}
        </button>
      </form>
    </AuthFrame>
  );
}
