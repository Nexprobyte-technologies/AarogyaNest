/** Convert PostgreSQL numeric/string values to JS numbers safely. */
export const toNum = (value, fallback = 0) => {
  if (value === null || value === undefined || value === '') return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

export const toInt = (value, fallback = 0) => Math.trunc(toNum(value, fallback));

export const toBool = (value) => value === true || value === 'true' || value === 't' || value === 1;

/** "8 hrs" -> 8, "45 min" -> 0.75, "2.5 hrs" -> 2.5 */
export const parseDurationHours = (duration = '') => {
  const match = String(duration).match(/([\d.]+)/);
  if (!match) return 1;
  const n = Number(match[1]);
  if (!Number.isFinite(n) || n <= 0) return 1;
  return /min/i.test(duration) ? n / 60 : n;
};

/** Hourly rate for extra hours, same logic as the original prototype. */
export const hourlyRateFor = (price, duration) =>
  Math.max(100, Math.round(toNum(price) / Math.max(1, parseDurationHours(duration))));

export const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value || '').trim());

export const isPhone = (value) => {
  const digits = String(value || '').replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
};

export const clean = (value) => (typeof value === 'string' ? value.trim() : '');

export const maskCard = (number) => {
  const digits = String(number || '').replace(/\D/g, '');
  return digits.length >= 4 ? `**** **** **** ${digits.slice(-4)}` : '****';
};
