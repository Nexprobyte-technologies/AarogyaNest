import { Router } from '../http/router.js';
import { query } from '../db/pool.js';
import { authenticate } from '../middleware/auth.js';
import { asyncHandler, notFound, ok } from '../utils/http.js';
import { mapNotification } from '../utils/serializers.js';

export const router = Router();
router.use(authenticate);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Latest notifications for the signed-in account. */
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const { rows } = await query(
      `SELECT id, title, body, read, created_at
         FROM notifications
        WHERE user_id = $1
        ORDER BY created_at DESC, id DESC
        LIMIT $2`,
      [req.user.id, limit],
    );
    const unread = await query(
      `SELECT count(*)::int AS n FROM notifications WHERE user_id = $1 AND read = false`,
      [req.user.id],
    );
    return ok(res, {
      items: rows.map(mapNotification),
      unread: unread.rows[0].n,
    });
  }),
);

/** Mark every notification of the signed-in account as read. */
router.post(
  '/read-all',
  asyncHandler(async (req, res) => {
    const updated = await query(
      `UPDATE notifications SET read = true WHERE user_id = $1 AND read = false RETURNING id`,
      [req.user.id],
    );
    return ok(res, { updated: updated.rowCount });
  }),
);

router.post(
  '/:id/read',
  asyncHandler(async (req, res) => {
    if (!UUID_RE.test(req.params.id)) throw notFound('Notification not found.');
    const { rows } = await query(
      `UPDATE notifications SET read = true WHERE id = $1 AND user_id = $2
       RETURNING id, title, body, read, created_at`,
      [req.params.id, req.user.id],
    );
    if (!rows[0]) throw notFound('Notification not found.');
    return ok(res, mapNotification(rows[0]));
  }),
);
