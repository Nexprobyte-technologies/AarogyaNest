import { Router } from '../http/router.js';
import { BOOKING_SELECT, addBookingEvent, fetchBookingRowByRef, notifyUser } from '../services/bookings.js';
import { query, withTransaction } from '../db/pool.js';
import { authenticate, requireStaff } from '../middleware/auth.js';
import { asyncHandler, badRequest, conflict, forbidden, notFound, ok } from '../utils/http.js';
import { mapBooking, mapExtraRequest, mapReport, mapStaff } from '../utils/serializers.js';
import { clean, hourlyRateFor, toInt, toNum } from '../utils/values.js';

export const router = Router();
router.use(authenticate, requireStaff);

/** Staff responses never include money fields. */
const STAFF_VIEW = { hidePayment: true };

async function loadOwnBooking(req) {
  const row = await fetchBookingRowByRef(req.params.id);
  if (!row) throw notFound('Booking not found.');
  return row;
}

function assertAssigned(req, row) {
  if (!row.staff_id || row.staff_id !== req.staff.id) {
    throw forbidden('This duty is not assigned to you.');
  }
}

// ------------------------------------------------------------------ profile
router.get(
  '/me',
  asyncHandler(async (req, res) => {
    const [duties, completed, pendingExtra] = await Promise.all([
      query(
        `SELECT count(*)::int AS n FROM bookings WHERE staff_id = $1 AND status NOT IN ('Completed','Cancelled')`,
        [req.staff.id],
      ),
      query(`SELECT count(*)::int AS n FROM bookings WHERE staff_id = $1 AND status = 'Completed'`, [req.staff.id]),
      query(
        `SELECT count(*)::int AS n FROM extra_hour_requests WHERE staff_id = $1 AND status = 'Pending'`,
        [req.staff.id],
      ),
    ]);
    return ok(res, {
      staff: mapStaff(req.staff),
      stats: {
        duties: duties.rows[0].n,
        completed: completed.rows[0].n,
        pendingExtra: pendingExtra.rows[0].n,
      },
      subscriptionRequired: false,
    });
  }),
);

router.patch(
  '/availability',
  asyncHandler(async (req, res) => {
    const available = Boolean(req.body?.available);
    const { rows } = await query(
      `UPDATE staff SET available = $1, status = $2 WHERE id = $3 RETURNING *`,
      [available, available ? 'Available' : 'On Duty', req.staff.id],
    );
    return ok(res, mapStaff({ ...rows[0], vendor_company: req.staff.vendor_company }));
  }),
);

// ------------------------------------------------- available work and duties
router.get(
  '/works',
  asyncHandler(async (_req, res) => {
    const { rows } = await query(
      `${BOOKING_SELECT}
        WHERE b.status = 'Booked' AND b.staff_id IS NULL
        ORDER BY b.scheduled_date ASC, b.created_at ASC`,
    );
    return ok(res, rows.map((r) => mapBooking(r, STAFF_VIEW)));
  }),
);

router.get(
  '/duties',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `${BOOKING_SELECT}
        WHERE b.staff_id = $1 AND b.status NOT IN ('Completed', 'Cancelled')
        ORDER BY b.scheduled_date ASC, b.created_at ASC`,
      [req.staff.id],
    );
    return ok(res, rows.map((r) => mapBooking(r, STAFF_VIEW)));
  }),
);

router.get(
  '/completed',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `${BOOKING_SELECT}
        WHERE b.staff_id = $1 AND b.status = 'Completed'
        ORDER BY COALESCE(b.punched_out_at, b.updated_at) DESC`,
      [req.staff.id],
    );
    return ok(res, rows.map((r) => mapBooking(r, STAFF_VIEW)));
  }),
);

// ---------------------------------------------------------- duty transitions
router.post(
  '/duties/:id/accept',
  asyncHandler(async (req, res) => {
    const row = await loadOwnBooking(req);
    if (row.status !== 'Booked' || row.staff_id) {
      throw conflict('This work is no longer available.', 'WORK_UNAVAILABLE');
    }

    await withTransaction(async (client) => {
      const updated = await client.query(
        `UPDATE bookings SET staff_id = $1, status = 'Staff Assigned', updated_at = now()
          WHERE id = $2 AND status = 'Booked' AND staff_id IS NULL RETURNING id`,
        [req.staff.id, row.id],
      );
      if (!updated.rows.length) throw conflict('This work was just taken by another staff member.', 'WORK_UNAVAILABLE');
      await addBookingEvent(client, row.id, 'Staff Assigned', `${req.staff.name} accepted the work.`, req.staff.name);
      await notifyUser(client, row.customer_id, `Booking ${row.code}: staff assigned`, `${req.staff.name} will serve you for ${row.service_name}.`);
    });

    const fresh = await fetchBookingRowByRef(row.id);
    return ok(res, mapBooking(fresh, STAFF_VIEW));
  }),
);

router.post(
  '/duties/:id/punch-in',
  asyncHandler(async (req, res) => {
    const row = await loadOwnBooking(req);
    assertAssigned(req, row);
    if (!['Staff Assigned', 'Booked'].includes(row.status)) {
      throw badRequest(`Cannot punch in while the duty is "${row.status}".`);
    }
    await withTransaction(async (client) => {
      await client.query(
        `UPDATE bookings SET status = 'On the Way', punched_in_at = COALESCE(punched_in_at, now()), updated_at = now() WHERE id = $1`,
        [row.id],
      );
      await addBookingEvent(client, row.id, 'On the Way', `${req.staff.name} punched in and is on the way.`, req.staff.name);
      await notifyUser(client, row.customer_id, `Booking ${row.code}: on the way`, `${req.staff.name} has started the visit.`);
    });
    return ok(res, mapBooking(await fetchBookingRowByRef(row.id), STAFF_VIEW));
  }),
);

router.post(
  '/duties/:id/start',
  asyncHandler(async (req, res) => {
    const row = await loadOwnBooking(req);
    assertAssigned(req, row);
    if (!['Staff Assigned', 'On the Way', 'Booked'].includes(row.status)) {
      throw badRequest(`Cannot start service while the duty is "${row.status}".`);
    }
    await withTransaction(async (client) => {
      await client.query(
        `UPDATE bookings SET status = 'In Service', punched_in_at = COALESCE(punched_in_at, now()), updated_at = now() WHERE id = $1`,
        [row.id],
      );
      await addBookingEvent(client, row.id, 'In Service', `${req.staff.name} started the service.`, req.staff.name);
      await notifyUser(client, row.customer_id, `Booking ${row.code}: service started`, `${row.service_name} is in progress.`);
    });
    return ok(res, mapBooking(await fetchBookingRowByRef(row.id), STAFF_VIEW));
  }),
);

router.post(
  '/duties/:id/punch-out',
  asyncHandler(async (req, res) => {
    const row = await loadOwnBooking(req);
    assertAssigned(req, row);
    if (row.status === 'Completed') throw badRequest('This duty is already completed.');
    if (row.status === 'Cancelled') throw badRequest('This duty was cancelled.');
    await withTransaction(async (client) => {
      await client.query(
        `UPDATE bookings SET status = 'Completed', punched_out_at = now(),
                punched_in_at = COALESCE(punched_in_at, now()), updated_at = now() WHERE id = $1`,
        [row.id],
      );
      await addBookingEvent(client, row.id, 'Completed', `${req.staff.name} punched out and completed the service.`, req.staff.name);
      await notifyUser(client, row.customer_id, `Booking ${row.code} completed`, `${row.service_name} was completed. Thank you for choosing Trunestt.`);
    });
    return ok(res, mapBooking(await fetchBookingRowByRef(row.id), STAFF_VIEW));
  }),
);

router.post(
  '/duties/:id/release',
  asyncHandler(async (req, res) => {
    const row = await loadOwnBooking(req);
    assertAssigned(req, row);
    if (row.status === 'Completed') throw badRequest('Completed duties cannot be released.');
    await withTransaction(async (client) => {
      await client.query(
        `UPDATE bookings SET staff_id = NULL, status = 'Booked', punched_in_at = NULL, punched_out_at = NULL, updated_at = now() WHERE id = $1`,
        [row.id],
      );
      await addBookingEvent(client, row.id, 'Booked', `${req.staff.name} released the work back to the pool.`, req.staff.name);
      await notifyUser(client, row.customer_id, `Booking ${row.code}: staff reassignment`, `We are assigning another staff member for ${row.service_name}.`);
    });
    return ok(res, mapBooking(await fetchBookingRowByRef(row.id), STAFF_VIEW));
  }),
);

// ---------------------------------------------------------- patient reports
const REPORT_SELECT = `
  SELECT pr.*, b.code AS booking_code, s.name AS service_name, st.name AS staff_name
    FROM patient_reports pr
    JOIN bookings b ON b.id = pr.booking_id
    JOIN services s ON s.id = b.service_id
    LEFT JOIN staff st ON st.id = pr.staff_id
`;

router.get(
  '/reports',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `${REPORT_SELECT} WHERE pr.staff_id = $1 ORDER BY pr.created_at DESC`,
      [req.staff.id],
    );
    return ok(res, rows.map(mapReport));
  }),
);

router.post(
  '/duties/:id/reports',
  asyncHandler(async (req, res) => {
    const row = await loadOwnBooking(req);
    assertAssigned(req, row);
    if (row.status === 'Cancelled') throw badRequest('Cannot add a report to a cancelled booking.');

    const body = req.body || {};
    const condition = clean(body.condition) || 'Stable';
    const notes = clean(body.notes);
    const medicines = clean(body.medicines);
    if (!notes && !medicines && !clean(body.bp) && !clean(body.sugar) && !clean(body.temp) && !clean(body.pulse)) {
      throw badRequest('Add at least one vitals reading, medicine or note for the report.');
    }

    const inserted = await query(
      `INSERT INTO patient_reports (booking_id, staff_id, condition, bp, sugar, temp, pulse, medicines, notes, photo_note)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
      [
        row.id,
        req.staff.id,
        condition,
        clean(body.bp),
        clean(body.sugar),
        clean(body.temp),
        clean(body.pulse),
        medicines,
        notes,
        clean(body.photoNote),
      ],
    );

    await withTransaction(async (client) => {
      await addBookingEvent(client, row.id, 'Report Added', `${req.staff.name} added a patient report.`, req.staff.name);
      await notifyUser(client, row.customer_id, `Patient report ready • ${row.code}`, `${row.service_name}: condition ${condition}.`);
    });

    const { rows } = await query(`${REPORT_SELECT} WHERE pr.id = $1`, [inserted.rows[0].id]);
    return ok(res, mapReport(rows[0]), 201);
  }),
);

// -------------------------------------------------------------- extra hours
const EXTRA_SELECT = `
  SELECT ex.*, b.code AS booking_code, s.name AS service_name, st.name AS staff_name
    FROM extra_hour_requests ex
    JOIN bookings b ON b.id = ex.booking_id
    JOIN services s ON s.id = b.service_id
    LEFT JOIN staff st ON st.id = ex.staff_id
`;

router.get(
  '/extra-hours',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `${EXTRA_SELECT} WHERE ex.staff_id = $1 ORDER BY ex.created_at DESC`,
      [req.staff.id],
    );
    return ok(res, rows.map(mapExtraRequest));
  }),
);

router.post(
  '/duties/:id/extra-hours',
  asyncHandler(async (req, res) => {
    const row = await loadOwnBooking(req);
    assertAssigned(req, row);
    if (row.status === 'Cancelled') throw badRequest('Cannot request extra hours for a cancelled booking.');

    const hours = toInt(req.body?.hours, 0);
    const reason = clean(req.body?.reason);
    if (hours < 1 || hours > 12) throw badRequest('Extra hours must be between 1 and 12.');
    if (reason.length < 3) throw badRequest('Add a reason for the extra hours.');

    const pending = await query(
      `SELECT 1 FROM extra_hour_requests WHERE booking_id = $1 AND status = 'Pending'`,
      [row.id],
    );
    if (pending.rows.length) {
      throw conflict('An extra hours request is already pending approval for this booking.', 'EXTRA_PENDING');
    }

    const hourlyRate = hourlyRateFor(row.price, row.duration);
    const amount = hourlyRate * hours;

    const inserted = await query(
      `INSERT INTO extra_hour_requests (booking_id, staff_id, hours, reason, hourly_rate, amount)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
      [row.id, req.staff.id, hours, reason, hourlyRate, amount],
    );

    const { rows } = await query(`${EXTRA_SELECT} WHERE ex.id = $1`, [inserted.rows[0].id]);
    return ok(
      res,
      {
        ...mapExtraRequest(rows[0]),
        // Staff see the amount for their own request, but never booking payment details.
        message: `Extra hours request sent for approval. Amount: ₹${amount.toLocaleString('en-IN')}.`,
      },
      201,
    );
  }),
);
