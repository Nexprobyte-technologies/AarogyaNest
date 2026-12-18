import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Power, RefreshCw, Star, Trash2, UserCheck, UsersRound } from 'lucide-react';
import { api } from '../api.js';
import { useToast } from '../components/Toast.jsx';
import { Avatar, Badge, ConfirmDialog, EmptyState, ErrorBox, Loading, Modal, Pagination, SearchInput, StatusBadge } from '../components/ui.jsx';
import { usePagination } from '../lib/usePagination.js';

const emptyAdd = { name: '', phone: '', email: '', vendorId: '', skill: 'Home Care', experience: '1 yr', password: '', createLogin: false };

export default function Staff() {
  const { push } = useToast();
  const [staff, setStaff] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [vendorFilter, setVendorFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('');
  const [busyId, setBusyId] = useState('');

  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState(emptyAdd);
  const [addError, setAddError] = useState('');
  const [addBusy, setAddBusy] = useState(false);

  const [editing, setEditing] = useState(null);
  const [editForm, setEditForm] = useState(null);
  const [editError, setEditError] = useState('');
  const [editBusy, setEditBusy] = useState(false);

  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [s, v] = await Promise.all([api('/admin/staff'), api('/admin/vendors')]);
      setStaff(s);
      setVendors(v);
    } catch (err) {
      setError(err.message || 'Unable to load staff.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return staff.filter((s) => {
      if (vendorFilter === 'none' && s.vendorId) return false;
      if (vendorFilter !== 'all' && vendorFilter !== 'none' && s.vendorId !== vendorFilter) return false;
      if (statusFilter && s.status !== statusFilter) return false;
      if (!q) return true;
      return [s.name, s.phone, s.email, s.skill, s.vendorCompany].filter(Boolean).some((x) => String(x).toLowerCase().includes(q));
    });
  }, [staff, search, vendorFilter, statusFilter]);

  const pg = usePagination(filtered, {
    pageSize: 6,
    resetKey: `${search.trim()}|${vendorFilter}|${statusFilter}`,
  });

  const toggleAvailable = async (member) => {
    setBusyId(member.id);
    try {
      const updated = await api(`/admin/staff/${member.id}`, { method: 'PATCH', body: { available: !member.available } });
      setStaff((list) => list.map((s) => (s.id === updated.id ? updated : s)));
      push(`${updated.name} is now ${updated.available ? 'available for duties' : 'on duty / unavailable'}`);
    } catch (err) {
      push(err.message || 'Unable to update availability.', 'error');
    } finally {
      setBusyId('');
    }
  };

  const openAdd = () => {
    setAddForm({ ...emptyAdd, vendorId: vendorFilter !== 'all' && vendorFilter !== 'none' ? vendorFilter : '' });
    setAddError('');
    setAddOpen(true);
  };

  const submitAdd = async () => {
    if (addBusy) return;
    setAddError('');
    if (addForm.name.trim().length < 2) return setAddError('Enter the staff member name.');
    const email = addForm.email.trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return setAddError('Enter a valid email address.');
    if (!email && addForm.createLogin && addForm.phone.trim().length < 10) return setAddError('A phone number is needed to create a phone-based login.');
    setAddBusy(true);
    try {
      const created = await api('/admin/staff', {
        method: 'POST',
        body: {
          name: addForm.name.trim(),
          phone: addForm.phone.trim() || undefined,
          email: email || undefined,
          vendorId: addForm.vendorId || undefined,
          skill: addForm.skill.trim() || undefined,
          experience: addForm.experience.trim() || undefined,
          createLogin: !email && addForm.createLogin ? 'true' : undefined,
          password: addForm.password || undefined,
        },
      });
      setStaff((list) => [created, ...list]);
      const hasLogin = Boolean(created.email) || (!email && addForm.createLogin);
      push(`${created.name} added${hasLogin ? ` · app login password: ${addForm.password || '123456'}` : ' (no app login yet)'}`);
      setAddOpen(false);
    } catch (err) {
      setAddError(err.message || 'Unable to add staff member.');
    } finally {
      setAddBusy(false);
    }
  };

  const openEdit = (member) => {
    setEditing(member);
    setEditForm({
      name: member.name,
      phone: member.phone || '',
      vendorId: member.vendorId || '',
      skill: member.skill || '',
      experience: member.experience || '',
      status: member.status,
      available: Boolean(member.available),
    });
    setEditError('');
  };

  const submitEdit = async () => {
    if (editBusy || !editing) return;
    setEditError('');
    if (editForm.name.trim().length < 2) return setEditError('Staff name is required.');
    setEditBusy(true);
    try {
      const body = {
        name: editForm.name.trim(),
        phone: editForm.phone.trim() || null,
        vendorId: editForm.vendorId || null,
        skill: editForm.skill.trim() || 'Home Care',
        experience: editForm.experience.trim() || '1 yr',
      };
      if (editForm.status === 'Inactive') body.status = 'Inactive';
      else body.available = editForm.status === 'Available' ? true : editForm.status === 'On Duty' ? false : Boolean(editForm.available);
      const updated = await api(`/admin/staff/${editing.id}`, { method: 'PATCH', body });
      setStaff((list) => list.map((s) => (s.id === updated.id ? updated : s)));
      push(`${updated.name} updated`);
      setEditing(null);
    } catch (err) {
      setEditError(err.message || 'Unable to save staff member.');
    } finally {
      setEditBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting || deleteBusy) return;
    setDeleteBusy(true);
    try {
      await api(`/admin/staff/${deleting.id}`, { method: 'DELETE' });
      setStaff((list) => list.filter((s) => s.id !== deleting.id));
      push(`${deleting.name} removed`);
      setDeleting(null);
    } catch (err) {
      push(err.message || 'Unable to delete staff member.', 'error');
      setDeleting(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  if (loading && staff.length === 0) return <Loading label="Loading staff…" />;
  if (error && staff.length === 0) return <ErrorBox message={error} onRetry={load} />;

  return (
    <div className="page-stack">
      {error && <ErrorBox message={error} onRetry={load} />}

      <div className="card">
        <div className="card-head">
          <div className="grow">
            <div className="card-title">Field staff</div>
            <div className="card-sub">
              {staff.length} staff · {staff.filter((s) => s.available).length} available · staff never need a subscription and never see payment details.
            </div>
          </div>
          <button type="button" className="btn btn-sm btn-outline" onClick={load} disabled={loading}>
            {loading ? <span className="spinner sm" /> : <RefreshCw size={14} />} Refresh
          </button>
          <button type="button" className="btn btn-sm btn-primary" onClick={openAdd}>
            <Plus size={15} /> Add staff
          </button>
        </div>
        <div className="card-body" style={{ paddingBottom: 8 }}>
          <div className="toolbar">
            <SearchInput value={search} onChange={setSearch} placeholder="Search name, phone, skill…" />
            <select className="select" value={vendorFilter} onChange={(e) => setVendorFilter(e.target.value)} aria-label="Filter by vendor">
              <option value="all">All vendors</option>
              <option value="none">Independent / pool</option>
              {vendors.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.company}
                </option>
              ))}
            </select>
            <select className="select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status">
              <option value="">All statuses</option>
              <option value="Available">Available</option>
              <option value="On Duty">On Duty</option>
              <option value="Inactive">Inactive</option>
            </select>
            <span className="spacer" />
            <span className="muted small">Showing {filtered.length} of {staff.length}</span>
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState icon={<UsersRound size={22} />} title="No staff found" text="Adjust the filters or add a new staff member." />
        ) : (
          <div className="table-wrap">
            <table className="data" style={{ minWidth: 1040 }}>
              <thead>
                <tr>
                  <th>Staff member</th>
                  <th>Vendor</th>
                  <th>Skill / experience</th>
                  <th>Status</th>
                  <th className="right">Rating</th>
                  <th>App login</th>
                  <th className="right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pg.pageItems.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <div className="cell-main">
                        <Avatar name={s.name} />
                        <div>
                          <div className="cell-title">{s.name}</div>
                          <span className="sub">{s.phone || 'No phone'}</span>
                        </div>
                      </div>
                    </td>
                    <td>{s.vendorCompany || <Badge tone="blue">Independent pool</Badge>}</td>
                    <td>
                      {s.skill}
                      <span className="sub">{s.experience} experience</span>
                    </td>
                    <td>
                      <StatusBadge status={s.status} />
                      <span className="sub">{s.available ? 'Available now' : 'Not available'}</span>
                    </td>
                    <td className="right">
                      <span className="badge amber">
                        <Star size={11} /> {s.rating}
                      </span>
                    </td>
                    <td>{s.email ? s.email : <span className="muted">No login</span>}</td>
                    <td className="right">
                      <div className="table-actions">
                        <button
                          type="button"
                          className="icon-btn sm"
                          title={s.available ? 'Mark on duty / unavailable' : 'Mark available'}
                          onClick={() => toggleAvailable(s)}
                          disabled={busyId === s.id || s.status === 'Inactive'}
                        >
                          {busyId === s.id ? <span className="spinner sm" /> : <Power size={14} />}
                        </button>
                        <button type="button" className="icon-btn sm" title="Edit staff" onClick={() => openEdit(s)}>
                          <Pencil size={14} />
                        </button>
                        <button type="button" className="icon-btn sm danger" title="Delete staff" onClick={() => setDeleting(s)}>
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
          pageSizeOptions={[6, 12, 25, 50]}
          onPageChange={pg.setPage}
          onPageSizeChange={pg.setPageSize}
          label="staff members"
        />
      </div>

      {/* -------------------------------------------------- add staff */}
      <Modal
        open={addOpen}
        onClose={addBusy ? undefined : () => setAddOpen(false)}
        title="Add a staff member"
        subtitle="Staff can log in to the Partner (Staff) app when an email is given (or when you tick the phone-login option)."
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setAddOpen(false)} disabled={addBusy}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={submitAdd} disabled={addBusy}>
              {addBusy && <span className="spinner sm" />} Create staff
            </button>
          </>
        }
      >
        {addError && (
          <div className="login-error" role="alert">
            {addError}
          </div>
        )}
        <div className="form-grid">
          <div className="field">
            <label htmlFor="stf-name">Full name</label>
            <input id="stf-name" className="input" value={addForm.name} onChange={(e) => setAddForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Priya M" />
          </div>
          <div className="field">
            <label htmlFor="stf-phone">Phone</label>
            <input id="stf-phone" className="input" value={addForm.phone} onChange={(e) => setAddForm((f) => ({ ...f, phone: e.target.value }))} placeholder="+91 90000 00000" />
          </div>
          <div className="field">
            <label htmlFor="stf-email">Email (creates app login)</label>
            <input id="stf-email" className="input" type="email" value={addForm.email} onChange={(e) => setAddForm((f) => ({ ...f, email: e.target.value }))} placeholder="staff@example.com" />
            <span className="hint">Leave blank to add staff without app access.</span>
          </div>
          <div className="field">
            <label htmlFor="stf-vendor">Assigned vendor</label>
            <select id="stf-vendor" className="select" value={addForm.vendorId} onChange={(e) => setAddForm((f) => ({ ...f, vendorId: e.target.value }))}>
              <option value="">Independent (available to all vendors)</option>
              {vendors.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.company}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="stf-skill">Skill / role</label>
            <input id="stf-skill" className="input" value={addForm.skill} onChange={(e) => setAddForm((f) => ({ ...f, skill: e.target.value }))} placeholder="Nursing Care, Deep Cleaning, Physiotherapy…" />
          </div>
          <div className="field">
            <label htmlFor="stf-exp">Experience</label>
            <input id="stf-exp" className="input" value={addForm.experience} onChange={(e) => setAddForm((f) => ({ ...f, experience: e.target.value }))} placeholder="e.g. 3 yrs" />
          </div>
          <div className="field span-2">
            <label htmlFor="stf-password">App login password</label>
            <input id="stf-password" className="input" value={addForm.password} onChange={(e) => setAddForm((f) => ({ ...f, password: e.target.value }))} placeholder="Leave blank to use 123456" />
          </div>
          {!addForm.email.trim() && (
            <div className="span-2">
              <label className="checkbox-row">
                <input type="checkbox" checked={addForm.createLogin} onChange={(e) => setAddForm((f) => ({ ...f, createLogin: e.target.checked }))} />
                Create app login using the phone number above
              </label>
            </div>
          )}
        </div>
      </Modal>

      {/* -------------------------------------------------- edit staff */}
      <Modal
        open={Boolean(editing)}
        onClose={editBusy ? undefined : () => setEditing(null)}
        title={editing ? `Edit ${editing.name}` : 'Edit staff'}
        subtitle={editing ? (editing.email ? `Login: ${editing.email}` : 'No app login for this staff member') : ''}
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setEditing(null)} disabled={editBusy}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={submitEdit} disabled={editBusy}>
              {editBusy && <span className="spinner sm" />} Save changes
            </button>
          </>
        }
      >
        {editForm && (
          <>
            {editError && (
              <div className="login-error" role="alert">
                {editError}
              </div>
            )}
            <div className="form-grid">
              <div className="field">
                <label htmlFor="edit-stf-name">Full name</label>
                <input id="edit-stf-name" className="input" value={editForm.name} onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))} />
              </div>
              <div className="field">
                <label htmlFor="edit-stf-phone">Phone</label>
                <input id="edit-stf-phone" className="input" value={editForm.phone} onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))} />
              </div>
              <div className="field">
                <label htmlFor="edit-stf-vendor">Assigned vendor</label>
                <select id="edit-stf-vendor" className="select" value={editForm.vendorId} onChange={(e) => setEditForm((f) => ({ ...f, vendorId: e.target.value }))}>
                  <option value="">Independent (open pool)</option>
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.company}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="edit-stf-status">Status</label>
                <select id="edit-stf-status" className="select" value={editForm.status === 'Inactive' ? 'Inactive' : editForm.available ? 'Available' : 'On Duty'} onChange={(e) => setEditForm((f) => ({ ...f, status: e.target.value }))}>
                  <option value="Available">Available</option>
                  <option value="On Duty">On Duty (unavailable)</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="edit-stf-skill">Skill / role</label>
                <input id="edit-stf-skill" className="input" value={editForm.skill} onChange={(e) => setEditForm((f) => ({ ...f, skill: e.target.value }))} />
              </div>
              <div className="field">
                <label htmlFor="edit-stf-exp">Experience</label>
                <input id="edit-stf-exp" className="input" value={editForm.experience} onChange={(e) => setEditForm((f) => ({ ...f, experience: e.target.value }))} />
              </div>
            </div>
            <div className="row wrap mt-16">
              <UserCheck size={15} className="muted" />
              <span className="muted small">Marking a member Available makes them visible for allocation in the app.</span>
            </div>
          </>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => (deleteBusy ? null : setDeleting(null))}
        onConfirm={confirmDelete}
        busy={deleteBusy}
        title={`Delete ${deleting?.name || 'staff member'}?`}
        message="This removes the staff profile and their app login. Staff with active duties cannot be deleted — reassign or complete those bookings first."
        confirmLabel="Delete staff"
      />
    </div>
  );
}
