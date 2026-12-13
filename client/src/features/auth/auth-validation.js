export const PASSWORD_RULES = [
  ['length', 'At least 8 characters', (value) => value.length >= 8 && value.length <= 72],
  ['letter', 'At least one letter', (value) => /[a-z]/i.test(value)],
  ['digit', 'At least one number', (value) => /\d/.test(value)],
];

export function validateEmail(value) {
  const trimmed = (value || '').trim();
  if (!trimmed) return 'Enter your email address.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return 'Enter a valid email address.';
  return '';
}

export function isValidPassword(value) {
  return PASSWORD_RULES.every(([, , passes]) => passes(value || ''));
}
