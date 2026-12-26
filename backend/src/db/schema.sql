-- Trunestt database schema (PostgreSQL 13+)
-- Run with: npm run db:setup
-- WARNING: this file recreates every table (demo friendly reset).

CREATE EXTENSION IF NOT EXISTS pgcrypto;

DROP TABLE IF EXISTS booking_events CASCADE;
DROP TABLE IF EXISTS customer_documents CASCADE;
DROP TABLE IF EXISTS user_profile_images CASCADE;
DROP TABLE IF EXISTS notifications CASCADE;
DROP TABLE IF EXISTS patient_reports CASCADE;
DROP TABLE IF EXISTS extra_hour_requests CASCADE;
DROP TABLE IF EXISTS payments CASCADE;
DROP TABLE IF EXISTS bookings CASCADE;
DROP TABLE IF EXISTS service_voice CASCADE;
DROP TABLE IF EXISTS services CASCADE;
DROP TABLE IF EXISTS service_groups CASCADE;
DROP TABLE IF EXISTS categories CASCADE;
DROP TABLE IF EXISTS staff CASCADE;
DROP TABLE IF EXISTS vendors CASCADE;
DROP TABLE IF EXISTS whatsapp_templates CASCADE;
DROP TABLE IF EXISTS vendor_plans CASCADE;
DROP TABLE IF EXISTS users CASCADE;

-- ---------------------------------------------------------------- users
CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role          text NOT NULL CHECK (role IN ('customer', 'partner', 'admin')),
  partner_type  text CHECK (partner_type IN ('vendor', 'staff')),
  name          text NOT NULL,
  phone         text,
  email         text,
  password_hash text NOT NULL,
  city          text NOT NULL DEFAULT 'Avanashi',
  address       text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT partner_type_required CHECK (role <> 'partner' OR partner_type IS NOT NULL)
);

CREATE UNIQUE INDEX users_phone_unique ON users (lower(phone)) WHERE phone IS NOT NULL;
CREATE UNIQUE INDEX users_email_unique ON users (lower(email)) WHERE email IS NOT NULL;

-- ----------------------------------------------------------- categories
CREATE TABLE categories (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug       text NOT NULL UNIQUE,
  name       text NOT NULL,
  label      text NOT NULL,
  blurb      text NOT NULL DEFAULT '',
  icon       text NOT NULL DEFAULT 'heart',
  color      text NOT NULL DEFAULT '#0B3D2E',
  sort_order int  NOT NULL DEFAULT 0,
  active     boolean NOT NULL DEFAULT true
);

CREATE TABLE service_groups (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  name        text NOT NULL,
  sort_order  int  NOT NULL DEFAULT 0,
  UNIQUE (category_id, name)
);

CREATE TABLE services (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id    uuid NOT NULL REFERENCES service_groups(id) ON DELETE CASCADE,
  name        text NOT NULL,
  price       int  NOT NULL CHECK (price >= 0),
  duration    text NOT NULL DEFAULT '60 min',
  rating      numeric(2,1) NOT NULL DEFAULT 4.8,
  description text NOT NULL DEFAULT '',
  active      boolean NOT NULL DEFAULT true,
  sort_order  int NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE service_voice (
  service_id uuid NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  lang       text NOT NULL CHECK (lang IN ('en', 'ta', 'ml', 'kn', 'te', 'hi')),
  text       text NOT NULL,
  PRIMARY KEY (service_id, lang)
);

-- --------------------------------------------------------------- vendors
CREATE TABLE vendors (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                 uuid NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  company                 text NOT NULL,
  phone                   text,
  city                    text NOT NULL DEFAULT 'Avanashi',
  services                text NOT NULL DEFAULT 'MedAlpha Home Healthcare',
  status                  text NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Blocked')),
  plan                    text,
  subscription_active     boolean NOT NULL DEFAULT false,
  subscription_expires_at timestamptz,
  rating                  numeric(2,1) NOT NULL DEFAULT 4.8,
  created_at              timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------- staff
CREATE TABLE staff (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid UNIQUE REFERENCES users(id) ON DELETE SET NULL,
  vendor_id  uuid REFERENCES vendors(id) ON DELETE SET NULL,
  name       text NOT NULL,
  phone      text,
  skill      text NOT NULL DEFAULT 'Home Care',
  experience text NOT NULL DEFAULT '1 yr',
  status     text NOT NULL DEFAULT 'Available' CHECK (status IN ('Available', 'On Duty', 'Inactive')),
  available  boolean NOT NULL DEFAULT true,
  rating     numeric(2,1) NOT NULL DEFAULT 4.8,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- --------------------------------------------------------------- bookings
CREATE TABLE bookings (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code             text NOT NULL UNIQUE,
  customer_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  service_id       uuid NOT NULL REFERENCES services(id),
  vendor_id        uuid REFERENCES vendors(id) ON DELETE SET NULL,
  staff_id         uuid REFERENCES staff(id) ON DELETE SET NULL,
  price            int  NOT NULL CHECK (price >= 0),
  platform_fee     int  NOT NULL DEFAULT 49,
  total            int  NOT NULL CHECK (total >= 0),
  scheduled_date   date NOT NULL,
  scheduled_time   text NOT NULL DEFAULT '10:00 AM',
  address          text NOT NULL,
  staff_preference text NOT NULL DEFAULT 'Any' CHECK (staff_preference IN ('Any', 'Male', 'Female')),
  status           text NOT NULL DEFAULT 'Booked'
                   CHECK (status IN ('Booked', 'Staff Assigned', 'On the Way', 'In Service', 'Completed', 'Cancelled')),
  payment_method   text NOT NULL DEFAULT 'UPI'
                   CHECK (payment_method IN ('UPI', 'Card', 'Cash After Service', 'Wallet')),
  payment_id       text,
  eta              text NOT NULL DEFAULT '—',
  extra_hours      int  NOT NULL DEFAULT 0,
  extra_amount     int  NOT NULL DEFAULT 0,
  punched_in_at    timestamptz,
  punched_out_at   timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX bookings_customer_idx ON bookings (customer_id);
CREATE INDEX bookings_vendor_idx ON bookings (vendor_id);

CREATE TABLE user_profile_images (
  user_id    uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  mime_type  text NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
  image_data bytea NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE customer_documents (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  file_name  text NOT NULL,
  mime_type  text NOT NULL,
  size_bytes integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 5242880),
  content    bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX customer_documents_booking_idx ON customer_documents (booking_id, created_at DESC);
CREATE INDEX customer_documents_customer_idx ON customer_documents (customer_id, created_at DESC);
CREATE INDEX bookings_staff_idx ON bookings (staff_id);
CREATE INDEX bookings_status_idx ON bookings (status);
CREATE INDEX bookings_date_idx ON bookings (scheduled_date);

CREATE TABLE payments (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id  uuid REFERENCES bookings(id) ON DELETE CASCADE,
  vendor_id   uuid REFERENCES vendors(id) ON DELETE SET NULL,
  kind        text NOT NULL CHECK (kind IN ('booking', 'subscription')),
  method      text NOT NULL,
  amount      int  NOT NULL CHECK (amount >= 0),
  status      text NOT NULL DEFAULT 'paid' CHECK (status IN ('paid', 'pending', 'failed', 'refunded')),
  reference   text,
  plan_name   text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE patient_reports (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id  uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  staff_id    uuid REFERENCES staff(id) ON DELETE SET NULL,
  condition   text NOT NULL DEFAULT 'Stable',
  bp          text,
  sugar       text,
  temp        text,
  pulse       text,
  medicines   text,
  notes       text,
  photo_note  text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX patient_reports_booking_idx ON patient_reports (booking_id);

CREATE TABLE extra_hour_requests (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id  uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  staff_id    uuid REFERENCES staff(id) ON DELETE SET NULL,
  hours       int  NOT NULL CHECK (hours > 0),
  reason      text NOT NULL,
  hourly_rate int  NOT NULL,
  amount      int  NOT NULL,
  status      text NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  decided_at  timestamptz,
  decided_by  uuid REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE booking_events (
  id         bigserial PRIMARY KEY,
  booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  status     text NOT NULL,
  note       text,
  actor      text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE notifications (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title      text NOT NULL,
  body       text NOT NULL,
  read       boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE vendor_plans (
  id          text PRIMARY KEY,
  name        text NOT NULL,
  price       int  NOT NULL,
  months      int  NOT NULL,
  description text NOT NULL DEFAULT '',
  sort_order  int  NOT NULL DEFAULT 0
);

CREATE TABLE whatsapp_templates (
  key        text PRIMARY KEY,
  title      text NOT NULL,
  body       text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
