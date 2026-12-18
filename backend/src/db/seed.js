/**
 * AarogyaNest demo seed.
 * Run with: npm run db:seed  (after npm run db:setup)
 *
 * Creates every record through normal SQL INSERTs — the apps read all of this
 * through the REST API, there is no hard-coded data in the frontends.
 */
import bcrypt from 'bcryptjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool, withTransaction } from './pool.js';
import { hourlyRateFor } from '../utils/values.js';
import { generateVoiceMap } from '../utils/voice.js';

const FEE = 49;
const DEMO_PASSWORD = '123456';

// --------------------------------------------------------------- date helpers
const pad = (n) => String(n).padStart(2, '0');
const dayString = (offset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const at = (offsetDays = 0, hour = 10, minute = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
};

// ------------------------------------------------------------------ catalog
const CATEGORIES = [
  {
    slug: 'medalpha',
    name: 'MedAlpha',
    label: 'MedAlpha Home Healthcare',
    blurb: 'Nurses, attendants and recovery care at home',
    icon: 'heart',
    color: '#0B3D2E',
    sort: 1,
  },
  {
    slug: 'cleaning',
    name: 'Clean Care',
    label: 'Clean Care Home Services',
    blurb: 'Deep cleaning, regular cleaning and pest control',
    icon: 'sparkles',
    color: '#0E7490',
    sort: 2,
  },
  {
    slug: 'physio',
    name: 'Physio Care',
    label: 'Physio Care at Home',
    blurb: 'Certified physiotherapists for rehab and mobility',
    icon: 'activity',
    color: '#7C3AED',
    sort: 3,
  },
];

const GROUPS = [
  { key: 'g-nursing', category: 'medalpha', name: 'Nursing Care at Home', sort: 1 },
  { key: 'g-elderly', category: 'medalpha', name: 'Elderly & Attendant Care', sort: 2 },
  { key: 'g-recovery', category: 'medalpha', name: 'Diagnostics & Recovery', sort: 3 },
  { key: 'g-deep', category: 'cleaning', name: 'Deep Home Cleaning', sort: 1 },
  { key: 'g-regular', category: 'cleaning', name: 'Regular & Special Care', sort: 2 },
  { key: 'g-physio', category: 'physio', name: 'Physiotherapy at Home', sort: 1 },
  { key: 'g-rehab', category: 'physio', name: 'Rehab & Wellness', sort: 2 },
];

const SERVICES = [
  // -------------------------------------------------- MedAlpha • Nursing
  {
    key: 's1', group: 'g-nursing', name: 'Injection at Home', price: 249, duration: '30 min', rating: 4.8,
    description: 'Trained nurse visits home for prescribed injections with aseptic care and gentle technique.',
    ta: 'Veettil vandhu trained nurse injection pottu tharuvar.',
  },
  {
    key: 's2', group: 'g-nursing', name: 'Dressing & Wound Care', price: 349, duration: '45 min', rating: 4.9,
    description: 'Sterile dressing change for wounds, ulcers and minor injuries with hygiene guidance.',
    ta: 'Pun kaiyai sterilised muraiyil kazhuvuvar.',
  },
  {
    key: 's3', group: 'g-nursing', name: 'BP & Sugar Check', price: 199, duration: '30 min', rating: 4.8,
    description: 'Blood pressure and blood sugar check at home with a clear health record update.',
    ta: 'Veettileye BP matrum sugar parisodhanai seidhu vivaram tharuvar.',
  },
  {
    key: 's4', group: 'g-nursing', name: 'Catheter Care', price: 599, duration: '60 min', rating: 4.7,
    description: 'Catheter insertion, cleaning and output monitoring by an experienced nurse.',
    ta: 'Catheter care matrum parisodhanai trained nurse seyvar.',
  },
  {
    key: 's5', group: 'g-nursing', name: 'General Nursing Care (12 hrs)', price: 1499, duration: '12 hrs', rating: 4.9,
    description: 'A qualified nurse stays at home for a 12-hour shift covering medicines, vitals and personal care.',
    ta: '12 mani neram qualified nurse veettil thanki caring tharuvar.',
  },
  {
    key: 's6', group: 'g-nursing', name: 'ICU Setup at Home', price: 1999, duration: '2 hrs', rating: 4.9,
    description: 'Nurse-led assessment and setup of a home ICU bed with monitoring guidance for recovery.',
    ta: 'Veettil ICU madhiri sudhandhiramaana setup seiya nurse varuvar.',
  },
  // ------------------------------------------------ MedAlpha • Elderly / attendant
  {
    key: 's7', group: 'g-elderly', name: 'Elderly Care Attendant (8 hrs)', price: 799, duration: '8 hrs', rating: 4.8,
    description: 'Trained attendant helps elderly parents with mobility, meals, hygiene and companionship for 8 hours.',
    ta: '8 mani neram mudhiyavarai kavanithu udhavuvar.',
  },
  {
    key: 's8', group: 'g-elderly', name: 'Elderly Care Attendant (12 hrs)', price: 1099, duration: '12 hrs', rating: 4.9,
    description: 'Full-day attendant support for seniors including mobility, timely medicines and daily routines.',
    ta: '12 mani neram mudhiyavarukkana full-day attendant udhavi.',
  },
  {
    key: 's9', group: 'g-elderly', name: 'Bedridden Patient Care', price: 899, duration: '8 hrs', rating: 4.8,
    description: 'Bedridden patient care with repositioning, feeding help, hygiene and basic nursing checks.',
    ta: 'Padukkaiyil irukkum naiyalikku full care udhavi seiyapadum.',
  },
  {
    key: 's10', group: 'g-elderly', name: 'Baby Care (12 hrs)', price: 999, duration: '12 hrs', rating: 4.8,
    description: 'Experienced baby caretaker for feeding support, soothing, hygiene and sleep routine.',
    ta: '12 mani neram kuzhandhaiyai paarthukolvargal.',
  },
  {
    key: 's11', group: 'g-elderly', name: 'Post-Hospital Attendant', price: 999, duration: '12 hrs', rating: 4.7,
    description: 'Attendant support right after hospital discharge with medicines, food and follow-up reminders.',
    ta: 'Hospital la irundhu varum naiyalikku 12 mani neram attendant.',
  },
  {
    key: 's12', group: 'g-elderly', name: 'Palliative Care Support', price: 1299, duration: '12 hrs', rating: 4.9,
    description: 'Compassionate palliative care at home with comfort care, hygiene and family guidance.',
    ta: 'Veettil anbuudan palliative care udhavi tharuvom.',
  },
  // ------------------------------------------------ MedAlpha • Diagnostics & recovery
  {
    key: 's13', group: 'g-recovery', name: 'Home Sample Collection', price: 299, duration: '30 min', rating: 4.7,
    description: 'Phlebotomist visits home to collect blood samples safely; reports are shared digitally.',
    ta: 'Veettil vandhu blood sample edukkum phlebotomist.',
  },
  {
    key: 's14', group: 'g-recovery', name: 'ECG at Home', price: 599, duration: '45 min', rating: 4.8,
    description: 'ECG test at home by a trained technician with digital report support.',
    ta: 'Veettil ECG eduthu digital report tharuvar.',
  },
  {
    key: 's15', group: 'g-recovery', name: 'Oxygen Support Setup', price: 699, duration: '60 min', rating: 4.7,
    description: 'Oxygen concentrator or cylinder setup at home with usage training for the family.',
    ta: 'Veettil oxygen support setup seidhu payirchi tharuvar.',
  },
  {
    key: 's16', group: 'g-recovery', name: 'Post-Surgery Recovery Care', price: 899, duration: '8 hrs', rating: 4.8,
    description: 'Recovery care after surgery covering wound checks, medicines, mobility and nutrition reminders.',
    ta: 'Operation mudinja pinnar 8 mani neram recovery care.',
  },
  {
    key: 's17', group: 'g-recovery', name: 'Vaccination at Home', price: 399, duration: '30 min', rating: 4.8,
    description: 'Vaccination at home by a trained nurse following the prescribed schedule and cold-chain care.',
    ta: 'Veettil vandhu thakka muraiyil vaccination poduvargal.',
  },
  // ------------------------------------------------------- Clean Care
  {
    key: 'c1', group: 'g-deep', name: 'Full Home Deep Cleaning (2BHK)', price: 2499, duration: '6 hrs', rating: 4.8,
    description: 'Top-to-bottom deep cleaning of every room, kitchen, bathrooms and balconies for a 2BHK home.',
    ta: '2BHK veettin muzhuvadhum deep cleaning seiyapadum.',
  },
  {
    key: 'c2', group: 'g-deep', name: 'Full Home Deep Cleaning (3BHK)', price: 3499, duration: '8 hrs', rating: 4.8,
    description: 'Complete deep cleaning for a 3BHK home with trained staff and eco-safe cleaning materials.',
    ta: '3BHK veettin muzhuvadhum deep cleaning seiyapadum.',
  },
  {
    key: 'c3', group: 'g-deep', name: 'Kitchen Deep Cleaning', price: 999, duration: '3 hrs', rating: 4.7,
    description: 'Degreasing of tiles, chimney area, cabinets and sink for a sparkling clean kitchen.',
    ta: 'Samaiyal arai muzhuvadhum deep cleaning seiyapadum.',
  },
  {
    key: 'c4', group: 'g-deep', name: 'Bathroom Deep Cleaning', price: 499, duration: '1.5 hrs', rating: 4.7,
    description: 'Hard-water stain and tile cleaning, sanitisation and freshening of one bathroom.',
    ta: 'Kuliyal araiyai sanitise seidhu deep cleaning seiyapadum.',
  },
  {
    key: 'c5', group: 'g-deep', name: 'Sofa & Carpet Shampoo', price: 799, duration: '2 hrs', rating: 4.7,
    description: 'Machine shampooing and vacuuming for sofas and carpets to remove dust, stains and odour.',
    ta: 'Sofa matrum carpet shampoo seidhu sutham seiyapadum.',
  },
  {
    key: 'c6', group: 'g-regular', name: 'Regular Home Cleaning', price: 499, duration: '2 hrs', rating: 4.8,
    description: 'Sweeping, mopping, dusting and bathroom cleaning for a 2-hour regular home clean.',
    ta: '2 mani neram veetai sutham seiyum regular cleaning.',
  },
  {
    key: 'c7', group: 'g-regular', name: 'Eco-Safe Pest Control', price: 1199, duration: '2 hrs', rating: 4.7,
    description: 'Child and pet safe pest control for cockroaches, ants and mosquitoes with a 30-day assurance.',
    ta: 'Eco-safe pest control 30 naal guarantee udan.',
  },
  // ------------------------------------------------------- Physio Care
  {
    key: 'p1', group: 'g-physio', name: 'Physiotherapy Session at Home', price: 599, duration: '45 min', rating: 4.9,
    description: 'One-on-one physiotherapy session at home for pain relief, strength and flexibility.',
    ta: 'Veettil vandhu physiotherapist 45 nimisham payirchi tharuvar.',
  },
  {
    key: 'p2', group: 'g-physio', name: 'Ortho Rehab (Post-Fracture)', price: 699, duration: '1 hr', rating: 4.8,
    description: 'Guided rehabilitation after fractures or joint injuries to restore movement safely.',
    ta: 'Fracture mudinja pinnar movement thirumba kidaikka rehab.',
  },
  {
    key: 'p3', group: 'g-physio', name: 'Neuro Physiotherapy', price: 799, duration: '1 hr', rating: 4.9,
    description: 'Specialised neuro physiotherapy for stroke recovery, Parkinson’s and balance training.',
    ta: 'Neuro physiotherapy stroke recovery matrum balance payirchi.',
  },
  {
    key: 'p4', group: 'g-physio', name: 'Post-Surgery Physio', price: 699, duration: '1 hr', rating: 4.8,
    description: 'Planned post-operative physiotherapy to speed up recovery and reduce stiffness.',
    ta: 'Operation pinnar veegama recovery pera post-surgery physio.',
  },
  {
    key: 'p5', group: 'g-physio', name: 'Sports Injury Rehab', price: 649, duration: '1 hr', rating: 4.7,
    description: 'Sport-specific rehab for sprains, strains and return-to-play strengthening.',
    ta: 'Sports injury rehab matrum strengthening payirchi.',
  },
  {
    key: 'p6', group: 'g-rehab', name: 'Geriatric Mobility Care', price: 599, duration: '1 hr', rating: 4.8,
    description: 'Gentle mobility, balance and fall-prevention sessions designed for senior citizens.',
    ta: 'Mudhiyavargalukkaana mobility matrum balance payirchi.',
  },
  {
    key: 'p7', group: 'g-rehab', name: 'Prenatal & Postnatal Physio', price: 649, duration: '1 hr', rating: 4.8,
    description: 'Safe physiotherapy support for pregnancy discomfort and postnatal recovery.',
    ta: 'Pregnancy matrum pinnar udal nalamukkaana physio.',
  },
];

// -------------------------------------------------------------- users / vendors
const USERS = [
  // admins
  { key: 'admin', role: 'admin', partnerType: null, name: 'AarogyaNest Admin', phone: '+91 90000 10001', email: 'admin@aarogyanest.in', city: 'Tiruppur', address: 'AarogyaNest HQ, Tiruppur', createdOffset: 180 },
  // customers
  { key: 'kavitha', role: 'customer', partnerType: null, name: 'Kavitha S', phone: '+91 98765 43210', email: 'customer@aarogyanest.in', city: 'Avanashi', address: '12, Anna Nagar, Avanashi, Tiruppur - 641654', createdOffset: 120 },
  { key: 'meena', role: 'customer', partnerType: null, name: 'Meena R', phone: '+91 98765 43211', email: 'meena@aarogyanest.in', city: 'Avanashi', address: '45, Gandhi Road, Avanashi, Tiruppur - 641654', createdOffset: 60 },
  { key: 'karthik', role: 'customer', partnerType: null, name: 'Karthik V', phone: '+91 98765 43212', email: 'karthik@aarogyanest.in', city: 'Tiruppur', address: '8/2, Kongu Nagar, Tiruppur - 641607', createdOffset: 45 },
  { key: 'lakshmi', role: 'customer', partnerType: null, name: 'Lakshmi P', phone: '+91 98765 43213', email: 'lakshmi@aarogyanest.in', city: 'Palladam', address: '21, Market Street, Palladam - 641664', createdOffset: 20 },
  // vendor owners
  { key: 'vendor-careplus', role: 'partner', partnerType: 'vendor', name: 'Suresh Kumar', phone: '+91 98430 11223', email: 'vendor@aarogyanest.in', city: 'Avanashi', address: 'CarePlus Home Services, Avanashi', createdOffset: 150 },
  { key: 'vendor-shine', role: 'partner', partnerType: 'vendor', name: 'Lakshmi Narayanan', phone: '+91 98430 11224', email: 'shine@aarogyanest.in', city: 'Tiruppur', address: 'ShineHome Cleaners, Tiruppur', createdOffset: 90 },
  { key: 'vendor-movewell', role: 'partner', partnerType: 'vendor', name: 'Arjun Das', phone: '+91 98430 11225', email: 'movewell@aarogyanest.in', city: 'Tiruppur', address: 'MoveWell Physio & Rehab, Tiruppur', createdOffset: 3 },
  { key: 'vendor-quickcare', role: 'partner', partnerType: 'vendor', name: 'Fathima B', phone: '+91 98430 11226', email: 'quickcare@aarogyanest.in', city: 'Palladam', address: 'QuickCare Diagnostics, Palladam', createdOffset: 30 },
  // staff logins
  { key: 'staff-priya', role: 'partner', partnerType: 'staff', name: 'Priya M', phone: '+91 90000 20001', email: 'priya@aarogyanest.in', city: 'Tiruppur', createdOffset: 80 },
  { key: 'staff-ramesh', role: 'partner', partnerType: 'staff', name: 'Ramesh K', phone: '+91 90000 20002', email: 'staff@aarogyanest.in', city: 'Avanashi', createdOffset: 140 },
  { key: 'staff-divya', role: 'partner', partnerType: 'staff', name: 'Divya S', phone: '+91 90000 20003', email: 'divya@aarogyanest.in', city: 'Avanashi', createdOffset: 110 },
  { key: 'staff-arun', role: 'partner', partnerType: 'staff', name: 'Arun P', phone: '+91 90000 20004', email: 'arun@aarogyanest.in', city: 'Tiruppur', createdOffset: 25 },
  { key: 'staff-kavya', role: 'partner', partnerType: 'staff', name: 'Kavya M', phone: '+91 90000 20005', email: 'kavya@aarogyanest.in', city: 'Palladam', createdOffset: 15 },
  { key: 'staff-vikram', role: 'partner', partnerType: 'staff', name: 'Vikram S', phone: '+91 90000 20006', email: 'vikram@aarogyanest.in', city: 'Tiruppur', createdOffset: 10 },
];

const VENDORS = [
  {
    key: 'careplus', user: 'vendor-careplus', company: 'CarePlus Home Services', phone: '+91 98430 11223', city: 'Avanashi',
    services: 'MedAlpha Home Healthcare, Elderly Care', status: 'Approved', plan: 'Quarterly',
    subscriptionActive: true, expiresOffsetDays: 85, rating: 4.9, createdOffset: 150,
  },
  {
    key: 'shine', user: 'vendor-shine', company: 'ShineHome Cleaners', phone: '+91 98430 11224', city: 'Tiruppur',
    services: 'Clean Care Home Services', status: 'Approved', plan: 'Monthly',
    subscriptionActive: true, expiresOffsetDays: 12, rating: 4.7, createdOffset: 90,
  },
  {
    key: 'movewell', user: 'vendor-movewell', company: 'MoveWell Physio & Rehab', phone: '+91 98430 11225', city: 'Tiruppur',
    services: 'Physio Care at Home', status: 'Pending', plan: null,
    subscriptionActive: false, expiresOffsetDays: null, rating: 4.8, createdOffset: 3,
  },
  {
    key: 'quickcare', user: 'vendor-quickcare', company: 'QuickCare Diagnostics', phone: '+91 98430 11226', city: 'Palladam',
    services: 'MedAlpha Home Healthcare', status: 'Blocked', plan: null,
    subscriptionActive: false, expiresOffsetDays: null, rating: 4.3, createdOffset: 30,
  },
];

const STAFF = [
  { key: 'priya', user: 'staff-priya', vendor: 'shine', name: 'Priya M', phone: '+91 90000 20001', skill: 'Deep Cleaning', experience: '3 yrs', status: 'On Duty', available: false, rating: 4.8, createdOffset: 80 },
  { key: 'ramesh', user: 'staff-ramesh', vendor: 'careplus', name: 'Ramesh K', phone: '+91 90000 20002', skill: 'Nursing Care', experience: '6 yrs', status: 'Available', available: true, rating: 4.9, createdOffset: 140 },
  { key: 'divya', user: 'staff-divya', vendor: 'careplus', name: 'Divya S', phone: '+91 90000 20003', skill: 'Elderly Care', experience: '4 yrs', status: 'Available', available: true, rating: 4.8, createdOffset: 110 },
  { key: 'arun', user: 'staff-arun', vendor: 'movewell', name: 'Arun P', phone: '+91 90000 20004', skill: 'Physiotherapy', experience: '5 yrs', status: 'Available', available: true, rating: 4.8, createdOffset: 25 },
  { key: 'kavya', user: 'staff-kavya', vendor: null, name: 'Kavya M', phone: '+91 90000 20005', skill: 'Home Cleaning', experience: '2 yrs', status: 'Available', available: true, rating: 4.6, createdOffset: 15 },
  { key: 'vikram', user: 'staff-vikram', vendor: null, name: 'Vikram S', phone: '+91 90000 20006', skill: 'Physiotherapy', experience: '4 yrs', status: 'Available', available: true, rating: 4.7, createdOffset: 10 },
];

const PLANS = [
  { id: 'monthly', name: 'Monthly', price: 499, months: 1, description: 'Try AarogyaNest with full access — renew every month.', sort: 1 },
  { id: 'quarterly', name: 'Quarterly', price: 1299, months: 3, description: 'Save ₹198 compared to monthly billing. Most popular.', sort: 2 },
  { id: 'yearly', name: 'Yearly', price: 4999, months: 12, description: 'Best value — 2 months free plus priority leads.', sort: 3 },
];

const TEMPLATES = [
  {
    key: 'booking', title: 'Booking Confirmed',
    body: 'Hi {name}, your {service} booking {code} is confirmed for {date} at {time}. Total: ₹{amount}. Track it in the AarogyaNest app. — Team AarogyaNest',
  },
  {
    key: 'assign', title: 'Staff Assigned',
    body: 'Hi {name}, {staff} has been assigned to your {service} booking {code} on {date} at {time}. They will reach your address shortly. — Team AarogyaNest',
  },
  {
    key: 'reminder', title: 'Service Reminder',
    body: 'Reminder: Hi {name}, your {service} ({code}) is scheduled for {date} at {time}. Please keep the service area ready. — Team AarogyaNest',
  },
  {
    key: 'payment', title: 'Payment Receipt',
    body: 'Hi {name}, we received ₹{amount} for booking {code} ({service}) via {method}. Payment ID: {paymentId}. Thank you for choosing AarogyaNest!',
  },
];

// Payment references (all distinct, look like the app's PAY-###### format)
const BOOKINGS = [
  // ------------------------------------------------------------ history
  {
    code: 'AN-2401', customer: 'kavitha', service: 's2', price: 349, vendor: 'careplus', staff: 'divya',
    status: 'Completed', method: 'UPI', payStatus: 'paid', payRef: 'PAY-240101', payOffsetDays: -152,
    dateOffset: -150, time: '11:00 AM', createdAt: at(-152, 18, 10), eta: '—',
    address: '12, Anna Nagar, Avanashi, Tiruppur - 641654', preference: 'Any',
    events: [
      ['Booked', 'Booking confirmed and paid via UPI.', 'Kavitha S', at(-152, 18, 10)],
      ['Staff Assigned', 'Assigned to Divya S by CarePlus Home Services.', 'CarePlus Home Services', at(-151, 9, 20)],
      ['On the Way', 'Divya S punched in and is on the way.', 'Divya S', at(-150, 10, 40)],
      ['In Service', 'Divya S started the service.', 'Divya S', at(-150, 11, 0)],
      ['Completed', 'Divya S punched out and completed the service.', 'Divya S', at(-150, 11, 45)],
    ],
  },
  {
    code: 'AN-2532', customer: 'karthik', service: 'c1', price: 2499, vendor: 'shine', staff: 'priya',
    status: 'Completed', method: 'UPI', payStatus: 'paid', payRef: 'PAY-253211', payOffsetDays: -97,
    dateOffset: -95, time: '09:00 AM', createdAt: at(-97, 12, 30), eta: '—',
    address: '8/2, Kongu Nagar, Tiruppur - 641607', preference: 'Any',
    events: [
      ['Booked', 'Booking confirmed and paid via UPI.', 'Karthik V', at(-97, 12, 30)],
      ['Staff Assigned', 'Assigned to Priya M by ShineHome Cleaners.', 'ShineHome Cleaners', at(-96, 10, 0)],
      ['In Service', 'Priya M started the service.', 'Priya M', at(-95, 9, 0)],
      ['Completed', 'Priya M punched out and completed the service.', 'Priya M', at(-95, 15, 10)],
    ],
  },
  {
    code: 'AN-2610', customer: 'meena', service: 's8', price: 1099, vendor: 'careplus', staff: 'divya',
    status: 'Completed', method: 'UPI', payStatus: 'paid', payRef: 'PAY-261022', payOffsetDays: -63,
    dateOffset: -62, time: '08:00 AM', createdAt: at(-63, 16, 5), eta: '—',
    address: '45, Gandhi Road, Avanashi, Tiruppur - 641654', preference: 'Female',
    events: [
      ['Booked', 'Booking confirmed and paid via UPI.', 'Meena R', at(-63, 16, 5)],
      ['Staff Assigned', 'Assigned to Divya S by CarePlus Home Services.', 'CarePlus Home Services', at(-63, 17, 0)],
      ['On the Way', 'Divya S punched in and is on the way.', 'Divya S', at(-62, 7, 40)],
      ['In Service', 'Divya S started the service.', 'Divya S', at(-62, 8, 0)],
      ['Completed', 'Divya S punched out and completed the service.', 'Divya S', at(-62, 20, 5)],
    ],
  },
  {
    code: 'AN-2790', customer: 'meena', service: 'c4', price: 499, vendor: 'shine', staff: 'priya',
    status: 'Cancelled', method: 'UPI', payStatus: 'refunded', payRef: 'PAY-279033', payOffsetDays: -17,
    dateOffset: -15, time: '04:00 PM', createdAt: at(-17, 11, 15), eta: '—',
    address: '45, Gandhi Road, Avanashi, Tiruppur - 641654', preference: 'Female',
    events: [
      ['Booked', 'Booking confirmed and paid via UPI.', 'Meena R', at(-17, 11, 15)],
      ['Staff Assigned', 'Assigned to Priya M by ShineHome Cleaners.', 'ShineHome Cleaners', at(-16, 9, 30)],
      ['Cancelled', 'Guest visit planned at home; customer requested cancellation. Refund initiated.', 'Meena R', at(-15, 8, 10)],
    ],
  },
  {
    code: 'AN-2860', customer: 'kavitha', service: 's2', price: 349, vendor: 'careplus', staff: 'divya',
    status: 'Completed', method: 'UPI', payStatus: 'paid', payRef: 'PAY-286044', payOffsetDays: -21,
    dateOffset: -20, time: '10:00 AM', createdAt: at(-21, 19, 40), eta: '—',
    address: '12, Anna Nagar, Avanashi, Tiruppur - 641654', preference: 'Female',
    events: [
      ['Booked', 'Booking confirmed and paid via UPI.', 'Kavitha S', at(-21, 19, 40)],
      ['Staff Assigned', 'Assigned to Divya S by CarePlus Home Services.', 'CarePlus Home Services', at(-20, 8, 30)],
      ['On the Way', 'Divya S punched in and is on the way.', 'Divya S', at(-20, 9, 35)],
      ['In Service', 'Divya S started the service.', 'Divya S', at(-20, 10, 0)],
      ['Completed', 'Divya S punched out and completed the service.', 'Divya S', at(-20, 10, 45)],
      ['Report Added', 'Divya S added a patient report.', 'Divya S', at(-20, 10, 55)],
    ],
  },
  {
    code: 'AN-2847', customer: 'karthik', service: 'c5', price: 799, vendor: 'shine', staff: 'priya',
    status: 'Completed', method: 'Cash After Service', payStatus: 'paid', payRef: 'PAY-CASH', payOffsetDays: -8,
    dateOffset: -8, time: '02:00 PM', createdAt: at(-10, 10, 0), eta: '—',
    address: '8/2, Kongu Nagar, Tiruppur - 641607', preference: 'Any',
    extraHours: 1, extraAmount: 400,
    events: [
      ['Booked', 'Booking confirmed. Pay cash after service.', 'Karthik V', at(-10, 10, 0)],
      ['Staff Assigned', 'Assigned to Priya M by ShineHome Cleaners.', 'ShineHome Cleaners', at(-9, 11, 0)],
      ['On the Way', 'Priya M punched in and is on the way.', 'Priya M', at(-8, 13, 40)],
      ['In Service', 'Priya M started the service.', 'Priya M', at(-8, 14, 0)],
      ['Extra Hours Approved', '1 extra hour(s) approved (+₹400). Extra sofa cushions shampooed on customer request.', 'Admin', at(-8, 15, 30)],
      ['Completed', 'Priya M punched out and completed the service.', 'Priya M', at(-8, 16, 0)],
    ],
  },
  {
    code: 'AN-2835', customer: 'meena', service: 's16', price: 899, vendor: 'careplus', staff: 'ramesh',
    status: 'Completed', method: 'UPI', payStatus: 'paid', payRef: 'PAY-283555', payOffsetDays: -4,
    dateOffset: -3, time: '09:00 AM', createdAt: at(-4, 20, 15), eta: '—',
    address: '45, Gandhi Road, Avanashi, Tiruppur - 641654', preference: 'Any',
    extraHours: 1, extraAmount: 112,
    events: [
      ['Booked', 'Booking confirmed and paid via UPI.', 'Meena R', at(-4, 20, 15)],
      ['Staff Assigned', 'Assigned to Ramesh K by CarePlus Home Services.', 'CarePlus Home Services', at(-4, 21, 0)],
      ['On the Way', 'Ramesh K punched in and is on the way.', 'Ramesh K', at(-3, 8, 35)],
      ['In Service', 'Ramesh K started the service.', 'Ramesh K', at(-3, 9, 0)],
      ['Extra Hours Approved', '1 extra hour(s) approved (+₹112). Evening medicine support needed till family returned.', 'Admin', at(-3, 16, 40)],
      ['Completed', 'Ramesh K punched out and completed the service.', 'Ramesh K', at(-3, 17, 10)],
      ['Report Added', 'Ramesh K added a patient report.', 'Ramesh K', at(-3, 17, 30)],
    ],
  },
  // ------------------------------------------------------------- today / live
  {
    code: 'AN-2794', customer: 'karthik', service: 'c1', price: 2499, vendor: 'shine', staff: 'priya',
    status: 'In Service', method: 'UPI', payStatus: 'paid', payRef: 'PAY-279466', payOffsetDays: -3,
    dateOffset: 0, time: '09:00 AM', createdAt: at(-3, 14, 25), eta: '—',
    address: '8/2, Kongu Nagar, Tiruppur - 641607', preference: 'Any',
    punchedInAt: at(0, 8, 45), punchedOutAt: null,
    events: [
      ['Booked', 'Booking confirmed and paid via UPI.', 'Karthik V', at(-3, 14, 25)],
      ['Staff Assigned', 'Assigned to Priya M by ShineHome Cleaners.', 'ShineHome Cleaners', at(-2, 10, 10)],
      ['On the Way', 'Priya M punched in and is on the way.', 'Priya M', at(0, 8, 45)],
      ['In Service', 'Priya M started the service.', 'Priya M', at(0, 9, 5)],
    ],
  },
  {
    code: 'AN-2820', customer: 'kavitha', service: 's5', price: 1499, vendor: 'careplus', staff: 'ramesh',
    status: 'Staff Assigned', method: 'Cash After Service', payStatus: 'pending', payRef: 'PAY-CASH', payOffsetDays: -1,
    dateOffset: 0, time: '11:00 AM', createdAt: at(-1, 17, 45), eta: '15 min',
    address: '12, Anna Nagar, Avanashi, Tiruppur - 641654', preference: 'Any',
    events: [
      ['Booked', 'Booking confirmed. Pay cash after service.', 'Kavitha S', at(-1, 17, 45)],
      ['Staff Assigned', 'Assigned to Ramesh K by CarePlus Home Services.', 'CarePlus Home Services', at(-1, 18, 20)],
    ],
  },
  // ------------------------------------------------------------- upcoming
  {
    code: 'AN-2841', customer: 'meena', service: 's7', price: 799, vendor: null, staff: null,
    status: 'Booked', method: 'UPI', payStatus: 'paid', payRef: 'PAY-284177', payOffsetDays: -1,
    dateOffset: 1, time: '10:00 AM', createdAt: at(-1, 9, 15), eta: '—',
    address: '45, Gandhi Road, Avanashi, Tiruppur - 641654', preference: 'Any',
    events: [['Booked', 'Booking confirmed and paid via UPI.', 'Meena R', at(-1, 9, 15)]],
  },
  {
    code: 'AN-2852', customer: 'karthik', service: 'p1', price: 599, vendor: null, staff: null,
    status: 'Booked', method: 'Wallet', payStatus: 'paid', payRef: 'PAY-285288', payOffsetDays: 0,
    dateOffset: 1, time: '08:00 AM', createdAt: at(0, 8, 30), eta: '—',
    address: '8/2, Kongu Nagar, Tiruppur - 641607', preference: 'Any',
    events: [['Booked', 'Booking confirmed and paid via Wallet.', 'Karthik V', at(0, 8, 30)]],
  },
  {
    code: 'AN-2801', customer: 'kavitha', service: 's3', price: 199, vendor: null, staff: null,
    status: 'Booked', method: 'UPI', payStatus: 'paid', payRef: 'PAY-280199', payOffsetDays: -2,
    dateOffset: 2, time: '05:00 PM', createdAt: at(-2, 11, 5), eta: '—',
    address: '12, Anna Nagar, Avanashi, Tiruppur - 641654', preference: 'Any',
    events: [['Booked', 'Booking confirmed and paid via UPI.', 'Kavitha S', at(-2, 11, 5)]],
  },
  {
    code: 'AN-2865', customer: 'lakshmi', service: 'c6', price: 499, vendor: null, staff: null,
    status: 'Booked', method: 'Card', payStatus: 'paid', payRef: 'PAY-286533', payOffsetDays: 0,
    dateOffset: 3, time: '10:00 AM', createdAt: at(0, 9, 40), eta: '—',
    address: '21, Market Street, Palladam - 641664', preference: 'Female',
    events: [['Booked', 'Booking confirmed and paid via Card.', 'Lakshmi P', at(0, 9, 40)]],
  },
];

async function seed() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  await withTransaction(async (client) => {
    // Start clean every time the seed runs.
    await client.query(`
      TRUNCATE TABLE booking_events, notifications, patient_reports, extra_hour_requests, payments,
                     bookings, service_voice, services, service_groups, categories, staff, vendors,
                     whatsapp_templates, vendor_plans, users
      RESTART IDENTITY CASCADE
    `);

    // ------------------------------------------------------------ catalog
    const categoryIds = {};
    for (const c of CATEGORIES) {
      const { rows } = await client.query(
        `INSERT INTO categories (slug, name, label, blurb, icon, color, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
        [c.slug, c.name, c.label, c.blurb, c.icon, c.color, c.sort],
      );
      categoryIds[c.slug] = rows[0].id;
    }

    const groupIds = {};
    for (const g of GROUPS) {
      const { rows } = await client.query(
        `INSERT INTO service_groups (category_id, name, sort_order) VALUES ($1, $2, $3) RETURNING id`,
        [categoryIds[g.category], g.name, g.sort],
      );
      groupIds[g.key] = rows[0].id;
    }

    const serviceIds = {};
    const sortByGroup = {};
    for (const s of SERVICES) {
      const sort = (sortByGroup[s.group] = (sortByGroup[s.group] || 0) + 1);
      const { rows } = await client.query(
        `INSERT INTO services (group_id, name, price, duration, rating, description, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
        [groupIds[s.group], s.name, s.price, s.duration, s.rating, s.description, sort],
      );
      const id = rows[0].id;
      serviceIds[s.key] = id;
      const voice = generateVoiceMap(s);
      for (const [lang, text] of Object.entries(voice)) {
        await client.query(
          `INSERT INTO service_voice (service_id, lang, text) VALUES ($1, $2, $3)`,
          [id, lang, text],
        );
      }
    }

    // ------------------------------------------------------------ plans / templates
    for (const p of PLANS) {
      await client.query(
        `INSERT INTO vendor_plans (id, name, price, months, description, sort_order) VALUES ($1, $2, $3, $4, $5, $6)`,
        [p.id, p.name, p.price, p.months, p.description, p.sort],
      );
    }
    for (const t of TEMPLATES) {
      await client.query(
        `INSERT INTO whatsapp_templates (key, title, body) VALUES ($1, $2, $3)`,
        [t.key, t.title, t.body],
      );
    }

    // ------------------------------------------------------------ users
    const userIds = {};
    for (const u of USERS) {
      const createdAt = at(-u.createdOffset, 10, 0);
      const { rows } = await client.query(
        `INSERT INTO users (role, partner_type, name, phone, email, password_hash, city, address, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
        [u.role, u.partnerType, u.name, u.phone, u.email, passwordHash, u.city, u.address || null, createdAt],
      );
      userIds[u.key] = rows[0].id;
    }

    // ------------------------------------------------------------ vendors
    const vendorIds = {};
    for (const v of VENDORS) {
      const expiresAt = v.expiresOffsetDays === null ? null : at(v.expiresOffsetDays, 23, 59);
      const { rows } = await client.query(
        `INSERT INTO vendors (user_id, company, phone, city, services, status, plan, subscription_active,
                              subscription_expires_at, rating, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
        [
          userIds[v.user], v.company, v.phone, v.city, v.services, v.status, v.plan,
          v.subscriptionActive, expiresAt, v.rating, at(-v.createdOffset, 11, 0),
        ],
      );
      vendorIds[v.key] = rows[0].id;
    }

    // ------------------------------------------------------------ staff
    const staffIds = {};
    for (const s of STAFF) {
      const { rows } = await client.query(
        `INSERT INTO staff (user_id, vendor_id, name, phone, skill, experience, status, available, rating, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
        [
          userIds[s.user], s.vendor ? vendorIds[s.vendor] : null, s.name, s.phone, s.skill, s.experience,
          s.status, s.available, s.rating, at(-s.createdOffset, 10, 30),
        ],
      );
      staffIds[s.key] = rows[0].id;
    }

    // ------------------------------------------------------------ subscription payments
    const subscriptionPayments = [
      { vendor: 'careplus', amount: 1299, method: 'UPI', plan: 'Quarterly', ref: 'PAY-610241', offset: -5 },
      { vendor: 'shine', amount: 499, method: 'Card', plan: 'Monthly', ref: 'PAY-573310', offset: -18 },
      { vendor: 'shine', amount: 499, method: 'Card', plan: 'Monthly', ref: 'PAY-553012', offset: -48 },
      { vendor: 'careplus', amount: 499, method: 'UPI', plan: 'Monthly', ref: 'PAY-520011', offset: -95 },
    ];
    for (const p of subscriptionPayments) {
      await client.query(
        `INSERT INTO payments (vendor_id, kind, method, amount, status, reference, plan_name, created_at)
         VALUES ($1, 'subscription', $2, $3, 'paid', $4, $5, $6)`,
        [vendorIds[p.vendor], p.method, p.amount, p.ref, p.plan, at(p.offset, 15, 20)],
      );
    }

    // ------------------------------------------------------------ bookings
    const bookingIds = {};
    for (const b of BOOKINGS) {
      const extraHours = b.extraHours || 0;
      const extraAmount = b.extraAmount || 0;
      const total = b.price + FEE + extraAmount;
      const updatedAt = b.events[b.events.length - 1][3];
      const { rows } = await client.query(
        `INSERT INTO bookings
           (code, customer_id, service_id, vendor_id, staff_id, price, platform_fee, total,
            scheduled_date, scheduled_time, address, staff_preference, status, payment_method, payment_id,
            eta, extra_hours, extra_amount, punched_in_at, punched_out_at, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)
         RETURNING id`,
        [
          b.code, userIds[b.customer], serviceIds[b.service], b.vendor ? vendorIds[b.vendor] : null,
          b.staff ? staffIds[b.staff] : null, b.price, FEE, total, dayString(b.dateOffset), b.time,
          b.address, b.preference, b.status, b.method, b.payRef, b.eta || '—', extraHours, extraAmount,
          b.punchedInAt || null, b.punchedOutAt || null, b.createdAt, updatedAt,
        ],
      );
      const bookingId = rows[0].id;
      bookingIds[b.code] = bookingId;

      for (const [status, note, actor, createdAt] of b.events) {
        await client.query(
          `INSERT INTO booking_events (booking_id, status, note, actor, created_at) VALUES ($1, $2, $3, $4, $5)`,
          [bookingId, status, note, actor, createdAt],
        );
      }

      await client.query(
        `INSERT INTO payments (booking_id, vendor_id, kind, method, amount, status, reference, created_at)
         VALUES ($1, $2, 'booking', $3, $4, $5, $6, $7)`,
        [bookingId, b.vendor ? vendorIds[b.vendor] : null, b.method, total, b.payStatus, b.payRef, at(b.payOffsetDays ?? b.dateOffset, 10, 5)],
      );
    }

    // ------------------------------------------------------------ patient reports
    const report1 = await client.query(
      `INSERT INTO patient_reports (booking_id, staff_id, condition, bp, sugar, temp, pulse, medicines, notes, photo_note, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
      [
        bookingIds['AN-2835'], staffIds.ramesh, 'Stable & recovering', '126/82', '118 mg/dL', '98.4°F', '76 bpm',
        'Paracetamol 650mg after food (SOS); Vitamin C once daily',
        'Surgical wound is clean and dry. Patient walked a few steps with support. Family advised to keep the dressing dry for 2 more days.',
        'Wound photo shared with family on WhatsApp.',
        at(-3, 17, 30),
      ],
    );
    await client.query(
      `INSERT INTO patient_reports (booking_id, staff_id, condition, bp, sugar, temp, pulse, medicines, notes, photo_note, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        bookingIds['AN-2860'], staffIds.divya, 'Healing well', '130/86', '104 mg/dL', '98.2°F', '72 bpm',
        'Tab. Amoxicillin 500mg — course completed',
        'Dressing changed. No signs of infection. Next review after 3 days.',
        'Dressing photo attached to patient file.',
        at(-20, 10, 55),
      ],
    );

    // ------------------------------------------------------------ extra hours
    const calc = (code, hours) => {
      const b = BOOKINGS.find((x) => x.code === code);
      const s = SERVICES.find((x) => x.key === b.service);
      const rate = hourlyRateFor(b.price, s.duration);
      return { rate, amount: rate * hours, bookingId: bookingIds[code] };
    };

    // Approved — AN-2847 (1 hr)
    {
      const { rate, amount, bookingId } = calc('AN-2847', 1);
      const r = await client.query(
        `INSERT INTO extra_hour_requests (booking_id, staff_id, hours, reason, hourly_rate, amount, status, created_at, decided_at, decided_by)
         VALUES ($1, $2, 1, $3, $4, $5, 'Approved', $6, $7, $8) RETURNING id`,
        [
          bookingId, staffIds.priya,
          'Extra sofa cushions shampooed on customer request.',
          rate, amount, at(-8, 15, 10), at(-8, 15, 30), userIds.admin,
        ],
      );
      await client.query(
        `INSERT INTO notifications (user_id, title, body, read, created_at) VALUES ($1, $2, $3, true, $4)`,
        [userIds['staff-priya'], 'Extra hours approved • AN-2847', '1 extra hour(s) approved for Sofa & Carpet Shampoo.', at(-8, 15, 30)],
      );
      void r;
    }

    // Approved — AN-2835 (1 hr)
    {
      const { rate, amount, bookingId } = calc('AN-2835', 1);
      await client.query(
        `INSERT INTO extra_hour_requests (booking_id, staff_id, hours, reason, hourly_rate, amount, status, created_at, decided_at, decided_by)
         VALUES ($1, $2, 1, $3, $4, $5, 'Approved', $6, $7, $8)`,
        [
          bookingId, staffIds.ramesh,
          'Evening medicine support needed till family returned.',
          rate, amount, at(-3, 16, 20), at(-3, 16, 40), userIds.admin,
        ],
      );
    }

    // Rejected — AN-2835 follow-up (2 hrs requested after duty)
    {
      const { rate, amount, bookingId } = calc('AN-2835', 2);
      await client.query(
        `INSERT INTO extra_hour_requests (booking_id, staff_id, hours, reason, hourly_rate, amount, status, created_at, decided_at, decided_by)
         VALUES ($1, $2, 2, $3, $4, $5, 'Rejected', $6, $7, $8)`,
        [
          bookingId, staffIds.ramesh,
          'Requested 2 more hours for night stay; family arranged a relative instead.',
          rate, amount, at(-3, 18, 0), at(-3, 18, 25), userIds.admin,
        ],
      );
    }

    // Pending — AN-2794 (2 hrs) → shows up for vendor + admin approval
    {
      const { rate, amount, bookingId } = calc('AN-2794', 2);
      await client.query(
        `INSERT INTO extra_hour_requests (booking_id, staff_id, hours, reason, hourly_rate, amount, status, created_at)
         VALUES ($1, $2, 2, $3, $4, $5, 'Pending', $6)`,
        [
          bookingId, staffIds.priya,
          'Deep cleaning of balcony and utility area took longer than planned; customer requested 2 extra hours.',
          rate, amount, at(0, 11, 10),
        ],
      );
      await client.query(
        `INSERT INTO notifications (user_id, title, body, read, created_at) VALUES ($1, $2, $3, false, $4)`,
        [userIds.admin, 'Extra hours approval pending', 'Priya M requested 2 extra hours for booking AN-2794 (₹834).', at(0, 11, 10)],
      );
      await client.query(
        `INSERT INTO notifications (user_id, title, body, read, created_at) VALUES ($1, $2, $3, false, $4)`,
        [userIds['vendor-shine'], 'Extra hours approval pending', 'Priya M requested 2 extra hours for booking AN-2794.', at(0, 11, 10)],
      );
    }

    // ------------------------------------------------------------ notifications
    const notifications = [
      // Kavitha (customer)
      ['kavitha', 'Booking AN-2860 completed', 'Dressing & Wound Care was completed. Thank you for choosing AarogyaNest.', true, at(-20, 10, 46)],
      ['kavitha', 'Patient report ready • AN-2860', 'Dressing & Wound Care: condition Healing well.', true, at(-20, 10, 56)],
      ['kavitha', 'Booking AN-2801 confirmed', 'BP & Sugar Check • ' + dayString(2) + ' 05:00 PM • Total ₹248', true, at(-2, 11, 6)],
      ['kavitha', 'Booking AN-2820 confirmed', 'General Nursing Care (12 hrs) • ' + dayString(0) + ' 11:00 AM • Total ₹1548', false, at(-1, 17, 46)],
      ['kavitha', 'Booking AN-2820: staff assigned', 'Ramesh K will serve you for General Nursing Care (12 hrs).', false, at(-1, 18, 21)],
      // Meena (customer)
      ['meena', 'Booking AN-2835 confirmed', 'Post-Surgery Recovery Care • ' + dayString(-3) + ' 09:00 AM • Total ₹1060', true, at(-4, 20, 16)],
      ['meena', 'Booking AN-2835 completed', 'Post-Surgery Recovery Care was completed. Thank you for choosing AarogyaNest.', true, at(-3, 17, 11)],
      ['meena', 'Patient report ready • AN-2835', 'Post-Surgery Recovery Care: condition Stable & recovering.', true, at(-3, 17, 31)],
      ['meena', 'Booking AN-2841 confirmed', 'Elderly Care Attendant (8 hrs) • ' + dayString(1) + ' 10:00 AM • Total ₹848', false, at(-1, 9, 16)],
      // Karthik (customer)
      ['karthik', 'Booking AN-2852 confirmed', 'Physiotherapy Session at Home • ' + dayString(1) + ' 08:00 AM • Total ₹648', false, at(0, 8, 31)],
      ['karthik', 'Booking AN-2794: service started', 'Full Home Deep Cleaning (2BHK) is in progress.', false, at(0, 9, 6)],
      ['karthik', 'Payment received • AN-2847', 'We received ₹1248 for Sofa & Carpet Shampoo via Cash After Service.', true, at(-8, 16, 5)],
      // Lakshmi
      ['lakshmi', 'Booking AN-2865 confirmed', 'Regular Home Cleaning • ' + dayString(3) + ' 10:00 AM • Total ₹548', false, at(0, 9, 41)],
      // Vendor — ShineHome
      ['vendor-shine', 'Booking assigned • AN-2794', 'ShineHome Cleaners is allocated for Full Home Deep Cleaning (2BHK) of Karthik V.', true, at(-2, 10, 12)],
      // Vendor — CarePlus
      ['vendor-careplus', 'Subscription active', 'Your Quarterly plan is active. Bookings, staff and earnings are unlocked.', true, at(-5, 15, 21)],
      ['vendor-careplus', 'New booking confirmed • AN-2820', 'General Nursing Care (12 hrs) • ' + dayString(0) + ' 11:00 AM • ₹1548.', false, at(-1, 17, 47)],
      // Vendor — MoveWell
      ['vendor-movewell', 'Complete your subscription', 'Your account is pending admin approval. Subscribe to unlock bookings once approved.', false, at(-3, 11, 5)],
      // Staff — Ramesh
      ['staff-ramesh', 'New duty assigned • AN-2820', 'General Nursing Care (12 hrs) • ' + dayString(0) + ' 11:00 AM • 12, Anna Nagar, Avanashi, Tiruppur - 641654', false, at(-1, 18, 22)],
      // Staff — Divya
      ['staff-divya', 'Welcome to AarogyaNest Partner', 'Accept available work from the Works tab. Call support if you need help.', true, at(-5, 10, 0)],
      // Admin
      ['admin', 'Vendor approval pending', 'MoveWell Physio & Rehab is waiting for admin approval.', false, at(-3, 11, 1)],
      ['admin', 'Vendor approval pending', 'QuickCare Diagnostics was blocked by admin.', true, at(-29, 12, 0)],
      ['admin', 'Subscription renewed', 'CarePlus Home Services paid ₹1,299 for the Quarterly plan (PAY-610241).', true, at(-5, 15, 21)],
    ];
    for (const [userKey, title, body, read, createdAt] of notifications) {
      await client.query(
        `INSERT INTO notifications (user_id, title, body, read, created_at) VALUES ($1, $2, $3, $4, $5)`,
        [userIds[userKey], title, body, read, createdAt],
      );
    }

    // Keep a reference so linters do not flag the unused report id.
    void report1;
  });

  console.log('[db] seed complete');
  console.log(`[db] ${CATEGORIES.length} categories, ${GROUPS.length} groups, ${SERVICES.length} services (voice in 6 languages)`);
  console.log(`[db] ${USERS.length} users, ${VENDORS.length} vendors, ${STAFF.length} staff, ${BOOKINGS.length} bookings`);
  console.log(`[db] demo login password for every account: ${DEMO_PASSWORD}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  seed()
    .then(() => pool.end())
    .catch(async (err) => {
      console.error('[db] seed failed:', err);
      await pool.end().catch(() => {});
      process.exit(1);
    });
}
