import bcrypt from 'bcryptjs';
import { Router } from '../http/router.js';
import { query, withTransaction } from '../db/pool.js';
import { authenticate, requireAdmin } from '../middleware/auth.js';
import {
  BOOKING_SELECT,
  addBookingEvent,
  fetchBookingRow,
  fetchBookingRowByRef,
  generateBookingCode,
  generatePaymentId,
  notifyUser,
  platformFee,
} from '../services/bookings.js';
import { EXTRA_SELECT, decideExtraRequest } from '../services/extraHours.js';
import { asyncHandler, badRequest, conflict, notFound, ok } from '../utils/http.js';
import {
  mapBooking,
  mapCustomer,
  mapExtraRequest,
  mapPayment,
  mapPlan,
  mapReport,
  mapStaff,
  mapTemplate,
  mapVendor,
  subscriptionLive,
} from '../utils/serializers.js';
import { clean, hourlyRateFor, isEmail, isPhone, toBool, toInt, toNum } from '../utils/values.js';

export const router = Router();
router.use(authenticate, requireAdmin);

const STATUSES = ['Booked', 'Staff Assigned', 'On the Way', 'In Service', 'Completed', 'Cancelled'];
const STAFF_PREFERENCES = ['Any', 'Male', 'Female'];
const PAYMENT_METHODS = ['UPI', 'Card', 'Cash After Service', 'Wallet'];
const PAYMENT_STATUSES = ['paid', 'pending', 'failed', 'refunded'];
const TEMPLATE_KEYS = ['booking', 'assign', 'reminder', 'payment'];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const CUSTOMER_SELECT = `
  SELECT u.id, u.name, u.phone, u.email, u.city, u.address, u.created_at,
         COUNT(b.id)::int AS bookings,
         COALESCE(SUM(b.total) FILTER (WHERE b.status <> 'Cancelled'), 0)::int AS total_spent
    FROM users u
    LEFT JOIN bookings b ON b.customer_id = u.id
   WHERE u.role = 'customer'
`;

const PAYMENT_SELECT = `
  SELECT p.*, v.company AS vendor_company
    FROM payments p
    LEFT JOIN vendors v ON v.id = p.vendor_id
`;

const EXTRA_ADMIN_SELECT = `
  SELECT ex.*, b.code AS booking_code, b.customer_id, b.vendor_id, b.staff_id AS booking_staff_id,
         s.name AS service_name, st.name AS staff_name, st.user_id AS staff_user_id
    FROM extra_hour_requests ex
    JOIN bookings b ON b.id = ex.booking_id
    JOIN services s ON s.id = b.service_id
    LEFT JOIN staff st ON st.id = ex.staff_id
`;

async function fetchCustomerItem(id) {
  const { rows } = await query(`${CUSTOMER_SELECT} AND u.id = $1 GROUP BY u.id`, [id]);
  return rows[0] ? mapCustomer(rows[0]) : null;
}

async function fetchSubscriptionPayment(id) {
  const { rows } = await query(`${PAYMENT_SELECT} WHERE p.id = $1 AND p.kind = 'subscription'`, [id]);
  return rows[0] ? mapPayment(rows[0]) : null;
}

async function fetchAdminExtraRequest(id) {
  const { rows } = await query(`${EXTRA_ADMIN_SELECT} WHERE ex.id = $1`, [id]);
  return rows[0] ? mapExtraRequest(rows[0]) : null;
}

async function assertContactFree({ email, phone, excludeId = null }) {
  const { rows } = await query(
    `SELECT id FROM users
      WHERE ($3::uuid IS NULL OR id <> $3)
        AND (($1::text IS NOT NULL AND lower(email) = lower($1))
          OR ($2::text IS NOT NULL AND lower(phone) = lower($2)))
      LIMIT 1`,
    [email || null, phone || null, excludeId],
  );
  if (rows.length) throw conflict('A user already exists with this email or phone.', 'ACCOUNT_EXISTS');
}

const VENDOR_SELECT = `
  SELECT v.*, u.name AS owner_name, u.email AS owner_email, u.phone AS owner_phone,
         (SELECT count(*)::int FROM staff s WHERE s.vendor_id = v.id) AS staff_count
    FROM vendors v JOIN users u ON u.id = v.user_id
`;

const STAFF_SELECT = `
  SELECT s.*, v.company AS vendor_company, u.email AS email
    FROM staff s
    LEFT JOIN vendors v ON v.id = s.vendor_id
    LEFT JOIN users u ON u.id = s.user_id
`;

const REPORT_SELECT = `
  SELECT pr.*, b.code AS booking_code, s.name AS service_name, st.name AS staff_name
    FROM patient_reports pr
    JOIN bookings b ON b.id = pr.booking_id
    JOIN services s ON s.id = b.service_id
    LEFT JOIN staff st ON st.id = pr.staff_id
`;

const WA_SELECT = `SELECT key, title, body, updated_at FROM whatsapp_templates`;

async function analytics() {
  const [trend, categories, statuses] = await Promise.all([
    query(
      `SELECT to_char(m, 'YYYY-MM') AS month,
              to_char(m, 'Mon') AS label,
              COALESCE(SUM(b.total) FILTER (WHERE b.status <> 'Cancelled'), 0)::int AS revenue,
              COUNT(b.id) FILTER (WHERE b.status <> 'Cancelled')::int AS bookings
         FROM generate_series(date_trunc('month', now()) - interval '5 months',
                              date_trunc('month', now()), interval '1 month') AS m
         LEFT JOIN bookings b ON date_trunc('month', b.created_at) = m
        GROUP BY m ORDER BY m`,
    ),
    query(
      `SELECT c.label, c.name, c.color,
              COUNT(b.id) FILTER (WHERE b.status <> 'Cancelled')::int AS bookings,
              COALESCE(SUM(b.total) FILTER (WHERE b.status <> 'Cancelled'), 0)::int AS revenue
         FROM categories c
         LEFT JOIN service_groups g ON g.category_id = c.id
         LEFT JOIN services s ON s.group_id = g.id
         LEFT JOIN bookings b ON b.service_id = s.id
        GROUP BY c.id ORDER BY c.sort_order, c.name`,
    ),
    query(`SELECT status, count(*)::int AS count FROM bookings GROUP BY status ORDER BY count DESC`),
  ]);

  return {
    revenueTrend: trend.rows.map((r) => ({
      month: r.month,
      label: r.label,
      revenue: toNum(r.revenue),
      bookings: toNum(r.bookings),
    })),
    categoryBreakdown: categories.rows.map((r) => ({
      label: r.label,
      name: r.name,
      color: r.color,
      bookings: toNum(r.bookings),
      revenue: toNum(r.revenue),
    })),
    statusBreakdown: statuses.rows.map((r) => ({ status: r.status, count: toNum(r.count) })),
  };
}

// -------------------------------------------------------------------- stats
router.get(
  '/stats',
  asyncHandler(async (_req, res) => {
    const [totals, pendingExtra] = await Promise.all([
      query(
        `SELECT
           (SELECT count(*)::int FROM bookings) AS bookings,
           (SELECT COALESCE(SUM(total), 0)::int FROM bookings WHERE status <> 'Cancelled') AS booking_value,
           (SELECT count(*)::int FROM vendors) AS vendors,
           (SELECT count(*)::int FROM vendors WHERE subscription_active AND subscription_expires_at > now()) AS active_vendors,
           (SELECT count(*)::int FROM vendors WHERE status = 'Approved') AS approved_vendors,
           (SELECT count(*)::int FROM vendors WHERE status = 'Pending') AS pending_vendors,
           (SELECT count(*)::int FROM vendors WHERE status = 'Blocked') AS blocked_vendors,
           (SELECT count(*)::int FROM staff) AS staff,
           (SELECT count(*)::int FROM staff WHERE status = 'Available') AS available_staff,
           (SELECT count(*)::int FROM staff WHERE status = 'On Duty') AS on_duty_staff,
           (SELECT count(*)::int FROM staff WHERE status = 'Inactive') AS inactive_staff,
           (SELECT count(*)::int FROM staff WHERE vendor_id IS NOT NULL) AS vendor_staff,
           (SELECT count(*)::int FROM staff WHERE vendor_id IS NULL) AS pool_staff,
           (SELECT count(*)::int FROM users WHERE role = 'customer') AS customers,
           (SELECT count(*)::int FROM patient_reports) AS patient_reports`,
      ),
      query(`SELECT count(*)::int AS n FROM extra_hour_requests WHERE status = 'Pending'`),
    ]);
    const t = totals.rows[0];
    const analyticsData = await analytics();

    return ok(res, {
      totals: {
        bookings: toNum(t.bookings),
        bookingValue: toNum(t.booking_value),
        vendors: toNum(t.vendors),
        activeVendors: toNum(t.active_vendors),
        approvedVendors: toNum(t.approved_vendors),
        pendingVendors: toNum(t.pending_vendors),
        blockedVendors: toNum(t.blocked_vendors),
        staff: toNum(t.staff),
        availableStaff: toNum(t.available_staff),
        onDutyStaff: toNum(t.on_duty_staff),
        inactiveStaff: toNum(t.inactive_staff),
        vendorStaff: toNum(t.vendor_staff),
        poolStaff: toNum(t.pool_staff),
        customers: toNum(t.customers),
        patientReports: toNum(t.patient_reports),
        pendingExtraRequests: toNum(pendingExtra.rows[0].n),
      },
      ...analyticsData,
    });
  }),
);

router.get(
  '/reports',
  asyncHandler(async (_req, res) => {
    const data = await analytics();
    return ok(res, data);
  }),
);

// ----------------------------------------------------------------- bookings
router.get(
  '/bookings',
  asyncHandler(async (req, res) => {
    const params = [];
    let where = '';
    if (req.query.status && STATUSES.includes(clean(req.query.status))) {
      params.push(clean(req.query.status));
      where = `WHERE b.status = $1`;
    }
    const { rows } = await query(`${BOOKING_SELECT} ${where} ORDER BY b.created_at DESC`, params);
    return ok(res, rows.map((r) => mapBooking(r)));
  }),
);

router.post(
  '/bookings',
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const customerId = clean(body.customerId);
    const serviceId = clean(body.serviceId);
    const date = clean(body.date);
    const time = clean(body.time) || '10:00 AM';
    const address = clean(body.address);
    const staffPreference = clean(body.staffPreference) || 'Any';
    const paymentMethod = clean(body.paymentMethod) || 'UPI';

    if (!UUID_RE.test(customerId)) throw badRequest('Choose a customer.');
    if (!UUID_RE.test(serviceId)) throw badRequest('Choose a service.');
    if (!DATE_RE.test(date) || Number.isNaN(new Date(`${date}T00:00:00`).getTime())) throw badRequest('Choose a valid date.');
    if (address.length < 5) throw badRequest('Enter the service address.');
    if (!STAFF_PREFERENCES.includes(staffPreference)) throw badRequest('Invalid staff preference.');
    if (!PAYMENT_METHODS.includes(paymentMethod)) throw badRequest('Choose a valid payment method.');

    const customer = await query(`SELECT id, name FROM users WHERE id = $1 AND role = 'customer'`, [customerId]);
    if (!customer.rows.length) throw badRequest('Selected customer does not exist.');

    const svc = await query(`SELECT id, name, price, active FROM services WHERE id = $1`, [serviceId]);
    const service = svc.rows[0];
    if (!service) throw badRequest('Selected service does not exist.');
    if (!toBool(service.active)) throw badRequest('Selected service is hidden. Make it visible first.');

    let vendorId = clean(body.vendorId) || null;
    let staffId = clean(body.staffId) || null;
    if (vendorId) {
      if (!UUID_RE.test(vendorId)) throw badRequest('Invalid vendor.');
      const v = await query(`SELECT id FROM vendors WHERE id = $1`, [vendorId]);
      if (!v.rows.length) throw badRequest('Selected vendor does not exist.');
    }
    let staffRow = null;
    if (staffId) {
      if (!UUID_RE.test(staffId)) throw badRequest('Invalid staff member.');
      const s = await query(`SELECT id, name, user_id, vendor_id FROM staff WHERE id = $1`, [staffId]);
      staffRow = s.rows[0];
      if (!staffRow) throw badRequest('Selected staff member does not exist.');
      if (!vendorId && staffRow.vendor_id) vendorId = staffRow.vendor_id;
    }

    let vendorOwnerId = null;
    if (vendorId) {
      const v = await query(`SELECT user_id FROM vendors WHERE id = $1`, [vendorId]);
      vendorOwnerId = v.rows[0]?.user_id || null;
    }

    let status = clean(body.status);
    if (status) {
      if (!STATUSES.includes(status)) throw badRequest('Invalid booking status.');
    } else {
      status = staffId ? 'Staff Assigned' : 'Booked';
    }
    const eta = clean(body.eta) || '—';
    const price = toNum(service.price);
    const fee = platformFee();
    const total = price + fee;
    const paymentId = paymentMethod === 'Cash After Service' ? 'PAY-CASH' : generatePaymentId();
    const payStatus = paymentMethod === 'Cash After Service' ? 'pending' : 'paid';

    const bookingId = await withTransaction(async (client) => {
      const code = await generateBookingCode(client);
      const inserted = await client.query(
        `INSERT INTO bookings
           (code, customer_id, service_id, vendor_id, staff_id, price, platform_fee, total,
            scheduled_date, scheduled_time, address, staff_preference, status, payment_method, payment_id, eta)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
         RETURNING id`,
        [
          code,
          customerId,
          serviceId,
          vendorId,
          staffId,
          price,
          fee,
          total,
          date,
          time,
          address,
          staffPreference,
          status,
          paymentMethod,
          paymentId,
          eta,
        ],
      );
      const id = inserted.rows[0].id;
      await client.query(
        `INSERT INTO payments (booking_id, vendor_id, kind, method, amount, status, reference, created_at)
         VALUES ($1, $2, 'booking', $3, $4, $5, $6, now())`,
        [id, vendorId, paymentMethod, total, payStatus, paymentId],
      );
      await addBookingEvent(client, id, status, 'Booking created by Admin.', 'Admin');
      await notifyUser(
        client,
        customerId,
        `Booking ${code} confirmed`,
        `${service.name} • ${date} ${time} • Total ₹${total}`,
      );
      if (vendorId && vendorOwnerId) {
        await notifyUser(
          client,
          vendorOwnerId,
          `New booking assigned - ${code}`,
          `${service.name} • ${date} ${time} • ${address}`,
        );
      }
      if (staffId && staffRow?.user_id) {
        await notifyUser(
          client,
          staffRow.user_id,
          `New duty assigned - ${code}`,
          `${service.name} • ${date} ${time} • ${address}`,
        );
      }
      return id;
    });

    return ok(res, mapBooking(await fetchBookingRow(bookingId)), 201);
  }),
);

router.patch(
  '/bookings/:id',
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const row = await fetchBookingRowByRef(req.params.id);
    if (!row) throw notFound('Booking not found.');

    let customerId = row.customer_id;
    let serviceId = row.service_id;
    let serviceName = row.service_name;
    let price = toNum(row.price);
    const fee = toNum(row.platform_fee);
    let date = String(row.scheduled_date).slice(0, 10);
    let time = row.scheduled_time;
    let address = row.address;
    let staffPreference = row.staff_preference;
    let paymentMethod = row.payment_method;
    let paymentId = row.payment_id;
    let vendorId = row.vendor_id;
    let staffId = row.staff_id;
    let status = row.status;
    let eta = row.eta || '—';
    let paymentTouched = false;

    if (body.customerId !== undefined) {
      const next = clean(body.customerId);
      if (!UUID_RE.test(next)) throw badRequest('Choose a customer.');
      const c = await query(`SELECT id FROM users WHERE id = $1 AND role = 'customer'`, [next]);
      if (!c.rows.length) throw badRequest('Selected customer does not exist.');
      customerId = next;
    }
    if (body.serviceId !== undefined) {
      const next = clean(body.serviceId);
      if (!UUID_RE.test(next)) throw badRequest('Choose a service.');
      const svc = await query(`SELECT id, name, price FROM services WHERE id = $1`, [next]);
      const s = svc.rows[0];
      if (!s) throw badRequest('Selected service does not exist.');
      serviceId = next;
      serviceName = s.name;
      price = toNum(s.price);
      paymentTouched = true;
    }
    if (body.date !== undefined) {
      const next = clean(body.date);
      if (!DATE_RE.test(next) || Number.isNaN(new Date(`${next}T00:00:00`).getTime())) throw badRequest('Choose a valid date.');
      date = next;
    }
    if (body.time !== undefined) time = clean(body.time) || '10:00 AM';
    if (body.address !== undefined) {
      const next = clean(body.address);
      if (next.length < 5) throw badRequest('Enter the service address.');
      address = next;
    }
    if (body.staffPreference !== undefined) {
      const next = clean(body.staffPreference) || 'Any';
      if (!STAFF_PREFERENCES.includes(next)) throw badRequest('Invalid staff preference.');
      staffPreference = next;
    }
    if (body.eta !== undefined) eta = clean(body.eta) || '—';

    if (body.paymentMethod !== undefined) {
      const next = clean(body.paymentMethod);
      if (!PAYMENT_METHODS.includes(next)) throw badRequest('Choose a valid payment method.');
      if (next !== paymentMethod) {
        paymentMethod = next;
        if (next === 'Cash After Service') paymentId = 'PAY-CASH';
        else if (!paymentId || paymentId === 'PAY-CASH') paymentId = generatePaymentId();
        paymentTouched = true;
      }
    }

    if (body.vendorId !== undefined) {
      const next = clean(body.vendorId) || null;
      if (next) {
        if (!UUID_RE.test(next)) throw badRequest('Invalid vendor.');
        const v = await query(`SELECT id FROM vendors WHERE id = $1`, [next]);
        if (!v.rows.length) throw badRequest('Selected vendor does not exist.');
      }
      vendorId = next;
    }

    let newStaffRow = null;
    if (body.staffId !== undefined) {
      const next = clean(body.staffId) || null;
      if (next) {
        if (!UUID_RE.test(next)) throw badRequest('Invalid staff member.');
        const s = await query(`SELECT id, name, vendor_id, user_id FROM staff WHERE id = $1`, [next]);
        newStaffRow = s.rows[0];
        if (!newStaffRow) throw badRequest('Selected staff member does not exist.');
        if (!vendorId && newStaffRow.vendor_id) vendorId = newStaffRow.vendor_id;
      }
      staffId = next;
    }

    const vendorChanged = vendorId !== row.vendor_id;
    let newVendorOwnerId = null;
    if (vendorChanged && vendorId) {
      const v = await query(`SELECT user_id FROM vendors WHERE id = $1`, [vendorId]);
      newVendorOwnerId = v.rows[0]?.user_id || null;
    }

    if (body.status !== undefined) {
      const next = clean(body.status);
      if (!STATUSES.includes(next)) throw badRequest('Invalid booking status.');
      status = next;
    } else if (staffId && staffId !== row.staff_id && status === 'Booked') {
      status = 'Staff Assigned';
    } else if (!staffId && row.staff_id && status === 'Staff Assigned') {
      status = 'Booked';
    }

    const total = price + fee + toNum(row.extra_amount);
    const payStatus = paymentMethod === 'Cash After Service' ? 'pending' : status === 'Cancelled' ? 'refunded' : 'paid';

    await withTransaction(async (client) => {
      await client.query(
        `UPDATE bookings
            SET customer_id = $1, service_id = $2, vendor_id = $3, staff_id = $4,
                price = $5, total = $6, scheduled_date = $7, scheduled_time = $8, address = $9,
                staff_preference = $10, status = $11, payment_method = $12, payment_id = $13,
                eta = $14, updated_at = now()
          WHERE id = $15`,
        [
          customerId,
          serviceId,
          vendorId,
          staffId,
          price,
          total,
          date,
          time,
          address,
          staffPreference,
          status,
          paymentMethod,
          paymentId,
          eta,
          row.id,
        ],
      );

      if (paymentTouched) {
        const updatedPay = await client.query(
          `UPDATE payments SET method = $1, amount = $2, reference = $3, status = $4
            WHERE booking_id = $5 AND kind = 'booking'`,
          [paymentMethod, total, paymentId, payStatus, row.id],
        );
        if (!updatedPay.rowCount) {
          await client.query(
            `INSERT INTO payments (booking_id, vendor_id, kind, method, amount, status, reference, created_at)
             VALUES ($1, $2, 'booking', $3, $4, $5, $6, now())`,
            [row.id, vendorId, paymentMethod, total, payStatus, paymentId],
          );
        }
      }

      const note =
        status !== row.status
          ? `Booking updated by Admin. Status ${row.status} → ${status}.`
          : 'Booking details updated by Admin.';
      await addBookingEvent(client, row.id, status, note, 'Admin');
      await notifyUser(
        client,
        customerId,
        `Booking ${row.code} updated`,
        `${serviceName} • ${date} ${time} • ${status}`,
      );
      if (vendorChanged && vendorId && newVendorOwnerId) {
        await notifyUser(
          client,
          newVendorOwnerId,
          `Booking ${row.code} assigned`,
          `${serviceName} • ${date} ${time} • ${address}`,
        );
      }
      if (newStaffRow?.user_id && newStaffRow.id !== row.staff_id) {
        await notifyUser(
          client,
          newStaffRow.user_id,
          `New duty assigned • ${row.code}`,
          `${serviceName} • ${date} ${time} • ${address}`,
        );
      }
    });

    return ok(res, mapBooking(await fetchBookingRow(row.id)));
  }),
);

router.delete(
  '/bookings/:id',
  asyncHandler(async (req, res) => {
    const row = await fetchBookingRowByRef(req.params.id);
    if (!row) throw notFound('Booking not found.');
    await withTransaction(async (client) => {
      await client.query(`DELETE FROM bookings WHERE id = $1`, [row.id]);
      await notifyUser(client, row.customer_id, `Booking ${row.code} removed`, 'This booking was removed by the admin.');
    });
    return ok(res, { id: row.id, code: row.code, deleted: true });
  }),
);

router.patch(
  '/bookings/:id/allocation',
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const row = await fetchBookingRowByRef(req.params.id);
    if (!row) throw notFound('Booking not found.');

    let vendorId = row.vendor_id;
    let staffId = row.staff_id;

    if (body.vendorId !== undefined) {
      vendorId = clean(body.vendorId) || null;
      if (vendorId) {
        if (!UUID_RE.test(vendorId)) throw badRequest('Invalid vendor.');
        const v = await query(`SELECT id FROM vendors WHERE id = $1`, [vendorId]);
        if (!v.rows.length) throw badRequest('Selected vendor does not exist.');
      }
    }

    let staffRow = null;
    if (body.staffId !== undefined) {
      staffId = clean(body.staffId) || null;
      if (staffId) {
        if (!UUID_RE.test(staffId)) throw badRequest('Invalid staff member.');
        const s = await query(`SELECT * FROM staff WHERE id = $1`, [staffId]);
        staffRow = s.rows[0];
        if (!staffRow) throw badRequest('Selected staff member does not exist.');
        // Assigning staff without an explicit vendor adopts the staff member's vendor.
        if (!vendorId && staffRow.vendor_id) vendorId = staffRow.vendor_id;
      }
    }

    let status = row.status;
    if (body.status !== undefined) {
      if (!STATUSES.includes(body.status)) throw badRequest('Invalid booking status.');
      status = body.status;
    } else if (staffId && row.status === 'Booked') {
      status = 'Staff Assigned';
    } else if (!staffId && row.status === 'Staff Assigned') {
      status = 'Booked';
    }

    const vendorChanged = vendorId !== row.vendor_id;
    let vendorOwnerId = null;
    if (vendorChanged && vendorId) {
      const v = await query(`SELECT user_id FROM vendors WHERE id = $1`, [vendorId]);
      vendorOwnerId = v.rows[0]?.user_id || null;
    }

    const eta = body.eta !== undefined ? clean(body.eta) || '—' : row.eta;

    await withTransaction(async (client) => {
      await client.query(
        `UPDATE bookings
            SET vendor_id = $1, staff_id = $2, status = $3, eta = $4, updated_at = now()
          WHERE id = $5`,
        [vendorId, staffId, status, eta, row.id],
      );

      const parts = [];
      if (vendorId !== row.vendor_id) parts.push('vendor updated');
      if (staffId !== row.staff_id) parts.push(staffRow ? `assigned to ${staffRow.name}` : 'staff unassigned');
      if (status !== row.status) parts.push(`status ${status}`);
      const note = parts.length ? `Admin: ${parts.join(', ')}.` : 'Admin reviewed the booking.';

      await addBookingEvent(client, row.id, status, note, 'Admin');
      await notifyUser(
        client,
        row.customer_id,
        `Booking ${row.code}: ${status}`,
        staffRow
          ? `${row.service_name} assigned to ${staffRow.name}.`
          : `${row.service_name} • ${status}`,
      );
      if (vendorChanged && vendorId && vendorOwnerId) {
        await notifyUser(
          client,
          vendorOwnerId,
          `New booking assigned - ${row.code}`,
          `${row.service_name} • ${row.scheduled_date} ${row.scheduled_time} • ${row.address}`,
        );
      }
      if (staffRow?.user_id && staffId !== row.staff_id) {
        await notifyUser(
          client,
          staffRow.user_id,
          `New duty assigned - ${row.code}`,
          `${row.service_name} • ${row.scheduled_date} ${row.scheduled_time} • ${row.address}`,
        );
      }
    });

    return ok(res, mapBooking(await fetchBookingRowByRef(row.id)));
  }),
);

// ------------------------------------------------------------------ vendors
router.get(
  '/vendors',
  asyncHandler(async (_req, res) => {
    const { rows } = await query(`${VENDOR_SELECT} ORDER BY v.created_at DESC`);
    return ok(res, rows.map(mapVendor));
  }),
);

router.post(
  '/vendors',
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const name = clean(body.name);
    const company = clean(body.company);
    const phone = clean(body.phone) || null;
    const email = clean(body.email).toLowerCase() || null;
    if (name.length < 2) throw badRequest('Contact person name is required.');
    if (company.length < 2) throw badRequest('Company name is required.');
    if (!phone && !email) throw badRequest('Provide a phone number or email for the vendor login.');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw badRequest('Enter a valid email address.');

    const password = String(body.password || '123456');
    if (password.length < 6) throw badRequest('Password must be at least 6 characters.');

    const existing = await query(
      `SELECT id FROM users
        WHERE ($1::text IS NOT NULL AND lower(email) = lower($1))
           OR ($2::text IS NOT NULL AND lower(phone) = lower($2))`,
      [email, phone],
    );
    if (existing.rows.length) {
      throw conflict('A user already exists with this email or phone. Use a different contact.', 'ACCOUNT_EXISTS');
    }

    const hash = await bcrypt.hash(password, 10);
    const vendorId = await withTransaction(async (client) => {
      const user = await client.query(
        `INSERT INTO users (role, partner_type, name, phone, email, password_hash, city)
         VALUES ('partner', 'vendor', $1, $2, $3, $4, $5) RETURNING id`,
        [name, phone, email, hash, clean(body.city) || 'Avanashi'],
      );
      const vendor = await client.query(
        `INSERT INTO vendors (user_id, company, phone, city, services, status, plan)
         VALUES ($1, $2, $3, $4, $5, 'Pending', $6) RETURNING id`,
        [
          user.rows[0].id,
          company,
          phone || email,
          clean(body.city) || 'Avanashi',
          clean(body.services) || 'MedAlpha Home Healthcare',
          clean(body.plan) || null,
        ],
      );
      return vendor.rows[0].id;
    });

    const { rows } = await query(`${VENDOR_SELECT} WHERE v.id = $1`, [vendorId]);
    return ok(res, mapVendor(rows[0]), 201);
  }),
);

router.patch(
  '/vendors/:id',
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const sets = [];
    const params = [];
    const set = (col, val) => {
      params.push(val);
      sets.push(`${col} = $${params.length}`);
    };

    if (body.status !== undefined) {
      if (!['Pending', 'Approved', 'Blocked'].includes(body.status)) throw badRequest('Invalid vendor status.');
      set('status', body.status);
    }
    if (body.company !== undefined) {
      if (clean(body.company).length < 2) throw badRequest('Company name is required.');
      set('company', clean(body.company));
    }
    if (body.phone !== undefined) set('phone', clean(body.phone) || null);
    if (body.city !== undefined) set('city', clean(body.city) || 'Avanashi');
    if (body.services !== undefined) set('services', clean(body.services) || 'MedAlpha Home Healthcare');
    if (body.plan !== undefined) set('plan', clean(body.plan) || null);
    if (body.subscriptionActive !== undefined) set('subscription_active', toBool(body.subscriptionActive));
    if (body.subscriptionMonths !== undefined) {
      const months = toInt(body.subscriptionMonths, 0);
      if (months > 0) {
        set('subscription_active', true);
        set('subscription_expires_at', new Date(Date.now() + months * 30 * 86_400_000).toISOString());
      }
    }
    if (!sets.length) throw badRequest('Nothing to update.');

    params.push(req.params.id);
    const updated = await query(
      `UPDATE vendors SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING id`,
      params,
    );
    if (!updated.rows.length) throw notFound('Vendor not found.');

    const { rows } = await query(`${VENDOR_SELECT} WHERE v.id = $1`, [req.params.id]);
    return ok(res, mapVendor(rows[0]));
  }),
);

router.delete(
  '/vendors/:id',
  asyncHandler(async (req, res) => {
    const found = await query(`SELECT user_id FROM vendors WHERE id = $1`, [req.params.id]);
    if (!found.rows.length) throw notFound('Vendor not found.');
    // Deleting the login cascades to the vendor row; staff/bookings are detached via FK.
    await query(`DELETE FROM users WHERE id = $1`, [found.rows[0].user_id]);
    return ok(res, { id: req.params.id, deleted: true });
  }),
);

// ------------------------------------------------------------ subscriptions
router.get(
  '/subscriptions',
  asyncHandler(async (_req, res) => {
    const [plans, vendors, payments] = await Promise.all([
      query(`SELECT * FROM vendor_plans ORDER BY sort_order, price`),
      query(`${VENDOR_SELECT} ORDER BY v.created_at DESC`),
      query(
        `SELECT p.*, v.company AS vendor_company FROM payments p
           LEFT JOIN vendors v ON v.id = p.vendor_id
          WHERE p.kind = 'subscription' ORDER BY p.created_at DESC`,
      ),
    ]);
    return ok(res, {
      plans: plans.rows.map(mapPlan),
      vendors: vendors.rows.map(mapVendor),
      payments: payments.rows.map(mapPayment),
    });
  }),
);

// ------------------------------------------- admin CRUD: subscription payments
router.post(
  '/subscription-payments',
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const vendorId = clean(body.vendorId);
    if (!UUID_RE.test(vendorId)) throw badRequest('Choose a vendor.');
    const vendorRes = await query(
      `SELECT id, subscription_active, subscription_expires_at FROM vendors WHERE id = $1`,
      [vendorId],
    );
    const vendor = vendorRes.rows[0];
    if (!vendor) throw badRequest('Selected vendor does not exist.');

    const planId = clean(body.planId);
    let plan = null;
    if (planId) {
      const planRes = await query(`SELECT * FROM vendor_plans WHERE id = $1 OR lower(name) = lower($1)`, [planId]);
      plan = planRes.rows[0] || null;
      if (!plan) throw badRequest('Selected plan does not exist.');
    }
    const planName = plan?.name || clean(body.planName);
    if (!planName) throw badRequest('Choose a plan or enter a plan name.');

    const method = clean(body.method) || 'UPI';
    if (!PAYMENT_METHODS.includes(method)) throw badRequest('Choose a valid payment method.');

    let amount;
    if (body.amount !== undefined && body.amount !== '' && body.amount !== null) {
      amount = toInt(body.amount, -1);
      if (!Number.isFinite(amount) || amount < 0) throw badRequest('Enter a valid payment amount.');
    } else if (plan) {
      amount = toNum(plan.price);
    } else {
      throw badRequest('Enter the payment amount.');
    }

    const status = clean(body.status) || 'paid';
    if (!PAYMENT_STATUSES.includes(status)) throw badRequest('Invalid payment status.');

    const reference = clean(body.reference) || (status === 'paid' ? generatePaymentId() : null);
    const activate = toBool(body.activate);
    if (activate && status !== 'paid') throw badRequest('Only a paid subscription payment can activate a plan.');
    if (activate && !plan) throw badRequest('Choose a plan to activate the vendor subscription.');

    const paymentId = await withTransaction(async (client) => {
      if (activate && plan) {
        const live = toBool(vendor.subscription_active) &&
          vendor.subscription_expires_at &&
          new Date(vendor.subscription_expires_at).getTime() > Date.now();
        const base = live ? new Date(vendor.subscription_expires_at) : new Date();
        const days = plan.months === 12 ? 365 : plan.months * 30;
        const expiresAt = new Date(base.getTime() + days * 86_400_000);
        await client.query(
          `UPDATE vendors
              SET plan = $1, subscription_active = true, subscription_expires_at = $2
            WHERE id = $3`,
          [plan.name, expiresAt.toISOString(), vendorId],
        );
      }
      const inserted = await client.query(
        `INSERT INTO payments (vendor_id, kind, method, amount, status, reference, plan_name)
         VALUES ($1, 'subscription', $2, $3, $4, $5, $6) RETURNING id`,
        [vendorId, method, amount, status, reference, planName],
      );
      return inserted.rows[0].id;
    });

    return ok(res, await fetchSubscriptionPayment(paymentId), 201);
  }),
);

router.patch(
  '/subscription-payments/:id',
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const found = await query(`SELECT * FROM payments WHERE id = $1 AND kind = 'subscription'`, [req.params.id]);
    if (!found.rows.length) throw notFound('Subscription payment not found.');

    const sets = [];
    const params = [];
    const set = (col, val) => {
      params.push(val);
      sets.push(`${col} = $${params.length}`);
    };

    if (body.vendorId !== undefined) {
      const next = clean(body.vendorId);
      if (!UUID_RE.test(next)) throw badRequest('Choose a vendor.');
      const v = await query(`SELECT id FROM vendors WHERE id = $1`, [next]);
      if (!v.rows.length) throw badRequest('Selected vendor does not exist.');
      set('vendor_id', next);
    }
    if (body.planName !== undefined) {
      const next = clean(body.planName);
      if (!next) throw badRequest('Enter a plan name.');
      set('plan_name', next);
    }
    if (body.method !== undefined) {
      const next = clean(body.method);
      if (!PAYMENT_METHODS.includes(next)) throw badRequest('Choose a valid payment method.');
      set('method', next);
    }
    if (body.amount !== undefined) {
      const next = toInt(body.amount, -1);
      if (!Number.isFinite(next) || next < 0) throw badRequest('Enter a valid payment amount.');
      set('amount', next);
    }
    if (body.status !== undefined) {
      const next = clean(body.status);
      if (!PAYMENT_STATUSES.includes(next)) throw badRequest('Invalid payment status.');
      set('status', next);
    }
    if (body.reference !== undefined) set('reference', clean(body.reference) || null);
    if (!sets.length) throw badRequest('Nothing to update.');

    params.push(req.params.id);
    await query(`UPDATE payments SET ${sets.join(', ')} WHERE id = $${params.length}`, params);
    return ok(res, await fetchSubscriptionPayment(req.params.id));
  }),
);

router.delete(
  '/subscription-payments/:id',
  asyncHandler(async (req, res) => {
    const deleted = await query(
      `DELETE FROM payments WHERE id = $1 AND kind = 'subscription' RETURNING id`,
      [req.params.id],
    );
    if (!deleted.rows.length) throw notFound('Subscription payment not found.');
    return ok(res, { id: req.params.id, deleted: true });
  }),
);

// -------------------------------------------------------------------- staff
router.get(
  '/staff',
  asyncHandler(async (_req, res) => {
    const { rows } = await query(`${STAFF_SELECT} ORDER BY s.created_at DESC`);
    return ok(res, rows.map(mapStaff));
  }),
);

router.get(
  '/staff/:id/activity',
  asyncHandler(async (req, res) => {
    const staffResult = await query(`${STAFF_SELECT} WHERE s.id = $1`, [req.params.id]);
    if (!staffResult.rows[0]) throw notFound('Staff member not found.');

    const [duties, bookings, reports, extraHours] = await Promise.all([
      query(
        `${BOOKING_SELECT} WHERE b.staff_id = $1 ORDER BY b.created_at DESC`,
        [req.params.id],
      ),
      query(
        `${BOOKING_SELECT}
          WHERE b.staff_id = $1
             OR EXISTS (SELECT 1 FROM patient_reports pr WHERE pr.booking_id = b.id AND pr.staff_id = $1)
             OR EXISTS (SELECT 1 FROM extra_hour_requests ex WHERE ex.booking_id = b.id AND ex.staff_id = $1)
          ORDER BY b.created_at DESC`,
        [req.params.id],
      ),
      query(`${REPORT_SELECT} WHERE pr.staff_id = $1 ORDER BY pr.created_at DESC`, [req.params.id]),
      query(`${EXTRA_ADMIN_SELECT} WHERE ex.staff_id = $1 ORDER BY ex.created_at DESC`, [req.params.id]),
    ]);

    return ok(res, {
      staff: mapStaff(staffResult.rows[0]),
      duties: duties.rows.map((row) => mapBooking(row)),
      bookings: bookings.rows.map((row) => mapBooking(row)),
      reports: reports.rows.map(mapReport),
      extraHours: extraHours.rows.map(mapExtraRequest),
    });
  }),
);

router.post(
  '/staff',
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const name = clean(body.name);
    if (name.length < 2) throw badRequest('Staff name is required.');
    const phone = clean(body.phone) || null;
    const email = clean(body.email).toLowerCase() || null;
    const vendorId = clean(body.vendorId) || null;
    if (vendorId) {
      if (!UUID_RE.test(vendorId)) throw badRequest('Invalid vendor.');
      const v = await query(`SELECT id FROM vendors WHERE id = $1`, [vendorId]);
      if (!v.rows.length) throw badRequest('Selected vendor does not exist.');
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw badRequest('Enter a valid email address.');

    // Optional staff login so the person can use the Partner (Staff) app.
    const wantsLogin = Boolean(email || (phone && clean(body.createLogin) === 'true'));
    const password = String(body.password || '123456');
    if (wantsLogin && password.length < 6) throw badRequest('Password must be at least 6 characters.');

    if (email || wantsLogin) {
      const existing = await query(
        `SELECT id FROM users
          WHERE ($1::text IS NOT NULL AND lower(email) = lower($1))
             OR ($2::text IS NOT NULL AND lower(phone) = lower($2))`,
        [email, wantsLogin ? phone : null],
      );
      if (existing.rows.length) throw conflict('A user already exists with this email or phone.', 'ACCOUNT_EXISTS');
    }

    const staffId = await withTransaction(async (client) => {
      let userId = null;
      if (wantsLogin) {
        const hash = await bcrypt.hash(password, 10);
        const user = await client.query(
          `INSERT INTO users (role, partner_type, name, phone, email, password_hash, city)
           VALUES ('partner', 'staff', $1, $2, $3, $4, 'Avanashi') RETURNING id`,
          [name, phone, email, hash],
        );
        userId = user.rows[0].id;
      }
      const inserted = await client.query(
        `INSERT INTO staff (user_id, vendor_id, name, phone, skill, experience)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [userId, vendorId, name, phone, clean(body.skill) || 'Home Care', clean(body.experience) || '1 yr'],
      );
      return inserted.rows[0].id;
    });

    const { rows } = await query(`${STAFF_SELECT} WHERE s.id = $1`, [staffId]);
    return ok(res, mapStaff(rows[0]), 201);
  }),
);

router.patch(
  '/staff/:id',
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const sets = [];
    const params = [];
    const set = (col, val) => {
      params.push(val);
      sets.push(`${col} = $${params.length}`);
    };

    if (body.name !== undefined) {
      if (clean(body.name).length < 2) throw badRequest('Staff name is required.');
      set('name', clean(body.name));
    }
    if (body.phone !== undefined) set('phone', clean(body.phone) || null);
    if (body.skill !== undefined) set('skill', clean(body.skill) || 'Home Care');
    if (body.experience !== undefined) set('experience', clean(body.experience) || '1 yr');
    if (body.vendorId !== undefined) {
      const vendorId = clean(body.vendorId) || null;
      if (vendorId) {
        if (!UUID_RE.test(vendorId)) throw badRequest('Invalid vendor.');
        const v = await query(`SELECT id FROM vendors WHERE id = $1`, [vendorId]);
        if (!v.rows.length) throw badRequest('Selected vendor does not exist.');
      }
      set('vendor_id', vendorId);
    }
    if (body.available !== undefined) {
      const available = toBool(body.available);
      set('available', available);
      set('status', available ? 'Available' : 'On Duty');
    } else if (body.status !== undefined) {
      if (!['Available', 'On Duty', 'Inactive'].includes(body.status)) throw badRequest('Invalid staff status.');
      set('status', body.status);
      if (body.status === 'Inactive') set('available', false);
      if (body.status === 'Available') set('available', true);
    }
    if (!sets.length) throw badRequest('Nothing to update.');

    params.push(req.params.id);
    const updated = await query(`UPDATE staff SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING id`, params);
    if (!updated.rows.length) throw notFound('Staff member not found.');

    const { rows } = await query(`${STAFF_SELECT} WHERE s.id = $1`, [req.params.id]);
    return ok(res, mapStaff(rows[0]));
  }),
);

router.delete(
  '/staff/:id',
  asyncHandler(async (req, res) => {
    const own = await query(`SELECT id, user_id FROM staff WHERE id = $1`, [req.params.id]);
    if (!own.rows[0]) throw notFound('Staff member not found.');
    const active = await query(
      `SELECT count(*)::int AS n FROM bookings WHERE staff_id = $1 AND status NOT IN ('Completed', 'Cancelled')`,
      [req.params.id],
    );
    if (active.rows[0].n > 0) {
      throw conflict('This staff member has active duties. Reassign or complete them first.', 'STAFF_HAS_DUTIES');
    }
    await query(`DELETE FROM staff WHERE id = $1`, [req.params.id]);
    if (own.rows[0].user_id) {
      // Remove the staff login too; safe because the staff row is already gone.
      await query(`DELETE FROM users WHERE id = $1 AND role = 'partner' AND partner_type = 'staff'`, [
        own.rows[0].user_id,
      ]);
    }
    return ok(res, { id: req.params.id, deleted: true });
  }),
);

// ---------------------------------------------------------------- customers
router.get(
  '/customers',
  asyncHandler(async (_req, res) => {
    const { rows } = await query(`${CUSTOMER_SELECT} GROUP BY u.id ORDER BY u.created_at DESC`);
    return ok(res, rows.map(mapCustomer));
  }),
);

router.post(
  '/customers',
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const name = clean(body.name);
    const phone = clean(body.phone) || null;
    const email = clean(body.email).toLowerCase() || null;
    if (name.length < 2) throw badRequest('Customer name is required.');
    if (!phone && !email) throw badRequest('Provide a phone number or email for the customer login.');
    if (email && !isEmail(email)) throw badRequest('Enter a valid email address.');
    if (phone && !isPhone(phone)) throw badRequest('Enter a valid 10-digit phone number.');
    const password = String(body.password || '123456');
    if (password.length < 6) throw badRequest('Password must be at least 6 characters.');

    await assertContactFree({ email, phone });
    const hash = await bcrypt.hash(password, 10);
    const inserted = await query(
      `INSERT INTO users (role, name, phone, email, password_hash, city, address)
       VALUES ('customer', $1, $2, $3, $4, $5, $6) RETURNING id`,
      [name, phone, email, hash, clean(body.city) || 'Avanashi', clean(body.address) || null],
    );
    return ok(res, await fetchCustomerItem(inserted.rows[0].id), 201);
  }),
);

router.patch(
  '/customers/:id',
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const found = await query(`SELECT * FROM users WHERE id = $1 AND role = 'customer'`, [req.params.id]);
    const user = found.rows[0];
    if (!user) throw notFound('Customer not found.');

    let name = user.name;
    let phone = user.phone;
    let email = user.email;
    let city = user.city;
    let address = user.address;

    if (body.name !== undefined) {
      const next = clean(body.name);
      if (next.length < 2) throw badRequest('Customer name is required.');
      name = next;
    }
    if (body.phone !== undefined) {
      const next = clean(body.phone) || null;
      if (next && !isPhone(next)) throw badRequest('Enter a valid 10-digit phone number.');
      phone = next;
    }
    if (body.email !== undefined) {
      const next = clean(body.email).toLowerCase() || null;
      if (next && !isEmail(next)) throw badRequest('Enter a valid email address.');
      email = next;
    }
    if (!phone && !email) throw badRequest('Keep at least a phone number or email for the customer login.');
    if (body.city !== undefined) city = clean(body.city) || 'Avanashi';
    if (body.address !== undefined) address = clean(body.address) || null;

    await assertContactFree({ email, phone, excludeId: user.id });

    const sets = ['name = $1', 'phone = $2', 'email = $3', 'city = $4', 'address = $5'];
    const params = [name, phone, email, city, address];
    if (body.password) {
      const password = String(body.password);
      if (password.length < 6) throw badRequest('Password must be at least 6 characters.');
      sets.push(`password_hash = $${params.length + 1}`);
      params.push(await bcrypt.hash(password, 10));
    }
    params.push(user.id);
    await query(`UPDATE users SET ${sets.join(', ')} WHERE id = $${params.length}`, params);
    return ok(res, await fetchCustomerItem(user.id));
  }),
);

router.delete(
  '/customers/:id',
  asyncHandler(async (req, res) => {
    const deleted = await query(
      `DELETE FROM users WHERE id = $1 AND role = 'customer' RETURNING id`,
      [req.params.id],
    );
    if (!deleted.rows.length) throw notFound('Customer not found.');
    return ok(res, { id: req.params.id, deleted: true });
  }),
);

// -------------------------------------------------------- whatsapp templates
router.get(
  '/whatsapp-templates',
  asyncHandler(async (_req, res) => {
    const { rows } = await query(`${WA_SELECT} ORDER BY key`);
    return ok(res, rows.map(mapTemplate));
  }),
);

router.put(
  '/whatsapp-templates/:key',
  asyncHandler(async (req, res) => {
    const key = clean(req.params.key);
    if (!TEMPLATE_KEYS.includes(key)) throw badRequest('Unknown template key.');
    const body = clean(req.body?.body);
    if (body.length < 3) throw badRequest('Template message is too short.');
    const title = clean(req.body?.title);

    const { rows } = await query(
      `INSERT INTO whatsapp_templates (key, title, body, updated_at)
       VALUES ($1, COALESCE(NULLIF($2, ''), $1), $3, now())
       ON CONFLICT (key) DO UPDATE
         SET body = EXCLUDED.body,
             title = CASE WHEN $2 = '' THEN whatsapp_templates.title ELSE EXCLUDED.title END,
             updated_at = now()
       RETURNING key, title, body, updated_at`,
      [key, title, body],
    );
    return ok(res, mapTemplate(rows[0]));
  }),
);

// ----------------------------------------------------------- patient reports
router.get(
  '/patient-reports',
  asyncHandler(async (_req, res) => {
    const { rows } = await query(`${REPORT_SELECT} ORDER BY pr.created_at DESC`);
    return ok(res, rows.map(mapReport));
  }),
);

async function fetchAdminReport(id) {
  const { rows } = await query(`${REPORT_SELECT} WHERE pr.id = $1`, [id]);
  return rows[0] ? mapReport(rows[0]) : null;
}

async function resolveReportStaff(staffId, fallback = null) {
  const next = clean(staffId);
  if (!next) return fallback;
  if (!UUID_RE.test(next)) throw badRequest('Invalid staff member.');
  const s = await query(`SELECT id FROM staff WHERE id = $1`, [next]);
  if (!s.rows.length) throw badRequest('Selected staff member does not exist.');
  return next;
}

const reportHasDetail = (values) =>
  ['bp', 'sugar', 'temp', 'pulse', 'medicines', 'notes', 'photoNote'].some((key) => Boolean(clean(values[key])));

router.post(
  '/patient-reports',
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const bookingRef = clean(body.bookingId || body.bookingCode);
    if (!bookingRef) throw badRequest('Choose a booking.');
    const booking = await fetchBookingRowByRef(bookingRef);
    if (!booking) throw badRequest('Selected booking does not exist.');

    const staffId = await resolveReportStaff(body.staffId, booking.staff_id || null);
    const condition = clean(body.condition) || 'Stable';
    const values = {
      bp: clean(body.bp),
      sugar: clean(body.sugar),
      temp: clean(body.temp),
      pulse: clean(body.pulse),
      medicines: clean(body.medicines),
      notes: clean(body.notes),
      photoNote: clean(body.photoNote || body.photo_note),
    };
    if (!reportHasDetail(values)) {
      throw badRequest('Add at least one vitals reading, medicine or note for the report.');
    }

    const id = await withTransaction(async (client) => {
      const inserted = await client.query(
        `INSERT INTO patient_reports
           (booking_id, staff_id, condition, bp, sugar, temp, pulse, medicines, notes, photo_note)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
        [
          booking.id,
          staffId,
          condition,
          values.bp || null,
          values.sugar || null,
          values.temp || null,
          values.pulse || null,
          values.medicines || null,
          values.notes || null,
          values.photoNote || null,
        ],
      );
      await addBookingEvent(
        client,
        booking.id,
        'Patient Report Added',
        `Patient report added by Admin (${condition}).`,
        'Admin',
      );
      await notifyUser(
        client,
        booking.customer_id,
        `Booking ${booking.code}: patient report ready`,
        `${booking.service_name} • Condition: ${condition}. Open the booking to view the full report.`,
      );
      return inserted.rows[0].id;
    });

    return ok(res, await fetchAdminReport(id), 201);
  }),
);

router.patch(
  '/patient-reports/:id',
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const found = await query(`SELECT * FROM patient_reports WHERE id = $1`, [req.params.id]);
    const existing = found.rows[0];
    if (!existing) throw notFound('Patient report not found.');

    let bookingId = existing.booking_id;
    let booking = null;
    if (body.bookingId !== undefined) {
      const ref = clean(body.bookingId || body.bookingCode);
      if (!ref) throw badRequest('Choose a booking.');
      booking = await fetchBookingRowByRef(ref);
      if (!booking) throw badRequest('Selected booking does not exist.');
      bookingId = booking.id;
    }
    const bookingChanged = bookingId !== existing.booking_id;
    if (bookingChanged && !booking) booking = await fetchBookingRowByRef(bookingId);

    let staffId = existing.staff_id;
    if (body.staffId !== undefined) {
      const fallback = bookingChanged ? booking?.staff_id || null : existing.staff_id;
      staffId = await resolveReportStaff(body.staffId, fallback);
    } else if (bookingChanged) {
      staffId = booking?.staff_id || null;
    }

    const condition = body.condition !== undefined ? clean(body.condition) || 'Stable' : existing.condition;
    const values = {
      bp: body.bp !== undefined ? clean(body.bp) : existing.bp || '',
      sugar: body.sugar !== undefined ? clean(body.sugar) : existing.sugar || '',
      temp: body.temp !== undefined ? clean(body.temp) : existing.temp || '',
      pulse: body.pulse !== undefined ? clean(body.pulse) : existing.pulse || '',
      medicines: body.medicines !== undefined ? clean(body.medicines) : existing.medicines || '',
      notes: body.notes !== undefined ? clean(body.notes) : existing.notes || '',
      photoNote:
        body.photoNote !== undefined
          ? clean(body.photoNote)
          : body.photo_note !== undefined
            ? clean(body.photo_note)
            : existing.photo_note || '',
    };
    if (!reportHasDetail(values)) {
      throw badRequest('Add at least one vitals reading, medicine or note for the report.');
    }

    await withTransaction(async (client) => {
      await client.query(
        `UPDATE patient_reports
            SET booking_id = $1, staff_id = $2, condition = $3, bp = $4, sugar = $5, temp = $6,
                pulse = $7, medicines = $8, notes = $9, photo_note = $10
          WHERE id = $11`,
        [
          bookingId,
          staffId,
          condition,
          values.bp || null,
          values.sugar || null,
          values.temp || null,
          values.pulse || null,
          values.medicines || null,
          values.notes || null,
          values.photoNote || null,
          existing.id,
        ],
      );
      if (bookingChanged) {
        await addBookingEvent(
          client,
          bookingId,
          'Patient Report Added',
          `Patient report moved by Admin (${condition}).`,
          'Admin',
        );
        if (booking?.customer_id) {
          await notifyUser(
            client,
            booking.customer_id,
            `Booking ${booking.code}: patient report updated`,
            `${booking.service_name} • Condition: ${condition}.`,
          );
        }
      }
    });

    return ok(res, await fetchAdminReport(existing.id));
  }),
);

router.delete(
  '/patient-reports/:id',
  asyncHandler(async (req, res) => {
    const deleted = await query(`DELETE FROM patient_reports WHERE id = $1 RETURNING id`, [req.params.id]);
    if (!deleted.rows.length) throw notFound('Patient report not found.');
    return ok(res, { id: req.params.id, deleted: true });
  }),
);

// --------------------------------------------------------------- extra hours
router.get(
  '/extra-hours',
  asyncHandler(async (_req, res) => {
    const { rows } = await query(`${EXTRA_SELECT} ORDER BY ex.created_at DESC`);
    return ok(res, rows.map(mapExtraRequest));
  }),
);

const EXTRA_EDIT_SELECT = `
  SELECT ex.*, b.code AS booking_code, b.customer_id, b.vendor_id, b.staff_id AS booking_staff_id,
         b.price AS booking_price, b.total AS booking_total, b.extra_hours AS booking_extra_hours,
         b.extra_amount AS booking_extra_amount, b.status AS booking_status,
         s.name AS service_name, s.duration AS service_duration,
         st.name AS staff_name, st.user_id AS staff_user_id
    FROM extra_hour_requests ex
    JOIN bookings b ON b.id = ex.booking_id
    JOIN services s ON s.id = b.service_id
    LEFT JOIN staff st ON st.id = ex.staff_id
`;

router.post(
  '/extra-hours',
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const bookingRef = clean(body.bookingId || body.bookingCode);
    if (!bookingRef) throw badRequest('Choose a booking.');
    const booking = await fetchBookingRowByRef(bookingRef);
    if (!booking) throw badRequest('Selected booking does not exist.');

    let staffId = clean(body.staffId) || null;
    if (staffId) {
      if (!UUID_RE.test(staffId)) throw badRequest('Invalid staff member.');
      const s = await query(`SELECT id FROM staff WHERE id = $1`, [staffId]);
      if (!s.rows.length) throw badRequest('Selected staff member does not exist.');
    } else {
      staffId = booking.staff_id || null;
    }

    const hours = toInt(body.hours, 0);
    if (!Number.isFinite(hours) || hours < 1 || hours > 24) throw badRequest('Enter extra hours between 1 and 24.');
    const reason = clean(body.reason);
    if (reason.length < 3) throw badRequest('Enter a reason for the extra hours.');

    let hourlyRate;
    if (body.hourlyRate !== undefined && body.hourlyRate !== '' && body.hourlyRate !== null) {
      hourlyRate = toInt(body.hourlyRate, -1);
      if (!Number.isFinite(hourlyRate) || hourlyRate < 1) throw badRequest('Enter a valid hourly rate.');
    } else {
      hourlyRate = hourlyRateFor(booking.price, booking.duration);
    }
    const amount = hours * hourlyRate;

    const id = await withTransaction(async (client) => {
      const inserted = await client.query(
        `INSERT INTO extra_hour_requests (booking_id, staff_id, hours, reason, hourly_rate, amount)
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
        [booking.id, staffId, hours, reason, hourlyRate, amount],
      );
      await addBookingEvent(
        client,
        booking.id,
        'Extra Hours Requested',
        `${hours} extra hour(s) requested by Admin (₹${amount}). ${reason}`,
        'Admin',
      );
      await notifyUser(
        client,
        booking.customer_id,
        `Booking ${booking.code}: extra hours requested`,
        `${hours} extra hour(s) for ${booking.service_name} — awaiting approval.`,
      );
      return inserted.rows[0].id;
    });

    return ok(res, await fetchAdminExtraRequest(id), 201);
  }),
);

router.patch(
  '/extra-hours/:id',
  asyncHandler(async (req, res) => {
    const body = req.body || {};

    // Approve / reject decision flow (kept for the existing buttons).
    if (typeof body.approve === 'boolean') {
      await decideExtraRequest({
        requestId: req.params.id,
        approve: body.approve,
        decidedBy: req.user.id,
        actorName: 'Admin',
        scope: null,
        note: clean(body.note),
      });
      return ok(res, await fetchAdminExtraRequest(req.params.id));
    }

    const found = await query(`${EXTRA_EDIT_SELECT} WHERE ex.id = $1`, [req.params.id]);
    const existing = found.rows[0];
    if (!existing) throw notFound('Extra hours request not found.');

    let staffId = existing.staff_id;
    if (body.staffId !== undefined) {
      const next = clean(body.staffId) || null;
      if (next) {
        if (!UUID_RE.test(next)) throw badRequest('Invalid staff member.');
        const s = await query(`SELECT id FROM staff WHERE id = $1`, [next]);
        if (!s.rows.length) throw badRequest('Selected staff member does not exist.');
      }
      staffId = next;
    }

    let hours = toNum(existing.hours);
    if (body.hours !== undefined) {
      hours = toInt(body.hours, 0);
      if (!Number.isFinite(hours) || hours < 1 || hours > 24) {
        throw badRequest('Enter extra hours between 1 and 24.');
      }
    }

    let hourlyRate = toNum(existing.hourly_rate);
    if (body.hourlyRate !== undefined) {
      hourlyRate = toInt(body.hourlyRate, -1);
      if (!Number.isFinite(hourlyRate) || hourlyRate < 1) throw badRequest('Enter a valid hourly rate.');
    }

    let reason = existing.reason;
    if (body.reason !== undefined) {
      reason = clean(body.reason);
      if (reason.length < 3) throw badRequest('Enter a reason for the extra hours.');
    }

    let status = existing.status;
    if (body.status !== undefined) {
      const next = clean(body.status);
      if (!['Pending', 'Approved', 'Rejected'].includes(next)) throw badRequest('Invalid request status.');
      status = next;
    }

    const amount = hours * hourlyRate;
    const oldHours = existing.status === 'Approved' ? toNum(existing.hours) : 0;
    const oldAmount = existing.status === 'Approved' ? toNum(existing.amount) : 0;
    const newHours = status === 'Approved' ? hours : 0;
    const newAmount = status === 'Approved' ? amount : 0;
    const diffHours = newHours - oldHours;
    const diffAmount = newAmount - oldAmount;
    const statusChanged = status !== existing.status;
    const amountsChanged = diffHours !== 0 || diffAmount !== 0;

    await withTransaction(async (client) => {
      let decidedAt = existing.decided_at;
      let decidedBy = existing.decided_by;
      if (status === 'Pending') {
        decidedAt = null;
        decidedBy = null;
      } else if (existing.status === 'Pending') {
        decidedAt = new Date();
        decidedBy = req.user.id;
      }

      await client.query(
        `UPDATE extra_hour_requests
            SET staff_id = $1, hours = $2, reason = $3, hourly_rate = $4, amount = $5,
                status = $6, decided_at = $7, decided_by = $8
          WHERE id = $9`,
        [staffId, hours, reason, hourlyRate, amount, status, decidedAt, decidedBy, existing.id],
      );

      if (amountsChanged) {
        await client.query(
          `UPDATE bookings
              SET extra_hours = GREATEST(0, extra_hours + $1),
                  extra_amount = GREATEST(0, extra_amount + $2),
                  total = GREATEST(0, total + $2),
                  updated_at = now()
            WHERE id = $3`,
          [diffHours, diffAmount, existing.booking_id],
        );
      }

      if (statusChanged || amountsChanged) {
        const note = statusChanged
          ? `Extra hours request ${existing.status} → ${status} by Admin. ${hours} hour(s) at ₹${hourlyRate}/hr (₹${amount}).`
          : `Extra hours updated by Admin: ${hours} hour(s) at ₹${hourlyRate}/hr (₹${amount}).`;
        await addBookingEvent(client, existing.booking_id, `Extra Hours ${status}`, note, 'Admin');
        if (statusChanged) {
          await notifyUser(
            client,
            existing.customer_id,
            `Booking ${existing.booking_code}: extra hours ${status.toLowerCase()}`,
            status === 'Approved'
              ? `${hours} extra hour(s) added for ${existing.service_name}. Additional ₹${amount} was added to your booking total.`
              : `${hours} extra hour(s) request for ${existing.service_name} is now ${status}.`,
          );
        }
        if (existing.staff_user_id && (statusChanged || amountsChanged)) {
          await notifyUser(
            client,
            existing.staff_user_id,
            `Extra hours ${status.toLowerCase()} • ${existing.booking_code}`,
            `${hours} extra hour(s) for ${existing.service_name} — ${status}.`,
          );
        }
      }
    });

    return ok(res, await fetchAdminExtraRequest(existing.id));
  }),
);

router.delete(
  '/extra-hours/:id',
  asyncHandler(async (req, res) => {
    const found = await query(`${EXTRA_EDIT_SELECT} WHERE ex.id = $1`, [req.params.id]);
    const existing = found.rows[0];
    if (!existing) throw notFound('Extra hours request not found.');

    await withTransaction(async (client) => {
      if (existing.status === 'Approved') {
        await client.query(
          `UPDATE bookings
              SET extra_hours = GREATEST(0, extra_hours - $1),
                  extra_amount = GREATEST(0, extra_amount - $2),
                  total = GREATEST(0, total - $2),
                  updated_at = now()
            WHERE id = $3`,
          [existing.hours, existing.amount, existing.booking_id],
        );
      }
      await client.query(`DELETE FROM extra_hour_requests WHERE id = $1`, [existing.id]);
      await addBookingEvent(
        client,
        existing.booking_id,
        'Extra Hours Removed',
        `Extra hours request removed by Admin (${existing.hours} hour(s), ₹${existing.amount}).`,
        'Admin',
      );
      await notifyUser(
        client,
        existing.customer_id,
        `Booking ${existing.booking_code}: extra hours request removed`,
        `The ${existing.hours} extra hour(s) request for ${existing.service_name} was removed by the admin.`,
      );
    });

    return ok(res, { id: existing.id, deleted: true });
  }),
);
