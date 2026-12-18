import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Clock3, Pencil, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { api } from '../api.js';
import { useToast } from '../components/Toast.jsx';
import { ConfirmDialog, EmptyState, ErrorBox, Loading, Modal, Pagination, SearchInput, StatusBadge } from '../components/ui.jsx';
import { fmtDateTime, inr } from '../lib/format.js';
import { usePagination } from '../lib/usePagination.js';

const REQUEST_STATUSES = ['Pending', 'Approved', 'Rejected'];
const EMPTY_FORM = { bookingId: '', staffId: '', hours: '1', hourlyRate: '', reason: '', status: 'Pending' };

const parseDurationHours = (duration = '') => {
  const match = String(duration).match(/([\d.]+)/);
  if (!match) return 1;
  const n = Number(match[1]);
  if (!Number.isFinite(n) || n <= 0) return 1;
  return /min/i.test(duration) ? n / 60 : n;
};
const hourlyRateFor = (price, duration) =>
  Math.max(100, Math.round(Number(price || 0) / Math.max(1, parseDurationHours(duration))));

export default function ExtraHours() {
  const { push } = useToast();
  const [requests, setRequests] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  // Approve / reject modal (existing flow)
  const [decision, setDecision] = useState(null); // { request, approve }
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [rowBusy, setRowBusy] = useState('');

  // Add / edit modal
  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Delete confirmation
  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ex, bk, st] = await Promise.all([api('/admin/extra-hours'), api('/admin/bookings'), api('/admin/staff')]);
      setRequests(ex);
      setBookings(bk);
      setStaff(st);
    } catch (err) {
      setError(err.message || 'Unable to load extra-hour requests.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((r) => {
      if (statusFilter !== 'All' && r.status !== statusFilter) return false;
      if (!q) return true;
      return [r.bookingCode, r.serviceName, r.staffName, r.reason, r.status].filter(Boolean).some((x) => String(x).toLowerCase().includes(q));
    });
  }, [requests, search, statusFilter]);

  const pg = usePagination(filtered, {
    pageSize: 8,
    resetKey: `${search.trim()}|${statusFilter}`,
  });

  // ---------------------------------------------------------- approve/reject
  const openDecision = (request, approve) => {
    setDecision({ request, approve });
    setNote('');
  };

  const submitDecision = async () => {
    if (!decision || busy) return;
    setBusy(true);
    try {
      const updated = await api(`/admin/extra-hours/${decision.request.id}`, {
        method: 'PATCH',
        body: { approve: decision.approve, note: note.trim() },
      });
      setRequests((list) => list.map((r) => (r.id === updated.id ? updated : r)));
      push(
        decision.approve
          ? `Approved ${updated.hours} extra hour(s) for ${updated.bookingCode} · ${inr(updated.amount)} added to the booking total`
          : `Rejected the extra-hour request for ${updated.bookingCode}`,
      );
      setDecision(null);
    } catch (err) {
      push(err.message || 'Unable to update the request.', 'error');
    } finally {
      setBusy(false);
    }
  };

  // ------------------------------------------------------------- add / edit
  const openAdd = () => {
    setEditTarget(null);
    const firstBooking = bookings[0];
    setForm({
      ...EMPTY_FORM,
      bookingId: firstBooking?.id || '',
      staffId: firstBooking?.staffId || '',
    });
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (r) => {
    setEditTarget(r);
    setForm({
      bookingId: r.bookingId,
      staffId: r.staffId || '',
      hours: String(r.hours ?? 1),
      hourlyRate: String(r.hourlyRate ?? ''),
      reason: r.reason || '',
      status: r.status || 'Pending',
    });
    setFormError('');
    setFormOpen(true);
  };

  const onBookingChange = (bookingId) => {
    setForm((f) => {
      const booking = bookings.find((b) => b.id === bookingId);
      const rate = booking ? String(hourlyRateFor(booking.price, booking.duration)) : '';
      return { ...f, bookingId, staffId: booking?.staffId || '', hourlyRate: rate };
    });
  };

  const baseBooking = useMemo(() => {
    if (!form.bookingId) return null;
    return bookings.find((b) => b.id === form.bookingId) || null;
  }, [bookings, form.bookingId]);

  const autoRate = baseBooking ? hourlyRateFor(baseBooking.price, baseBooking.duration) : 0;
  const effectiveRate = form.hourlyRate !== '' && Number.isFinite(Number(form.hourlyRate)) ? Number(form.hourlyRate) : autoRate;
  const effectiveHours = Number(form.hours);
  const previewAmount = Number.isFinite(effectiveHours) && effectiveHours > 0 ? effectiveHours * effectiveRate : 0;

  const saveRequest = async () => {
    if (!formOpen || saving) return;
    setSaving(true);
    setFormError('');
    try {
      if (editTarget) {
        const updated = await api(`/admin/extra-hours/${editTarget.id}`, {
          method: 'PATCH',
          body: {
            staffId: form.staffId || null,
            hours: Number(form.hours),
            hourlyRate: Number(form.hourlyRate || autoRate || 1),
            reason: form.reason.trim(),
            status: form.status,
          },
        });
        setRequests((list) => list.map((r) => (r.id === updated.id ? updated : r)));
        push(`Extra-hours request for ${updated.bookingCode} updated · ${updated.status}`);
      } else {
        const payload = {
          bookingId: form.bookingId,
          staffId: form.staffId || null,
          hours: Number(form.hours),
          reason: form.reason.trim(),
        };
        if (form.hourlyRate !== '' && Number.isFinite(Number(form.hourlyRate))) payload.hourlyRate = Number(form.hourlyRate);
        const created = await api('/admin/extra-hours', { method: 'POST', body: payload });
        setRequests((list) => [created, ...list]);
        push(`Extra-hours request created for ${created.bookingCode} · ${inr(created.amount)}`);
      }
      setFormOpen(false);
    } catch (err) {
      setFormError(err.message || 'Unable to save extra-hours request.');
    } finally {
      setSaving(false);
    }
  };

  // ---------------------------------------------------------------- delete
  const confirmDelete = async () => {
    if (!deleting || deleteBusy) return;
    setDeleteBusy(true);
    try {
      await api(`/admin/extra-hours/${deleting.id}`, { method: 'DELETE' });
      setRequests((list) => list.filter((r) => r.id !== deleting.id));
      push(`Extra-hours request for ${deleting.bookingCode} deleted`);
      setDeleting(null);
    } catch (err) {
      push(err.message || 'Unable to delete extra-hours request.', 'error');
      setDeleting(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  if (loading && requests.length === 0) return <Loading label="Loading extra-hour requests…" />;
  if (error && requests.length === 0) return <ErrorBox message={error} onRetry={load} />;

  const counts = {
    All: requests.length,
    Pending: requests.filter((r) => r.status === 'Pending').length,
    Approved: requests.filter((r) => r.status === 'Approved').length,
    Rejected: requests.filter((r) => r.status === 'Rejected').length,
  };
  const pendingAmount = requests.filter((r) => r.status === 'Pending').reduce((sum, r) => sum + Number(r.amount || 0), 0);
  const approvedAmount = requests.filter((r) => r.status === 'Approved').reduce((sum, r) => sum + Number(r.amount || 0), 0);

  return (
    <div className="page-stack">
      {error && <ErrorBox message={error} onRetry={load} />}

      <div className="stats-grid cols-3">
        <div className="stat-card">
          <div className="stat-icon amber">
            <Clock3 size={20} />
          </div>
          <div>
            <div className="stat-value">{counts.Pending}</div>
            <div className="stat-label">Pending approval</div>
            <div className="stat-hint">{inr(pendingAmount)} waiting to be added to totals</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon">
            <Check size={20} />
          </div>
          <div>
            <div className="stat-value">{counts.Approved}</div>
            <div className="stat-label">Approved requests</div>
            <div className="stat-hint">{inr(approvedAmount)} added to bookings</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon red">
            <X size={20} />
          </div>
          <div>
            <div className="stat-value">{counts.Rejected}</div>
            <div className="stat-label">Rejected requests</div>
            <div className="stat-hint">No change to the booking total</div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <div className="grow">
            <div className="card-title">Staff extra-hour requests</div>
            <div className="card-sub">When a visit runs long, staff request extra hours. Approving adds hours × hourly rate to the booking total.</div>
          </div>
          <button type="button" className="btn btn-sm btn-outline" onClick={load} disabled={loading}>
            {loading ? <span className="spinner sm" /> : <RefreshCw size={14} />} Refresh
          </button>
          <button type="button" className="btn btn-sm btn-primary" onClick={openAdd} disabled={bookings.length === 0}>
            <Plus size={15} /> Add request
          </button>
        </div>
        <div className="card-body" style={{ paddingBottom: 8 }}>
          <div className="toolbar">
            <SearchInput value={search} onChange={setSearch} placeholder="Search booking, staff, reason…" />
            <div className="seg">
              {['All', 'Pending', 'Approved', 'Rejected'].map((s) => (
                <button type="button" key={s} className={statusFilter === s ? 'active' : ''} onClick={() => setStatusFilter(s)}>
                  {s} ({counts[s]})
                </button>
              ))}
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Clock3 size={22} />}
            title={requests.length === 0 ? 'No extra-hour requests' : 'No extra-hour requests match these filters'}
            text={requests.length === 0 ? 'Add a request, or wait for staff to raise one from the partner app.' : 'Try clearing the search or choosing a different status.'}
            action={
              requests.length === 0 ? (
                bookings.length > 0 ? (
                  <button type="button" className="btn btn-sm btn-primary" onClick={openAdd}>
                    <Plus size={14} /> Add request
                  </button>
                ) : undefined
              ) : (
                <button type="button" className="btn btn-sm btn-outline" onClick={() => { setSearch(''); setStatusFilter('All'); }}>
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
                  <th>Booking / service</th>
                  <th>Staff</th>
                  <th className="right">Hours</th>
                  <th className="right">Rate</th>
                  <th className="right">Amount</th>
                  <th>Reason</th>
                  <th>Status</th>
                  <th className="right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pg.pageItems.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <span className="mono strong">{r.bookingCode || '—'}</span>
                      <span className="sub">{r.serviceName || '—'}</span>
                      <span className="sub">Requested {fmtDateTime(r.createdAt)}</span>
                    </td>
                    <td>{r.staffName || '—'}</td>
                    <td className="right strong">{r.hours}</td>
                    <td className="right">{inr(r.hourlyRate)}</td>
                    <td className="right strong">{inr(r.amount)}</td>
                    <td style={{ maxWidth: 240 }}>{r.reason}</td>
                    <td>
                      <StatusBadge status={r.status} />
                      {r.decidedAt && <span className="sub">Decided {fmtDateTime(r.decidedAt)}</span>}
                    </td>
                    <td className="right">
                      <div className="table-actions">
                        {r.status === 'Pending' && (
                          <>
                            <button type="button" className="btn btn-sm btn-success" onClick={() => openDecision(r, true)} disabled={rowBusy === r.id}>
                              <Check size={13} /> Approve
                            </button>
                            <button type="button" className="btn btn-sm btn-danger" onClick={() => openDecision(r, false)} disabled={rowBusy === r.id}>
                              <X size={13} /> Reject
                            </button>
                          </>
                        )}
                        <button type="button" className="icon-btn sm" onClick={() => openEdit(r)} title="Edit request" aria-label={`Edit request ${r.bookingCode}`}>
                          <Pencil size={14} />
                        </button>
                        <button type="button" className="icon-btn sm danger" onClick={() => setDeleting(r)} title="Delete request" aria-label={`Delete request ${r.bookingCode}`}>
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
          label="requests"
        />
      </div>

      {/* ---------------------------------------------- add / edit request */}
      <Modal
        open={formOpen}
        onClose={saving ? undefined : () => setFormOpen(false)}
        title={editTarget ? `Edit extra-hours request · ${editTarget.bookingCode}` : 'Add extra-hours request'}
        subtitle={editTarget ? `${editTarget.serviceName || 'Service'} · requested ${fmtDateTime(editTarget.createdAt)}` : 'Raise an extra-hours request for a booking on behalf of staff.'}
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setFormOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={saveRequest} disabled={saving}>
              {saving && <span className="spinner sm" />} {editTarget ? 'Save changes' : 'Create request'}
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
            <div className="form-grid">
              <div className="field">
                <label htmlFor="ex-booking">Booking</label>
                {editTarget ? (
                  <>
                    <input id="ex-booking" className="input" value={`${editTarget.bookingCode || ''} · ${editTarget.serviceName || ''}`} disabled readOnly />
                    <span className="hint">The booking linked to a request cannot be changed — delete and re-create it instead.</span>
                  </>
                ) : (
                  <select id="ex-booking" className="select" value={form.bookingId} onChange={(e) => onBookingChange(e.target.value)}>
                    <option value="">Choose booking…</option>
                    {bookings.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} · {b.customerName} · {b.serviceName} ({b.status})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="field">
                <label htmlFor="ex-staff">Staff member</label>
                <select id="ex-staff" className="select" value={form.staffId} onChange={(e) => setForm((f) => ({ ...f, staffId: e.target.value }))}>
                  <option value="">Booking&apos;s assigned staff (default)</option>
                  {staff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} · {s.skill}
                      {s.vendorCompany ? ` (${s.vendorCompany})` : ' (independent)'}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="ex-hours">Extra hours</label>
                <input id="ex-hours" type="number" min="1" max="24" step="1" className="input" value={form.hours} onChange={(e) => setForm((f) => ({ ...f, hours: e.target.value }))} placeholder="e.g. 2" />
                <span className="hint">Whole hours between 1 and 24.</span>
              </div>

              <div className="field">
                <label htmlFor="ex-rate">Hourly rate (₹)</label>
                <input id="ex-rate" type="number" min="1" step="1" className="input" value={form.hourlyRate} onChange={(e) => setForm((f) => ({ ...f, hourlyRate: e.target.value }))} placeholder={autoRate ? `Auto: ${inr(autoRate)}/hr` : 'Auto from service price'} />
                <span className="hint">
                  {autoRate ? `Leave blank (or clear) to use the auto rate ${inr(autoRate)}/hr from the service price & duration.` : 'Leave blank to auto-calculate from the service price & duration.'}
                </span>
              </div>

              {editTarget && (
                <div className="field">
                  <label htmlFor="ex-status">Request status</label>
                  <select id="ex-status" className="select" value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}>
                    {REQUEST_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  <span className="hint">Approved requests add hours × rate to the booking total; switching away from Approved reverses it.</span>
                </div>
              )}

              <div className="field span-2">
                <label htmlFor="ex-reason">Reason</label>
                <textarea id="ex-reason" className="textarea" value={form.reason} onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))} placeholder="e.g. Extended physiotherapy session requested by family" maxLength={300} />
              </div>

              <div className="field span-2">
                <div className="info-list">
                  <div className="info-row">
                    <span className="k">Amount preview</span>
                    <span className="v">
                      <b>{inr(previewAmount)}</b> = {Number.isFinite(effectiveHours) && effectiveHours > 0 ? effectiveHours : 0} hour(s) × {inr(effectiveRate)}/hr
                      {!editTarget || form.status !== 'Approved' ? ' · added to the booking total once approved' : ' · currently included in the booking total'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </Modal>

      {/* ---------------------------------------------- approve/reject modal */}
      <Modal
        open={Boolean(decision)}
        onClose={busy ? undefined : () => setDecision(null)}
        title={decision?.approve ? 'Approve extra hours?' : 'Reject extra hours?'}
        subtitle={decision ? `${decision.request.bookingCode} · ${decision.request.serviceName}` : ''}
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setDecision(null)} disabled={busy}>
              Cancel
            </button>
            <button type="button" className={decision?.approve ? 'btn btn-primary' : 'btn btn-danger'} onClick={submitDecision} disabled={busy}>
              {busy && <span className="spinner sm" />} {decision?.approve ? 'Approve and add to total' : 'Reject request'}
            </button>
          </>
        }
      >
        {decision && (
          <>
            <div className="info-list mb-16">
              <div className="info-row">
                <span className="k">Staff</span>
                <span className="v">{decision.request.staffName}</span>
              </div>
              <div className="info-row">
                <span className="k">Extra hours</span>
                <span className="v">{decision.request.hours} hour(s)</span>
              </div>
              <div className="info-row">
                <span className="k">Hourly rate</span>
                <span className="v">{inr(decision.request.hourlyRate)}</span>
              </div>
              <div className="info-row">
                <span className="k">{decision.approve ? 'Amount added to booking total' : 'Amount that will not be charged'}</span>
                <span className="v">{inr(decision.request.amount)}</span>
              </div>
              <div className="info-row">
                <span className="k">Reason from staff</span>
                <span className="v" style={{ maxWidth: 320, fontWeight: 500 }}>
                  {decision.request.reason}
                </span>
              </div>
            </div>
            <div className="field">
              <label htmlFor="extra-note">Note for the booking timeline (optional)</label>
              <textarea id="extra-note" className="textarea" value={note} onChange={(e) => setNote(e.target.value)} placeholder={decision.approve ? 'e.g. Verified with customer on call' : 'e.g. Not required, customer declined'} maxLength={200} />
            </div>
          </>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => (deleteBusy ? null : setDeleting(null))}
        onConfirm={confirmDelete}
        busy={deleteBusy}
        title="Delete this extra-hours request?"
        message={
          deleting
            ? `${deleting.bookingCode || 'Booking'} · ${deleting.hours} hour(s) · ${inr(deleting.amount)} (${deleting.status}).${deleting.status === 'Approved' ? ' The hours and amount will be removed from the booking total.' : ''} This cannot be undone.`
            : ''
        }
        confirmLabel="Delete request"
      />
    </div>
  );
}
