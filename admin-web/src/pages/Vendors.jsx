import { useCallback, useEffect, useMemo, useState } from 'react';
import { Ban, CheckCircle2, Pencil, Plus, RefreshCw, ShieldCheck, Store, Trash2 } from 'lucide-react';
import { api } from '../api.js';
import { useToast } from '../components/Toast.jsx';
import { Avatar, Badge, ConfirmDialog, EmptyState, ErrorBox, Loading, Modal, Pagination, SearchInput, StatusBadge } from '../components/ui.jsx';
import { fmtDate, fmtDateTime } from '../lib/format.js';
import { usePagination } from '../lib/usePagination.js';

const emptyAdd = { name: '', company: '', email: '', phone: '', city: 'Avanashi', services: 'MedAlpha Home Healthcare', plan: '', password: '' };

export default function Vendors() {
  const { push } = useToast();
  const [vendors, setVendors] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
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
      const [v, p] = await Promise.all([api('/admin/vendors'), api('/catalog/plans')]);
      setVendors(v);
      setPlans(p);
    } catch (err) {
      setError(err.message || 'Unable to load vendors.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vendors.filter((v) => {
      if (statusFilter !== 'All' && v.status !== statusFilter) return false;
      if (!q) return true;
      return [v.company, v.ownerName, v.ownerEmail, v.ownerPhone, v.phone, v.city, v.services, v.plan].filter(Boolean).some((x) => String(x).toLowerCase().includes(q));
    });
  }, [vendors, search, statusFilter]);

  const pg = usePagination(filtered, {
    pageSize: 6,
    resetKey: `${search.trim()}|${statusFilter}`,
  });

  const patch = async (vendor, body, successMessage) => {
    setBusyId(vendor.id);
    try {
      const updated = await api(`/admin/vendors/${vendor.id}`, { method: 'PATCH', body });
      setVendors((list) => list.map((v) => (v.id === updated.id ? updated : v)));
      push(successMessage || `${updated.company} updated`);
      return updated;
    } catch (err) {
      push(err.message || 'Unable to update vendor.', 'error');
      return null;
    } finally {
      setBusyId('');
    }
  };

  const approve = (v) => patch(v, { status: 'Approved' }, `${v.company} approved. They can now subscribe and receive bookings.`);
  const block = (v) => patch(v, { status: 'Blocked' }, `${v.company} blocked. Their partner app is locked.`);

  const openAdd = () => {
    setAddForm(emptyAdd);
    setAddError('');
    setAddOpen(true);
  };

  const submitAdd = async () => {
    if (addBusy) return;
    setAddError('');
    if (addForm.name.trim().length < 2) return setAddError('Enter the contact person name.');
    if (addForm.company.trim().length < 2) return setAddError('Enter the company / agency name.');
    if (!addForm.email.trim() && !addForm.phone.trim()) return setAddError('Provide an email or phone number for the vendor login.');
    setAddBusy(true);
    try {
      const created = await api('/admin/vendors', {
        method: 'POST',
        body: {
          name: addForm.name.trim(),
          company: addForm.company.trim(),
          email: addForm.email.trim() || undefined,
          phone: addForm.phone.trim() || undefined,
          city: addForm.city.trim() || 'Avanashi',
          services: addForm.services.trim() || undefined,
          plan: addForm.plan || undefined,
          password: addForm.password || undefined,
        },
      });
      setVendors((list) => [created, ...list]);
      push(`${created.company} added. Login password: ${addForm.password || '123456'}`);
      setAddOpen(false);
    } catch (err) {
      setAddError(err.message || 'Unable to add vendor.');
    } finally {
      setAddBusy(false);
    }
  };

  const openEdit = (v) => {
    setEditing(v);
    setEditForm({
      company: v.company,
      phone: v.phone || '',
      city: v.city || '',
      services: v.services || '',
      status: v.status,
      plan: v.plan || '',
      months: '',
    });
    setEditError('');
  };

  const submitEdit = async () => {
    if (editBusy || !editing) return;
    setEditError('');
    if (editForm.company.trim().length < 2) return setEditError('Company name is required.');
    setEditBusy(true);
    try {
      const body = {
        company: editForm.company.trim(),
        phone: editForm.phone.trim() || null,
        city: editForm.city.trim() || 'Avanashi',
        services: editForm.services.trim() || 'MedAlpha Home Healthcare',
        status: editForm.status,
        plan: editForm.plan || null,
      };
      const months = Number(editForm.months);
      if (editForm.months !== '' && Number.isFinite(months) && months > 0) body.subscriptionMonths = Math.round(months);
      const updated = await api(`/admin/vendors/${editing.id}`, { method: 'PATCH', body });
      setVendors((list) => list.map((v) => (v.id === updated.id ? updated : v)));
      push(`${updated.company} updated`);
      setEditing(null);
    } catch (err) {
      setEditError(err.message || 'Unable to save vendor.');
    } finally {
      setEditBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting || deleteBusy) return;
    setDeleteBusy(true);
    try {
      await api(`/admin/vendors/${deleting.id}`, { method: 'DELETE' });
      setVendors((list) => list.filter((v) => v.id !== deleting.id));
      push(`${deleting.company} removed`);
      setDeleting(null);
    } catch (err) {
      push(err.message || 'Unable to delete vendor.', 'error');
      setDeleting(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  if (loading && vendors.length === 0) return <Loading label="Loading vendors…" />;
  if (error && vendors.length === 0) return <ErrorBox message={error} onRetry={load} />;

  const counts = {
    All: vendors.length,
    Pending: vendors.filter((v) => v.status === 'Pending').length,
    Approved: vendors.filter((v) => v.status === 'Approved').length,
    Blocked: vendors.filter((v) => v.status === 'Blocked').length,
  };

  return (
    <div className="page-stack">
      {error && <ErrorBox message={error} onRetry={load} />}

      <div className="card">
        <div className="card-head">
          <div className="grow">
            <div className="card-title">Partner vendors</div>
            <div className="card-sub">Vendor accounts need admin approval and a live subscription (Monthly ₹499 / Quarterly ₹1,299 / Yearly ₹4,999) before bookings unlock.</div>
          </div>
          <button type="button" className="btn btn-sm btn-outline" onClick={load} disabled={loading}>
            {loading ? <span className="spinner sm" /> : <RefreshCw size={14} />} Refresh
          </button>
          <button type="button" className="btn btn-sm btn-primary" onClick={openAdd}>
            <Plus size={15} /> Add vendor
          </button>
        </div>
        <div className="card-body" style={{ paddingBottom: 8 }}>
          <div className="toolbar">
            <SearchInput value={search} onChange={setSearch} placeholder="Search company, owner, city…" />
            <div className="seg">
              {['All', 'Pending', 'Approved', 'Blocked'].map((s) => (
                <button type="button" key={s} className={statusFilter === s ? 'active' : ''} onClick={() => setStatusFilter(s)}>
                  {s} ({counts[s]})
                </button>
              ))}
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState icon={<Store size={22} />} title="No vendors found" text="Try a different search or add a new vendor partner." />
        ) : (
          <div className="table-wrap">
            <table className="data" style={{ minWidth: 1080 }}>
              <thead>
                <tr>
                  <th>Vendor</th>
                  <th>Owner / login</th>
                  <th>Services</th>
                  <th>Status</th>
                  <th>Subscription</th>
                  <th className="right">Staff</th>
                  <th className="right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pg.pageItems.map((v) => (
                  <tr key={v.id}>
                    <td>
                      <div className="cell-main">
                        <Avatar name={v.company} />
                        <div>
                          <div className="cell-title">{v.company}</div>
                          <span className="sub">
                            {v.city} · ★ {v.rating}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td>
                      {v.ownerName || '—'}
                      <span className="sub">{v.ownerEmail || '—'}</span>
                      <span className="sub">{v.ownerPhone || v.phone || '—'}</span>
                    </td>
                    <td style={{ maxWidth: 230 }}>{v.services}</td>
                    <td>
                      <StatusBadge status={v.status} />
                    </td>
                    <td>
                      {v.subscriptionLive ? (
                        <>
                          <Badge tone="green" dot>
                            Active · {v.plan || 'Plan'}
                          </Badge>
                          <span className="sub">Until {fmtDate(v.subscriptionExpiresAt)}</span>
                        </>
                      ) : (
                        <>
                          <Badge tone="amber" dot>
                            Locked {v.plan ? `· ${v.plan}` : ''}
                          </Badge>
                          <span className="sub">{v.subscriptionExpiresAt ? `Expired ${fmtDate(v.subscriptionExpiresAt)}` : 'No subscription yet'}</span>
                        </>
                      )}
                    </td>
                    <td className="right strong">{v.staffCount ?? 0}</td>
                    <td className="right">
                      <div className="table-actions">
                        {v.status !== 'Approved' && (
                          <button type="button" className="btn btn-sm btn-success" onClick={() => approve(v)} disabled={busyId === v.id} title="Approve vendor">
                            {busyId === v.id ? <span className="spinner sm" /> : <CheckCircle2 size={13} />} Approve
                          </button>
                        )}
                        {v.status !== 'Blocked' && (
                          <button type="button" className="icon-btn sm danger" onClick={() => block(v)} disabled={busyId === v.id} title="Block vendor">
                            <Ban size={14} />
                          </button>
                        )}
                        <button type="button" className="icon-btn sm" onClick={() => openEdit(v)} title="Edit vendor">
                          <Pencil size={14} />
                        </button>
                        <button type="button" className="icon-btn sm danger" onClick={() => setDeleting(v)} title="Delete vendor">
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
          label="vendors"
        />
      </div>

      {/* -------------------------------------------------- add vendor */}
      <Modal
        open={addOpen}
        onClose={addBusy ? undefined : () => setAddOpen(false)}
        title="Add a vendor partner"
        subtitle="Creates the vendor login and company profile. New vendors start as Pending until approved."
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setAddOpen(false)} disabled={addBusy}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={submitAdd} disabled={addBusy}>
              {addBusy && <span className="spinner sm" />} Create vendor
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
            <label htmlFor="ven-name">Contact person</label>
            <input id="ven-name" className="input" value={addForm.name} onChange={(e) => setAddForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Suresh Kumar" />
          </div>
          <div className="field">
            <label htmlFor="ven-company">Company / agency</label>
            <input id="ven-company" className="input" value={addForm.company} onChange={(e) => setAddForm((f) => ({ ...f, company: e.target.value }))} placeholder="e.g. CarePlus Home Services" />
          </div>
          <div className="field">
            <label htmlFor="ven-email">Email (login)</label>
            <input id="ven-email" className="input" type="email" value={addForm.email} onChange={(e) => setAddForm((f) => ({ ...f, email: e.target.value }))} placeholder="vendor@example.com" />
          </div>
          <div className="field">
            <label htmlFor="ven-phone">Phone</label>
            <input id="ven-phone" className="input" value={addForm.phone} onChange={(e) => setAddForm((f) => ({ ...f, phone: e.target.value }))} placeholder="+91 98430 00000" />
          </div>
          <div className="field">
            <label htmlFor="ven-city">City / town</label>
            <input id="ven-city" className="input" value={addForm.city} onChange={(e) => setAddForm((f) => ({ ...f, city: e.target.value }))} placeholder="Avanashi" />
          </div>
          <div className="field">
            <label htmlFor="ven-plan">Plan interest</label>
            <select id="ven-plan" className="select" value={addForm.plan} onChange={(e) => setAddForm((f) => ({ ...f, plan: e.target.value }))}>
              <option value="">No plan yet</option>
              {plans.map((p) => (
                <option key={p.id} value={p.name}>
                  {p.name} — ₹{p.price} ({p.months} month{p.months > 1 ? 's' : ''})
                </option>
              ))}
            </select>
          </div>
          <div className="field span-2">
            <label htmlFor="ven-services">Services offered</label>
            <input id="ven-services" className="input" value={addForm.services} onChange={(e) => setAddForm((f) => ({ ...f, services: e.target.value }))} placeholder="MedAlpha Home Healthcare, Clean Care…" />
          </div>
          <div className="field span-2">
            <label htmlFor="ven-password">Initial password</label>
            <input id="ven-password" className="input" value={addForm.password} onChange={(e) => setAddForm((f) => ({ ...f, password: e.target.value }))} placeholder="Leave blank to use 123456" />
            <span className="hint">Share this with the vendor so they can sign in to the partner app.</span>
          </div>
        </div>
      </Modal>

      {/* -------------------------------------------------- edit vendor */}
      <Modal
        open={Boolean(editing)}
        onClose={editBusy ? undefined : () => setEditing(null)}
        title={editing ? `Edit ${editing.company}` : 'Edit vendor'}
        subtitle={editing ? `Owner: ${editing.ownerName || '—'} · ${editing.ownerEmail || editing.ownerPhone || ''}` : ''}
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
        {editForm && editing && (
          <>
            {editError && (
              <div className="login-error" role="alert">
                {editError}
              </div>
            )}
            <div className="info-list mb-16">
              <div className="info-row">
                <span className="k">Current subscription</span>
                <span className="v">
                  {editing.subscriptionLive ? `${editing.plan || 'Plan'} · active` : 'Not active'}
                  {editing.subscriptionExpiresAt ? ` · ${fmtDateTime(editing.subscriptionExpiresAt)}` : ''}
                </span>
              </div>
            </div>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="edit-company">Company</label>
                <input id="edit-company" className="input" value={editForm.company} onChange={(e) => setEditForm((f) => ({ ...f, company: e.target.value }))} />
              </div>
              <div className="field">
                <label htmlFor="edit-status">Status</label>
                <select id="edit-status" className="select" value={editForm.status} onChange={(e) => setEditForm((f) => ({ ...f, status: e.target.value }))}>
                  <option value="Pending">Pending</option>
                  <option value="Approved">Approved</option>
                  <option value="Blocked">Blocked</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="edit-phone">Phone</label>
                <input id="edit-phone" className="input" value={editForm.phone} onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))} />
              </div>
              <div className="field">
                <label htmlFor="edit-city">City</label>
                <input id="edit-city" className="input" value={editForm.city} onChange={(e) => setEditForm((f) => ({ ...f, city: e.target.value }))} />
              </div>
              <div className="field span-2">
                <label htmlFor="edit-services">Services offered</label>
                <input id="edit-services" className="input" value={editForm.services} onChange={(e) => setEditForm((f) => ({ ...f, services: e.target.value }))} />
              </div>
              <div className="field">
                <label htmlFor="edit-plan">Plan</label>
                <select id="edit-plan" className="select" value={editForm.plan} onChange={(e) => setEditForm((f) => ({ ...f, plan: e.target.value }))}>
                  <option value="">No plan</option>
                  {plans.map((p) => (
                    <option key={p.id} value={p.name}>
                      {p.name} — ₹{p.price}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="edit-months">Grant subscription (months)</label>
                <input id="edit-months" className="input" type="number" min="0" max="24" value={editForm.months} onChange={(e) => setEditForm((f) => ({ ...f, months: e.target.value }))} placeholder="e.g. 3 — blank for no change" />
                <span className="hint">Admin override: activates the subscription from today (demo helper).</span>
              </div>
            </div>
            <div className="row wrap mt-16">
              <span className="muted small">Quick grant:</span>
              {[1, 3, 12].map((m) => (
                <button type="button" key={m} className="btn btn-sm btn-outline" onClick={() => setEditForm((f) => ({ ...f, months: String(m) }))}>
                  {m} month{m > 1 ? 's' : ''}
                </button>
              ))}
            </div>
          </>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => (deleteBusy ? null : setDeleting(null))}
        onConfirm={confirmDelete}
        busy={deleteBusy}
        title={`Delete ${deleting?.company || 'vendor'}?`}
        message="This removes the vendor login and company profile. Their staff and past bookings are kept but detached from the vendor. This cannot be undone."
        confirmLabel="Delete vendor"
      />
    </div>
  );
}
