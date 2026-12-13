import PropTypes from 'prop-types';
import { useState } from 'react';
import { PASSWORD_RULES } from './auth-validation.js';

export function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  required = true,
  error = '',
  inputRef,
}) {
  const [visible, setVisible] = useState(false);
  const errorId = `${id}-error`;

  return (
    <div>
      <label className="mb-2 block text-sm font-semibold text-slate-800" htmlFor={id}>
        {label}
      </label>
      <div className="relative">
        <input
          aria-describedby={error ? errorId : undefined}
          aria-invalid={Boolean(error)}
          autoComplete={autoComplete}
          className={`form-input w-full rounded-xl border border-slate-300 bg-white px-4 py-3 pr-16 text-base transition placeholder:text-slate-400 ${error ? 'is-invalid' : ''}`}
          id={id}
          onChange={onChange}
          ref={inputRef}
          required={required}
          type={visible ? 'text' : 'password'}
          value={value}
        />
        <button
          aria-label={visible ? 'Mask entry' : 'Reveal entry'}
          className="absolute inset-y-0 right-3 my-auto h-9 rounded-lg px-2 text-xs font-bold text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-fuchsia-700"
          onClick={() => setVisible(!visible)}
          type="button"
        >
          {visible ? 'Hide' : 'Show'}
        </button>
      </div>
      {error && (
        <p className="form-field-error" id={errorId} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

PasswordField.propTypes = {
  id: PropTypes.string.isRequired,
  label: PropTypes.string.isRequired,
  value: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
  autoComplete: PropTypes.string.isRequired,
  required: PropTypes.bool,
  error: PropTypes.string,
  inputRef: PropTypes.oneOfType([PropTypes.func, PropTypes.shape({ current: PropTypes.any })]),
};

export function PasswordChecklist({ password }) {
  return (
    <ul className="grid gap-1 text-xs text-slate-600 sm:grid-cols-2">
      {PASSWORD_RULES.map(([key, label, passes]) => (
        <li className={passes(password) ? 'font-semibold text-emerald-700' : ''} key={key}>
          {passes(password) ? '✓' : '•'} {label}
        </li>
      ))}
    </ul>
  );
}

PasswordChecklist.propTypes = {
  password: PropTypes.string.isRequired,
};
