import { Router } from '../http/router.js';
import { query, withTransaction } from '../db/pool.js';
import { authenticate } from '../middleware/auth.js';
import {
  BOOKING_SELECT,
  addBookingEvent,
  bookingAccess,
  fetchBookingRow,
  fetchBookingRowByRef,
  generateBookingCode,
  localDateString,
  notifyUser,
  platformFee,
  processPayment,
} from '../services/bookings.js';
import { ApiError, asyncHandler, badRequest, forbidden, notFound, ok } from '../utils/http.js';
import { mapBooking, subscriptionLive } from '../utils/serializers.js';
import { clean, toNum } from '../utils/values.js';

export const router = Router();
router.use(authenticate);

const STAFF_PREFERENCES = ['Any', 'Male', 'Female'];
const NEXT_STATUSES = ['Booked', 'Staff Assigned', 'On the Way', 'In Service', 'Completed', 'Cancelled'];

function assertVendorSubscription(req) {
  if (req.user.role === 'partner' && req.user.partner_type === 'vendor' && !subscriptionLive(req.vendor)) {
    throw new ApiError(
      402,
      'SUBSCRIPTION_REQUIRED',
      'Your vendor subscription is not active. Subscribe to unlock bookings.',
    );
  }
}

// ---------------------------------------------------- customer: create booking
router.post(
  '/',
  asyncHandler(async (req, res) => {
    if (req.user.role !== 'customer') throw forbidden('Only customers can create bookings.');
    const body = req.body || {};

    const serviceId = clean(body.serviceId);
    const date = clean(body.date);
    const time = clean(body.time) || '10:00 AM';
    const address = clean(body.address);
    const staffPreference = clean(body.staffPreference) || 'Any';
    const paymentMethod = clean(body.paymentMethod) || 'UPI';

    if (!serviceId) throw badRequest('Choose a service to book.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw badRequest('Choose a valid date.');
    if (date < localDateString()) throw badRequest('Choose today or a future date.');
    if (address.length < 5) throw badRequest('Enter your full service address.');
    if (!STAFF_PREFERENCES.includes(staffPreference)) throw badRequest('Invalid staff preference.');

    const payment = processPayment(paymentMethod, body.paymentDetails || {});

    const serviceRes = await query(
      `SELECT s.id, s.name, s.price, s.active, s.duration FROM services s WHERE s.id = $1`,
      [serviceId],
    );
    const service = serviceRes.rows[0];
    if (!service) throw notFound('Service not found.');
    if (!service.active) throw badRequest('This service is currently unavailable.');

    const price = toNum(service.price);
    const fee = platformFee();
    const total = price + fee;

    const bookingId = await withTransaction(async (client) => {
      const code = await generateBookingCode(client);
      const inserted = await client.query(
        `INSERT INTO bookings
           (code, customer_id, service_id, price, platform_fee, total,
            scheduled_date, scheduled_time, address, staff_preference,
            status, payment_method, payment_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'Booked',$11,$12)
         RETURNING id`,
        [
          code,
          req.user.id,
          serviceId,
          price,
          fee,
          total,
          date,
          time,
          address,
          staffPreference,
          paymentMethod,
          payment.reference,
        ],
      );
      const id = inserted.rows[0].id;

      await client.query(
        `INSERT INTO payments (booking_id, kind, method, amount, status, reference, created_at)
         VALUES ($1, 'booking', $2, $3, $4, $5, now())`,
        [id, payment.method, total, payment.status, payment.reference],
      );

      await addBookingEvent(
        client,
        id,
        'Booked',
        payment.method === 'Cash After Service'
          ? 'Booking confirmed. Pay cash after service.'
          : `Booking confirmed and paid via ${payment.method}.`,
        req.user.name,
      );

      await notifyUser(
        client,
        req.user.id,
        `Booking ${code} confirmed`,
        `${service.name} • ${date} ${time} • Total ₹${total}`,
      );

      return id;
    });

    const row = await fetchBookingRow(bookingId);
    return ok(res, mapBooking(row), 201);
  }),
);

// ------------------------------------------------------------ customer: list
router.get(
  '/',
  asyncHandler(async (req, res) => {
    if (req.user.role !== 'customer') {
      throw forbidden('Use the staff, vendor or admin endpoints to list bookings.');
    }
    const params = [req.user.id];
    let filter = '';
    if (req.query.status && NEXT_STATUSES.includes(clean(req.query.status))) {
      params.push(clean(req.query.status));
      filter = `AND b.status = $2`;
    }
    const { rows } = await query(
      `${BOOKING_SELECT} WHERE b.customer_id = $1 ${filter} ORDER BY b.created_at DESC`,
      params,
    );
    return ok(res, rows.map((r) => mapBooking(r)));
  }),
);

// --------------------------------------------------------- single booking
router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const row = await fetchBookingRowByRef(req.params.id);
    if (!row) throw notFound('Booking not found.');

    const access = bookingAccess(req, row);
    if (!access.allowed) throw forbidden('You do not have access to this booking.');
    assertVendorSubscription(req);

    return ok(res, mapBooking(row, { hidePayment: access.hidePayment }));
  }),
);

// --------------------------------------------------------------- tracking
router.get(
  '/:id/track',
  asyncHandler(async (req, res) => {
    const row = await fetchBookingRowByRef(req.params.id);
    if (!row) throw notFound('Booking not found.');

    const access = bookingAccess(req, row);
    if (!access.allowed) throw forbidden('You do not have access to this booking.');
    assertVendorSubscription(req);

    const events = await query(
      `SELECT id, booking_id, status, note, actor, created_at
         FROM booking_events WHERE booking_id = $1 ORDER BY created_at ASC, id ASC`,
      [row.id],
    );
    return ok(res, {
      booking: mapBooking(row, { hidePayment: access.hidePayment }),
      events: events.rows.map((e) => ({
        id: toNum(e.id),
        status: e.status,
        note: e.note || '',
        actor: e.actor || null,
        createdAt: e.created_at,
      })),
    });
  }),
);

// ------------------------------------------------------ customer documents
router.get(
  '/:id/documents',
  asyncHandler(async (req, res) => {
    if (req.user.role !== 'customer') throw forbidden('Only customers can view their booking documents.');
    const row = await fetchBookingRowByRef(req.params.id);
    if (!row) throw notFound('Booking not found.');
    if (row.customer_id !== req.user.id) throw forbidden('You can only view documents for your own bookings.');
    const { rows } = await query(
      `SELECT id, booking_id, file_name, mime_type, size_bytes, created_at
         FROM customer_documents WHERE booking_id = $1 AND customer_id = $2 ORDER BY created_at DESC`,
      [row.id, req.user.id],
    );
    return ok(res, rows.map((doc) => ({
      id: doc.id,
      bookingId: doc.booking_id,
      fileName: doc.file_name,
      mimeType: doc.mime_type,
      sizeBytes: toNum(doc.size_bytes),
      createdAt: doc.created_at,
    })));
  }),
);

router.post(
  '/:id/documents',
  asyncHandler(async (req, res) => {
    if (req.user.role !== 'customer') throw forbidden('Only customers can upload booking documents.');
    const row = await fetchBookingRowByRef(req.params.id);
    if (!row) throw notFound('Booking not found.');
    if (row.customer_id !== req.user.id) throw forbidden('You can only upload documents to your own bookings.');

    const fileName = clean(req.body?.fileName).replace(/[\\/\u0000-\u001f]/g, '').slice(0, 180);
    const mimeType = clean(req.body?.mimeType).toLowerCase();
    const contentBase64 = clean(req.body?.contentBase64);
    const allowedTypes = new Set([
      'application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'text/plain',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ]);
    if (!fileName) throw badRequest('Choose a document to upload.');
    if (!allowedTypes.has(mimeType)) throw badRequest('Upload a PDF, image, text or Word document.');
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(contentBase64)) throw badRequest('The selected document could not be read. Please choose it again.');
    const content = Buffer.from(contentBase64, 'base64');
    if (!content.length || content.length > 5 * 1024 * 1024) throw badRequest('Documents must be 5 MB or smaller.');

    const { rows } = await query(
      `INSERT INTO customer_documents (booking_id, customer_id, file_name, mime_type, size_bytes, content)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, booking_id, file_name, mime_type, size_bytes, created_at`,
      [row.id, req.user.id, fileName, mimeType, content.length, content],
    );
    const doc = rows[0];
    return ok(res, { id: doc.id, bookingId: doc.booking_id, fileName: doc.file_name, mimeType: doc.mime_type, sizeBytes: toNum(doc.size_bytes), createdAt: doc.created_at }, 201);
  }),
);

router.get(
  '/documents/:documentId',
  asyncHandler(async (req, res) => {
    if (req.user.role !== 'customer') throw forbidden('Only customers can download booking documents.');
    const { rows } = await query(
      `SELECT id, file_name, mime_type, content FROM customer_documents WHERE id = $1 AND customer_id = $2`,
      [req.params.documentId, req.user.id],
    );
    const doc = rows[0];
    if (!doc) throw notFound('Document not found.');
    return ok(res, { id: doc.id, fileName: doc.file_name, mimeType: doc.mime_type, contentBase64: Buffer.from(doc.content).toString('base64') });
  }),
);

router.delete(
  '/documents/:documentId',
  asyncHandler(async (req, res) => {
    if (req.user.role !== 'customer') throw forbidden('Only customers can remove their booking documents.');
    const { rows } = await query(`DELETE FROM customer_documents WHERE id = $1 AND customer_id = $2 RETURNING id`, [req.params.documentId, req.user.id]);
    if (!rows.length) throw notFound('Document not found.');
    return ok(res, { id: rows[0].id, deleted: true });
  }),
);

// --------------------------------------------- customer: cancel own booking
router.post(
  '/:id/cancel',
  asyncHandler(async (req, res) => {
    if (req.user.role !== 'customer') throw forbidden('Only the customer can cancel this booking.');
    const row = await fetchBookingRowByRef(req.params.id);
    if (!row) throw notFound('Booking not found.');
    if (row.customer_id !== req.user.id) throw forbidden('You can only cancel your own bookings.');
    if (!['Booked', 'Staff Assigned'].includes(row.status)) {
      throw badRequest(`This booking cannot be cancelled because it is already "${row.status}".`);
    }

    await withTransaction(async (client) => {
      await client.query(`UPDATE bookings SET status = 'Cancelled', updated_at = now() WHERE id = $1`, [
        row.id,
      ]);
      await client.query(
        `UPDATE payments SET status = CASE WHEN status = 'paid' THEN 'refunded' ELSE status END
          WHERE booking_id = $1 AND kind = 'booking'`,
        [row.id],
      );
      await addBookingEvent(client, row.id, 'Cancelled', clean(req.body?.reason) || 'Cancelled by customer.', req.user.name);
      await notifyUser(client, req.user.id, `Booking ${row.code} cancelled`, `${row.service_name} was cancelled. Refund (if paid) is being processed.`);
    });

    const updated = await fetchBookingRow(row.id);
    return ok(res, mapBooking(updated));
  }),
);

// --------------------------------------- admin / vendor / staff: status/assign
router.patch(
  '/:id/status',
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const row = await fetchBookingRowByRef(req.params.id);
    if (!row) throw notFound('Booking not found.');

    const { user } = req;
    const status = clean(body.status);

    if (user.role === 'customer') throw forbidden('Customers cannot change booking status.');
    if (user.role === 'partner') {
      if (user.partner_type === 'staff') {
        if (!req.staff || row.staff_id !== req.staff.id) {
          throw forbidden('Only the assigned staff member can update this booking.');
        }
        if (!['On the Way', 'In Service', 'Completed'].includes(status)) {
          throw forbidden('Staff can only move a duty forward to On the Way, In Service or Completed.');
        }
      } else {
        assertVendorSubscription(req);
        if (req.vendor && row.vendor_id && row.vendor_id !== req.vendor.id) {
          throw forbidden('This booking belongs to another vendor.');
        }
      }
    }

    if (!NEXT_STATUSES.includes(status)) throw badRequest('Invalid booking status.');

    if (status === 'Staff Assigned' && body.staffId) {
      const staff = await query(`SELECT id FROM staff WHERE id = $1`, [clean(body.staffId)]);
      if (!staff.rows.length) throw badRequest('Selected staff member was not found.');
    }

    await withTransaction(async (client) => {
      const sets = ['status = $1', 'updated_at = now()'];
      const params = [status];
      if (body.staffId) {
        params.push(clean(body.staffId));
        sets.push(`staff_id = $${params.length}`);
      }
      if (status === 'On the Way') sets.push('punched_in_at = COALESCE(punched_in_at, now())');
      if (status === 'Completed') sets.push('punched_out_at = COALESCE(punched_out_at, now())');
      params.push(row.id);
      await client.query(`UPDATE bookings SET ${sets.join(', ')} WHERE id = $${params.length}`, params);

      await addBookingEvent(
        client,
        row.id,
        status,
        clean(body.note) || `Status updated to ${status}.`,
        user.name,
      );
      await notifyUser(
        client,
        row.customer_id,
        `Booking ${row.code}: ${status}`,
        `${row.service_name} • ${status}`,
      );
    });

    const updated = await fetchBookingRow(row.id);
    const hidePayment = user.role === 'partner' && user.partner_type === 'staff';
    return ok(res, mapBooking(updated, { hidePayment }));
  }),
);
