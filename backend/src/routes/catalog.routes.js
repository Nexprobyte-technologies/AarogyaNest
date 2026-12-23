import { Router } from '../http/router.js';
import { query, withTransaction } from '../db/pool.js';
import { authenticate, requireAdmin } from '../middleware/auth.js';
import { asyncHandler, badRequest, conflict, notFound, ok } from '../utils/http.js';
import { PAYMENT_METHODS, platformFee } from '../services/bookings.js';
import { LANGUAGES } from '../utils/languages.js';
import { mapPlan, mapService } from '../utils/serializers.js';
import { clean, toBool, toNum } from '../utils/values.js';
import { generateVoiceMap } from '../utils/voice.js';

export const router = Router();

const SERVICE_SELECT = `
  SELECT s.*, g.name AS group_name, g.category_id,
         c.name AS category_name, c.label AS category_label, c.slug AS category_slug,
         COALESCE((SELECT json_object_agg(sv.lang, sv.text) FROM service_voice sv WHERE sv.service_id = s.id), '{}'::json) AS voice
    FROM services s
    JOIN service_groups g ON g.id = s.group_id
    JOIN categories c ON c.id = g.category_id
`;

async function fetchService(id, client) {
  const q = client ? client.query.bind(client) : query;
  const { rows } = await q(`${SERVICE_SELECT} WHERE s.id = $1`, [id]);
  if (!rows[0]) throw notFound('Service not found.');
  return mapService(rows[0]);
}

// ------------------------------------------------------------------ public
router.get('/config', (_req, res) =>
  ok(res, {
    platformFee: platformFee(),
    paymentMethods: PAYMENT_METHODS,
    staffPreferences: ['Any', 'Male', 'Female'],
  }),
);

router.get('/languages', (_req, res) => ok(res, LANGUAGES));

router.get(
  '/categories',
  asyncHandler(async (_req, res) => {
    const { rows } = await query(
      `SELECT c.*,
              (SELECT count(*)::int FROM service_groups g WHERE g.category_id = c.id) AS group_count,
              (SELECT count(*)::int FROM services s JOIN service_groups g ON g.id = s.group_id
                WHERE g.category_id = c.id AND s.active) AS service_count
         FROM categories c
        WHERE c.active
        ORDER BY c.sort_order, c.name`,
    );
    return ok(
      res,
      rows.map((c) => ({
        id: c.id,
        slug: c.slug,
        name: c.name,
        label: c.label,
        blurb: c.blurb,
        icon: c.icon,
        color: c.color,
        groupCount: toNum(c.group_count),
        serviceCount: toNum(c.service_count),
      })),
    );
  }),
);

router.get(
  '/categories/:slug/groups',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `SELECT c.id AS category_id, c.name AS category_name, c.label, c.slug,
              g.id, g.name, g.sort_order,
              (SELECT count(*)::int FROM services s WHERE s.group_id = g.id AND s.active) AS service_count
         FROM categories c
         JOIN service_groups g ON g.category_id = c.id
        WHERE c.slug = $1 AND c.active
        ORDER BY g.sort_order, g.name`,
      [req.params.slug],
    );
    if (!rows.length) {
      const cat = await query(`SELECT id FROM categories WHERE slug = $1`, [req.params.slug]);
      if (!cat.rows.length) throw notFound('Category not found.');
      return ok(res, []);
    }
    return ok(
      res,
      rows.map((r) => ({
        id: r.id,
        name: r.name,
        categoryId: r.category_id,
        categoryName: r.category_name,
        categoryLabel: r.label,
        serviceCount: toNum(r.service_count),
      })),
    );
  }),
);

router.get(
  '/groups',
  asyncHandler(async (_req, res) => {
    const { rows } = await query(
      `SELECT g.id, g.name, g.category_id, c.name AS category_name, c.label AS category_label, c.slug AS category_slug
         FROM service_groups g JOIN categories c ON c.id = g.category_id
        ORDER BY c.sort_order, g.sort_order, g.name`,
    );
    return ok(res, rows);
  }),
);

router.get(
  '/services',
  asyncHandler(async (req, res) => {
    const where = [];
    const params = [];
    const add = (sql, value) => {
      params.push(value);
      where.push(sql.replace('?', `$${params.length}`));
    };

    if (req.query.category) add('c.slug = ?', clean(req.query.category));
    if (req.query.categoryId) add('c.id = ?', clean(req.query.categoryId));
    if (req.query.groupId) add('g.id = ?', clean(req.query.groupId));
    if (req.query.group) add('g.name = ?', clean(req.query.group));
    if (req.query.search) {
      params.push(`%${clean(req.query.search)}%`);
      where.push(`(s.name ILIKE $${params.length} OR s.description ILIKE $${params.length})`);
    }
    if (req.query.includeInactive !== 'true') where.push('s.active = true');

    const sql = `${SERVICE_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY c.sort_order, g.sort_order, s.sort_order, s.name`;
    const { rows } = await query(sql, params);
    return ok(res, rows.map(mapService));
  }),
);

router.get(
  '/services/:id',
  asyncHandler(async (req, res) => ok(res, await fetchService(req.params.id))),
);

router.get(
  '/services/:id/voice',
  asyncHandler(async (req, res) => {
    const lang = clean(req.query.lang) || 'en';
    const language = LANGUAGES.find((l) => l.code === lang);
    if (!language) throw badRequest('Unsupported language. Use en, ta, ml, kn, te or hi.');
    const service = await fetchService(req.params.id);
    return ok(res, {
      serviceId: service.id,
      lang: language.code,
      label: language.label,
      langCode: language.lang,
      text: service.voice?.[language.code] || generateVoiceMap(service)[language.code],
    });
  }),
);

router.get(
  '/plans',
  asyncHandler(async (_req, res) => {
    const { rows } = await query(`SELECT * FROM vendor_plans ORDER BY sort_order, price`);
    return ok(res, rows.map(mapPlan));
  }),
);

// ------------------------------------------------------- admin: services CRUD
export const adminServicesRouter = Router();
adminServicesRouter.use(authenticate, requireAdmin);

function parseServiceInput(body) {
  const name = clean(body.name);
  const price = Number(body.price);
  const groupId = clean(body.groupId);
  if (name.length < 2) throw badRequest('Service name is required.');
  if (!Number.isFinite(price) || price < 0) throw badRequest('Enter a valid price.');
  if (!groupId) throw badRequest('Choose a service group.');
  return {
    name,
    price: Math.round(price),
    groupId,
    duration: clean(body.duration) || '60 min',
    rating: body.rating === undefined ? 4.8 : Math.min(5, Math.max(1, toNum(body.rating, 4.8))),
    description: clean(body.description) || 'New Trunestt service added by Admin.',
    active: body.active === undefined ? true : toBool(body.active),
    voice: body.voice && typeof body.voice === 'object' ? body.voice : {},
  };
}

adminServicesRouter.get(
  '/groups',
  asyncHandler(async (_req, res) => {
    const { rows } = await query(
      `SELECT g.id, g.name, g.category_id, c.name AS category_name, c.label AS category_label, c.slug AS category_slug,
              (SELECT count(*)::int FROM services s WHERE s.group_id = g.id) AS service_count
         FROM service_groups g JOIN categories c ON c.id = g.category_id
        ORDER BY c.sort_order, g.sort_order, g.name`,
    );
    return ok(res, rows);
  }),
);

adminServicesRouter.get(
  '/services',
  asyncHandler(async (_req, res) => {
    const { rows } = await query(
      `${SERVICE_SELECT} ORDER BY c.sort_order, g.sort_order, s.sort_order, s.name`,
    );
    return ok(res, rows.map(mapService));
  }),
);

adminServicesRouter.post(
  '/services',
  asyncHandler(async (req, res) => {
    const input = parseServiceInput(req.body || {});
    const group = await query(`SELECT id FROM service_groups WHERE id = $1`, [input.groupId]);
    if (!group.rows.length) throw badRequest('Selected service group does not exist.');

    const service = await withTransaction(async (client) => {
      const sort = await client.query(
        `SELECT COALESCE(MAX(sort_order), 0) + 1 AS next FROM services WHERE group_id = $1`,
        [input.groupId],
      );
      const { rows } = await client.query(
        `INSERT INTO services (group_id, name, price, duration, rating, description, active, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
        [input.groupId, input.name, input.price, input.duration, input.rating, input.description, input.active, sort.rows[0].next],
      );
      const id = rows[0].id;
      const voice = generateVoiceMap(input, input.voice);
      for (const [lang, text] of Object.entries(voice)) {
        await client.query(
          `INSERT INTO service_voice (service_id, lang, text) VALUES ($1, $2, $3)`,
          [id, lang, text],
        );
      }
      return fetchService(id, client);
    });

    return ok(res, service, 201);
  }),
);

adminServicesRouter.patch(
  '/services/:id',
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const existing = await fetchService(req.params.id);

    const sets = [];
    const params = [];
    const set = (column, value) => {
      params.push(value);
      sets.push(`${column} = $${params.length}`);
    };

    if (body.name !== undefined) {
      const name = clean(body.name);
      if (name.length < 2) throw badRequest('Service name is required.');
      set('name', name);
    }
    if (body.price !== undefined) {
      const price = Number(body.price);
      if (!Number.isFinite(price) || price < 0) throw badRequest('Enter a valid price.');
      set('price', Math.round(price));
    }
    if (body.duration !== undefined) set('duration', clean(body.duration) || '60 min');
    if (body.description !== undefined) set('description', clean(body.description));
    if (body.rating !== undefined) set('rating', Math.min(5, Math.max(1, toNum(body.rating, existing.rating))));
    if (body.active !== undefined) set('active', toBool(body.active));
    if (body.groupId !== undefined) {
      const group = await query(`SELECT id FROM service_groups WHERE id = $1`, [clean(body.groupId)]);
      if (!group.rows.length) throw badRequest('Selected service group does not exist.');
      set('group_id', clean(body.groupId));
    }

    const updated = await withTransaction(async (client) => {
      if (sets.length) {
        params.push(req.params.id);
        await client.query(`UPDATE services SET ${sets.join(', ')} WHERE id = $${params.length}`, params);
      }
      if (body.voice && typeof body.voice === 'object') {
        for (const [lang, text] of Object.entries(body.voice)) {
          if (typeof text !== 'string' || !text.trim()) continue;
          await client.query(
            `INSERT INTO service_voice (service_id, lang, text) VALUES ($1, $2, $3)
             ON CONFLICT (service_id, lang) DO UPDATE SET text = EXCLUDED.text`,
            [req.params.id, lang, text.trim()],
          );
        }
      }
      return fetchService(req.params.id, client);
    });

    return ok(res, updated);
  }),
);

adminServicesRouter.delete(
  '/services/:id',
  asyncHandler(async (req, res) => {
    const used = await query(`SELECT count(*)::int AS n FROM bookings WHERE service_id = $1`, [req.params.id]);
    if (used.rows[0].n > 0) {
      throw conflict('This service has bookings and cannot be deleted. Hide it instead.', 'SERVICE_IN_USE');
    }
    const deleted = await query(`DELETE FROM services WHERE id = $1 RETURNING id`, [req.params.id]);
    if (!deleted.rows.length) throw notFound('Service not found.');
    return ok(res, { id: req.params.id, deleted: true });
  }),
);
