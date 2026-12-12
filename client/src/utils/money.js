const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatMinorToInr(paise) {
  return inrFormatter.format(paise / 100);
}

export function rupeesToPaise(rupees) {
  if (typeof rupees !== 'string' || !/^\d+(?:\.\d{1,2})?$/.test(rupees)) return null;
  const [whole, fraction = ''] = rupees.split('.');
  const paise = Number(whole) * 100 + Number(`${fraction}00`.slice(0, 2));
  return Number.isSafeInteger(paise) ? paise : null;
}
