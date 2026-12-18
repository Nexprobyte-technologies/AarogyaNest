import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { query } from '../db/pool.js';
import { ApiError, asyncHandler, forbidden } from '../utils/http.js';
import { subscriptionLive } from '../utils/serializers.js';

export const signToken = (user) =>
  jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });

/**
 * Verifies the Bearer token and loads the fresh user + vendor/staff context
 * from PostgreSQL on every request (so admin changes apply immediately).
 */
export const authenticate = asyncHandler(async (req, _res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
  if (!token) throw new ApiError(401, 'AUTH_REQUIRED', 'Please sign in to continue.');

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    throw new ApiError(401, 'INVALID_TOKEN', 'Your session expired. Please sign in again.');
  }

  const { rows } = await query(
    `SELECT id, role, partner_type, name, phone, email, city, address, created_at
       FROM users WHERE id = $1`,
    [payload.sub],
  );
  const user = rows[0];
  if (!user) throw new ApiError(401, 'INVALID_TOKEN', 'Account no longer exists.');

  req.user = user;
  req.auth = { id: user.id, role: user.role, partnerType: user.partner_type };

  if (user.role === 'partner' && user.partner_type === 'vendor') {
    const vendor = await query(
      `SELECT v.*, u.name AS owner_name, u.email AS owner_email, u.phone AS owner_phone,
              (SELECT count(*)::int FROM staff s WHERE s.vendor_id = v.id) AS staff_count
         FROM vendors v JOIN users u ON u.id = v.user_id
        WHERE v.user_id = $1`,
      [user.id],
    );
    req.vendor = vendor.rows[0] || null;
  }

  if (user.role === 'partner' && user.partner_type === 'staff') {
    const staff = await query(
      `SELECT s.*, v.company AS vendor_company, u.email AS email
         FROM staff s
         LEFT JOIN vendors v ON v.id = s.vendor_id
         LEFT JOIN users u ON u.id = s.user_id
        WHERE s.user_id = $1`,
      [user.id],
    );
    req.staff = staff.rows[0] || null;
  }

  next();
});

export const requireRole =
  (...roles) =>
  (req, _res, next) => {
    if (!req.user) throw new ApiError(401, 'AUTH_REQUIRED', 'Please sign in.');
    if (!roles.includes(req.user.role)) {
      throw forbidden('This action is not available for your role.');
    }
    next();
  };

export const requireCustomer = [requireRole('customer')];
export const requireAdmin = [requireRole('admin')];

/** Partner who is a vendor. Attaches req.vendor (fresh from DB). */
export const requireVendor = (req, _res, next) => {
  if (!req.user) throw new ApiError(401, 'AUTH_REQUIRED', 'Please sign in.');
  if (req.user.role !== 'partner' || req.user.partner_type !== 'vendor') {
    throw forbidden('Vendor account required.');
  }
  if (!req.vendor) throw new ApiError(404, 'VENDOR_NOT_FOUND', 'Vendor profile not found.');
  if (req.vendor.status === 'Blocked') {
    throw forbidden('Your vendor account is blocked. Contact AarogyaNest admin.');
  }
  next();
};

/** Vendor whose subscription is currently active. 402 = payment required. */
export const requireVendorSubscription = (req, _res, next) => {
  requireVendor(req, _res, () => {
    if (!subscriptionLive(req.vendor)) {
      throw new ApiError(
        402,
        'SUBSCRIPTION_REQUIRED',
        'Your vendor subscription is not active. Subscribe to unlock bookings, staff and earnings.',
      );
    }
    next();
  });
};

/** Partner who is a staff member. */
export const requireStaff = (req, _res, next) => {
  if (!req.user) throw new ApiError(401, 'AUTH_REQUIRED', 'Please sign in.');
  if (req.user.role !== 'partner' || req.user.partner_type !== 'staff') {
    throw forbidden('Staff account required.');
  }
  if (!req.staff) throw new ApiError(404, 'STAFF_NOT_FOUND', 'Staff profile not found.');
  next();
};
