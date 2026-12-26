import bcrypt from 'bcryptjs';
import { Router } from '../http/router.js';
import { query, withTransaction } from '../db/pool.js';
import { authenticate, signToken } from '../middleware/auth.js';
import {
  ApiError,
  asyncHandler,
  badRequest,
  conflict,
  forbidden,
  ok,
  unauthorized,
} from '../utils/http.js';
import { mapStaff, mapUser, mapVendor } from '../utils/serializers.js';
import { clean, isEmail, isPhone } from '../utils/values.js';

export const router = Router();

/** Public profile for a signed-in user, including vendor / staff context. */
export async function loadProfile(userId) {
  const { rows } = await query(
    `SELECT u.id, u.role, u.partner_type, u.name, u.phone, u.email, u.city, u.address, u.created_at,
            (SELECT 'data:' || i.mime_type || ';base64,' || encode(i.image_data, 'base64')
               FROM user_profile_images i WHERE i.user_id = u.id) AS avatar_url
       FROM users u WHERE u.id = $1`,
    [userId],
  );
  const user = rows[0];
  if (!user) return null;

  let vendor = null;
  let staff = null;

  if (user.role === 'partner' && user.partner_type === 'vendor') {
    const v = await query(
      `SELECT v.*, u.name AS owner_name, u.email AS owner_email, u.phone AS owner_phone,
              (SELECT count(*)::int FROM staff s WHERE s.vendor_id = v.id) AS staff_count
         FROM vendors v JOIN users u ON u.id = v.user_id WHERE v.user_id = $1`,
      [user.id],
    );
    vendor = mapVendor(v.rows[0]);
  }
  if (user.role === 'partner' && user.partner_type === 'staff') {
    const s = await query(
      `SELECT s.*, v.company AS vendor_company, u.email AS email
         FROM staff s LEFT JOIN vendors v ON v.id = s.vendor_id
         LEFT JOIN users u ON u.id = s.user_id WHERE s.user_id = $1`,
      [user.id],
    );
    staff = mapStaff(s.rows[0]);
  }

  return { user: mapUser(user), vendor, staff };
}

const DEMO_ACCOUNTS = [
  { role: 'Customer', label: 'Customer App', email: 'customer@aarogyanest.in', password: '123456' },
  { role: 'Partner', label: 'Vendor', email: 'vendor@aarogyanest.in', password: '123456' },
  { role: 'Partner', label: 'Staff', email: 'staff@aarogyanest.in', password: '123456' },
  { role: 'Admin', label: 'Admin Panel', email: 'admin@aarogyanest.in', password: '123456' },
];

router.get('/demo-accounts', (_req, res) => ok(res, DEMO_ACCOUNTS));

router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const role = body.role === 'partner' ? 'partner' : body.role === 'customer' ? 'customer' : null;
    if (!role) throw badRequest('Choose Customer or Partner to create an account.');

    const name = clean(body.name);
    if (name.length < 2) throw badRequest('Enter your full name.');

    const contact = clean(body.contact || body.email || body.phone);
    const email = isEmail(contact) ? contact.toLowerCase() : clean(body.email).toLowerCase() || null;
    const phone = !isEmail(contact) ? contact : clean(body.phone) || null;
    if (!email && !phone) throw badRequest('Enter a valid phone number or email.');
    if (email && !isEmail(email)) throw badRequest('Enter a valid email address.');
    if (phone && !isPhone(phone)) throw badRequest('Enter a valid 10-digit phone number.');

    const password = String(body.password || '');
    if (password.length < 6) throw badRequest('Password must be at least 6 characters.');

    const partnerType =
      role === 'partner' ? (body.partnerType === 'staff' ? 'staff' : body.partnerType === 'vendor' ? 'vendor' : null) : null;
    if (role === 'partner' && !partnerType) throw badRequest('Choose Vendor or Staff for the partner account.');

    const company = clean(body.company);
    if (partnerType === 'vendor' && company.length < 2) throw badRequest('Enter your company / agency name.');

    const existing = await query(
      `SELECT id FROM users
        WHERE ($1::text IS NOT NULL AND lower(email) = lower($1))
           OR ($2::text IS NOT NULL AND lower(phone) = lower($2))`,
      [email, phone],
    );
    if (existing.rows.length) throw conflict('An account already exists with this phone or email.', 'ACCOUNT_EXISTS');

    const passwordHash = await bcrypt.hash(password, 10);
    const city = clean(body.city) || 'Avanashi';
    const address = clean(body.address) || null;

    const result = await withTransaction(async (client) => {
      const inserted = await client.query(
        `INSERT INTO users (role, partner_type, name, phone, email, password_hash, city, address)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id, role, partner_type, name, phone, email, city, address, created_at`,
        [role, partnerType, name, phone, email, passwordHash, city, address],
      );
      const user = inserted.rows[0];

      if (partnerType === 'vendor') {
        await client.query(
          `INSERT INTO vendors (user_id, company, phone, city, services, status)
           VALUES ($1, $2, $3, $4, $5, 'Pending')`,
          [user.id, company, phone, city, clean(body.services) || 'MedAlpha Home Healthcare'],
        );
      }

      if (partnerType === 'staff') {
        await client.query(
          `INSERT INTO staff (user_id, name, phone, skill, experience)
           VALUES ($1, $2, $3, $4, $5)`,
          [user.id, name, phone, clean(body.skill) || 'Home Care', clean(body.experience) || '1 yr'],
        );
      }

      return user;
    });

    const profile = await loadProfile(result.id);
    const token = signToken(result);
    return ok(res, { token, ...profile }, 201);
  }),
);

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const identifier = clean(body.identifier || body.email || body.phone || body.contact);
    const password = String(body.password || '');
    if (!identifier || !password) throw badRequest('Enter your phone / email and password.');

    const digits = identifier.replace(/\D/g, '');
    const { rows } = await query(
      `SELECT * FROM users
        WHERE lower(email) = lower($1)
           OR lower(phone) = lower($1)
           OR ($2 <> '' AND regexp_replace(COALESCE(phone, ''), '\\D', '', 'g') = $2)
        LIMIT 1`,
      [identifier, digits.length >= 10 ? digits : ''],
    );
    const user = rows[0];
    if (!user) throw unauthorized('No account found with these details.');

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) throw unauthorized('Incorrect password. Please try again.');

    const profile = await loadProfile(user.id);
    const token = signToken(user);
    return ok(res, { token, ...profile });
  }),
);

router.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const profile = await loadProfile(req.user.id);
    if (!profile) throw new ApiError(401, 'INVALID_TOKEN', 'Account no longer exists.');
    return ok(res, profile);
  }),
);

router.patch(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    if (!['customer', 'partner'].includes(req.user.role)) throw forbidden('This account cannot edit a mobile profile.');

    const body = req.body || {};
    const name = body.name === undefined ? req.user.name : clean(body.name);
    const phone = body.phone === undefined ? req.user.phone : clean(body.phone).replace(/\D/g, '');
    const email = body.email === undefined ? req.user.email : clean(body.email).toLowerCase() || null;
    const city = body.city === undefined ? req.user.city : clean(body.city);
    const address = body.address === undefined ? req.user.address : clean(body.address) || null;

    if (name.length < 2) throw badRequest('Enter your full name.');
    if (phone && !isPhone(phone)) throw badRequest('Enter a valid phone number.');
    if (email && !isEmail(email)) throw badRequest('Enter a valid email address.');
    if (req.user.role === 'customer' && city.length < 2) throw badRequest('Enter your city.');

    const partnerFields = {};
    if (req.user.role === 'partner' && req.user.partner_type === 'vendor' && req.vendor) {
      partnerFields.company = body.company === undefined ? req.vendor.company : clean(body.company);
      partnerFields.services = body.services === undefined ? req.vendor.services : clean(body.services);
      if (partnerFields.company.length < 2) throw badRequest('Enter your company or agency name.');
      if (partnerFields.services.length < 2) throw badRequest('Enter the services your company provides.');
    } else if (req.user.role === 'partner' && req.user.partner_type === 'staff' && req.staff) {
      partnerFields.skill = body.skill === undefined ? req.staff.skill : clean(body.skill);
      partnerFields.experience = body.experience === undefined ? req.staff.experience : clean(body.experience);
      if (partnerFields.skill.length < 2) throw badRequest('Enter your work type or skill.');
      if (partnerFields.experience.length < 1) throw badRequest('Enter your experience.');
    }

    const existing = await query(
      `SELECT id FROM users
        WHERE id <> $3
          AND (($1::text IS NOT NULL AND lower(email) = lower($1))
            OR ($2::text IS NOT NULL AND lower(phone) = lower($2)))
        LIMIT 1`,
      [email, phone, req.user.id],
    );
    if (existing.rows.length) {
      throw conflict('An account already exists with this phone or email.', 'ACCOUNT_EXISTS');
    }

    const avatarData = body.avatarData;
    if (avatarData !== undefined && avatarData !== null && avatarData !== '') {
      const match = String(avatarData).match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
      if (!match) throw badRequest('Choose a valid JPG, PNG or WEBP profile image.');
      const image = Buffer.from(match[2], 'base64');
      if (!image.length || image.length > 640 * 1024) throw badRequest('Profile images must be 640 KB or smaller.');
      await query(
        `INSERT INTO user_profile_images (user_id, mime_type, image_data, updated_at)
         VALUES ($1, $2, $3, now())
         ON CONFLICT (user_id) DO UPDATE SET mime_type = EXCLUDED.mime_type, image_data = EXCLUDED.image_data, updated_at = now()`,
        [req.user.id, match[1], image],
      );
    } else if (avatarData === null || avatarData === '') {
      await query(`DELETE FROM user_profile_images WHERE user_id = $1`, [req.user.id]);
    }

    await query(
      `UPDATE users SET name = $1, phone = $2, email = $3, city = $4, address = $5 WHERE id = $6`,
      [name, phone || null, email, city || 'Avanashi', address, req.user.id],
    );

    if (req.user.role === 'partner' && req.user.partner_type === 'vendor' && req.vendor) {
      await query(`UPDATE vendors SET company = $1, phone = $2, city = $3, services = $4 WHERE id = $5`, [partnerFields.company, phone || null, city || 'Avanashi', partnerFields.services, req.vendor.id]);
    } else if (req.user.role === 'partner' && req.user.partner_type === 'staff' && req.staff) {
      await query(`UPDATE staff SET name = $1, phone = $2, skill = $3, experience = $4 WHERE id = $5`, [name, phone || null, partnerFields.skill, partnerFields.experience, req.staff.id]);
    }

    return ok(res, await loadProfile(req.user.id));
  }),
);

// Stateless JWT: logout is handled client-side by discarding the token.
router.post('/logout', (_req, res) => ok(res, { message: 'Signed out.' }));
