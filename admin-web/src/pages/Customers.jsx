import { useCallback, useEffect, useMemo, useState } from 'react';
import { IndianRupee, Pencil, Plus, RefreshCw, Trash2, UserRound, UsersRound } from 'lucide-react';
import { api } from '../api.js';
import { useToast } from '../components/Toast.jsx';
import { Avatar, ConfirmDialog, EmptyState, ErrorBox, Loading, Modal, Pagination, SearchInput } from '../components/ui.jsx';
import { fmtDate, inr } from '../lib/format.js';
import { usePagination } from '../lib/usePagination.js';

const EMPTY_FORM = { name: '', phone: '', email: '', city: 'Avanashi', address: '', password: '' };

export default function Customers() {
  const { push } = useToast();
  const [customers, setCustomers] = useState([]);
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
      setCustomers(await api('/admin/customers'));
    } catch (err) {
      setError(err.message || 'Unable to load customers.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter((c) => [c.name, c.phone, c.email, c.city, c.address].filter(Boolean).some((v) => String(v).toLowerCase().includes(q)));
  }, [customers, search]);

  const pg = usePagination(filtered, {
    pageSize: 8,
    resetKey: search.trim(),
  });

  const openAdd = () => {
    setEditTarget(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (c) => {
    setEditTarget(c);
    setForm({
      name: c.name || '',
      phone: c.phone || '',
      email: c.email || '',
      city: c.city || 'Avanashi',
      address: c.address || '',
      password: '',
    });
    setFormError('');
    setFormOpen(true);
  };

  const save = async () => {
    if (!formOpen || saving) return;
    setSaving(true);
    setFormError('');
    try {
      const body = {
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        city: form.city.trim(),
        address: form.address.trim(),
      };
      if (form.password.trim()) body.password = form.password.trim();
      if (editTarget) {
        const updated = await api(`/admin/customers/${editTarget.id}`, { method: 'PATCH', body });
        setCustomers((list) => list.map((c) => (c.id === updated.id ? updated : c)));
        push(`${updated.name} updated`);
      } else {
        const created = await api('/admin/customers', { method: 'POST', body });
        setCustomers((list) => [created, ...list]);
        push(`${created.name} added`);
      }
      setFormOpen(false);
    } catch (err) {
      setFormError(err.message || 'Unable to save customer.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting || deleteBusy) return;
    setDeleteBusy(true);
    try {
      await api(`/admin/customers/${deleting.id}`, { method: 'DELETE' });
      setCustomers((list) => list.filter((c) => c.id !== deleting.id));
      push(`${deleting.name} deleted`);
      setDeleting(null);
    } catch (err) {
      push(err.message || 'Unable to delete customer.', 'error');
      setDeleting(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  if (loading && customers.length === 0) return <Loading label="Loading customers…" />;
  if (error && customers.length === 0) return <ErrorBox message={error} onRetry={load} />;

  const withBookings = customers.filter((c) => c.bookings > 0).length;
  const totalSpent = customers.reduce((sum, c) => sum + Number(c.totalSpent || 0), 0);

  return (
    <div className="page-stack">
      {error && <ErrorBox message={error} onRetry={load} />}

      <div className="stats-grid cols-3">
        <div className="stat-card">
          <div className="stat-icon">
            <UsersRound size={20} />
          </div>
          <div>
            <div className="stat-value">{customers.length}</div>
            <div className="stat-label">Registered customers</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon blue">
            <UserRound size={20} />
          </div>
          <div>
            <div className="stat-value">{withBookings}</div>
            <div className="stat-label">Customers with bookings</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon teal">
            <IndianRupee size={20} />
          </div>
          <div>
            <div className="stat-value">{inr(totalSpent)}</div>
            <div className="stat-label">Lifetime booking value</div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <div className="grow">
            <div className="card-title">Customers</div>
            <div className="card-sub">Accounts created from the AarogyaNest customer app, with booking count and lifetime value.</div>
          </div>
          <button type="button" className="btn btn-sm btn-outline" onClick={load} disabled={loading}>
            {loading ? <span className="spinner sm" /> : <RefreshCw size={14} />} Refresh
          </button>
          <button type="button" className="btn btn-sm btn-primary" onClick={openAdd}>
            <Plus size={15} /> Add customer
          </button>
        </div>
        <div className="card-body" style={{ paddingBottom: 8 }}>
          <div className="toolbar">
            <SearchInput value={search} onChange={setSearch} placeholder="Search name, phone, city…" />
            <span className="spacer" />
            <span className="muted small">
              Showing {filtered.length} of {customers.length}
            </span>
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<UsersRound size={22} />}
            title={customers.length === 0 ? 'No customers yet' : 'No customers match your search'}
            text={customers.length === 0 ? 'Add a customer or wait for app sign-ups to appear here.' : 'Try a different name, phone number or city.'}
            action={
              customers.length === 0 ? (
                <button type="button" className="btn btn-sm btn-primary" onClick={openAdd}>
                  <Plus size={14} /> Add customer
                </button>
              ) : (
                <button type="button" className="btn btn-sm btn-outline" onClick={() => setSearch('')}>
                  Clear search
                </button>
              )
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="data" style={{ minWidth: 1020 }}>
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Contact</th>
                  <th>City</th>
                  <th>Address</th>
                  <th className="right">Bookings</th>
                  <th className="right">Total spent</th>
                  <th>Joined</th>
                  <th className="right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pg.pageItems.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <div className="cell-main">
                        <Avatar name={c.name} />
                        <div>
                          <div className="cell-title">{c.name}</div>
                          <span className="sub">Customer</span>
                        </div>
                      </div>
                    </td>
                    <td>
                      {c.phone || '—'}
                      <span className="sub">{c.email || '—'}</span>
                    </td>
                    <td>{c.city || '—'}</td>
                    <td style={{ maxWidth: 250 }}>{c.address || <span className="muted">—</span>}</td>
                    <td className="right strong">{c.bookings}</td>
                    <td className="right strong">{inr(c.totalSpent)}</td>
                    <td className="nowrap">{fmtDate(c.createdAt)}</td>
                    <td className="right">
                      <div className="table-actions">
                        <button type="button" className="icon-btn sm" onClick={() => openEdit(c)} title="Edit customer" aria-label={`Edit customer ${c.name}`}>
                          <Pencil size={14} />
                        </button>
                        <button type="button" className="icon-btn sm danger" onClick={() => setDeleting(c)} title="Delete customer" aria-label={`Delete customer ${c.name}`}>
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
          label="customers"
        />
      </div>

      <Modal
        open={formOpen}
        onClose={saving ? undefined : () => setFormOpen(false)}
        title={editTarget ? `Edit customer · ${editTarget.name}` : 'Add customer'}
        subtitle={editTarget ? 'Update the customer profile or reset the app login password.' : 'Create a customer account for the mobile app.'}
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setFormOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={save} disabled={saving}>
              {saving && <span className="spinner sm" />} {editTarget ? 'Save changes' : 'Add customer'}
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
                <label htmlFor="cust-name">Full name</label>
                <input id="cust-name" className="input" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Kavitha Raman" maxLength={80} />
              </div>
              <div className="field">
                <label htmlFor="cust-phone">Phone number</label>
                <input id="cust-phone" className="input" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} placeholder="10-digit mobile number" maxLength={15} />
                <span className="hint">Used for the customer login. Provide a phone or an email (or both).</span>
              </div>
              <div className="field">
                <label htmlFor="cust-email">Email</label>
                <input id="cust-email" type="email" className="input" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} placeholder="name@example.com" maxLength={120} />
              </div>
              <div className="field">
                <label htmlFor="cust-city">City</label>
                <input id="cust-city" className="input" value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} placeholder="Avanashi" maxLength={60} />
              </div>
              <div className="field span-2">
                <label htmlFor="cust-address">Address</label>
                <textarea id="cust-address" className="textarea" value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} placeholder="House / street / landmark" maxLength={300} />
              </div>
              <div className="field span-2">
                <label htmlFor="cust-password">{editTarget ? 'New password (optional)' : 'Password (optional)'}</label>
                <input id="cust-password" type="password" className="input" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} placeholder={editTarget ? 'Leave blank to keep the current password' : 'Defaults to 123456'} maxLength={60} autoComplete="new-password" />
                <span className="hint">At least 6 characters. {editTarget ? 'Only fill this to reset the login password.' : 'The customer can sign in on the mobile app with this password.'}</span>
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
        title={deleting ? `Delete customer ${deleting.name}?` : 'Delete customer?'}
        message={
          deleting
            ? `${deleting.bookings || 0} booking(s) and all related payments, reports and notifications for this customer will also be removed. This cannot be undone.`
            : ''
        }
        confirmLabel="Delete customer"
      />
    </div>
  );
}
