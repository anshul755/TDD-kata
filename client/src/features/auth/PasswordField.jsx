import PropTypes from 'prop-types';
import { useState } from 'react';

export function PasswordField({ id, label, value, onChange, autoComplete, required = true }) {
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label className="mb-2 block text-sm font-semibold text-slate-800" htmlFor={id}>{label}</label>
      <div className="relative">
        <input autoComplete={autoComplete} className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 pr-16 text-base outline-none transition placeholder:text-slate-400 focus:border-fuchsia-600 focus:ring-4 focus:ring-fuchsia-100" id={id} onChange={onChange} required={required} type={visible ? 'text' : 'password'} value={value} />
        <button aria-label={visible ? 'Mask entry' : 'Reveal entry'} className="absolute inset-y-0 right-3 my-auto h-9 rounded-lg px-2 text-xs font-bold text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-fuchsia-700" onClick={() => setVisible(!visible)} type="button">{visible ? 'Hide' : 'Show'}</button>
      </div>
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
};
