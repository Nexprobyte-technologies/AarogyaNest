# Trunestt

Full-stack care-at-home platform built from the single-file prototype:

- **Customer mobile app** (`mobile/`, React Native / Expo) — customer registration and sign-in, care booking, patient reports, live tracking, notifications, and 6-language voice support.
- **Partner mobile app** (`V-S_mobile_app/`, React Native / Expo) — vendor and staff registration and sign-in, vendor bookings / staff / earnings / subscription tools, and staff available work / duties / reports.
- **One admin web panel** (`admin-web/`, React + Vite) — manages vendor and staff accounts created by either partner registration or admin entry, along with bookings, customers, services, subscriptions, reports, and analytics. Both mobile apps use the same backend and database.
- **Backend API** (Pure Node.js `node:http` + PostgreSQL) — everything the apps display comes from the API. Nothing is hardcoded in the frontends except presentation labels/theme.

## Repository layout

```
AarogyaNest/
├── backend/         Pure Node.js (node:http, ESM) REST API + PostgreSQL schema & seed
│   ├── api/index.js Vercel serverless entry point (same native handler)
│   ├── src/
│   │   ├── routes/      auth, catalog, bookings, vendor, staff, admin, notifications
│   │   ├── services/    booking helpers, extra-hours decisions
│   │   ├── http/        native router, CORS, JSON body parser
│   │   ├── middleware/  JWT auth, role guards, subscription lock, errors
│   │   ├── db/          pool, schema.sql, setup.js, seed.js
│   │   └── utils/       serializers, validators/helpers, http helpers
│   ├── scripts/smoke-test.js
│   ├── vercel.json
│   └── .env
├── admin-web/       React 18 + Vite 6 + React Router 6 admin panel
├── mobile/          Expo SDK 58 customer app
├── V-S_mobile_app/  Expo SDK 58 vendor + staff partner app
├── .pgdata/         Local PostgreSQL 18 data directory (port 55432)
└── package.json     Root convenience scripts
```

## Tech stack

| Layer | Stack |
| --- | --- |
| Backend | Node.js 20+ (developed on Node 24), built-in `node:http` (no Express/CORS packages), `pg`, `jsonwebtoken`, `bcryptjs`, `dotenv` |
| Database | PostgreSQL (schema in `backend/src/db/schema.sql`), local cluster on port `55432` |
| Admin web | React 18, Vite 6, React Router 6, `lucide-react`, custom CSS variables theme |
| Mobile | Expo SDK 58, React Native 0.88, React 19, `expo-speech`, `expo-speech-recognition`, `expo-dev-client`, `@expo/vector-icons` (Ionicons), `@react-native-async-storage/async-storage`, `react-native-safe-area-context` |

## Prerequisites

- Node.js 20 or newer (npm included)
- PostgreSQL 16+ (this repo was set up with PostgreSQL 18 binaries at `C:\Program Files\PostgreSQL\18\bin`)
- For the mobile app: Android Studio / Android emulator or Xcode / iOS simulator. A custom Expo development build is required for voice commands; Expo Go does not include the native speech-recognition module.

## Quick start

Run all commands from the repository root (`D:\NEXPROBYTE_ALL_PROJECT\AarogyaNest`).

### 1. Install dependencies

```powershell
npm run install:all
```

### 2. Start PostgreSQL

The repo ships with a local cluster in `.pgdata` configured for port `55432` with trust auth for user `postgres` and database `aarogyanest`. The backend `npm run dev` and `npm start` commands automatically start this cluster if it is stopped.

```powershell
& "C:\Program Files\PostgreSQL\18\bin\pg_ctl.exe" -D .pgdata -o "-p 55432" -l .pgdata\server.log start
```

If the cluster is already running, `pg_ctl status` will say so. To stop it later:

```powershell
& "C:\Program Files\PostgreSQL\18\bin\pg_ctl.exe" -D .pgdata stop
```

<details>
<summary>Re-creating the cluster from scratch (only if .pgdata is missing)</summary>

```powershell
$pg = "C:\Program Files\PostgreSQL\18\bin"
& "$pg\initdb.exe" -D .pgdata -U postgres -A trust -E UTF8
& "$pg\pg_ctl.exe" -D .pgdata -o "-p 55432" -l .pgdata\server.log start
& "$pg\createdb.exe" -h localhost -p 55432 -U postgres aarogyanest
```

</details>

### 3. Create schema and seed demo data

```powershell
npm run db:reset        # db:setup (schema.sql) + db:seed (demo data)
```

`db:seed` is idempotent: it resets the demo tables and re-inserts the demo accounts, catalogue, bookings, reports, payments and notifications. Use it any time you want a clean demo state.

### 4. Start the backend API

```powershell
npm run dev:backend     # node --watch, auto-restarts on file changes
# or: npm start
```

- API base: `http://localhost:4000/api`
- Health: `http://localhost:4000/api/health`

`backend/.env` (already present):

```env
PORT=4000
DATABASE_URL=postgres://postgres@localhost:55432/aarogyanest
JWT_SECRET=aarogyanest-local-dev-secret-2026
JWT_EXPIRES_IN=7d
CORS_ORIGIN=*
PLATFORM_FEE=49
```

Change `JWT_SECRET` and `DATABASE_URL` for anything beyond local development.

### 5. Start the Admin Web Panel

```powershell
npm run dev:admin       # http://localhost:5173
```

### 6. Start the mobile apps

Start the customer app with `npm run dev:mobile` and the vendor / staff app with `npm run dev:partner`. Both apps connect to the same backend API; vendor and staff sign-ups appear in the existing Admin Web Panel under Vendors and Staff.

Vite proxies `/api` to `http://localhost:4000` in development. For a production build set `VITE_API_URL` (see `admin-web/.env.example`) or serve behind the same origin:

```powershell
npm run build:admin     # outputs admin-web/dist
```

Sign in with `admin@aarogyanest.in` / `123456`.

### 6. Start the Mobile App (Customer + Partner portals)

```powershell
npm run dev:mobile      # starts Metro for the installed development build
# First Android run: cd mobile; npm run android
# First iOS run: cd mobile; npm run ios
```

**API URL on the phone/emulator:** the app defaults to `http://10.0.2.2:4000/api` on Android and `http://localhost:4000/api` on iOS/web. A physical phone needs your computer's LAN IP. Use one of:

| Device | API base URL |
| --- | --- |
| Android emulator (AVD) | `http://10.0.2.2:4000/api` |
| iOS simulator | `http://localhost:4000/api` |
| Physical phone (same Wi-Fi) | `http://<your-computer-LAN-IP>:4000/api` (allow Node through the firewall) |

On Android 17 or newer, allow the Trunestt development app's **Local network access** permission so it can reach Metro and the API.

You can override it in any of three ways:

1. **In the app** — Role Select screen → **Server** pill at the bottom → enter URL → **Test & save**. Saved in AsyncStorage (`aarogyanest_api_base`), with a one-tap reset to default.
2. **Environment file** — copy `mobile/.env.example` to `mobile/.env`; leave `EXPO_PUBLIC_API_URL` empty for the platform-aware default, or set it to the correct address for your device.
3. **Shell** — `$env:EXPO_PUBLIC_API_URL="http://10.0.2.2:4000/api"; npm run dev:mobile`.

Notes:

- On the login screen, the demo account card for each portal signs in with one tap (accounts come from `GET /api/auth/demo-accounts`).
- Admin accounts are rejected on mobile with `ADMIN_WEB_ONLY` — admins use the web panel.
- The session token persists in AsyncStorage (`aarogyanest_token`); theme and voice language persist too. Both light and dark green themes are available from the moon/sun button.

## Demo accounts

Every seeded account uses the password **`123456`**.

| Portal | Email | Notes |
| --- | --- | --- |
| Admin web | `admin@aarogyanest.in` | Full admin panel |
| Customer app | `customer@aarogyanest.in` | Kavitha S — bookings, reports, payments |
| Vendor app | `vendor@aarogyanest.in` | CarePlus Home Services — Approved, Quarterly plan active, 2 staff |
| Vendor app | `shine@aarogyanest.in` | ShineHome Cleaners — Approved, Monthly plan active, pending extra-hours request |
| Vendor app | `movewell@aarogyanest.in` | MoveWell Physio & Rehab — Pending approval, no subscription (subscribe to test unlocking) |
| Vendor app | `quickcare@aarogyanest.in` | QuickCare Diagnostics — Blocked (tests the blocked state) |
| Staff app | `staff@aarogyanest.in` | Ramesh K (CarePlus) — duties, reports |
| Staff app | `divya@aarogyanest.in` | Divya S (CarePlus) |
| Staff app | `priya@aarogyanest.in` | Priya M (ShineHome) — has a pending extra-hours request |
| Staff app | `arun@aarogyanest.in` | Arun P (MoveWell) |
| Staff app | `kavya@` / `vikram@aarogyanest.in` | Independent staff (no vendor company) |
| Customer app | `meena@aarogyanest.in`, `karthik@aarogyanest.in`, `lakshmi@aarogyanest.in` | Extra demo customers |

Phone numbers can also be used to sign in (e.g. `98765 43210` for the demo customer). Demo staff/vendor seeding and `GET /api/auth/demo-accounts` power the one-tap login cards for the Customer, Vendor and Staff portals.

## Feature map (prototype → implementation)

### Customer app

- **Role select → login / register** for Customer, Vendor Partner, Staff Partner; persist session; one-tap demo sign-in.
- **Home** loads categories from `GET /api/catalog/categories` (MedAlpha, Clean Care, Physio Care with live group/service counts).
- **Step-by-step booking:** category → groups (`/catalog/categories/:slug/groups`) → services (`/catalog/groups/:id/services`) → service detail → booking form.
- **Voice control and assistance in 6 languages:** the global microphone button listens only after the user starts it, navigates to role-appropriate screens, and speaks feedback in the selected language. The device's speech-recognition service processes audio and may use the network; Trunestt does not save recordings. Booking, payment, and account-changing actions still require on-screen confirmation. Service detail also calls `GET /api/catalog/services/:id/voice?lang=ta|en|ml|kn|te|hi` and speaks the returned text with `expo-speech`.
- **Booking form:** date chips (next 7 days), time slots, address, staff preference (`Any / Male / Female`), payment method from `GET /api/catalog/config` (UPI, Card, Trunestt Wallet, Cash After Service), fare summary with platform fee (₹49 default), then `POST /api/bookings`.
- **My bookings & live tracking:** status filters, booking detail (`GET /api/bookings/:id/track`) with event timeline, payment summary, patient reports, cancel while `Booked`/`Staff Assigned` (`POST /api/bookings/:id/cancel`).
- **Notifications:** list, unread filter, mark one/all read, unread badge.
- **Theme:** light and dark green theme persisted locally.

### Vendor partner app

- **Subscription lock:** vendor endpoints that change business data require a live plan (`requireVendorSubscription`). Locked vendors get **402 `SUBSCRIPTION_REQUIRED`**; the app refreshes the profile and returns to `VendorHome`, which shows the plan picker. Plans come from the database (seeded Monthly ₹499, Quarterly ₹1,299, Yearly ₹4,999). Paying via UPI/Card (`POST /api/vendor/subscription`) activates or extends the plan from the current expiry date. A demo helper (`POST /api/vendor/subscription/expire`) lets you preview the lock at any time.
- **Staff never pay:** only vendor accounts subscribe. Staff accounts have no subscription concept and their API responses never include payment fields.
- **Dashboard:** stats and recent bookings from `GET /api/vendor/dashboard`.
- **Bookings & assign:** own bookings plus the unassigned open pool (`GET /api/vendor/bookings`), search/filter, assign/reassign/unassign staff via `PATCH /api/vendor/bookings/:id/assign` (`{ staffId }`, `null` clears). Assigning an open-pool booking claims it for the vendor.
- **Staff:** list, add, edit, remove, and availability toggle (`GET/POST/PATCH/DELETE /api/vendor/staff`). Staff with active duties cannot be removed (409 `STAFF_HAS_DUTIES`).
- **Earnings:** booking revenue totals and the full payment ledger (booking + subscription payments) from `GET /api/vendor/earnings`.
- **Extra hours:** pending/approved/rejected requests; Approve/Reject via `PATCH /api/vendor/extra-hours/:id` (`{ approve: true|false }`). Approval adds the extra hours and amount to the booking total and notifies customer + staff.
- **Patient reports:** all reports submitted by the vendor's staff (`GET /api/vendor/reports`).

### Staff partner app

- **Home:** availability toggle (`PATCH /api/staff/availability`), stats (active duties, completed visits, pending extra hours), quick actions, upcoming duties. No money fields anywhere.
- **Available work:** open `Booked` pool (`GET /api/staff/works`), accept via `POST /api/staff/duties/:id/accept` (conflict-safe for two staff accepting at once).
- **My duties:** active and completed tabs (`GET /api/staff/duties`, `GET /api/staff/completed`); transitions `punch-in` (→ On the Way), `start` (→ In Service), `punch-out` (→ Completed), `release` (returns to the pool); add patient reports (`POST /api/staff/duties/:id/reports`); request extra hours (`POST /api/staff/duties/:id/extra-hours` with `{ hours, reason }`, 1–12 hours).
- **Extra hours:** history of own requests with statuses (`GET /api/staff/extra-hours`); hours and reasons only — no rates or amounts are displayed.
- **My reports:** reports the staff member submitted (`GET /api/staff/reports`).
- **Payment privacy:** every staff-facing booking is serialized with `hidePayment: true` (no price, fee, total, extra amount, payment method, payment ID or customer phone). Staff UI never renders money.

### Admin web panel

- **Dashboard overview** — counts, revenue, recent bookings, quick insights.
- **Bookings** — list/filter, assign vendor and staff, change status and ETA, inspect tracking events.
- **Vendors** — approve, block/unblock, edit, add/remove, see subscription state.
- **Staff / Customers** — manage records.
- **Services** — CRUD for services across groups, including active flag, price, duration and 6-language voice text.
- **Subscriptions** — plans, vendor subscription state, subscription payments.
- **Extra Hours** — approve/reject pending requests.
- **Patient Reports** — browse/delete reports.
- **Reports** — revenue trend, category performance, status split, top services, payment mix.
- **WhatsApp templates** — editable templates with token chips, live preview, save/reset.
- Light/dark green theme toggle persisted in `localStorage`.

## API overview

Base URL: `http://localhost:4000/api`. Responses are always JSON:

```jsonc
// success
{ "success": true, "data": { /* ... */ } }
// error
{ "success": false, "error": { "code": "BAD_REQUEST", "message": "…", "details": { /* optional */ } } }
```

Auth uses `Authorization: Bearer <JWT>` (7-day expiry). Middleware reloads the user and vendor/staff context from PostgreSQL on every request, so admin status changes take effect immediately.

### Public

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health` | Liveness check |
| GET | `/catalog/config` | `{ platformFee, paymentMethods, staffPreferences }` |
| GET | `/catalog/languages` | Voice language metadata |
| GET | `/catalog/categories` | Active categories with counts |
| GET | `/catalog/categories/:slug/groups` | Groups in a category |
| GET | `/catalog/groups` | All groups |
| GET | `/catalog/services` | Active services (`category`, `groupId`, `search`, …) |
| GET | `/catalog/services/:id` | Service detail |
| GET | `/catalog/services/:id/voice?lang=en\|ta\|ml\|kn\|te\|hi` | Voice script |
| GET | `/catalog/plans` | Vendor subscription plans |
| GET | `/auth/demo-accounts` | Demo login hints for the mobile app |

### Auth (signed-in except login/register)

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/auth/register` | Register customer, vendor partner or staff partner |
| POST | `/auth/login` | Email/phone + password → `{ token, user, vendor?, staff? }` |
| GET | `/auth/me` | Current profile (`authenticate`) |
| POST | `/auth/logout` | Stateless ack (client drops token) |

### Customer

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/bookings` | Create booking (payment validation, booking code `AN-####`, payment ID `PAY-######` / `PAY-CASH`) |
| GET | `/bookings` | My bookings |
| GET | `/bookings/:id` | Booking detail |
| GET | `/bookings/:id/track` | Booking + events timeline |
| POST | `/bookings/:id/cancel` | Cancel while Booked / Staff Assigned (marks online payment refunded) |

### Notifications (any signed-in role)

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/notifications?limit=50` | `{ items, unread }` |
| POST | `/notifications/:id/read` | Mark one read |
| POST | `/notifications/read-all` | Mark all read |

### Vendor partner (`/vendor`)

| Method | Path | Subscription | Purpose |
| --- | --- | --- | --- |
| GET | `/me` | — | Vendor profile + `locked` + `plans` + `payments` |
| GET | `/subscription` | — | Same shape as `/me` |
| POST | `/subscription` | — | Activate/extend plan (UPI or Card) |
| POST | `/subscription/expire` | — | Demo: expire plan to preview the lock |
| GET | `/dashboard` | required | Stats + recent bookings |
| GET | `/bookings` | required | Own bookings + open pool |
| PATCH | `/bookings/:id/assign` | required | `{ staffId }` (or `null`) |
| GET | `/staff` | — | Staff list |
| POST / PATCH / DELETE | `/staff`, `/staff/:id` | required | Manage staff, `{ available }` toggle |
| GET | `/earnings` | required | Revenue totals, bookings, payment ledger |
| GET | `/reports` | — | Patient reports from the vendor's staff |
| GET | `/extra-hours` | — | Extra-hours requests for the vendor's bookings |
| PATCH | `/extra-hours/:id` | — | `{ approve: boolean }` |

Locked vendors calling a "required" endpoint receive HTTP **402** with `code: "SUBSCRIPTION_REQUIRED"`. Blocked vendors receive 403 on all vendor endpoints.

### Staff partner (`/staff`)

All responses are stripped of payment fields (`hidePayment: true`).

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/me` | Profile, stats, `subscriptionRequired: false` |
| PATCH | `/availability` | `{ available: boolean }` |
| GET | `/works` | Open pool work (`Booked`, unassigned) |
| GET | `/duties` | My active duties |
| GET | `/completed` | My completed duties |
| POST | `/duties/:id/accept` | Accept open work |
| POST | `/duties/:id/punch-in` | → On the Way |
| POST | `/duties/:id/start` | → In Service |
| POST | `/duties/:id/punch-out` | → Completed |
| POST | `/duties/:id/release` | Return duty to the open pool |
| POST | `/duties/:id/reports` | Add patient report (`condition, bp, sugar, temp, pulse, medicines, notes, photoNote`) |
| GET | `/reports` | My reports |
| GET | `/extra-hours` | My extra-hours requests |
| POST | `/duties/:id/extra-hours` | `{ hours (1–12), reason }` |

### Admin (`/admin`, admin role only unless noted)

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/stats` | Dashboard stats |
| GET | `/reports` | Analytics data |
| GET | `/bookings` | All bookings with filters |
| PATCH | `/bookings/:id/allocation` | Update vendor / staff assignment, status and ETA |
| GET / POST | `/vendors` | List / create vendors |
| PATCH / DELETE | `/vendors/:id` | Update (approve, block, …) / delete |
| GET | `/subscriptions` | Plans, vendor states, payments |
| GET / POST | `/staff` | List / create staff |
| PATCH / DELETE | `/staff/:id` | Update / delete staff |
| GET | `/customers` | Customer list |
| GET | `/groups` | All service groups (with category info) |
| GET / POST | `/services` | List all / create service |
| PATCH / DELETE | `/services/:id` | Update / delete service |
| GET | `/patient-reports` | All reports |
| DELETE | `/patient-reports/:id` | Delete report |
| GET | `/extra-hours` | All extra-hours requests |
| PATCH | `/extra-hours/:id` | `{ approve: boolean }` |
| GET | `/whatsapp-templates` | List templates |
| PUT | `/whatsapp-templates/:key` | Update title/body |

## Deployment (Vercel)

The repository deploys as **one Vercel project** using [Vercel Services](https://vercel.com/docs/services), configured in the root `vercel.json`:

- **`admin-web`** — Vite static build from `admin-web/` (`npm run build` → `dist`). Served at `/` and every SPA route (deep links such as `/bookings` fall back to `index.html`).
- **`backend`** — Node.js service from `backend/api/index.js` using the native `node:http` handler (no Express adapter or build step). Publicly reachable only under `/api/*`, and it receives the original `/api/...` path.

Routing in root `vercel.json`:

| Request | Routed to | Service receives |
| --- | --- | --- |
| `/api/health`, `/api/auth/login`, `/api/admin/stats`, ... | `backend` | original `/api/...` path |
| `/`, `/bookings`, `/services`, ... (everything else) | `admin-web` | original path (SPA fallback to `/index.html`) |

There is no catch-all rewrite to the backend, so the Admin Panel stays available at `/` and all frontend routes. `backend/vercel.json` only holds backend function settings (`maxDuration`) in case the backend folder is deployed on its own.

The Admin Panel calls the API on the same origin with base `/api` by default (`VITE_API_URL` can be left unset or set to `/api`). The mobile app uses an API base ending in `/api`; point it at the deployment with `EXPO_PUBLIC_API_URL=https://<your-vercel-domain>/api` or the in-app Server setting.

Set these environment variables in the Vercel project dashboard (never commit them):

```env
DATABASE_URL=postgres://<user>:<password>@<host>:<port>/<database>
JWT_SECRET=<random-secret-at-least-32-characters>
JWT_EXPIRES_IN=7d
CORS_ORIGIN=https://your-admin-panel.example.com
PLATFORM_FEE=49
```

`VITE_API_URL` is optional for the Admin Panel (defaults to `/api`, same origin). In production the API fails fast at startup if `DATABASE_URL` is missing or `JWT_SECRET` is missing, shorter than 32 characters, or a placeholder value. Configure managed PostgreSQL with SSL as required by your provider.

## Root scripts

| Script | Action |
| --- | --- |
| `npm run install:all` | Install backend, admin-web, customer app, and partner app dependencies |
| `npm run db:setup` | Apply `backend/src/db/schema.sql` |
| `npm run db:seed` | Reset demo data to a pristine state |
| `npm run db:reset` | `db:setup` + `db:seed` |
| `npm run dev:backend` | Start API with file watching (`node --watch`) |
| `npm start` | Start API without watching |
| `npm run dev:admin` | Start Vite dev server for admin panel |
| `npm run build:admin` | Production build of admin panel into `admin-web/dist` |
| `npm run dev:mobile` | Start Expo dev server |
| `npm run dev:partner` | Start Expo dev server for vendor and staff partners |
| `npm run install:partner` | Install partner app dependencies |

## Verification & tests

- **Backend smoke test** (end-to-end API checks across all roles, including payment privacy and subscription lock). It creates/mutates data, so run `npm run db:seed` afterwards to restore the pristine demo state:

  ```powershell
  npm --prefix backend run smoke
  npm run db:seed
  ```

- **Admin build:** `npm run build:admin`.
- **Mobile bundle check:** `cd mobile; npx expo export --platform android --output-dir dist` (then remove `mobile/dist` if you don't need the export).

## Useful notes

- **Native HTTP stack:** routing, CORS, JSON body parsing and error handling use only Node.js built-ins (`node:http`, streams, `URL`); PostgreSQL access remains through `pg`.
- **Subscription enforcement** lives in the backend middleware (`requireVendorSubscription`), not just the UI — even direct API calls from a locked vendor are rejected with 402.
- **Staff payment privacy** is enforced in serializers (`mapBooking(row, { hidePayment: true })`) and route-level access checks, so staff never receive money fields; the staff UI additionally never renders any currency amounts except none at all.
- **Extra hours flow:** staff requests → vendor approves/rejects → approved hours are added to `bookings.extra_hours`, `extra_amount` and `total` → customer and staff are notified.
- **Seed data** covers every stage (Booked, Staff Assigned, On the Way, In Service, Completed, Cancelled), all four payment methods, reports, extra-hours requests in pending/approved/rejected states, and vendor accounts in Approved / Pending / Blocked states.
- **Ports:** API `4000`, admin Vite dev `5173`, PostgreSQL `55432` (dedicated local cluster so it won't clash with a system PostgreSQL on 5432).
