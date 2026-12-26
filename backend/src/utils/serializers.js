import { toBool, toNum } from './values.js';

const iso = (value) => (value ? new Date(value).toISOString() : null);

export const subscriptionLive = (vendor) => {
  if (!vendor || !toBool(vendor.subscription_active) || !vendor.subscription_expires_at) return false;
  return new Date(vendor.subscription_expires_at).getTime() > Date.now();
};

export const mapUser = (row) => {
  if (!row) return null;
  return {
    id: row.id,
    role: row.role,
    partnerType: row.partner_type || null,
    name: row.name,
    phone: row.phone || null,
    email: row.email || null,
    city: row.city || null,
    address: row.address || null,
    avatarUrl: row.avatar_url || null,
    createdAt: iso(row.created_at),
  };
};

export const mapVendor = (row) => {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    company: row.company,
    phone: row.phone || null,
    city: row.city,
    services: row.services,
    status: row.status,
    plan: row.plan || null,
    subscriptionActive: toBool(row.subscription_active),
    subscriptionLive: subscriptionLive(row),
    subscriptionExpiresAt: iso(row.subscription_expires_at),
    rating: toNum(row.rating, 4.8),
    ownerName: row.owner_name || null,
    ownerEmail: row.owner_email || null,
    ownerPhone: row.owner_phone || null,
    staffCount: row.staff_count !== undefined ? toNum(row.staff_count) : undefined,
    createdAt: iso(row.created_at),
  };
};

export const mapStaff = (row) => {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id || null,
    vendorId: row.vendor_id || null,
    vendorCompany: row.vendor_company || null,
    name: row.name,
    phone: row.phone || null,
    email: row.email || null,
    skill: row.skill,
    experience: row.experience,
    status: row.status,
    available: toBool(row.available),
    rating: toNum(row.rating, 4.8),
    createdAt: iso(row.created_at),
  };
};

export const mapService = (row) => {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    price: toNum(row.price),
    duration: row.duration,
    rating: toNum(row.rating, 4.8),
    description: row.description,
    active: toBool(row.active),
    groupId: row.group_id,
    groupName: row.group_name || null,
    categoryId: row.category_id || null,
    categoryName: row.category_name || null,
    categoryLabel: row.category_label || null,
    categorySlug: row.category_slug || null,
    voice: row.voice || undefined,
    createdAt: iso(row.created_at),
  };
};

export const mapReport = (row) => {
  if (!row) return null;
  return {
    id: row.id,
    bookingId: row.booking_id || row.bookingId,
    bookingCode: row.booking_code || row.bookingCode || null,
    serviceName: row.service_name || row.serviceName || null,
    staffId: row.staff_id || row.staffId || null,
    staffName: row.staff_name || row.staffName || null,
    condition: row.condition || row.condition,
    bp: row.bp || '',
    sugar: row.sugar || '',
    temp: row.temp || '',
    pulse: row.pulse || '',
    medicines: row.medicines || '',
    notes: row.notes || '',
    photoNote: row.photo_note || row.photoNote || '',
    createdAt: iso(row.created_at || row.createdAt),
  };
};

export const mapExtraRequest = (row) => {
  if (!row) return null;
  return {
    id: row.id,
    bookingId: row.booking_id,
    bookingCode: row.booking_code || null,
    serviceName: row.service_name || null,
    staffId: row.staff_id,
    staffName: row.staff_name || null,
    hours: toNum(row.hours),
    reason: row.reason,
    hourlyRate: toNum(row.hourly_rate),
    amount: toNum(row.amount),
    status: row.status,
    createdAt: iso(row.created_at),
    decidedAt: iso(row.decided_at),
    decidedBy: row.decided_by || null,
  };
};

export const mapPayment = (row) => {
  if (!row) return null;
  return {
    id: row.id,
    bookingId: row.booking_id || null,
    bookingCode: row.booking_code || null,
    vendorId: row.vendor_id || null,
    vendorCompany: row.vendor_company || null,
    kind: row.kind,
    method: row.method,
    amount: toNum(row.amount),
    status: row.status,
    reference: row.reference || null,
    planName: row.plan_name || null,
    createdAt: iso(row.created_at),
  };
};

export const mapEvent = (row) => ({
  id: toNum(row.id),
  bookingId: row.booking_id,
  status: row.status,
  note: row.note || '',
  actor: row.actor || null,
  createdAt: iso(row.created_at),
});

export const mapNotification = (row) => ({
  id: row.id,
  title: row.title,
  body: row.body,
  read: toBool(row.read),
  createdAt: iso(row.created_at),
});

export const mapTemplate = (row) => ({
  key: row.key,
  title: row.title,
  body: row.body,
  updatedAt: iso(row.updated_at),
});

export const mapPlan = (row) => ({
  id: row.id,
  name: row.name,
  price: toNum(row.price),
  months: toNum(row.months),
  description: row.description,
  period:
    row.months === 1 ? 'per month' : row.months === 12 ? 'per year' : `per ${row.months} months`,
});

const REPORT_FIELDS = new Set([
  'bookingId',
  'bookingCode',
  'serviceName',
  'staffId',
  'staffName',
  'condition',
  'bp',
  'sugar',
  'temp',
  'pulse',
  'medicines',
  'notes',
  'photoNote',
  'createdAt',
]);

const mapReportRow = (r) => {
  const out = {};
  for (const key of REPORT_FIELDS) {
    if (r[key] !== undefined) out[key] = key === 'createdAt' ? iso(r[key]) : r[key];
  }
  return out;
};

/**
 * Serialize a booking row produced by the booking queries.
 * When `hidePayment` is true (staff view) every money field is removed.
 */
export const mapBooking = (row, { hidePayment = false } = {}) => {
  if (!row) return null;
  const reports = Array.isArray(row.reports) ? row.reports.map(mapReportRow) : [];
  const booking = {
    id: row.id,
    code: row.code,
    serviceId: row.service_id,
    serviceName: row.service_name || null,
    groupName: row.group_name || null,
    categoryLabel: row.category_label || null,
    duration: row.duration || null,
    customerId: row.customer_id,
    customerName: row.customer_name || null,
    vendorId: row.vendor_id || null,
    vendorName: row.vendor_company || '—',
    staffId: row.staff_id || null,
    staffName: row.staff_name || 'Not assigned',
    date: typeof row.scheduled_date === 'string' ? row.scheduled_date.slice(0, 10) : iso(row.scheduled_date)?.slice(0, 10),
    time: row.scheduled_time,
    address: row.address,
    staffPreference: row.staff_preference,
    status: row.status,
    eta: row.eta,
    extraHours: toNum(row.extra_hours),
    punchedInAt: iso(row.punched_in_at),
    punchedOutAt: iso(row.punched_out_at),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    reports,
  };
  if (!hidePayment) {
    booking.price = toNum(row.price);
    booking.platformFee = toNum(row.platform_fee);
    booking.total = toNum(row.total);
    booking.extraAmount = toNum(row.extra_amount);
    booking.paymentMethod = row.payment_method;
    booking.paymentId = row.payment_id || null;
  }
  if (row.customer_phone && !hidePayment) booking.customerPhone = row.customer_phone;
  return booking;
};

export const mapCustomer = (row) => ({
  id: row.id,
  name: row.name,
  phone: row.phone,
  email: row.email,
  city: row.city,
  address: row.address,
  bookings: toNum(row.bookings),
  totalSpent: toNum(row.total_spent),
  createdAt: iso(row.created_at),
});
