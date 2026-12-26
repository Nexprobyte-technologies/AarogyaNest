import { useCallback, useEffect, useState } from 'react';
import { Activity, Clock3, Edit3, FileHeart, Plus, RefreshCw, Trash2, UsersRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useToast } from '../components/Toast.jsx';
import { EmptyState, ErrorBox, Loading, Pagination, StatusBadge } from '../components/ui.jsx';
import { fmtDateTime, fmtDay, inr } from '../lib/format.js';
import { usePagination } from '../lib/usePagination.js';

export default function StaffActivity() {
  const { push } = useToast();
  const [staff, setStaff] = useState([]);
  const [staffLoading, setStaffLoading] = useState(true);
  const [staffError, setStaffError] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [activity, setActivity] = useState(null);
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityError, setActivityError] = useState('');
  const [formKind, setFormKind] = useState('');
  const [editTarget, setEditTarget] = useState(null);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [reportForm, setReportForm] = useState({ bookingId: '', condition: 'Stable', bp: '', sugar: '', temp: '', pulse: '', medicines: '', notes: '', photoNote: '' });
  const [extraForm, setExtraForm] = useState({ bookingId: '', hours: '1', hourlyRate: '', reason: '', status: 'Pending' });

  const loadStaff = useCallback(async () => {
    setStaffLoading(true);
    setStaffError('');
    try {
      const result = await api('/admin/staff');
      setStaff(result);
      setSelectedId((current) => result.some((person) => person.id === current) ? current : result[0]?.id || '');
    } catch (err) {
      setStaffError(err.message || 'Unable to load staff list.');
    } finally {
      setStaffLoading(false);
    }
  }, []);

  const loadActivity = useCallback(async (staffId) => {
    if (!staffId) {
      setActivity(null);
      return;
    }
    setActivityLoading(true);
    setActivityError('');
    try {
      setActivity(await api(`/admin/staff/${staffId}/activity`));
    } catch (err) {
      setActivity(null);
      setActivityError(err.message || 'Unable to load partner work activity.');
    } finally {
      setActivityLoading(false);
    }
  }, []);

  const startAddReport = () => {
    setEditTarget(null);
    setReportForm({ bookingId: activity?.bookings?.[0]?.id || '', condition: 'Stable', bp: '', sugar: '', temp: '', pulse: '', medicines: '', notes: '', photoNote: '' });
    setFormError('');
    setFormKind('report');
  };

  const startEditReport = (report) => {
    setEditTarget(report);
    setReportForm({ bookingId: report.bookingId || '', condition: report.condition || 'Stable', bp: report.bp || '', sugar: report.sugar || '', temp: report.temp || '', pulse: report.pulse || '', medicines: report.medicines || '', notes: report.notes || '', photoNote: report.photoNote || '' });
    setFormError('');
    setFormKind('report');
  };

  const startAddExtra = () => {
    setEditTarget(null);
    setExtraForm({ bookingId: activity?.bookings?.[0]?.id || '', hours: '1', hourlyRate: '', reason: '', status: 'Pending' });
    setFormError('');
    setFormKind('extra');
  };

  const startEditExtra = (request) => {
    setEditTarget(request);
    setExtraForm({ bookingId: request.bookingId || '', hours: String(request.hours || 1), hourlyRate: String(request.hourlyRate || ''), reason: request.reason || '', status: request.status || 'Pending' });
    setFormError('');
    setFormKind('extra');
  };

  const saveInlineForm = async (event) => {
    event.preventDefault();
    if (saving || !formKind) return;
    setSaving(true);
    setFormError('');
    try {
      if (formKind === 'report') {
        const payload = { ...reportForm, staffId: selectedId };
        if (editTarget) await api(`/admin/patient-reports/${editTarget.id}`, { method: 'PATCH', body: payload });
        else await api('/admin/patient-reports', { method: 'POST', body: payload });
        await loadActivity(selectedId);
        push(editTarget ? 'Work report updated' : 'Work report added');
      } else {
        const payload = { ...extraForm, staffId: selectedId, hours: Number(extraForm.hours), hourlyRate: extraForm.hourlyRate ? Number(extraForm.hourlyRate) : undefined };
        if (editTarget) await api(`/admin/extra-hours/${editTarget.id}`, { method: 'PATCH', body: payload });
        else await api('/admin/extra-hours', { method: 'POST', body: payload });
        await loadActivity(selectedId);
        push(editTarget ? 'Extra-hour request updated' : 'Extra-hour request added');
      }
      setFormKind('');
      setEditTarget(null);
    } catch (err) {
      setFormError(err.message || 'Unable to save this record.');
    } finally {
      setSaving(false);
    }
  };

  const deleteRecord = async () => {
    if (!pendingDelete || deleting) return;
    setDeleting(true);
    try {
      const isReport = pendingDelete.kind === 'report';
      await api(`/admin/${isReport ? 'patient-reports' : 'extra-hours'}/${pendingDelete.item.id}`, { method: 'DELETE' });
      await loadActivity(selectedId);
      push(isReport ? 'Work report deleted' : 'Extra-hour request deleted');
      setPendingDelete(null);
    } catch (err) {
      push(err.message || 'Unable to delete this record.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  useEffect(() => { loadStaff(); }, [loadStaff]);
  useEffect(() => { loadActivity(selectedId); }, [loadActivity, selectedId]);

  const duties = activity?.duties || [];
  const bookingOptions = activity?.bookings || [];
  const reports = activity?.reports || [];
  const extraHours = activity?.extraHours || [];
  const dutyPage = usePagination(duties, { pageSize: 8, resetKey: selectedId });
  const reportPage = usePagination(reports, { pageSize: 8, resetKey: selectedId });
  const extraPage = usePagination(extraHours, { pageSize: 8, resetKey: selectedId });

  if (staffLoading && staff.length === 0) return <Loading label="Loading staff partners…" />;
  if (staffError && staff.length === 0) return <ErrorBox message={staffError} onRetry={loadStaff} />;

  return (
    <div className="page-stack">
      {staffError && <ErrorBox message={staffError} onRetry={loadStaff} />}

      <div className="card">
        <div className="card-head">
          <div className="grow">
            <div className="card-title">Partner app work activity</div>
            <div className="card-sub">Choose a staff partner to see their duty history, submitted reports and extra-hour requests.</div>
          </div>
          <button type="button" className="btn btn-sm btn-outline" onClick={() => { loadStaff(); loadActivity(selectedId); }} disabled={staffLoading || activityLoading}>
            {(staffLoading || activityLoading) ? <span className="spinner sm" /> : <RefreshCw size={14} />} Refresh
          </button>
        </div>
        <div className="card-body">
          <div className="form-grid">
            <div className="field">
              <label htmlFor="partner-work-staff">Staff partner</label>
              <select id="partner-work-staff" className="select" value={selectedId} onChange={(event) => { setSelectedId(event.target.value); setFormKind(''); setPendingDelete(null); }}>
                {staff.length === 0 ? <option value="">No staff partners</option> : staff.map((person) => (
                  <option key={person.id} value={person.id}>{person.name} · {person.vendorCompany || 'Independent pool'}</option>
                ))}
              </select>
            </div>
            {activity?.staff && <div className="field"><label>Partner details</label><div className="input" style={{ display: 'flex', alignItems: 'center' }}>{activity.staff.skill} · {activity.staff.status} · {activity.staff.phone || activity.staff.email || 'No contact'}</div></div>}
          </div>
        </div>
      </div>

      {activityLoading ? <Loading label="Loading selected staff activity…" /> : activityError ? <ErrorBox message={activityError} onRetry={() => loadActivity(selectedId)} /> : activity ? (
        <>
          <div className="stats-grid">
            <div className="stat-card"><div className="stat-icon blue"><Activity size={19} /></div><div className="grow"><div className="stat-value">{duties.length}</div><div className="stat-label">Assigned work items</div></div></div>
            <div className="stat-card"><div className="stat-icon amber"><FileHeart size={19} /></div><div className="grow"><div className="stat-value">{reports.length}</div><div className="stat-label">Work reports</div></div></div>
            <div className="stat-card"><div className="stat-icon teal"><Clock3 size={19} /></div><div className="grow"><div className="stat-value">{extraHours.length}</div><div className="stat-label">Extra-hour requests</div></div></div>
          </div>

          {pendingDelete && <div className="error-box" role="alert">
            <span className="grow">Delete this {pendingDelete.kind === 'report' ? 'work report' : 'extra-hour request'} for booking {pendingDelete.item.bookingCode}? This cannot be undone.</span>
            <button type="button" className="btn btn-sm btn-outline" onClick={() => setPendingDelete(null)} disabled={deleting}>Cancel</button>
            <button type="button" className="btn btn-sm btn-danger" onClick={deleteRecord} disabled={deleting}>{deleting ? <span className="spinner sm" /> : <Trash2 size={14} />} Delete</button>
          </div>}

          {formKind && <form className="card" onSubmit={saveInlineForm}>
            <div className="card-head"><div className="grow"><div className="card-title">{editTarget ? 'Edit' : 'Add'} {formKind === 'report' ? 'work report' : 'extra-hour request'}</div><div className="card-sub">This record will be saved for {activity.staff.name}.</div></div></div>
            <div className="card-body">
              {formError && <div className="login-error" role="alert">{formError}</div>}
              {formKind === 'report' ? <div className="form-grid">
                <div className="field"><label htmlFor="work-report-booking">Booking</label><select id="work-report-booking" className="select" required value={reportForm.bookingId} onChange={(event) => setReportForm((current) => ({ ...current, bookingId: event.target.value }))}><option value="">Choose booking</option>{bookingOptions.map((booking) => <option key={booking.id} value={booking.id}>{booking.code} · {booking.serviceName}</option>)}</select></div>
                <div className="field"><label htmlFor="work-report-condition">Condition</label><input id="work-report-condition" className="input" value={reportForm.condition} onChange={(event) => setReportForm((current) => ({ ...current, condition: event.target.value }))} /></div>
                <div className="field"><label htmlFor="work-report-bp">Blood pressure</label><input id="work-report-bp" className="input" value={reportForm.bp} onChange={(event) => setReportForm((current) => ({ ...current, bp: event.target.value }))} /></div>
                <div className="field"><label htmlFor="work-report-sugar">Sugar</label><input id="work-report-sugar" className="input" value={reportForm.sugar} onChange={(event) => setReportForm((current) => ({ ...current, sugar: event.target.value }))} /></div>
                <div className="field"><label htmlFor="work-report-temp">Temperature</label><input id="work-report-temp" className="input" value={reportForm.temp} onChange={(event) => setReportForm((current) => ({ ...current, temp: event.target.value }))} /></div>
                <div className="field"><label htmlFor="work-report-pulse">Pulse</label><input id="work-report-pulse" className="input" value={reportForm.pulse} onChange={(event) => setReportForm((current) => ({ ...current, pulse: event.target.value }))} /></div>
                <div className="field span-2"><label htmlFor="work-report-medicines">Medicines</label><textarea id="work-report-medicines" className="textarea" value={reportForm.medicines} onChange={(event) => setReportForm((current) => ({ ...current, medicines: event.target.value }))} /></div>
                <div className="field span-2"><label htmlFor="work-report-notes">Visit notes</label><textarea id="work-report-notes" className="textarea" value={reportForm.notes} onChange={(event) => setReportForm((current) => ({ ...current, notes: event.target.value }))} /></div>
                <div className="field span-2"><label htmlFor="work-report-photo">Photo note</label><textarea id="work-report-photo" className="textarea" value={reportForm.photoNote} onChange={(event) => setReportForm((current) => ({ ...current, photoNote: event.target.value }))} /></div>
              </div> : <div className="form-grid">
                <div className="field"><label htmlFor="work-extra-booking">Booking</label><select id="work-extra-booking" className="select" required disabled={Boolean(editTarget)} value={extraForm.bookingId} onChange={(event) => setExtraForm((current) => ({ ...current, bookingId: event.target.value }))}><option value="">Choose booking</option>{bookingOptions.map((booking) => <option key={booking.id} value={booking.id}>{booking.code} · {booking.serviceName}</option>)}</select></div>
                <div className="field"><label htmlFor="work-extra-hours">Hours</label><input id="work-extra-hours" className="input" type="number" min="1" max="24" required value={extraForm.hours} onChange={(event) => setExtraForm((current) => ({ ...current, hours: event.target.value }))} /></div>
                <div className="field"><label htmlFor="work-extra-rate">Hourly rate (₹)</label><input id="work-extra-rate" className="input" type="number" min="1" value={extraForm.hourlyRate} onChange={(event) => setExtraForm((current) => ({ ...current, hourlyRate: event.target.value }))} placeholder="Auto from booking" /></div>
                <div className="field"><label htmlFor="work-extra-status">Status</label><select id="work-extra-status" className="select" disabled={!editTarget} value={extraForm.status} onChange={(event) => setExtraForm((current) => ({ ...current, status: event.target.value }))}><option>Pending</option><option>Approved</option><option>Rejected</option></select></div>
                <div className="field span-2"><label htmlFor="work-extra-reason">Reason</label><textarea id="work-extra-reason" className="textarea" required minLength="3" value={extraForm.reason} onChange={(event) => setExtraForm((current) => ({ ...current, reason: event.target.value }))} /></div>
              </div>}
              <div className="row" style={{ justifyContent: 'flex-end', marginTop: 16 }}><button type="button" className="btn btn-outline" onClick={() => { setFormKind(''); setEditTarget(null); }} disabled={saving}>Cancel</button><button type="submit" className="btn btn-primary" disabled={saving}>{saving && <span className="spinner sm" />}{editTarget ? 'Save changes' : 'Add record'}</button></div>
            </div>
          </form>}

          <div className="card">
            <div className="card-head"><div className="grow"><div className="card-title">Work and duty history</div><div className="card-sub">Bookings assigned to {activity.staff.name}</div></div><Link to="/bookings" className="btn btn-sm btn-outline"><Plus size={14} /> Add booking</Link></div>
            {duties.length ? <div className="table-wrap"><table className="data" style={{ minWidth: 850 }}><thead><tr><th>Booking</th><th>Service</th><th>Customer</th><th>Status</th><th>Schedule</th><th className="right">Total</th><th>Manage</th></tr></thead><tbody>
              {dutyPage.pageItems.map((duty) => <tr key={duty.id}><td className="mono strong">{duty.code}</td><td>{duty.serviceName}</td><td>{duty.customerName || '—'}</td><td><StatusBadge status={duty.status} /></td><td>{fmtDay(duty.date)}<span className="sub">{duty.time}</span></td><td className="right">{inr(duty.total)}</td><td><Link className="btn btn-sm btn-outline" to={`/bookings?search=${encodeURIComponent(duty.code)}`}>Edit / Delete</Link></td></tr>)}
            </tbody></table></div> : <EmptyState icon={<Activity size={22} />} title="No assigned work yet" text="Bookings accepted or assigned to this staff partner will appear here." />}
            <Pagination {...dutyPage} onPageChange={dutyPage.setPage} onPageSizeChange={dutyPage.setPageSize} pageSizeOptions={[8, 16, 32]} label="work items" />
          </div>

          <div className="card">
            <div className="card-head"><div className="grow"><div className="card-title">Work reports submitted from the app</div><div className="card-sub">Health updates and visit notes linked to this staff partner</div></div><button type="button" className="btn btn-sm btn-primary" onClick={startAddReport} disabled={activityLoading || bookingOptions.length === 0}><Plus size={14} /> Add report</button></div>
            {reports.length ? <div className="table-wrap"><table className="data" style={{ minWidth: 1100 }}><thead><tr><th>Booking / service</th><th>Condition</th><th>Vitals</th><th>Medicines</th><th>Notes / photo note</th><th>Submitted</th><th>Actions</th></tr></thead><tbody>
              {reportPage.pageItems.map((report) => <tr key={report.id}>
                <td><span className="mono strong">{report.bookingCode}</span><span className="sub">{report.serviceName}</span></td>
                <td>{report.condition || 'Stable'}</td>
                <td><span>BP: {report.bp || '—'}</span><span className="sub">Sugar: {report.sugar || '—'}</span><span className="sub">Temp: {report.temp || '—'} · Pulse: {report.pulse || '—'}</span></td>
                <td>{report.medicines || '—'}</td>
                <td>{report.notes || '—'}{report.photoNote && <span className="sub">Photo: {report.photoNote}</span>}</td>
                <td>{fmtDateTime(report.createdAt)}</td>
                <td><div className="table-actions"><button type="button" className="icon-btn sm" title="Edit work report" onClick={() => startEditReport(report)}><Edit3 size={14} /></button><button type="button" className="icon-btn sm danger" title="Delete work report" onClick={() => setPendingDelete({ kind: 'report', item: report })}><Trash2 size={14} /></button></div></td>
              </tr>)}
            </tbody></table></div> : <EmptyState icon={<FileHeart size={22} />} title="No work reports yet" text="Reports submitted from the Partner app will appear here." />}
            <Pagination {...reportPage} onPageChange={reportPage.setPage} onPageSizeChange={reportPage.setPageSize} pageSizeOptions={[8, 16, 32]} label="reports" />
          </div>

          <div className="card">
            <div className="card-head"><div className="grow"><div className="card-title">Extra-hour requests</div><div className="card-sub">Requests submitted from this staff partner's app</div></div><button type="button" className="btn btn-sm btn-primary" onClick={startAddExtra} disabled={activityLoading || bookingOptions.length === 0}><Plus size={14} /> Add request</button></div>
            {extraHours.length ? <div className="table-wrap"><table className="data" style={{ minWidth: 980 }}><thead><tr><th>Booking / service</th><th>Hours</th><th>Reason</th><th>Status</th><th className="right">Amount</th><th>Requested</th><th>Decision</th><th>Actions</th></tr></thead><tbody>
              {extraPage.pageItems.map((request) => <tr key={request.id}><td><span className="mono strong">{request.bookingCode}</span><span className="sub">{request.serviceName}</span></td><td>{request.hours}</td><td>{request.reason}</td><td><StatusBadge status={request.status} /></td><td className="right">{inr(request.amount)}</td><td>{fmtDateTime(request.createdAt)}</td><td>{request.decidedAt ? fmtDateTime(request.decidedAt) : '—'}</td><td><div className="table-actions"><button type="button" className="icon-btn sm" title="Edit extra-hour request" onClick={() => startEditExtra(request)}><Edit3 size={14} /></button><button type="button" className="icon-btn sm danger" title="Delete extra-hour request" onClick={() => setPendingDelete({ kind: 'extra', item: request })}><Trash2 size={14} /></button></div></td></tr>)}
            </tbody></table></div> : <EmptyState icon={<Clock3 size={22} />} title="No extra-hour requests" text="Requests submitted from the Partner app will appear here." />}
            <Pagination {...extraPage} onPageChange={extraPage.setPage} onPageSizeChange={extraPage.setPageSize} pageSizeOptions={[8, 16, 32]} label="requests" />
          </div>
        </>
      ) : staff.length === 0 ? <EmptyState icon={<UsersRound size={22} />} title="No staff partners" text="Add staff partners to view their app work activity." /> : null}
    </div>
  );
}
