import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarCheck, Pencil, Plus, RefreshCw, SlidersHorizontal, Trash2, UserPlus } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useToast } from '../components/Toast.jsx';
import { ConfirmDialog, EmptyState, ErrorBox, Loading, Modal, Pagination, SearchInput, StatusBadge } from '../components/ui.jsx';
import { BOOKING_STATUSES, STAFF_PREFERENCES, fmtDateTime, fmtDay, inr } from '../lib/format.js';
import { usePagination } from '../lib/usePagination.js';

const EMPTY_ALLOC = { vendorId: '', staffId: '', status: 'Booked', eta: '' };
const EMPTY_BOOKING = {
  customerId: '',
  serviceId: '',
  date: '',
  time: '10:00 AM',
  address: '',
  staffPreference: 'Any',
  paymentMethod: 'UPI',
  vendorId: '',
  staffId: '',
  status: 'Booked',
  eta: '',
};
const FALLBACK_METHODS = ['UPI', 'Card', 'Cash After Service', 'Wallet'];

const todayYmd = () => {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export default function Bookings() {
  const { push } = useToast();
  const [searchParams] = useSearchParams();
  const [bookings, setBookings] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [staff, setStaff] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [services, setServices] = useState([]);
  const [config, setConfig] = useState({ platformFee: 0, paymentMethods: FALLBACK_METHODS });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const [status, setStatus] = useState('');
  const [assignFilter, setAssignFilter] = useState('all');

  // Allocation modal (vendor / staff / status / ETA quick edit)
  const [allocating, setAllocating] = useState(null);
  const [allocForm, setAllocForm] = useState(EMPTY_ALLOC);
  const [allocSaving, setAllocSaving] = useState(false);
  const [allocError, setAllocError] = useState('');

  // Full add / edit booking modal
  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null); // null = adding a new booking
  const [form, setForm] = useState(EMPTY_BOOKING);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Delete confirmation
  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [b, v, s, c, svc, cfg] = await Promise.all([
        api('/admin/bookings'),
        api('/admin/vendors'),
        api('/admin/staff'),
        api('/admin/customers'),
        api('/admin/services'),
        api('/catalog/config'),
      ]);
      setBookings(b);
      setVendors(v);
      setStaff(s);
      setCustomers(c);
      setServices(svc);
      if (cfg) {
        setConfig({
          platformFee: Number(cfg.platformFee) || 0,
          paymentMethods: Array.isArray(cfg.paymentMethods) && cfg.paymentMethods.length ? cfg.paymentMethods : FALLBACK_METHODS,
        });
      }
    } catch (err) {
      setError(err.message || 'Unable to load bookings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookings.filter((b) => {
      if (status && b.status !== status) return false;
      if (assignFilter === 'unassigned' && b.vendorId) return false;
      if (assignFilter === 'unassigned' && ['Completed', 'Cancelled'].includes(b.status)) return false;
      if (assignFilter === 'assigned' && !b.vendorId) return false;
      if (!q) return true;
      return [b.code, b.customerName, b.serviceName, b.vendorName, b.staffName, b.address, b.paymentId]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [bookings, search, status, assignFilter]);

  const pg = usePagination(filtered, {
    pageSize: 8,
    resetKey: `${search.trim()}|${status}|${assignFilter}`,
  });

  // ------------------------------------------------------------- allocation
  const openAllocate = (b) => {
    setAllocating(b);
    setAllocForm({ vendorId: b.vendorId || '', staffId: b.staffId || '', status: b.status, eta: b.eta && b.eta !== '—' ? b.eta : '' });
    setAllocError('');
  };

  const staffForAlloc = useMemo(() => {
    if (!allocForm.vendorId) return staff;
    return staff.filter((s) => s.vendorId === allocForm.vendorId || s.id === allocForm.staffId);
  }, [staff, allocForm.vendorId, allocForm.staffId]);

  const onAllocVendorChange = (vendorId) => {
    setAllocForm((f) => {
      const current = staff.find((s) => s.id === f.staffId);
      const keepStaff = current && (!vendorId || current.vendorId === vendorId);
      return { ...f, vendorId, staffId: keepStaff ? f.staffId : '' };
    });
  };

  const onAllocStaffChange = (staffId) => {
    setAllocForm((f) => {
      const member = staff.find((s) => s.id === staffId);
      const vendorId = f.vendorId || member?.vendorId || '';
      let nextStatus = f.status;
      if (staffId && nextStatus === 'Booked') nextStatus = 'Staff Assigned';
      if (!staffId && nextStatus === 'Staff Assigned') nextStatus = 'Booked';
      return { ...f, staffId, vendorId, status: nextStatus };
    });
  };

  const saveAllocation = async () => {
    if (!allocating || allocSaving) return;
    setAllocSaving(true);
    setAllocError('');
    try {
      const updated = await api(`/admin/bookings/${allocating.id}/allocation`, {
        method: 'PATCH',
        body: {
          vendorId: allocForm.vendorId || null,
          staffId: allocForm.staffId || null,
          status: allocForm.status,
          eta: allocForm.eta.trim() || '—',
        },
      });
      setBookings((list) => list.map((b) => (b.id === updated.id ? updated : b)));
      push(`${updated.code} updated — ${updated.status}`);
      setAllocating(null);
    } catch (err) {
      setAllocError(err.message || 'Unable to update allocation.');
    } finally {
      setAllocSaving(false);
    }
  };

  // ------------------------------------------------------- add / edit booking
  const openAdd = () => {
    setEditTarget(null);
    setForm({ ...EMPTY_BOOKING, date: todayYmd(), paymentMethod: config.paymentMethods[0] || 'UPI' });
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (b) => {
    setEditTarget(b);
    setForm({
      customerId: b.customerId || '',
      serviceId: b.serviceId || '',
      date: b.date || todayYmd(),
      time: b.time || '10:00 AM',
      address: b.address || '',
      staffPreference: b.staffPreference || 'Any',
      paymentMethod: b.paymentMethod || 'UPI',
      vendorId: b.vendorId || '',
      staffId: b.staffId || '',
      status: b.status || 'Booked',
      eta: b.eta && b.eta !== '—' ? b.eta : '',
    });
    setFormError('');
    setFormOpen(true);
  };

  const staffForForm = useMemo(() => {
    if (!form.vendorId) return staff;
    return staff.filter((s) => s.vendorId === form.vendorId || s.id === form.staffId);
  }, [staff, form.vendorId, form.staffId]);

  const onFormVendorChange = (vendorId) => {
    setForm((f) => {
      const current = staff.find((s) => s.id === f.staffId);
      const keepStaff = current && (!vendorId || current.vendorId === vendorId);
      return { ...f, vendorId, staffId: keepStaff ? f.staffId : '' };
    });
  };

  const onFormStaffChange = (staffId) => {
    setForm((f) => {
      const member = staff.find((s) => s.id === staffId);
      const vendorId = f.vendorId || member?.vendorId || '';
      let nextStatus = f.status;
      if (staffId && nextStatus === 'Booked') nextStatus = 'Staff Assigned';
      if (!staffId && nextStatus === 'Staff Assigned') nextStatus = 'Booked';
      return { ...f, staffId, vendorId, status: nextStatus };
    });
  };

  const selectedService = services.find((s) => s.id === form.serviceId);
  const previewPrice = selectedService ? Number(selectedService.price) : Number(editTarget?.price || 0);
  const previewExtra = Number(editTarget?.extraAmount || 0);
  const previewTotal = previewPrice + Number(config.platformFee || 0) + previewExtra;

  const saveBooking = async () => {
    if (!formOpen || saving) return;
    setSaving(true);
    setFormError('');
    try {
      const payload = {
        customerId: form.customerId,
        serviceId: form.serviceId,
        date: form.date,
        time: form.time.trim() || '10:00 AM',
        address: form.address.trim(),
        staffPreference: form.staffPreference,
        paymentMethod: form.paymentMethod,
        vendorId: form.vendorId || null,
        staffId: form.staffId || null,
        status: form.status,
        eta: form.eta.trim() || '—',
      };
      if (editTarget) {
        const updated = await api(`/admin/bookings/${editTarget.id}`, { method: 'PATCH', body: payload });
        setBookings((list) => list.map((b) => (b.id === updated.id ? updated : b)));
        push(`${updated.code} updated`);
      } else {
        const created = await api('/admin/bookings', { method: 'POST', body: payload });
        setBookings((list) => [created, ...list]);
        push(`${created.code} created for ${created.customerName}`);
      }
      setFormOpen(false);
    } catch (err) {
      setFormError(err.message || 'Unable to save booking.');
    } finally {
      setSaving(false);
    }
  };

  // -------------------------------------------------------------- delete
  const confirmDelete = async () => {
    if (!deleting || deleteBusy) return;
    setDeleteBusy(true);
    try {
      await api(`/admin/bookings/${deleting.id}`, { method: 'DELETE' });
      setBookings((list) => list.filter((b) => b.id !== deleting.id));
      push(`Booking ${deleting.code} deleted`);
      setDeleting(null);
    } catch (err) {
      push(err.message || 'Unable to delete booking.', 'error');
      setDeleting(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  if (loading && bookings.length === 0) return <Loading label="Loading bookings…" />;
  if (error && bookings.length === 0) return <ErrorBox message={error} onRetry={load} />;

  const unassignedCount = bookings.filter((b) => !b.vendorId && !['Completed', 'Cancelled'].includes(b.status)).length;

  return (
    <div className="page-stack">
      {error && <ErrorBox message={error} onRetry={load} />}

      <div className="stats-grid cols-3">
        <div className="stat-card">
          <div className="stat-icon blue">
            <CalendarCheck size={20} />
          </div>
          <div>
            <div className="stat-value">{bookings.length}</div>
            <div className="stat-label">All bookings</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon amber">
            <UserPlus size={20} />
          </div>
          <div>
            <div className="stat-value">{unassignedCount}</div>
            <div className="stat-label">Waiting for a vendor</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon">
            <SlidersHorizontal size={20} />
          </div>
          <div>
            <div className="stat-value">{bookings.filter((b) => ['On the Way', 'In Service'].includes(b.status)).length}</div>
            <div className="stat-label">Live right now</div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <div className="grow">
            <div className="card-title">Bookings</div>
            <div className="card-sub">Add, edit or delete bookings, and allocate a vendor and staff member from one place.</div>
          </div>
          <button type="button" className="btn btn-sm btn-outline" onClick={load} disabled={loading}>
            {loading ? <span className="spinner sm" /> : <RefreshCw size={14} />} Refresh
          </button>
          <button type="button" className="btn btn-sm btn-primary" onClick={openAdd}>
            <Plus size={15} /> Add booking
          </button>
        </div>
        <div className="card-body" style={{ paddingBottom: 8 }}>
          <div className="toolbar">
            <SearchInput value={search} onChange={setSearch} placeholder="Search code, customer, service, vendor…" />
            <select className="select" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
              <option value="">All statuses</option>
              {BOOKING_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <div className="seg">
              {[
                ['all', 'All'],
                ['unassigned', 'Needs vendor'],
                ['assigned', 'With vendor'],
              ].map(([key, label]) => (
                <button type="button" key={key} className={assignFilter === key ? 'active' : ''} onClick={() => setAssignFilter(key)}>
                  {label}
                </button>
              ))}
            </div>
            <span className="spacer" />
            <span className="muted small">
              Showing {filtered.length} of {bookings.length}
            </span>
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<CalendarCheck size={22} />}
            title={bookings.length === 0 ? 'No bookings yet' : 'No bookings match these filters'}
            text={bookings.length === 0 ? 'Add a booking to get started.' : 'Try clearing the search or choosing a different status.'}
            action={
              bookings.length === 0 ? (
                <button type="button" className="btn btn-sm btn-primary" onClick={openAdd}>
                  <Plus size={14} /> Add booking
                </button>
              ) : (
                <button type="button" className="btn btn-sm btn-outline" onClick={() => { setSearch(''); setStatus(''); setAssignFilter('all'); }}>
                  Clear filters
                </button>
              )
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="data" style={{ minWidth: 1180 }}>
              <thead>
                <tr>
                  <th>Booking</th>
                  <th>Customer</th>
                  <th>Service</th>
                  <th>Vendor</th>
                  <th>Staff</th>
                  <th>Schedule</th>
                  <th>Status</th>
                  <th className="right">Total</th>
                  <th className="right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pg.pageItems.map((b) => (
                  <tr key={b.id}>
                    <td>
                      <span className="mono strong">{b.code}</span>
                      <span className="sub">{fmtDateTime(b.createdAt)}</span>
                    </td>
                    <td>
                      <span className="cell-title">{b.customerName}</span>
                      <span className="sub">{b.customerPhone || '—'}</span>
                    </td>
                    <td>
                      {b.serviceName}
                      <span className="sub">
                        {b.categoryLabel} · {b.duration}
                      </span>
                    </td>
                    <td>
                      {b.vendorId ? b.vendorName : <span className="badge amber">Unassigned</span>}
                      {b.vendorId && <span className="sub">{b.categoryLabel}</span>}
                    </td>
                    <td>
                      {b.staffId ? b.staffName : <span className="muted">Not assigned</span>}
                      <span className="sub">Pref: {b.staffPreference}</span>
                    </td>
                    <td>
                      {fmtDay(b.date)}
                      <span className="sub">
                        {b.time} · ETA {b.eta || '—'}
                      </span>
                    </td>
                    <td>
                      <StatusBadge status={b.status} />
                      {b.extraHours > 0 && <span className="sub">+{b.extraHours} extra hr</span>}
                    </td>
                    <td className="right">
                      <span className="strong">{inr(b.total)}</span>
                      <span className="sub">
                        {b.paymentMethod} · {b.paymentId || '—'}
                      </span>
                    </td>
                    <td className="right">
                      <div className="table-actions">
                        <button type="button" className="btn btn-sm btn-outline" onClick={() => openAllocate(b)} title={`Allocate ${b.code}`}>
                          <SlidersHorizontal size={13} /> Allocate
                        </button>
                        <button type="button" className="icon-btn sm" onClick={() => openEdit(b)} title="Edit booking" aria-label={`Edit booking ${b.code}`}>
                          <Pencil size={14} />
                        </button>
                        <button type="button" className="icon-btn sm danger" onClick={() => setDeleting(b)} title="Delete booking" aria-label={`Delete booking ${b.code}`}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination
          page={pg.page}
          pageCount={pg.pageCount}
          total={pg.total}
          start={pg.start}
          end={pg.end}
          pageSize={pg.pageSize}
          pageSizeOptions={[8, 15, 25, 50]}
          onPageChange={pg.setPage}
          onPageSizeChange={pg.setPageSize}
          label="bookings"
        />
      </div>

      {/* -------------------------------------------------- allocation modal */}
      <Modal
        open={Boolean(allocating)}
        onClose={allocSaving ? undefined : () => setAllocating(null)}
        title={allocating ? `Allocate ${allocating.code}` : 'Allocate booking'}
        subtitle={allocating ? `${allocating.serviceName} · ${allocating.customerName} · ${fmtDay(allocating.date)} ${allocating.time}` : ''}
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setAllocating(null)} disabled={allocSaving}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={saveAllocation} disabled={allocSaving}>
              {allocSaving && <span className="spinner sm" />} Save allocation
            </button>
          </>
        }
      >
        {allocating && (
          <>
            {allocError && (
              <div className="login-error" role="alert">
                {allocError}
              </div>
            )}
            <div className="info-list mb-16">
              <div className="info-row">
                <span className="k">Address</span>
                <span className="v">{allocating.address}</span>
              </div>
              <div className="info-row">
                <span className="k">Payment</span>
                <span className="v">
                  {inr(allocating.total)} · {allocating.paymentMethod} ({allocating.paymentId || '—'})
                </span>
              </div>
              {allocating.extraHours > 0 && (
                <div className="info-row">
                  <span className="k">Extra hours approved</span>
                  <span className="v">
                    {allocating.extraHours} hr · {inr(allocating.extraAmount)}
                  </span>
                </div>
              )}
            </div>

            <div className="form-grid">
              <div className="field">
                <label htmlFor="alloc-vendor">Vendor</label>
                <select id="alloc-vendor" className="select" value={allocForm.vendorId} onChange={(e) => onAllocVendorChange(e.target.value)}>
                  <option value="">No vendor (open pool)</option>
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.company}
                      {v.status !== 'Approved' ? ` (${v.status})` : !v.subscriptionLive ? ' (subscription inactive)' : ''}
                    </option>
                  ))}
                </select>
                <span className="hint">Vendors without a live subscription cannot see or accept the booking until they subscribe.</span>
              </div>

              <div className="field">
                <label htmlFor="alloc-staff">Staff member</label>
                <select id="alloc-staff" className="select" value={allocForm.staffId} onChange={(e) => onAllocStaffChange(e.target.value)}>
                  <option value="">Not assigned</option>
                  {staffForAlloc.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} · {s.skill}
                      {s.vendorCompany ? ` (${s.vendorCompany})` : ' (independent)'}
                      {s.status === 'Inactive' ? ' — Inactive' : ''}
                    </option>
                  ))}
                </select>
                <span className="hint">
                  {allocForm.vendorId ? 'Showing staff belonging to the selected vendor.' : 'Showing every staff member — picking one adopts their vendor if none is selected.'}
                </span>
              </div>

              <div className="field">
                <label htmlFor="alloc-status">Booking status</label>
                <select id="alloc-status" className="select" value={allocForm.status} onChange={(e) => setAllocForm((f) => ({ ...f, status: e.target.value }))}>
                  {BOOKING_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="alloc-eta">ETA</label>
                <input id="alloc-eta" className="input" value={allocForm.eta} onChange={(e) => setAllocForm((f) => ({ ...f, eta: e.target.value }))} placeholder="e.g. 15 min, 10:45 AM" maxLength={40} />
                <span className="hint">Shown to the customer while the staff member is on the way.</span>
              </div>
            </div>
          </>
        )}
      </Modal>

      {/* ------------------------------------------------ add / edit modal */}
      <Modal
        open={formOpen}
        onClose={saving ? undefined : () => setFormOpen(false)}
        title={editTarget ? `Edit booking ${editTarget.code}` : 'Add booking'}
        subtitle={editTarget ? `${editTarget.customerName} · created ${fmtDateTime(editTarget.createdAt)}` : 'Create a new booking on behalf of a registered customer.'}
        wide
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setFormOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={saveBooking} disabled={saving}>
              {saving && <span className="spinner sm" />} {editTarget ? 'Save changes' : 'Create booking'}
            </button>
          </>
        }
      >
        {formOpen && (
          <>
            {formError && (
              <div className="login-error" role="alert">
                {formError}
              </div>
            )}

            {editTarget && (
              <div className="info-list mb-16">
                <div className="info-row">
                  <span className="k">Current total</span>
                  <span className="v">
                    {inr(editTarget.total)} · {inr(editTarget.price)} service + {inr(editTarget.platformFee)} fee
                    {editTarget.extraAmount > 0 ? ` + ${inr(editTarget.extraAmount)} extra hours` : ''}
                  </span>
                </div>
                {editTarget.extraHours > 0 && (
                  <div className="info-row">
                    <span className="k">Approved extra hours</span>
                    <span className="v">
                      {editTarget.extraHours} hr · {inr(editTarget.extraAmount)}
                    </span>
                  </div>
                )}
                <div className="info-row">
                  <span className="k">Payment reference</span>
                  <span className="v mono">{editTarget.paymentId || '—'}</span>
                </div>
              </div>
            )}

            <div className="form-grid">
              <div className="field">
                <label htmlFor="bk-customer">Customer</label>
                <select id="bk-customer" className="select" value={form.customerId} onChange={(e) => setForm((f) => ({ ...f, customerId: e.target.value }))}>
                  <option value="">Choose customer…</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} · {c.phone || c.email || c.city}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="bk-service">Service</label>
                <select id="bk-service" className="select" value={form.serviceId} onChange={(e) => setForm((f) => ({ ...f, serviceId: e.target.value }))}>
                  <option value="">Choose service…</option>
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} · {inr(s.price)} ({s.duration}){s.active === false ? ' — hidden' : ''}
                    </option>
                  ))}
                </select>
                {selectedService && (
                  <span className="hint">
                    {selectedService.categoryLabel || selectedService.categoryName} · {selectedService.duration} · {inr(selectedService.price)}
                  </span>
                )}
              </div>

              <div className="field">
                <label htmlFor="bk-date">Service date</label>
                <input id="bk-date" type="date" className="input" value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} />
              </div>

              <div className="field">
                <label htmlFor="bk-time">Time slot</label>
                <input id="bk-time" className="input" value={form.time} onChange={(e) => setForm((f) => ({ ...f, time: e.target.value }))} placeholder="e.g. 10:00 AM" maxLength={40} />
              </div>

              <div className="field span-2">
                <label htmlFor="bk-address">Service address</label>
                <textarea id="bk-address" className="textarea" value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} placeholder="House / street / landmark" maxLength={300} />
              </div>

              <div className="field">
                <label htmlFor="bk-pref">Staff preference</label>
                <select id="bk-pref" className="select" value={form.staffPreference} onChange={(e) => setForm((f) => ({ ...f, staffPreference: e.target.value }))}>
                  {STAFF_PREFERENCES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="bk-method">Payment method</label>
                <select id="bk-method" className="select" value={form.paymentMethod} onChange={(e) => setForm((f) => ({ ...f, paymentMethod: e.target.value }))}>
                  {config.paymentMethods.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <span className="hint">
                  {form.paymentMethod === 'Cash After Service' ? 'Payment stays pending and the reference is PAY-CASH.' : 'Online methods are marked paid with a fresh PAY reference.'}
                </span>
              </div>

              <div className="field">
                <label htmlFor="bk-vendor">Vendor</label>
                <select id="bk-vendor" className="select" value={form.vendorId} onChange={(e) => onFormVendorChange(e.target.value)}>
                  <option value="">No vendor (open pool)</option>
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.company}
                      {v.status !== 'Approved' ? ` (${v.status})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="bk-staff">Staff member</label>
                <select id="bk-staff" className="select" value={form.staffId} onChange={(e) => onFormStaffChange(e.target.value)}>
                  <option value="">Not assigned</option>
                  {staffForForm.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} · {s.skill}
                      {s.vendorCompany ? ` (${s.vendorCompany})` : ' (independent)'}
                      {s.status === 'Inactive' ? ' — Inactive' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="bk-status">Booking status</label>
                <select id="bk-status" className="select" value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}>
                  {BOOKING_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="bk-eta">ETA</label>
                <input id="bk-eta" className="input" value={form.eta} onChange={(e) => setForm((f) => ({ ...f, eta: e.target.value }))} placeholder="e.g. 15 min, 10:45 AM" maxLength={40} />
              </div>

              <div className="field span-2">
                <div className="info-list">
                  <div className="info-row">
                    <span className="k">{editTarget ? 'New total preview' : 'Total preview'}</span>
                    <span className="v">
                      <b>{inr(previewTotal)}</b> = {inr(previewPrice)} service + {inr(config.platformFee)} platform fee
                      {previewExtra > 0 ? ` + ${inr(previewExtra)} extra hours` : ''}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => (deleteBusy ? null : setDeleting(null))}
        onConfirm={confirmDelete}
        busy={deleteBusy}
        title={deleting ? `Delete booking ${deleting.code}?` : 'Delete booking?'}
        message={
          deleting
            ? `${deleting.customerName} · ${deleting.serviceName} on ${fmtDay(deleting.date)}. The booking, its payment record, timeline, extra-hour requests and patient reports will be removed. This cannot be undone.`
            : ''
        }
        confirmLabel="Delete booking"
      />
    </div>
  );
}
