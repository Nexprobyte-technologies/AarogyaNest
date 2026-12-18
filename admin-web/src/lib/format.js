export const inr = (value) => `₹${Number(value || 0).toLocaleString('en-IN')}`;

export const compactInr = (value) => {
  const n = Number(value || 0);
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(1)}Cr`;
  if (n >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
  if (n >= 1000) return `₹${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k`;
  return `₹${n}`;
};

const dateFmt = new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
const dateTimeFmt = new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export const fmtDate = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return dateFmt.format(d);
};

export const fmtDateTime = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return dateTimeFmt.format(d);
};

export const fmtDay = (ymd) => {
  if (!ymd) return '—';
  const d = new Date(`${String(ymd).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return String(ymd);
  return dateFmt.format(d);
};

export const initials = (name = '') =>
  String(name)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('') || '?';

export const STATUS_TONES = {
  Booked: 'blue',
  'Staff Assigned': 'violet',
  'On the Way': 'amber',
  'In Service': 'teal',
  Completed: 'green',
  Cancelled: 'red',
  Pending: 'amber',
  Approved: 'green',
  Rejected: 'red',
  Available: 'green',
  'On Duty': 'amber',
  Inactive: 'gray',
  Blocked: 'red',
  paid: 'green',
  pending: 'amber',
  refunded: 'blue',
  failed: 'red',
};

export const toneFor = (status) => STATUS_TONES[status] || 'gray';

export const classNames = (...parts) => parts.filter(Boolean).join(' ');

export const BOOKING_STATUSES = ['Booked', 'Staff Assigned', 'On the Way', 'In Service', 'Completed', 'Cancelled'];
export const STAFF_PREFERENCES = ['Any', 'Male', 'Female'];
export const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'ta', label: 'Tamil' },
  { code: 'ml', label: 'Malayalam' },
  { code: 'kn', label: 'Kannada' },
  { code: 'te', label: 'Telugu' },
  { code: 'hi', label: 'Hindi' },
];
