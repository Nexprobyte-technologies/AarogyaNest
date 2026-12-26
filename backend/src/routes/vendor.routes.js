import { Router } from '../http/router.js';
import { query, withTransaction } from '../db/pool.js';
import {
  authenticate,
  requireVendor,
  requireVendorSubscription,
} from '../middleware/auth.js';
import {
  BOOKING_SELECT,
  addBookingEvent,
  fetchBookingRowByRef,
  notifyUser,
  processPayment,
} from '../services/bookings.js';
import { EXTRA_SELECT, decideExtraRequest } from '../services/extraHours.js';
import {
  ApiError,
  asyncHandler,
  badRequest,
  conflict,
  forbidden,
  notFound,
  ok,
} from '../utils/http.js';
import {
  mapBooking,
  mapExtraRequest,
  mapPayment,
  mapPlan,
  mapReport,
  mapStaff,
  mapVendor,
  subscriptionLive,
} from '../utils/serializers.js';
import { clean, toBool, toNum } from '../utils/values.js';

export const router = Router();
router.use(authenticate);

const asVendor = (req) => ({ vendor: mapVendor(req.vendor), locked: !subscriptionLive(req.vendor) });

async function fetchVendorProfile(userId) {
  const { rows } = await query(
    `SELECT v.*, u.name AS owner_name, u.email AS owner_email, u.phone AS owner_phone,
            (SELECT count(*)::int FROM staff s WHERE s.vendor_id = v.id) AS staff_count
       FROM vendors v JOIN users u ON u.id = v.user_id WHERE v.user_id = $1`,
    [userId],
  );
  return mapVendor(rows[0]);
}

const SUB_PAYMENT_SELECT = `
  SELECT p.*, v.company AS vendor_company
    FROM payments p LEFT JOIN vendors v ON v.id = p.vendor_id
`;

async function subscriptionState(req) {
  const [payments, plans] = await Promise.all([
    query(`${SUB_PAYMENT_SELECT} WHERE p.vendor_id = $1 AND p.kind = 'subscription' ORDER BY p.created_at DESC`, [
      req.vendor.id,
    ]),
    query(`SELECT * FROM vendor_plans ORDER BY sort_order, price`),
  ]);
  return {
    ...asVendor(req),
    plans: plans.rows.map(mapPlan),
    payments: payments.rows.map(mapPayment),
  };
}

// ---------------------------------------------------------- profile / plans
router.get(
  '/me',
  requireVendor,
  asyncHandler(async (req, res) => ok(res, await subscriptionState(req))),
);

router.get(
  '/subscription',
  requireVendor,
  asyncHandler(async (req, res) => ok(res, await subscriptionState(req))),
);

/** Demo payment for a vendor plan (UPI or Card). Activates the subscription. */
router.post(
  '/subscription',
  requireVendor,
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const planId = clean(body.planId || body.plan);
    const method = clean(body.paymentMethod || body.method) || 'UPI';
    if (!['UPI', 'Card'].includes(method)) {
      throw badRequest('Vendor subscriptions can be paid by UPI or Card.');
    }

    const planRes = await query(`SELECT * FROM vendor_plans WHERE id = $1 OR lower(name) = lower($1)`, [planId]);
    const plan = planRes.rows[0];
    if (!plan) throw notFound('Subscription plan not found.');

    const payment = processPayment(method, body.paymentDetails || {});
    const live = subscriptionLive(req.vendor);
    const base = live ? new Date(req.vendor.subscription_expires_at) : new Date();
    const days = plan.months === 12 ? 365 : plan.months * 30;
    const expiresAt = new Date(base.getTime() + days * 86_400_000);

    const paymentRow = await withTransaction(async (client) => {
      await client.query(
        `UPDATE vendors
            SET plan = $1, subscription_active = true, subscription_expires_at = $2
          WHERE id = $3`,
        [plan.name, expiresAt.toISOString(), req.vendor.id],
      );
      const inserted = await client.query(
        `INSERT INTO payments (vendor_id, kind, method, amount, status, reference, plan_name)
         VALUES ($1, 'subscription', $2, $3, 'paid', $4, $5) RETURNING id`,
        [req.vendor.id, payment.method, plan.price, payment.reference, plan.name],
      );
      return inserted.rows[0].id;
    });

    const vendor = await fetchVendorProfile(req.user.id);
    const pay = await query(`${SUB_PAYMENT_SELECT} WHERE p.id = $1`, [paymentRow]);

    return ok(
      res,
      {
        vendor,
        payment: pay.rows[0] ? mapPayment(pay.rows[0]) : null,
        locked: false,
        message: `${plan.name} plan is active until ${expiresAt.toLocaleDateString('en-IN')}. Payment ID: ${payment.reference}. Bookings are now unlocked.`,
      },
      201,
    );
  }),
);

/** Demo helper: expire the subscription immediately to preview the lock. */
router.post(
  '/subscription/expire',
  requireVendor,
  asyncHandler(async (req, res) => {
    await query(
      `UPDATE vendors SET subscription_active = false, subscription_expires_at = now() - interval '1 second' WHERE id = $1`,
      [req.vendor.id],
    );
    const vendor = await fetchVendorProfile(req.user.id);
    return ok(res, {
      vendor,
      locked: true,
      message: 'Subscription expired. Bookings and staff management are locked until you subscribe again.',
    });
  }),
);

// --------------------------------------------------------------- dashboard
router.get(
  '/dashboard',
  requireVendorSubscription,
  asyncHandler(async (req, res) => {
    const vendorId = req.vendor.id;
    const [staffCount, agg, activeCount, recent] = await Promise.all([
      query(`SELECT count(*)::int AS n FROM staff WHERE vendor_id = $1`, [vendorId]),
      query(
        `SELECT count(*) FILTER (WHERE vendor_id = $1 OR vendor_id IS NULL)::int AS visible_bookings,
                COALESCE(SUM(total) FILTER (WHERE vendor_id = $1 AND status <> 'Cancelled'), 0)::int AS total_value
           FROM bookings`,
        [vendorId],
      ),
      query(
        `SELECT count(*)::int AS n FROM bookings
          WHERE (vendor_id = $1 OR vendor_id IS NULL)
            AND status NOT IN ('Completed', 'Cancelled')`,
        [vendorId],
      ),
      query(`${BOOKING_SELECT} WHERE b.vendor_id = $1 OR b.vendor_id IS NULL ORDER BY b.created_at DESC LIMIT 8`, [vendorId]),
    ]);

    return ok(res, {
      vendor: mapVendor(req.vendor),
      stats: {
        staffCount: staffCount.rows[0].n,
        bookings: agg.rows[0].visible_bookings,
        activeBookings: activeCount.rows[0].n,
        totalBookingValue: agg.rows[0].total_value,
      },
      recentBookings: recent.rows.map((r) => mapBooking(r)),
    });
  }),
);

// ---------------------------------------------------------------- bookings
router.get(
  '/bookings',
  requireVendorSubscription,
  asyncHandler(async (req, res) => {
    // Own bookings + the unassigned pool the vendor can claim.
    const { rows } = await query(
      `${BOOKING_SELECT}
        WHERE b.vendor_id = $1 OR b.vendor_id IS NULL
        ORDER BY b.created_at DESC`,
      [req.vendor.id],
    );
    return ok(res, rows.map((r) => mapBooking(r)));
  }),
);

router.patch(
  '/bookings/:id/assign',
  requireVendorSubscription,
  asyncHandler(async (req, res) => {
    const row = await fetchBookingRowByRef(req.params.id);
    if (!row) throw notFound('Booking not found.');
    if (row.vendor_id && row.vendor_id !== req.vendor.id) {
      throw forbidden('This booking belongs to another vendor.');
    }
    if (row.status === 'Completed' || row.status === 'Cancelled') {
      throw badRequest(`Cannot assign staff to a ${row.status.toLowerCase()} booking.`);
    }

    const staffId = clean(req.body?.staffId) || null;
    let staffRow = null;
    if (staffId) {
      const staffRes = await query(`SELECT * FROM staff WHERE id = $1`, [staffId]);
      staffRow = staffRes.rows[0];
      if (!staffRow) throw badRequest('Selected staff member was not found.');
      if (staffRow.vendor_id !== req.vendor.id) {
        throw forbidden('You can only assign staff who belong to your company.');
      }
      if (staffRow.status === 'Inactive') throw badRequest('Selected staff member is inactive.');
    }

    await withTransaction(async (client) => {
      const nextStatus = staffRow
        ? ['Booked', 'Staff Assigned'].includes(row.status)
          ? 'Staff Assigned'
          : row.status
        : row.status === 'Staff Assigned'
          ? 'Booked'
          : row.status;

      await client.query(
        `UPDATE bookings
            SET vendor_id = $1, staff_id = $2, status = $3, updated_at = now()
          WHERE id = $4`,
        [req.vendor.id, staffId, nextStatus, row.id],
      );

      const note = staffRow
        ? `Assigned to ${staffRow.name} by ${req.vendor.company}.`
        : `Staff assignment cleared by ${req.vendor.company}.`;
      await addBookingEvent(client, row.id, nextStatus, note, req.vendor.company);

      await notifyUser(
        client,
        row.customer_id,
        staffRow ? `Booking ${row.code}: staff assigned` : `Booking ${row.code}: staff reassigned`,
        staffRow
          ? `${staffRow.name} from ${req.vendor.company} will serve ${row.service_name}.`
          : `We are assigning a new staff member for ${row.service_name}.`,
      );
      if (staffRow?.user_id) {
        await notifyUser(
          client,
          staffRow.user_id,
          `New duty assigned • ${row.code}`,
          `${row.service_name} • ${row.scheduled_date} ${row.scheduled_time} • ${row.address}`,
        );
      }
    });

    return ok(res, mapBooking(await fetchBookingRowByRef(row.id)));
  }),
);

// ------------------------------------------------------------------- staff
router.get(
  '/staff',
  requireVendor,
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `SELECT s.*, v.company AS vendor_company, u.email AS email
         FROM staff s
         LEFT JOIN vendors v ON v.id = s.vendor_id
         LEFT JOIN users u ON u.id = s.user_id
        WHERE s.vendor_id = $1
        ORDER BY s.created_at DESC`,
      [req.vendor.id],
    );
    return ok(res, rows.map(mapStaff));
  }),
);

router.post(
  '/staff',
  requireVendorSubscription,
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const name = clean(body.name);
    if (name.length < 2) throw badRequest('Enter the staff member name.');
    const phone = clean(body.phone) || null;
    const skill = clean(body.skill) || 'Home Care';
    const experience = clean(body.experience || body.exp) || '1 yr';

    const { rows } = await query(
      `INSERT INTO staff (vendor_id, name, phone, skill, experience)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [req.vendor.id, name, phone, skill, experience],
    );
    return ok(res, mapStaff({ ...rows[0], vendor_company: req.vendor.company }), 201);
  }),
);

router.patch(
  '/staff/:id',
  requireVendorSubscription,
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const sets = [];
    const params = [];
    const set = (col, val) => {
      params.push(val);
      sets.push(`${col} = $${params.length}`);
    };
    if (body.name !== undefined) {
      if (clean(body.name).length < 2) throw badRequest('Enter the staff member name.');
      set('name', clean(body.name));
    }
    if (body.phone !== undefined) set('phone', clean(body.phone) || null);
    if (body.skill !== undefined) set('skill', clean(body.skill) || 'Home Care');
    if (body.experience !== undefined) set('experience', clean(body.experience) || '1 yr');
    if (body.available !== undefined) {
      const available = toBool(body.available);
      set('available', available);
      set('status', available ? 'Available' : 'On Duty');
    } else if (body.status !== undefined) {
      if (!['Available', 'On Duty', 'Inactive'].includes(body.status)) throw badRequest('Invalid staff status.');
      set('status', body.status);
    }
    if (!sets.length) throw badRequest('Nothing to update.');

    params.push(req.params.id, req.vendor.id);
    const { rows } = await query(
      `UPDATE staff SET ${sets.join(', ')} WHERE id = $${params.length - 1} AND vendor_id = $${params.length}
       RETURNING *`,
      params,
    );
    if (!rows[0]) throw notFound('Staff member not found in your company.');
    return ok(res, mapStaff({ ...rows[0], vendor_company: req.vendor.company }));
  }),
);

router.delete(
  '/staff/:id',
  requireVendorSubscription,
  asyncHandler(async (req, res) => {
    const own = await query(`SELECT id, name FROM staff WHERE id = $1 AND vendor_id = $2`, [
      req.params.id,
      req.vendor.id,
    ]);
    if (!own.rows[0]) throw notFound('Staff member not found in your company.');

    const active = await query(
      `SELECT count(*)::int AS n FROM bookings
        WHERE staff_id = $1 AND status NOT IN ('Completed', 'Cancelled')`,
      [req.params.id],
    );
    if (active.rows[0].n > 0) {
      throw conflict('This staff member has active duties. Reassign or complete them first.', 'STAFF_HAS_DUTIES');
    }
    await query(`DELETE FROM staff WHERE id = $1`, [req.params.id]);
    return ok(res, { id: req.params.id, deleted: true });
  }),
);

// ---------------------------------------------------------------- earnings
router.get(
  '/earnings',
  requireVendorSubscription,
  asyncHandler(async (req, res) => {
    const [bookings, payments] = await Promise.all([
      query(
        `${BOOKING_SELECT} WHERE b.vendor_id = $1 AND b.status <> 'Cancelled' ORDER BY b.created_at DESC`,
        [req.vendor.id],
      ),
      query(
        `SELECT p.*, v.company AS vendor_company FROM payments p
           LEFT JOIN vendors v ON v.id = p.vendor_id
          WHERE p.vendor_id = $1 ORDER BY p.created_at DESC`,
        [req.vendor.id],
      ),
    ]);
    const items = bookings.rows.map((r) => mapBooking(r));
    const total = items.reduce((sum, b) => sum + toNum(b.total), 0);
    const completedTotal = items
      .filter((b) => b.status === 'Completed')
      .reduce((sum, b) => sum + toNum(b.total), 0);

    return ok(res, {
      total,
      completedTotal,
      count: items.length,
      items,
      payments: payments.rows.map(mapPayment),
    });
  }),
);

// ---------------------------------------------------------- patient reports
router.get(
  '/reports',
  requireVendor,
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `SELECT pr.*, b.code AS booking_code, s.name AS service_name, st.name AS staff_name
         FROM patient_reports pr
         JOIN bookings b ON b.id = pr.booking_id
         JOIN services s ON s.id = b.service_id
         LEFT JOIN staff st ON st.id = pr.staff_id
        WHERE st.vendor_id = $1
        ORDER BY pr.created_at DESC`,
      [req.vendor.id],
    );
    return ok(res, rows.map(mapReport));
  }),
);

// ------------------------------------------------------------- extra hours
router.get(
  '/extra-hours',
  requireVendor,
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `${EXTRA_SELECT} WHERE b.vendor_id = $1 ORDER BY ex.created_at DESC`,
      [req.vendor.id],
    );
    return ok(res, rows.map(mapExtraRequest));
  }),
);

router.patch(
  '/extra-hours/:id',
  requireVendor,
  asyncHandler(async (req, res) => {
    const approve = req.body?.approve;
    if (typeof approve !== 'boolean') throw badRequest('Send { approve: true } or { approve: false }.');

    await decideExtraRequest({
      requestId: req.params.id,
      approve,
      decidedBy: req.user.id,
      actorName: `${req.vendor.company} (Vendor)`,
      scope: { vendorId: req.vendor.id },
      note: clean(req.body?.note),
    });

    const row = await query(`${EXTRA_SELECT} WHERE ex.id = $1`, [req.params.id]);
    return ok(res, mapExtraRequest(row.rows[0]));
  }),
);
