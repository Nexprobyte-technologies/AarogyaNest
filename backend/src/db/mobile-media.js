import { pool } from './pool.js';

/** Add mobile profile-photo and customer-booking-document storage to existing databases. */
export async function ensureMobileMediaSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS user_profile_images (
      user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      mime_type text NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
      image_data bytea NOT NULL,
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS customer_documents (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
      customer_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      file_name text NOT NULL,
      mime_type text NOT NULL,
      size_bytes integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 5242880),
      content bytea NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE INDEX IF NOT EXISTS customer_documents_booking_idx ON customer_documents (booking_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS customer_documents_customer_idx ON customer_documents (customer_id, created_at DESC);
  `);
}
