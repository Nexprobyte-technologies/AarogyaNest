const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const inr = (value) => `₹${Number(value || 0).toLocaleString('en-IN')}`;

export const pad2 = (n) => String(n).padStart(2, '0');

export const localDateStr = (date = new Date()) =>
  `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;

const parseDate = (value) => {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const s = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
};

export const fmtDate = (value) => {
  const d = parseDate(value);
  if (!d) return '—';
  return `${pad2(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

export const shortDate = (value) => {
  const d = parseDate(value);
  if (!d) return '—';
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
};

export const fmtDay = (ymd) => {
  const d = parseDate(ymd ? String(ymd).slice(0, 10) : null);
  if (!d) return '—';
  return `${WEEKDAYS[d.getDay()]}, ${pad2(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

export const fmtTime = (value) => {
  const d = parseDate(value);
  if (!d) return '';
  let h = d.getHours();
  const m = pad2(d.getMinutes());
  const ampm = h >= 12 ? 'PM' : 'AM';
  h %= 12;
  if (h === 0) h = 12;
  return `${h}:${m} ${ampm}`;
};

export const fmtDateTime = (value) => {
  const d = parseDate(value);
  if (!d) return '—';
  return `${pad2(d.getDate())} ${MONTHS[d.getMonth()]}, ${fmtTime(d)}`;
};

export const initials = (name = '') =>
  String(name)
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('') || '?';

export const firstName = (name = '') => String(name).trim().split(/\s+/)[0] || 'there';

/** Next `count` days as booking date chips. */
export const upcomingDays = (count = 7) => {
  const today = new Date();
  const out = [];
  for (let i = 0; i < count; i += 1) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
    const label = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : WEEKDAYS[d.getDay()];
    out.push({
      value: localDateStr(d),
      label,
      sub: `${d.getDate()} ${MONTHS[d.getMonth()]}`,
    });
  }
  return out;
};

export const TIME_SLOTS = [
  '08:00 AM',
  '09:00 AM',
  '10:00 AM',
  '11:00 AM',
  '12:00 PM',
  '02:00 PM',
  '04:00 PM',
  '06:00 PM',
  '08:00 PM',
];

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
  Active: 'green',
  Locked: 'amber',
  Stable: 'green',
  'Needs Attention': 'amber',
  Critical: 'red',
};

export const toneFor = (status) => STATUS_TONES[status] || 'gray';

export const toneColors = (c, tone) => ({
  fg: c[tone] || c.gray,
  bg: c[`${tone}Soft`] || c.graySoft,
});

export const VOICE_LANGUAGES = [
  { code: 'en', label: 'English', native: 'English', lang: 'en-IN' },
  { code: 'ta', label: 'Tamil', native: 'தமிழ்', lang: 'ta-IN' },
  { code: 'ml', label: 'Malayalam', native: 'മലയാളം', lang: 'ml-IN' },
  { code: 'kn', label: 'Kannada', native: 'ಕನ್ನಡ', lang: 'kn-IN' },
  { code: 'te', label: 'Telugu', native: 'తెలుగు', lang: 'te-IN' },
  { code: 'hi', label: 'Hindi', native: 'हिंदी', lang: 'hi-IN' },
];

export const PAYMENT_METHODS = [
  {
    key: 'UPI',
    label: 'UPI',
    icon: 'phone-portrait-outline',
    hint: 'Google Pay, PhonePe, Paytm or any UPI app',
  },
  {
    key: 'Card',
    label: 'Card',
    icon: 'card-outline',
    hint: 'Debit or credit card',
  },
  {
    key: 'Wallet',
    label: 'AarogyaNest Wallet',
    icon: 'wallet-outline',
    hint: 'Instant payment from your wallet',
  },
  {
    key: 'Cash After Service',
    label: 'Cash After Service',
    icon: 'cash-outline',
    hint: 'Pay the staff in cash after the visit',
  },
];

export const PAYMENT_LABELS = {
  'Cash After Service': 'Cash after service',
  UPI: 'UPI',
  Card: 'Card',
  Wallet: 'Wallet',
};

export const paymentLabel = (method) => PAYMENT_LABELS[method] || method || '—';

export const formatCardNumber = (value) =>
  String(value || '')
    .replace(/\D/g, '')
    .slice(0, 16)
    .replace(/(\d{4})(?=\d)/g, '$1 ');

export const formatExpiry = (value) => {
  const digits = String(value || '').replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
};

export const digitsOnly = (value) => String(value || '').replace(/\D/g, '');

export const withAlpha = (hex, alpha = 0.15) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

const CATEGORY_ICONS = {
  medalpha: 'heart',
  cleaning: 'sparkles',
  physio: 'fitness',
};

export const categoryIcon = (slug) => CATEGORY_ICONS[slug] || 'medical-outline';
