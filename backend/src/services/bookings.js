import crypto from 'node:crypto';
import { config } from '../config.js';
import { query } from '../db/pool.js';
import { badRequest, conflict } from '../utils/http.js';
import { clean, maskCard } from '../utils/values.js';

export const PAYMENT_METHODS = ['UPI', 'Card', 'Cash After Service', 'Wallet'];

export const BOOKING_SELECT = `
  SELECT b.*,
         s.name AS service_name, s.duration AS duration,
         g.name AS group_name, c.label AS category_label,
         cu.name AS customer_name, cu.phone AS customer_phone,
         v.company AS vendor_company,
         st.name AS staff_name,
         COALESCE((
           SELECT json_agg(json_build_object(
             'id', pr.id,
             'bookingId', pr.booking_id,
             'staffId', pr.staff_id,
             'staffName', rs.name,
             'condition', pr.condition,
             'bp', pr.bp,
             'sugar', pr.sugar,
             'temp', pr.temp,
             'pulse', pr.pulse,
             'medicines', pr.medicines,
             'notes', pr.notes,
             'photoNote', pr.photo_note,
             'createdAt', pr.created_at
           ) ORDER BY pr.created_at DESC)
           FROM patient_reports pr
           LEFT JOIN staff rs ON rs.id = pr.staff_id
          WHERE pr.booking_id = b.id
         ), '[]'::json) AS reports
    FROM bookings b
    JOIN services s ON s.id = b.service_id
    JOIN service_groups g ON g.id = s.group_id
    JOIN categories c ON c.id = g.category_id
    JOIN users cu ON cu.id = b.customer_id
    LEFT JOIN vendors v ON v.id = b.vendor_id
    LEFT JOIN staff st ON st.id = b.staff_id
`;

export async function fetchBookingRow(id, client) {
  const q = client ? client.query.bind(client) : query;
  const { rows } = await q(`${BOOKING_SELECT} WHERE b.id = $1`, [id]);
  return rows[0] || null;
}

/** Look up a booking by UUID or by its human code (AN-2841). */
export async function fetchBookingRowByRef(ref, client) {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(ref));
  const q = client ? client.query.bind(client) : query;
  const { rows } = q
    ? await q(`${BOOKING_SELECT} WHERE ${isUuid ? 'b.id = $1' : 'upper(b.code) = upper($1)'}`, [ref])
    : { rows: [] };
  return rows[0] || null;
}

export async function generateBookingCode(client) {
  for (let i = 0; i < 25; i += 1) {
    const code = `AN-${crypto.randomInt(1000, 10000)}`;
    const exists = await client.query(`SELECT 1 FROM bookings WHERE code = $1`, [code]);
    if (!exists.rows.length) return code;
  }
  throw conflict('Could not allocate a booking number. Please retry.', 'CODE_GENERATION_FAILED');
}

export const generatePaymentId = () => `PAY-${crypto.randomInt(100000, 1000000)}`;

/**
 * Validate payment details and return what should be stored. Only a masked
 * card hint is kept — never the full card number or CVV.
 */
export function processPayment(method, details = {}) {
  if (!PAYMENT_METHODS.includes(method)) throw badRequest('Choose a valid payment method.');

  if (method === 'UPI') {
    const upiId = clean(details.upiId);
    if (!/^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(upiId)) {
      throw badRequest('Enter a valid UPI ID, for example name@upi.', 'INVALID_UPI');
    }
    return { method, status: 'paid', reference: generatePaymentId(), meta: { upiId } };
  }

  if (method === 'Card') {
    const number = String(details.cardNumber || details.number || '').replace(/\D/g, '');
    const expiry = clean(details.expiry);
    const cvv = String(details.cvv || '').replace(/\D/g, '');
    if (number.length < 15 || number.length > 16) throw badRequest('Enter a valid card number.', 'INVALID_CARD');
    if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(expiry)) throw badRequest('Enter expiry as MM/YY.', 'INVALID_CARD');
    const [mm, yy] = expiry.split('/').map(Number);
    const expiryDate = new Date(2000 + yy, mm, 0, 23, 59, 59);
    if (expiryDate.getTime() < Date.now()) throw badRequest('This card has expired.', 'INVALID_CARD');
    if (cvv.length < 3) throw badRequest('Enter a valid CVV.', 'INVALID_CARD');
    return { method, status: 'paid', reference: generatePaymentId(), meta: { card: maskCard(number) } };
  }

  if (method === 'Wallet') {
    return { method, status: 'paid', reference: generatePaymentId(), meta: { wallet: 'AarogyaNest Wallet' } };
  }

  // Cash After Service
  return { method, status: 'pending', reference: 'PAY-CASH', meta: {} };
}

export async function addBookingEvent(client, bookingId, status, note, actor) {
  await client.query(
    `INSERT INTO booking_events (booking_id, status, note, actor) VALUES ($1, $2, $3, $4)`,
    [bookingId, status, note || null, actor || null],
  );
}

export async function notifyUser(client, userId, title, body) {
  await client.query(`INSERT INTO notifications (user_id, title, body) VALUES ($1, $2, $3)`, [
    userId,
    title,
    body,
  ]);
}

export const platformFee = () => config.platformFee;

/**
 * Decide whether the signed-in account may read a booking.
 * Staff never receive money fields.
 */
export function bookingAccess(req, row) {
  const { user, vendor, staff } = req;
  if (!user || !row) return { allowed: false, hidePayment: true };

  if (user.role === 'admin') return { allowed: true, hidePayment: false };

  if (user.role === 'customer') {
    return { allowed: row.customer_id === user.id, hidePayment: false };
  }

  if (user.role === 'partner' && user.partner_type === 'staff') {
    if (!staff) return { allowed: false, hidePayment: true };
    const allowed = row.staff_id === staff.id || (row.status === 'Booked' && !row.staff_id);
    return { allowed, hidePayment: true };
  }

  if (user.role === 'partner' && user.partner_type === 'vendor') {
    if (!vendor) return { allowed: false, hidePayment: false };
    const allowed = row.vendor_id === vendor.id || row.vendor_id === null;
    return { allowed, hidePayment: false, vendorId: vendor.id };
  }

  return { allowed: false, hidePayment: true };
}

export const localDateString = (date = new Date()) => {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};
