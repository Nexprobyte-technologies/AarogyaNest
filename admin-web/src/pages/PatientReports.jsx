import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, FileHeart, Pencil, Plus, RefreshCw, Stethoscope, Trash2 } from 'lucide-react';
import { api } from '../api.js';
import { useToast } from '../components/Toast.jsx';
import { ConfirmDialog, EmptyState, ErrorBox, Loading, Modal, Pagination, SearchInput } from '../components/ui.jsx';
import { fmtDateTime } from '../lib/format.js';
import { usePagination } from '../lib/usePagination.js';

const EMPTY = '—';
const EMPTY_FORM = {
  bookingId: '',
  staffId: '',
  condition: 'Stable',
  bp: '',
  sugar: '',
  temp: '',
  pulse: '',
  medicines: '',
  notes: '',
  photoNote: '',
};

function Vital({ label, value }) {
  return (
    <div className="vital">
      <div className="k">{label}</div>
      <div className="v">{value || EMPTY}</div>
    </div>
  );
}

export default function PatientReports() {
  const { push } = useToast();
  const [reports, setReports] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [rp, bk, st] = await Promise.all([api('/admin/patient-reports'), api('/admin/bookings'), api('/admin/staff')]);
      setReports(rp);
      setBookings(bk);
      setStaff(st);
    } catch (err) {
      setError(err.message || 'Unable to load patient reports.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return reports;
    return reports.filter((r) =>
      [r.bookingCode, r.serviceName, r.staffName, r.condition, r.notes, r.medicines, r.photoNote].filter(Boolean).some((v) => String(v).toLowerCase().includes(q)),
    );
  }, [reports, search]);

  const pg = usePagination(filtered, {
    pageSize: 6,
    resetKey: search.trim(),
  });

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
      bookingId: r.bookingId || '',
      staffId: r.staffId || '',
      condition: r.condition || 'Stable',
      bp: r.bp || '',
      sugar: r.sugar || '',
      temp: r.temp || '',
      pulse: r.pulse || '',
      medicines: r.medicines || '',
      notes: r.notes || '',
      photoNote: r.photoNote || '',
    });
    setFormError('');
    setFormOpen(true);
  };

  const onBookingChange = (bookingId) => {
    setForm((f) => {
      const booking = bookings.find((b) => b.id === bookingId);
      return { ...f, bookingId, staffId: booking?.staffId || '' };
    });
  };

  const saveReport = async () => {
    if (!formOpen || saving) return;
    setSaving(true);
    setFormError('');
    try {
      const body = {
        bookingId: form.bookingId,
        staffId: form.staffId || null,
        condition: form.condition.trim() || 'Stable',
        bp: form.bp.trim(),
        sugar: form.sugar.trim(),
        temp: form.temp.trim(),
        pulse: form.pulse.trim(),
        medicines: form.medicines.trim(),
        notes: form.notes.trim(),
        photoNote: form.photoNote.trim(),
      };
      if (editTarget) {
        const updated = await api(`/admin/patient-reports/${editTarget.id}`, { method: 'PATCH', body });
        setReports((list) => list.map((r) => (r.id === updated.id ? updated : r)));
        push(`Patient report for ${updated.bookingCode || 'booking'} updated`);
      } else {
        const created = await api('/admin/patient-reports', { method: 'POST', body });
        setReports((list) => [created, ...list]);
        push(`Patient report added for ${created.bookingCode || 'booking'}`);
      }
      setFormOpen(false);
    } catch (err) {
      setFormError(err.message || 'Unable to save patient report.');
    } finally {
      setSaving(false);
    }
  };

  // ---------------------------------------------------------------- delete
  const confirmDelete = async () => {
    if (!deleting || deleteBusy) return;
    setDeleteBusy(true);
    try {
      await api(`/admin/patient-reports/${deleting.id}`, { method: 'DELETE' });
      setReports((list) => list.filter((r) => r.id !== deleting.id));
      push(`Report for ${deleting.bookingCode || 'booking'} deleted`);
      setDeleting(null);
    } catch (err) {
      push(err.message || 'Unable to delete report.', 'error');
      setDeleting(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  if (loading && reports.length === 0) return <Loading label="Loading patient reports…" />;
  if (error && reports.length === 0) return <ErrorBox message={error} onRetry={load} />;

  const selectedBooking = bookings.find((b) => b.id === form.bookingId);

  return (
    <div className="page-stack">
      {error && <ErrorBox message={error} onRetry={load} />}

      <div className="card">
        <div className="card-head">
          <div className="grow">
            <div className="card-title">Patient reports</div>
            <div className="card-sub">
              {reports.length} report{reports.length === 1 ? '' : 's'} submitted by field staff after home visits. Reports are visible to the customer, the vendor and the admin.
            </div>
          </div>
          <button type="button" className="btn btn-sm btn-outline" onClick={load} disabled={loading}>
            {loading ? <span className="spinner sm" /> : <RefreshCw size={14} />} Refresh
          </button>
          <button type="button" className="btn btn-sm btn-primary" onClick={openAdd} disabled={bookings.length === 0}>
            <Plus size={15} /> Add report
          </button>
        </div>
        <div className="card-body" style={{ paddingBottom: 8 }}>
          <div className="toolbar" style={{ marginBottom: 0 }}>
            <SearchInput value={search} onChange={setSearch} placeholder="Search booking, staff, condition, notes…" />
            <span className="spacer" />
            <span className="muted small">
              Showing {filtered.length} of {reports.length}
            </span>
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<FileHeart size={22} />}
            title={reports.length === 0 ? 'No patient reports found' : 'No patient reports match your search'}
            text={reports.length === 0 ? 'Add a report, or wait for staff to submit health updates from the Partner app.' : 'Try a different booking code, staff name or condition.'}
            action={
              reports.length === 0 ? (
                bookings.length > 0 ? (
                  <button type="button" className="btn btn-sm btn-primary" onClick={openAdd}>
                    <Plus size={14} /> Add report
                  </button>
                ) : undefined
              ) : (
                <button type="button" className="btn btn-sm btn-outline" onClick={() => setSearch('')}>
                  Clear search
                </button>
              )
            }
          />
        </div>
      ) : (
        <div className="grid-2 even">
          {pg.pageItems.map((r) => (
            <div className="report-card" key={r.id}>
              <div className="report-head">
                <div className="stat-icon" style={{ width: 38, height: 38, borderRadius: 11 }}>
                  <Stethoscope size={18} />
                </div>
                <div className="grow">
                  <div className="row wrap" style={{ gap: 8 }}>
                    <span className="mono strong">{r.bookingCode || 'Booking'}</span>
                    <span className="badge green">
                      <Activity size={11} /> {r.condition || 'Stable'}
                    </span>
                  </div>
                  <div className="small muted" style={{ marginTop: 2 }}>
                    {r.serviceName || 'Service'} · by {r.staffName || 'Staff'} · {fmtDateTime(r.createdAt)}
                  </div>
                </div>
                <button type="button" className="icon-btn sm" title="Edit report" aria-label={`Edit report ${r.bookingCode || ''}`} onClick={() => openEdit(r)}>
                  <Pencil size={14} />
                </button>
                <button type="button" className="icon-btn sm danger" title="Delete report" aria-label={`Delete report ${r.bookingCode || ''}`} onClick={() => setDeleting(r)}>
                  <Trash2 size={14} />
                </button>
              </div>

              <div className="vitals-grid">
                <Vital label="BP" value={r.bp} />
                <Vital label="Sugar" value={r.sugar} />
                <Vital label="Temp" value={r.temp} />
                <Vital label="Pulse" value={r.pulse} />
              </div>

              {r.medicines && (
                <div className="report-block">
                  <b>Medicines</b>
                  {r.medicines}
                </div>
              )}
              {r.notes && (
                <div className="report-block">
                  <b>Notes</b>
                  {r.notes}
                </div>
              )}
              {r.photoNote && (
                <div className="report-block">
                  <b>Photo note</b>
                  {r.photoNote}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {pg.total > 0 && (
        <div className="card">
          <Pagination
            page={pg.page}
            pageCount={pg.pageCount}
            total={pg.total}
            start={pg.start}
            end={pg.end}
            pageSize={pg.pageSize}
            pageSizeOptions={[6, 12, 24]}
            onPageChange={pg.setPage}
            onPageSizeChange={pg.setPageSize}
            label="reports"
          />
        </div>
      )}

      <Modal
        open={formOpen}
        onClose={saving ? undefined : () => setFormOpen(false)}
        title={editTarget ? `Edit patient report · ${editTarget.bookingCode || 'Booking'}` : 'Add patient report'}
        subtitle={editTarget ? `Created ${fmtDateTime(editTarget.createdAt)} · ${editTarget.serviceName || 'Service'}` : 'Record a patient health update for a booking.'}
        wide
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setFormOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={saveReport} disabled={saving}>
              {saving && <span className="spinner sm" />} {editTarget ? 'Save changes' : 'Add report'}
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
                <label htmlFor="rep-booking">Booking</label>
                <select id="rep-booking" className="select" value={form.bookingId} onChange={(e) => onBookingChange(e.target.value)}>
                  <option value="">Choose booking…</option>
                  {bookings.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} · {b.customerName} · {b.serviceName} ({b.status})
                    </option>
                  ))}
                </select>
                {selectedBooking && (
                  <span className="hint">
                    {selectedBooking.customerName} · {selectedBooking.serviceName} · {selectedBooking.time}
                  </span>
                )}
              </div>

              <div className="field">
                <label htmlFor="rep-staff">Staff member</label>
                <select id="rep-staff" className="select" value={form.staffId} onChange={(e) => setForm((f) => ({ ...f, staffId: e.target.value }))}>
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
                <label htmlFor="rep-condition">Condition</label>
                <input id="rep-condition" className="input" value={form.condition} onChange={(e) => setForm((f) => ({ ...f, condition: e.target.value }))} placeholder="e.g. Stable, Improving" maxLength={60} />
              </div>

              <div className="field">
                <label htmlFor="rep-bp">Blood pressure (BP)</label>
                <input id="rep-bp" className="input" value={form.bp} onChange={(e) => setForm((f) => ({ ...f, bp: e.target.value }))} placeholder="e.g. 120/80 mmHg" maxLength={40} />
              </div>

              <div className="field">
                <label htmlFor="rep-sugar">Blood sugar</label>
                <input id="rep-sugar" className="input" value={form.sugar} onChange={(e) => setForm((f) => ({ ...f, sugar: e.target.value }))} placeholder="e.g. 110 mg/dL" maxLength={40} />
              </div>

              <div className="field">
                <label htmlFor="rep-temp">Temperature</label>
                <input id="rep-temp" className="input" value={form.temp} onChange={(e) => setForm((f) => ({ ...f, temp: e.target.value }))} placeholder="e.g. 98.4°F" maxLength={40} />
              </div>

              <div className="field">
                <label htmlFor="rep-pulse">Pulse</label>
                <input id="rep-pulse" className="input" value={form.pulse} onChange={(e) => setForm((f) => ({ ...f, pulse: e.target.value }))} placeholder="e.g. 76 bpm" maxLength={40} />
              </div>

              <div className="field span-2">
                <label htmlFor="rep-medicines">Medicines</label>
                <textarea id="rep-medicines" className="textarea" value={form.medicines} onChange={(e) => setForm((f) => ({ ...f, medicines: e.target.value }))} placeholder="e.g. Paracetamol 500mg after food — 2 days" maxLength={500} />
              </div>

              <div className="field span-2">
                <label htmlFor="rep-notes">Notes</label>
                <textarea id="rep-notes" className="textarea" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} placeholder="Observation and care advice for the customer" maxLength={1000} />
              </div>

              <div className="field span-2">
                <label htmlFor="rep-photo">Photo note</label>
                <input id="rep-photo" className="input" value={form.photoNote} onChange={(e) => setForm((f) => ({ ...f, photoNote: e.target.value }))} placeholder="e.g. Wound dressing photo attached in staff app" maxLength={300} />
                <span className="hint">Add at least one vitals reading, medicine, note or photo note — an empty report cannot be saved.</span>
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
        title="Delete this patient report?"
        message="The report will be removed from the customer's booking and the vendor's records. This cannot be undone."
        confirmLabel="Delete report"
      />
    </div>
  );
}
