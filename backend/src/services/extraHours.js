import { query, withTransaction } from '../db/pool.js';
import { conflict, notFound } from '../utils/http.js';
import { quoteIdent } from '../utils/sql.js';
import { addBookingEvent, notifyUser } from './bookings.js';

export const EXTRA_SELECT = `
  SELECT ex.*, b.code AS booking_code, b.customer_id, b.vendor_id, b.staff_id AS booking_staff_id,
         s.name AS service_name, st.name AS staff_name, st.user_id AS staff_user_id
    FROM extra_hour_requests ex
    JOIN bookings b ON b.id = ex.booking_id
    JOIN services s ON s.id = b.service_id
    LEFT JOIN staff st ON st.id = ex.staff_id
`;

export async function fetchExtraRequest(id) {
  const { rows } = await query(`${EXTRA_SELECT} WHERE ex.id = $1`, [id]);
  return rows[0] || null;
}

/**
 * Approve or reject an extra-hours request.
 * `scope` lets vendor requests only touch their own bookings:
 *   { vendorId }  -> booking.vendor_id must equal vendorId
 *   null          -> admin (unrestricted)
 */
export async function decideExtraRequest({ requestId, approve, decidedBy, actorName, scope = null, note = '' }) {
  const result = await withTransaction(async (client) => {
    const params = [requestId];
    let scopeSql = '';
    if (scope?.vendorId) {
      params.push(scope.vendorId);
      scopeSql = `AND b.vendor_id = $2`;
    }
    const found = await client.query(
      `SELECT ex.*, b.code, b.customer_id, b.vendor_id, b.staff_id AS b_staff_id,
              s.name AS service_name, st.user_id AS staff_user_id, st.name AS staff_name
         FROM extra_hour_requests ex
         JOIN bookings b ON b.id = ex.booking_id
         JOIN services s ON s.id = b.service_id
         LEFT JOIN staff st ON st.id = ex.staff_id
        WHERE ex.id = $1 ${scopeSql}
        FOR UPDATE OF ex, b`,
      params,
    );
    const reqRow = found.rows[0];
    if (!reqRow) throw notFound('Extra hours request not found.');
    if (reqRow.status !== 'Pending') {
      throw conflict(`This request was already ${reqRow.status.toLowerCase()}.`, 'ALREADY_DECIDED');
    }

    const status = approve ? 'Approved' : 'Rejected';
    await client.query(
      `UPDATE extra_hour_requests SET status = $1, decided_at = now(), decided_by = $2 WHERE id = $3`,
      [status, decidedBy, requestId],
    );

    if (approve) {
      await client.query(
        `UPDATE bookings
            SET extra_hours = extra_hours + $1,
                extra_amount = extra_amount + $2,
                total = total + $2,
                updated_at = now()
          WHERE id = $3`,
        [reqRow.hours, reqRow.amount, reqRow.booking_id],
      );
    }

    const eventNote = approve
      ? `${reqRow.hours} extra hour(s) approved (+₹${reqRow.amount}). ${note || reqRow.reason}`.trim()
      : `Extra hours request rejected. ${note || reqRow.reason}`.trim();
    await addBookingEvent(client, reqRow.booking_id, `Extra Hours ${status}`, eventNote, actorName || 'AarogyaNest');

    await notifyUser(
      client,
      reqRow.customer_id,
      `Booking ${reqRow.code}: extra hours ${status.toLowerCase()}`,
      approve
        ? `${reqRow.hours} extra hour(s) added for ${reqRow.service_name}. Additional ₹${reqRow.amount} was added to your booking total.`
        : `Extra hours request for ${reqRow.service_name} was not approved.`,
    );

    if (reqRow.staff_user_id) {
      await notifyUser(
        client,
        reqRow.staff_user_id,
        `Extra hours ${status.toLowerCase()} • ${reqRow.code}`,
        approve
          ? `${reqRow.hours} extra hour(s) approved for ${reqRow.service_name}.`
          : `Your extra hours request for ${reqRow.service_name} was rejected.`,
      );
    }

    return reqRow.booking_id;
  });

  return result;
}
