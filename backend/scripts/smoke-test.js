/**
 * End-to-end API smoke test for AarogyaNest.
 * Usage: npm run smoke   (backend must be running; run `npm run db:seed` again afterwards
 *                         to restore the pristine demo data)
 */
const BASE = process.env.API_URL || 'http://localhost:4000/api';

let passed = 0;
const failures = [];

function check(name, condition, extra) {
  if (condition) {
    passed += 1;
    return;
  }
  failures.push(name);
  console.error(`  ✗ FAIL: ${name}${extra !== undefined ? ` -> ${JSON.stringify(extra)}` : ''}`);
}

async function call(method, path, { token, body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    /* empty body */
  }
  return { status: res.status, body: json, data: json?.data, error: json?.error };
}

const login = async (identifier, password = '123456') => {
  const r = await call('POST', '/auth/login', { body: { identifier, password } });
  check(`login ${identifier}`, r.status === 200 && !!r.data?.token, r.body);
  return r.data;
};

const borrowMoneyField = (obj) => {
  const moneyKeys = ['price', 'platformFee', 'total', 'extraAmount', 'paymentMethod', 'paymentId'];
  return moneyKeys.filter((k) => obj && k in obj);
};

const section = (label) => console.log(`\n— ${label}`);

async function main() {
  section('Health & catalog');
  {
    const h = await call('GET', '/health');
    check('health ok', h.status === 200 && h.data?.status === 'ok', h.body);
  }
  const cats = await call('GET', '/catalog/categories');
  check('3 categories', cats.status === 200 && cats.data?.length === 3, cats.data?.length);
  const slug = cats.data?.[0]?.slug;
  const groups = await call('GET', `/catalog/categories/${slug}/groups`);
  check('groups for first category', groups.status === 200 && groups.data?.length >= 1, groups.status);
  const svcs = await call('GET', '/catalog/services');
  check('31 services', svcs.status === 200 && svcs.data?.length === 31, svcs.data?.length);
  check(
    'every service has 6-language voice',
    svcs.data?.every((s) => ['en', 'ta', 'ml', 'kn', 'te', 'hi'].every((l) => typeof s.voice?.[l] === 'string' && s.voice[l].length > 10)),
  );
  const taSvc = svcs.data?.[0];
  const voiceTa = await call('GET', `/catalog/services/${taSvc.id}/voice?lang=ta`);
  check('voice endpoint returns Tamil text', voiceTa.status === 200 && voiceTa.data?.text === taSvc.voice.ta, voiceTa.body);
  const voiceBad = await call('GET', `/catalog/services/${taSvc.id}/voice?lang=xx`);
  check('voice endpoint rejects unknown lang', voiceBad.status === 400, voiceBad.status);
  const plans = await call('GET', '/catalog/plans');
  check('3 plans with expected prices', plans.data?.length === 3 && plans.data.map((p) => p.price).join(',') === '499,1299,4999', plans.data);
  const search = await call('GET', '/catalog/services?search=cleaning');
  check('search filter works', search.status === 200 && search.data.length > 0 && search.data.every((s) => /clean/i.test(s.name + s.description)), search.data?.length);

  section('Auth');
  const customer = await login('customer@aarogyanest.in');
  const karthik = await login('karthik@aarogyanest.in');
  const staff = await login('staff@aarogyanest.in'); // Ramesh K
  const staff2 = await login('divya@aarogyanest.in'); // Divya S
  const vendor = await login('vendor@aarogyanest.in'); // CarePlus (active)
  const admin = await login('admin@aarogyanest.in');
  const shine = await login('shine@aarogyanest.in'); // ShineHome (active)
  const movewell = await login('movewell@aarogyanest.in'); // Pending, no subscription
  check('customer profile loaded', customer?.user?.role === 'customer' && !customer.vendor && !customer.staff);
  check('staff profile loaded', staff?.staff?.name === 'Ramesh K' && staff.vendor === null);
  check('vendor profile loaded + live subscription', vendor?.vendor?.company === 'CarePlus Home Services' && vendor.vendor.subscriptionLive === true);
  const badLogin = await call('POST', '/auth/login', { body: { identifier: 'customer@aarogyanest.in', password: 'wrong' } });
  check('wrong password -> 401', badLogin.status === 401, badLogin.body);
  const me = await call('GET', '/auth/me', { token: customer.token });
  check('/auth/me works', me.status === 200 && me.data.user.email === 'customer@aarogyanest.in');

  section('RBAC');
  check('no token -> 401', (await call('GET', '/bookings')).status === 401);
  check('customer cannot read admin stats', (await call('GET', '/admin/stats', { token: customer.token })).status === 403);
  check('staff cannot use vendor API', (await call('GET', '/vendor/me', { token: staff.token })).status === 403);
  check('vendor cannot read customer bookings list', (await call('GET', '/bookings', { token: vendor.token })).status === 403);

  section('Customer bookings & payments');
  const myBookings = await call('GET', '/bookings', { token: customer.token });
  check('customer sees own bookings', myBookings.status === 200 && myBookings.data.length >= 4, myBookings.data?.length);
  const track = await call('GET', '/bookings/AN-2820/track', { token: customer.token });
  check('track by code returns events', track.status === 200 && track.data.events.length >= 2, track.body);
  check('customer sees money fields', track.data?.booking?.total === 1548 && track.data.booking.paymentMethod === 'Cash After Service');

  const badPay = await call('POST', '/bookings', {
    token: customer.token,
    body: {
      serviceId: taSvc.id,
      date: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
      time: '10:00 AM',
      address: 'Test address, Tiruppur',
      paymentMethod: 'UPI',
      paymentDetails: { upiId: 'not-a-upi' },
    },
  });
  check('invalid UPI rejected', badPay.status === 400 && badPay.error?.code === 'INVALID_UPI', badPay.body);

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 3);
  const dateStr = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
  const created = await call('POST', '/bookings', {
    token: customer.token,
    body: {
      serviceId: taSvc.id,
      date: dateStr,
      time: '11:30 AM',
      address: '12, Anna Nagar, Avanashi, Tiruppur - 641654',
      staffPreference: 'Female',
      paymentMethod: 'UPI',
      paymentDetails: { upiId: 'kavitha@upi' },
    },
  });
  check('create booking (UPI) 201', created.status === 201 && created.data.code?.startsWith('AN-'), created.body);
  check('total = price + 49', created.data?.total === taSvc.price + 49, created.data?.total);
  check('payment id assigned', /^PAY-\d{6}$/.test(created.data?.paymentId || ''), created.data?.paymentId);
  const createdId = created.data?.id;

  const cash = await call('POST', '/bookings', {
    token: customer.token,
    body: {
      serviceId: taSvc.id,
      date: dateStr,
      time: '04:00 PM',
      address: '12, Anna Nagar, Avanashi, Tiruppur - 641654',
      paymentMethod: 'Cash After Service',
    },
  });
  check('cash booking pending payment id PAY-CASH', cash.status === 201 && cash.data.paymentId === 'PAY-CASH', cash.body);

  const cardBad = await call('POST', '/bookings', {
    token: customer.token,
    body: {
      serviceId: taSvc.id,
      date: dateStr,
      time: '04:00 PM',
      address: '12, Anna Nagar, Avanashi',
      paymentMethod: 'Card',
      paymentDetails: { cardNumber: '4111111111111111', expiry: '01/20', cvv: '123' },
    },
  });
  check('expired card rejected', cardBad.status === 400 && cardBad.error?.code === 'INVALID_CARD', cardBad.body);

  const cardOk = await call('POST', '/bookings', {
    token: customer.token,
    body: {
      serviceId: taSvc.id,
      date: dateStr,
      time: '04:00 PM',
      address: '12, Anna Nagar, Avanashi',
      paymentMethod: 'Card',
      paymentDetails: { cardNumber: '4111111111111111', expiry: '12/34', cvv: '123' },
    },
  });
  check('card booking succeeds', cardOk.status === 201 && /^PAY-\d{6}$/.test(cardOk.data.paymentId || ''), cardOk.body);

  const cancel = await call('POST', `/bookings/${createdId}/cancel`, { token: customer.token, body: { reason: 'Smoke test cancel' } });
  check('cancel own booking', cancel.status === 200 && cancel.data.status === 'Cancelled', cancel.body);
  const cancelOther = await call('POST', '/bookings/AN-2794/cancel', { token: karthik.token });
  check('cannot cancel in-progress booking', cancelOther.status === 400, cancelOther.body);
  const cancelNotMine = await call('POST', '/bookings/AN-2841/cancel', { token: customer.token });
  check('cannot cancel someone else booking', cancelNotMine.status === 403, cancelNotMine.body);

  section('Staff app + payment privacy');
  const staffMe = await call('GET', '/staff/me', { token: staff.token });
  check('staff me has no subscription gate', staffMe.status === 200 && staffMe.data.subscriptionRequired === false);
  check('staff me has no money fields', borrowMoneyField(staffMe.data).length === 0);
  const works = await call('GET', '/staff/works', { token: staff.token });
  check('works pool lists unassigned Booked jobs', works.status === 200 && works.data.some((b) => b.code === 'AN-2852') && works.data.some((b) => b.code === 'AN-2841'), works.data?.map((b) => b.code));
  check('works pool hides money fields', works.data?.every((b) => borrowMoneyField(b).length === 0), works.data?.map((b) => borrowMoneyField(b)));

  const accept = await call('POST', '/staff/duties/AN-2852/accept', { token: staff.token });
  check('staff accepts AN-2852', accept.status === 200 && accept.data.staffId === staff.staff.id && accept.data.status === 'Staff Assigned', accept.body);
  check('accept response hides money', borrowMoneyField(accept.data).length === 0, borrowMoneyField(accept.data));
  const acceptTaken = await call('POST', '/staff/duties/AN-2852/accept', { token: staff2.token });
  check('taken work cannot be re-accepted', acceptTaken.status === 409, acceptTaken.body);

  const punchIn = await call('POST', '/staff/duties/AN-2852/punch-in', { token: staff.token });
  check('punch-in -> On the Way', punchIn.data?.status === 'On the Way' && !!punchIn.data.punchedInAt, punchIn.body);
  const start = await call('POST', '/staff/duties/AN-2852/start', { token: staff.token });
  check('start -> In Service', start.data?.status === 'In Service', start.body);
  const report = await call('POST', '/staff/duties/AN-2852/reports', {
    token: staff.token,
    body: { condition: 'Stable', bp: '120/80', pulse: '74 bpm', notes: 'Smoke test report', photoNote: 'n/a' },
  });
  check('staff adds patient report', report.status === 201 && report.data.bookingCode === 'AN-2852', report.body);
  const extra = await call('POST', '/staff/duties/AN-2852/extra-hours', {
    token: staff.token,
    body: { hours: 1, reason: 'Smoke test extra hour request' },
  });
  check('staff requests extra hours', extra.status === 201 && extra.data.status === 'Pending' && extra.data.amount === extra.data.hourlyRate, extra.body);
  const extraDup = await call('POST', '/staff/duties/AN-2852/extra-hours', {
    token: staff.token,
    body: { hours: 1, reason: 'Duplicate request' },
  });
  check('duplicate pending extra request blocked', extraDup.status === 409, extraDup.body);
  const punchOut = await call('POST', '/staff/duties/AN-2852/punch-out', { token: staff.token });
  check('punch-out -> Completed', punchOut.data?.status === 'Completed' && !!punchOut.data.punchedOutAt, punchOut.body);
  check('punch-out hides money', borrowMoneyField(punchOut.data).length === 0, borrowMoneyField(punchOut.data));
  const staffView = await call('GET', '/bookings/AN-2820', { token: staff.token });
  check('staff reading booking gets NO money fields', staffView.status === 403 || (staffView.status === 200 && borrowMoneyField(staffView.data).length === 0), staffView.body);
  check('staff cannot read unrelated booking', (await call('GET', '/bookings/AN-2794', { token: staff.token })).status === 403);
  const staffDuties = await call('GET', '/staff/duties', { token: staff.token });
  check('staff duties list', staffDuties.status === 200 && staffDuties.data.some((b) => b.code === 'AN-2820'), staffDuties.data?.map((b) => b.code));
  const staffReports = await call('GET', '/staff/reports', { token: staff.token });
  check('staff sees own reports', staffReports.status === 200 && staffReports.data.length >= 2, staffReports.data?.length);
  const staffExtraList = await call('GET', '/staff/extra-hours', { token: staff.token });
  check('staff sees own extra requests', staffExtraList.status === 200 && staffExtraList.data.length >= 2, staffExtraList.data?.length);
  const avail = await call('PATCH', '/staff/availability', { token: staff.token, body: { available: false } });
  check('staff toggles availability', avail.status === 200 && avail.data.available === false && avail.data.status === 'On Duty', avail.body);
  await call('PATCH', '/staff/availability', { token: staff.token, body: { available: true } });

  section('Vendor subscription lock & unlock');
  const vMe = await call('GET', '/vendor/me', { token: vendor.token });
  check('vendor /me returns plans + payments', vMe.status === 200 && vMe.data.plans.length === 3 && vMe.data.locked === false, vMe.body);
  const dash = await call('GET', '/vendor/dashboard', { token: vendor.token });
  check('vendor dashboard', dash.status === 200 && dash.data.stats.staffCount >= 2, dash.body);
  const vStaff = await call('GET', '/vendor/staff', { token: vendor.token });
  check('vendor lists own staff', vStaff.status === 200 && vStaff.data.every((s) => s.vendorCompany === 'CarePlus Home Services'), vStaff.data);
  const vEarnings = await call('GET', '/vendor/earnings', { token: vendor.token });
  check('vendor earnings', vEarnings.status === 200 && Array.isArray(vEarnings.data.items) && vEarnings.data.items.length >= 2, vEarnings.body);
  const vExtra = await call('GET', '/vendor/extra-hours', { token: vendor.token });
  check('vendor extra hours list', vExtra.status === 200 && vExtra.data.length >= 2, vExtra.data?.length);
  const vReports = await call('GET', '/vendor/reports', { token: vendor.token });
  check('vendor reports list', vReports.status === 200 && vReports.data.length >= 2, vReports.data?.length);

  // Pending vendor without subscription
  const mwMe = await call('GET', '/vendor/me', { token: movewell.token });
  check('movewell locked', mwMe.status === 200 && mwMe.data.locked === true && mwMe.data.vendor.status === 'Pending', mwMe.body);
  const mwDash = await call('GET', '/vendor/dashboard', { token: movewell.token });
  check('locked vendor dashboard -> 402 SUBSCRIPTION_REQUIRED', mwDash.status === 402 && mwDash.error?.code === 'SUBSCRIPTION_REQUIRED', mwDash.body);

  // Expire CarePlus, verify lock, resubscribe.
  const expire = await call('POST', '/vendor/subscription/expire', { token: vendor.token });
  check('expire subscription -> locked', expire.status === 200 && expire.data.locked === true, expire.body);
  const lockedBookings = await call('GET', '/vendor/bookings', { token: vendor.token });
  check('locked vendor bookings -> 402', lockedBookings.status === 402 && lockedBookings.error?.code === 'SUBSCRIPTION_REQUIRED', lockedBookings.body);
  const lockedAddStaff = await call('POST', '/vendor/staff', { token: vendor.token, body: { name: 'Locked Staff' } });
  check('locked vendor add staff -> 402', lockedAddStaff.status === 402, lockedAddStaff.body);
  const stillStaffList = await call('GET', '/vendor/staff', { token: vendor.token });
  check('locked vendor can still view staff', stillStaffList.status === 200, stillStaffList.status);
  const resub = await call('POST', '/vendor/subscription', {
    token: vendor.token,
    body: { planId: 'monthly', paymentMethod: 'UPI', paymentDetails: { upiId: 'careplus@upi' } },
  });
  check('resubscribe monthly activates', resub.status === 201 && resub.data.locked === false && resub.data.vendor.plan === 'Monthly', resub.body);
  const dashAfter = await call('GET', '/vendor/dashboard', { token: vendor.token });
  check('dashboard unlocked again', dashAfter.status === 200, dashAfter.status);

  // Vendor assigns pool booking to own staff + creates/deletes a staff member.
  const divyaId = vStaff.data.find((s) => s.name === 'Divya S')?.id;
  const assign = await call('PATCH', '/vendor/bookings/AN-2841/assign', { token: vendor.token, body: { staffId: divyaId } });
  check('vendor assigns AN-2841 to Divya', assign.status === 200 && assign.data.vendorId === vendor.vendor.id && assign.data.staffName === 'Divya S' && assign.data.status === 'Staff Assigned', assign.body);
  const otherAssign = await call('PATCH', '/vendor/bookings/AN-2794/assign', { token: vendor.token, body: { staffId: divyaId } });
  check('vendor cannot assign another vendor booking', otherAssign.status === 403, otherAssign.body);
  const addStaff = await call('POST', '/vendor/staff', { token: vendor.token, body: { name: 'Smoke Test Staff', phone: '+91 90000 30001', skill: 'Home Care', experience: '2 yrs' } });
  check('vendor adds staff', addStaff.status === 201 && addStaff.data.name === 'Smoke Test Staff', addStaff.body);
  const delStaff = await call('DELETE', `/vendor/staff/${addStaff.data.id}`, { token: vendor.token });
  check('vendor deletes staff', delStaff.status === 200 && delStaff.data.deleted === true, delStaff.body);

  // Vendor approves pending extra request of its own booking (AN-2794 belongs to ShineHome, so CarePlus should be blocked)
  const adminExtra = await call('GET', '/admin/extra-hours', { token: admin.token });
  const pendingExtra = adminExtra.data.find((e) => e.bookingCode === 'AN-2794' && e.status === 'Pending');
  check('pending extra for AN-2794 exists', !!pendingExtra, adminExtra.data?.map((e) => `${e.bookingCode}:${e.status}`));
  if (pendingExtra) {
    const crossVendor = await call('PATCH', `/vendor/extra-hours/${pendingExtra.id}`, { token: vendor.token, body: { approve: true } });
    check('other vendor cannot decide AN-2794 extra hours', crossVendor.status === 404, crossVendor.body);
    const bookBefore = await call('GET', '/bookings/AN-2794', { token: admin.token });
    const ownDecide = await call('PATCH', `/vendor/extra-hours/${pendingExtra.id}`, { token: shine.token, body: { approve: true } });
    check('owning vendor approves extra hours', ownDecide.status === 200 && ownDecide.data.status === 'Approved', ownDecide.body);
    const bookAfter = await call('GET', '/bookings/AN-2794', { token: admin.token });
    check(
      'approval adds extra hours + amount to booking total',
      bookAfter.data.extraHours === bookBefore.data.extraHours + pendingExtra.hours &&
        bookAfter.data.total === bookBefore.data.total + pendingExtra.amount &&
        bookAfter.data.extraAmount === bookBefore.data.extraAmount + pendingExtra.amount,
      { before: bookBefore.data.total, after: bookAfter.data.total },
    );
    const decideAgain = await call('PATCH', `/vendor/extra-hours/${pendingExtra.id}`, { token: shine.token, body: { approve: false } });
    check('deciding twice -> 409', decideAgain.status === 409 && decideAgain.error?.code === 'ALREADY_DECIDED', decideAgain.body);
  }

  section('Admin panel');
  const stats = await call('GET', '/admin/stats', { token: admin.token });
  check('admin stats', stats.status === 200 && stats.data.totals.vendors === 4 && stats.data.revenueTrend.length === 6, stats.body);
  check('category breakdown has 3 categories', stats.data?.categoryBreakdown?.length === 3);
  const adminBookings = await call('GET', '/admin/bookings', { token: admin.token });
  check('admin bookings list', adminBookings.status === 200 && adminBookings.data.length >= 13, adminBookings.data?.length);
  const filterStatus = await call('GET', '/admin/bookings?status=Completed', { token: admin.token });
  check('admin bookings filter by status', filterStatus.data?.every((b) => b.status === 'Completed') && filterStatus.data.length >= 4, filterStatus.data?.length);
  const adminVendors = await call('GET', '/admin/vendors', { token: admin.token });
  const mwVendor = adminVendors.data.find((v) => v.company === 'MoveWell Physio & Rehab');
  check('admin vendors list includes pending MoveWell', !!mwVendor && mwVendor.status === 'Pending');
  const approveVendor = await call('PATCH', `/admin/vendors/${mwVendor.id}`, { token: admin.token, body: { status: 'Approved', subscriptionMonths: 3, plan: 'Quarterly' } });
  check('admin approves vendor + grants 3 months', approveVendor.status === 200 && approveVendor.data.status === 'Approved' && approveVendor.data.subscriptionLive === true, approveVendor.body);
  const subs = await call('GET', '/admin/subscriptions', { token: admin.token });
  check('admin subscriptions data', subs.status === 200 && subs.data.plans.length === 3 && subs.data.payments.length >= 4, subs.body);
  const adminStaff = await call('GET', '/admin/staff', { token: admin.token });
  check('admin staff list', adminStaff.status === 200 && adminStaff.data.length >= 6, adminStaff.data?.length);
  const customers = await call('GET', '/admin/customers', { token: admin.token });
  check('admin customers with booking counts', customers.status === 200 && customers.data.length >= 4 && customers.data.some((c) => c.bookings > 0), customers.body);
  const templates = await call('GET', '/admin/whatsapp-templates', { token: admin.token });
  check('4 whatsapp templates', templates.status === 200 && templates.data.length === 4, templates.data?.length);
  const tplUpdate = await call('PUT', '/admin/whatsapp-templates/reminder', { token: admin.token, body: { body: 'Smoke reminder for {name} — {code} {date} {time} {service}' } });
  check('update whatsapp template', tplUpdate.status === 200 && tplUpdate.data.body.startsWith('Smoke reminder'), tplUpdate.body);
  await call('PUT', '/admin/whatsapp-templates/reminder', { token: admin.token, body: { body: templates.data.find((t) => t.key === 'reminder').body } });
  const allReports = await call('GET', '/admin/patient-reports', { token: admin.token });
  check('admin patient reports', allReports.status === 200 && allReports.data.length >= 3, allReports.data?.length);

  // Admin services CRUD
  const adminGroups = await call('GET', '/admin/groups', { token: admin.token });
  check('admin groups', adminGroups.status === 200 && adminGroups.data.length === 7, adminGroups.data?.length);
  const newSvc = await call('POST', '/admin/services', {
    token: admin.token,
    body: { name: 'Smoke Test Service', price: 555, duration: '45 min', groupId: adminGroups.data[0].id, description: 'Temporary test service' },
  });
  check('admin creates service with generated voice', newSvc.status === 201 && Object.keys(newSvc.data.voice || {}).length === 6, newSvc.body);
  const patchedSvc = await call('PATCH', `/admin/services/${newSvc.data.id}`, { token: admin.token, body: { price: 599, voice: { ta: 'Test Tamil voice line' } } });
  check('admin patches service + Tamil voice', patchedSvc.status === 200 && patchedSvc.data.price === 599 && patchedSvc.data.voice.ta === 'Test Tamil voice line', patchedSvc.body);
  const delSvc = await call('DELETE', `/admin/services/${newSvc.data.id}`, { token: admin.token });
  check('admin deletes unused service', delSvc.status === 200 && delSvc.data.deleted === true, delSvc.body);
  const delUsed = await call('DELETE', `/admin/services/${taSvc.id}`, { token: admin.token });
  check('cannot delete service with bookings', delUsed.status === 409 && delUsed.error?.code === 'SERVICE_IN_USE', delUsed.body);

  // Admin allocation
  const poolBooking = adminBookings.data.find((b) => b.code === 'AN-2801');
  const allocate = await call('PATCH', `/admin/bookings/${poolBooking.id}/allocation`, { token: admin.token, body: { vendorId: vendor.vendor.id, staffId: staff.staff.id, eta: '20 min' } });
  check('admin allocates vendor+staff', allocate.status === 200 && allocate.data.status === 'Staff Assigned' && allocate.data.staffName === 'Ramesh K' && allocate.data.eta === '20 min', allocate.body);

  // Admin adds a vendor, vendor logs in, then delete.
  const newVendor = await call('POST', '/admin/vendors', {
    token: admin.token,
    body: { name: 'Smoke Vendor', company: 'Smoke Test Agency', email: 'smoke.vendor@aarogyanest.in', phone: '+91 90000 30002', city: 'Tiruppur' },
  });
  check('admin creates vendor', newVendor.status === 201 && newVendor.data.status === 'Pending', newVendor.body);
  const smokeLogin = await login('smoke.vendor@aarogyanest.in');
  check('new vendor can log in (locked)', smokeLogin?.vendor?.subscriptionLive === false);
  const delVendor = await call('DELETE', `/admin/vendors/${newVendor.data.id}`, { token: admin.token });
  check('admin deletes vendor', delVendor.status === 200 && delVendor.data.deleted === true, delVendor.body);

  // Admin adds staff with login, new staff logs in, then delete.
  const newStaff = await call('POST', '/admin/staff', {
    token: admin.token,
    body: { name: 'Smoke Staff', email: 'smoke.staff@aarogyanest.in', phone: '+91 90000 30003', vendorId: shine.vendor.id, skill: 'Cleaning', experience: '1 yr' },
  });
  check('admin creates staff with login', newStaff.status === 201 && newStaff.data.email === 'smoke.staff@aarogyanest.in', newStaff.body);
  const smokeStaffLogin = await login('smoke.staff@aarogyanest.in');
  check('new staff can log in', smokeStaffLogin?.staff?.name === 'Smoke Staff');
  const delNewStaff = await call('DELETE', `/admin/staff/${newStaff.data.id}`, { token: admin.token });
  check('admin deletes staff + login', delNewStaff.status === 200 && delNewStaff.data.deleted === true, delNewStaff.body);

  // Admin decides extra hours (new pending from smoke staff request on AN-2852)
  const extrasNow = await call('GET', '/admin/extra-hours', { token: admin.token });
  const smokeExtra = extrasNow.data.find((e) => e.bookingCode === 'AN-2852' && e.status === 'Pending');
  check('pending extra for AN-2852 exists', !!smokeExtra, extrasNow.data?.map((e) => `${e.bookingCode}:${e.status}`));
  if (smokeExtra) {
    const rejected = await call('PATCH', `/admin/extra-hours/${smokeExtra.id}`, { token: admin.token, body: { approve: false, note: 'Smoke test reject' } });
    check('admin rejects extra hours', rejected.status === 200 && rejected.data.status === 'Rejected', rejected.body);
  }

  section('Notifications');
  const notes = await call('GET', '/notifications', { token: customer.token });
  check('customer notifications + unread count', notes.status === 200 && notes.data.items.length >= 5 && typeof notes.data.unread === 'number', notes.body);
  const firstUnread = notes.data.items.find((n) => !n.read);
  if (firstUnread) {
    const readOne = await call('POST', `/notifications/${firstUnread.id}/read`, { token: customer.token });
    check('mark one notification read', readOne.status === 200 && readOne.data.read === true, readOne.body);
  }
  const readAll = await call('POST', '/notifications/read-all', { token: customer.token });
  check('mark all read', readAll.status === 200 && readAll.data.updated >= 1, readAll.body);
  const notesAfter = await call('GET', '/notifications', { token: customer.token });
  check('unread now 0', notesAfter.data.unread === 0, notesAfter.data.unread);

  section('Booking status transitions (non-customer)');
  const st = await call('PATCH', `/bookings/${poolBooking.id}/status`, { token: admin.token, body: { status: 'Completed', note: 'Smoke complete' } });
  check('admin can set status Completed', st.status === 200 && st.data.status === 'Completed', st.body);
  const custStatus = await call('PATCH', `/bookings/${poolBooking.id}/status`, { token: customer.token, body: { status: 'Booked' } });
  check('customer cannot change status', custStatus.status === 403, custStatus.body);

  console.log(`\n${'='.repeat(48)}`);
  console.log(`Smoke test finished: ${passed} passed, ${failures.length} failed`);
  if (failures.length) {
    console.log('Failed checks:');
    failures.forEach((f) => console.log(`  - ${f}`));
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('Smoke test crashed:', err);
  process.exit(1);
});
