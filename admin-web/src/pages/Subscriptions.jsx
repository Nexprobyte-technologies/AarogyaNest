import { useCallback, useEffect, useMemo, useState } from 'react';
import { BadgeCheck, CalendarPlus, CreditCard, IndianRupee, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { api } from '../api.js';
import { useToast } from '../components/Toast.jsx';
import { Badge, ConfirmDialog, EmptyState, ErrorBox, Loading, Modal, Pagination, SearchInput, StatusBadge } from '../components/ui.jsx';
import { fmtDate, fmtDateTime, inr } from '../lib/format.js';
import { usePagination } from '../lib/usePagination.js';

const VENDOR_STATES = [
  ['all', 'All'],
  ['active', 'Active'],
  ['locked', 'Locked'],
];

const PAYMENT_METHODS = ['UPI', 'Card', 'Cash After Service', 'Wallet'];
const PAYMENT_STATUSES = ['paid', 'pending', 'failed', 'refunded'];
const EMPTY_PAYMENT = {
  vendorId: '',
  planId: '',
  planName: '',
  amount: '',
  method: 'UPI',
  status: 'paid',
  reference: '',
  activate: false,
};

export default function Subscriptions() {
  const { push } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  const [vendorSearch, setVendorSearch] = useState('');
  const [vendorState, setVendorState] = useState('all');
  const [vendorStatus, setVendorStatus] = useState('');

  const [paymentSearch, setPaymentSearch] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [form, setForm] = useState(EMPTY_PAYMENT);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await api('/admin/subscriptions'));
    } catch (err) {
      setError(err.message || 'Unable to load subscriptions.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const vendorsAll = data?.vendors || [];
  const paymentsAll = data?.payments || [];
  const plansAll = data?.plans || [];

  const filteredVendors = useMemo(() => {
    const q = vendorSearch.trim().toLowerCase();
    return vendorsAll.filter((v) => {
      if (vendorState === 'active' && !v.subscriptionLive) return false;
      if (vendorState === 'locked' && v.subscriptionLive) return false;
      if (vendorStatus && v.status !== vendorStatus) return false;
      if (!q) return true;
      return [v.company, v.ownerName, v.ownerEmail, v.ownerPhone, v.city, v.plan, v.status]
        .filter(Boolean)
        .some((x) => String(x).toLowerCase().includes(q));
    });
  }, [vendorsAll, vendorSearch, vendorState, vendorStatus]);

  const paymentMethods = useMemo(() => {
    const set = new Set();
    for (const p of paymentsAll) if (p.method) set.add(p.method);
    return [...set].sort();
  }, [paymentsAll]);

  const filteredPayments = useMemo(() => {
    const q = paymentSearch.trim().toLowerCase();
    return paymentsAll.filter((p) => {
      if (paymentMethod && p.method !== paymentMethod) return false;
      if (!q) return true;
      return [p.vendorCompany, p.planName, p.method, p.reference, p.status]
        .filter(Boolean)
        .some((x) => String(x).toLowerCase().includes(q));
    });
  }, [paymentsAll, paymentSearch, paymentMethod]);

  const pgVendors = usePagination(filteredVendors, {
    pageSize: 6,
    resetKey: `${vendorSearch.trim()}|${vendorState}|${vendorStatus}`,
  });

  const pgPayments = usePagination(filteredPayments, {
    pageSize: 8,
    resetKey: `${paymentSearch.trim()}|${paymentMethod}`,
  });

  const grantMonth = async (vendor, months = 1) => {
    setBusyId(vendor.id);
    try {
      const updated = await api(`/admin/vendors/${vendor.id}`, { method: 'PATCH', body: { subscriptionMonths: months } });
      setData((d) => ({ ...d, vendors: d.vendors.map((v) => (v.id === updated.id ? updated : v)) }));
      push(`Granted ${months} month${months > 1 ? 's' : ''} to ${updated.company} · active until ${fmtDate(updated.subscriptionExpiresAt)}`);
    } catch (err) {
      push(err.message || 'Unable to update the subscription.', 'error');
    } finally {
      setBusyId('');
    }
  };

  // ------------------------------------------------------ payment add / edit
  const openAddPayment = () => {
    setEditTarget(null);
    const firstVendor = vendorsAll[0];
    const firstPlan = plansAll[0];
    setForm({
      ...EMPTY_PAYMENT,
      vendorId: firstVendor?.id || '',
      planId: firstPlan?.id || '',
      planName: firstPlan?.name || '',
      amount: firstPlan ? String(firstPlan.price) : '',
    });
    setFormError('');
    setFormOpen(true);
  };

  const openEditPayment = (p) => {
    setEditTarget(p);
    setForm({
      vendorId: p.vendorId || '',
      planId: '',
      planName: p.planName || '',
      amount: String(p.amount ?? ''),
      method: p.method || 'UPI',
      status: p.status || 'paid',
      reference: p.reference || '',
      activate: false,
    });
    setFormError('');
    setFormOpen(true);
  };

  const onPlanChange = (planId) => {
    setForm((f) => {
      const plan = plansAll.find((p) => p.id === planId);
      return {
        ...f,
        planId,
        planName: plan?.name || f.planName,
        amount: plan ? String(plan.price) : f.amount,
      };
    });
  };

  const savePayment = async () => {
    if (!formOpen || saving) return;
    setSaving(true);
    setFormError('');
    try {
      if (editTarget) {
        const updated = await api(`/admin/subscription-payments/${editTarget.id}`, {
          method: 'PATCH',
          body: {
            vendorId: form.vendorId,
            planName: form.planName.trim(),
            method: form.method,
            amount: Number(form.amount),
            status: form.status,
            reference: form.reference.trim() || null,
          },
        });
        setData((d) => ({ ...d, payments: d.payments.map((p) => (p.id === updated.id ? updated : p)) }));
        push(`Payment ${updated.reference || updated.id.slice(0, 8)} updated`);
      } else {
        const created = await api('/admin/subscription-payments', {
          method: 'POST',
          body: {
            vendorId: form.vendorId,
            planId: form.planId,
            method: form.method,
            amount: Number(form.amount),
            status: form.status,
            reference: form.reference.trim() || undefined,
            activate: form.activate,
          },
        });
        setData((d) => ({ ...d, payments: [created, ...d.payments] }));
        push(
          form.activate
            ? `Payment recorded for ${created.vendorCompany || 'vendor'} · subscription activated on ${created.planName}`
            : `Payment recorded for ${created.vendorCompany || 'vendor'} · ${inr(created.amount)}`,
        );
        if (form.activate) await load();
      }
      setFormOpen(false);
    } catch (err) {
      setFormError(err.message || 'Unable to save subscription payment.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDeletePayment = async () => {
    if (!deleting || deleteBusy) return;
    setDeleteBusy(true);
    try {
      await api(`/admin/subscription-payments/${deleting.id}`, { method: 'DELETE' });
      setData((d) => ({ ...d, payments: d.payments.filter((p) => p.id !== deleting.id) }));
      push(`Subscription payment ${deleting.reference || ''} deleted`);
      setDeleting(null);
    } catch (err) {
      push(err.message || 'Unable to delete subscription payment.', 'error');
      setDeleting(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  if (loading && !data) return <Loading label="Loading subscriptions…" />;
  if (error && !data) return <ErrorBox message={error} onRetry={load} />;
  if (!data) return null;

  const { plans, vendors, payments } = data;
  const activeSubs = vendors.filter((v) => v.subscriptionLive);
  const paidPayments = payments.filter((p) => p.status === 'paid');
  const totalRevenue = paidPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const monthly = plans.find((p) => p.months === 1)?.price || 0;
  const yearlySaving = monthly ? monthly * 12 - (plans.find((p) => p.months === 12)?.price || 0) : 0;
  const selectedPlan = plansAll.find((p) => p.id === form.planId);

  return (
    <div className="page-stack">
      {error && <ErrorBox message={error} onRetry={load} />}

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon">
            <BadgeCheck size={20} />
          </div>
          <div>
            <div className="stat-value">
              {activeSubs.length} <span className="muted" style={{ fontSize: 15, fontWeight: 600 }}>/ {vendors.length}</span>
            </div>
            <div className="stat-label">Live vendor subscriptions</div>
            <div className="stat-hint">Vendors with an active plan can access bookings</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon teal">
            <IndianRupee size={20} />
          </div>
          <div>
            <div className="stat-value">{inr(totalRevenue)}</div>
            <div className="stat-label">Subscription revenue</div>
            <div className="stat-hint">From {paidPayments.length} paid subscription payment(s)</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon blue">
            <CreditCard size={20} />
          </div>
          <div>
            <div className="stat-value">{plans.length}</div>
            <div className="stat-label">Subscription plans</div>
            <div className="stat-hint">Monthly · Quarterly · Yearly</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon amber">
            <CalendarPlus size={20} />
          </div>
          <div>
            <div className="stat-value">{inr(Math.max(0, yearlySaving))}</div>
            <div className="stat-label">Yearly saving vs monthly</div>
            <div className="stat-hint">Staff never need a subscription</div>
          </div>
        </div>
      </div>

      <div>
        <div className="group-heading">
          <h3>Vendor plans</h3>
          <span className="muted small">Vendors pay from the partner app to unlock bookings, staff and earnings.</span>
        </div>
        <div className="plan-grid">
          {plans.map((p) => {
            const perMonth = p.months > 0 ? Math.round(p.price / p.months) : p.price;
            return (
              <div key={p.id} className={`plan-card ${p.months === 3 ? 'featured' : ''}`}>
                {p.months === 3 && <span className="plan-ribbon">Most popular</span>}
                <div className="plan-name">{p.name} plan</div>
                <div className="plan-price">
                  {inr(p.price)} <span>/ {p.period}</span>
                </div>
                <div className="plan-desc">{p.description}</div>
                <div className="plan-meta">
                  <span>
                    Duration: <b>{p.months} month{p.months > 1 ? 's' : ''}</b>
                  </span>
                  <span>
                    Effective: <b>{inr(perMonth)}/mo</b>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <div className="grow">
            <div className="card-title">Vendor subscription status</div>
            <div className="card-sub">Expired or unpaid vendors are locked out of bookings, staff management and earnings until they subscribe again.</div>
          </div>
          <button type="button" className="btn btn-sm btn-outline" onClick={load} disabled={loading}>
            {loading ? <span className="spinner sm" /> : <RefreshCw size={14} />} Refresh
          </button>
        </div>
        <div className="card-body" style={{ paddingBottom: 8 }}>
          <div className="toolbar">
            <SearchInput value={vendorSearch} onChange={setVendorSearch} placeholder="Search vendor, owner, plan, city…" />
            <div className="seg">
              {VENDOR_STATES.map(([key, label]) => (
                <button type="button" key={key} className={vendorState === key ? 'active' : ''} onClick={() => setVendorState(key)}>
                  {label}
                </button>
              ))}
            </div>
            <select className="select" value={vendorStatus} onChange={(e) => setVendorStatus(e.target.value)} aria-label="Filter by vendor status">
              <option value="">All vendor statuses</option>
              <option value="Approved">Approved</option>
              <option value="Pending">Pending</option>
              <option value="Blocked">Blocked</option>
            </select>
            <span className="spacer" />
            <span className="muted small">
              Showing {filteredVendors.length} of {vendors.length}
            </span>
          </div>
        </div>
        {filteredVendors.length === 0 ? (
          <EmptyState
            icon={<CreditCard size={22} />}
            title={vendors.length === 0 ? 'No vendors yet' : 'No vendors match these filters'}
            text={vendors.length === 0 ? 'Add a vendor partner to manage subscriptions.' : 'Try clearing the search or choosing a different filter.'}
            action={
              vendors.length > 0 ? (
                <button type="button" className="btn btn-sm btn-outline" onClick={() => { setVendorSearch(''); setVendorState('all'); setVendorStatus(''); }}>
                  Clear filters
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="data" style={{ minWidth: 900 }}>
              <thead>
                <tr>
                  <th>Vendor</th>
                  <th>Status</th>
                  <th>Plan</th>
                  <th>Subscription</th>
                  <th>Expires</th>
                  <th className="right">Staff</th>
                  <th className="right">Action</th>
                </tr>
              </thead>
              <tbody>
                {pgVendors.pageItems.map((v) => (
                  <tr key={v.id}>
                    <td>
                      <span className="cell-title">{v.company}</span>
                      <span className="sub">
                        {v.ownerName || '—'} · {v.city}
                      </span>
                    </td>
                    <td>
                      <StatusBadge status={v.status} />
                    </td>
                    <td>{v.plan || <span className="muted">—</span>}</td>
                    <td>
                      {v.subscriptionLive ? (
                        <Badge tone="green" dot>
                          Active
                        </Badge>
                      ) : (
                        <Badge tone="amber" dot>
                          Locked
                        </Badge>
                      )}
                    </td>
                    <td>{v.subscriptionExpiresAt ? fmtDateTime(v.subscriptionExpiresAt) : <span className="muted">—</span>}</td>
                    <td className="right">{v.staffCount ?? 0}</td>
                    <td className="right">
                      <div className="table-actions">
                        <button type="button" className="btn btn-sm btn-outline" onClick={() => grantMonth(v, 1)} disabled={busyId === v.id}>
                          {busyId === v.id ? <span className="spinner sm" /> : <CalendarPlus size={13} />} Grant 1 month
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
          page={pgVendors.page}
          pageCount={pgVendors.pageCount}
          total={pgVendors.total}
          start={pgVendors.start}
          end={pgVendors.end}
          pageSize={pgVendors.pageSize}
          pageSizeOptions={[6, 12, 25, 50]}
          onPageChange={pgVendors.setPage}
          onPageSizeChange={pgVendors.setPageSize}
          label="vendors"
        />
      </div>

      <div className="card">
        <div className="card-head">
          <div className="grow">
            <div className="card-title">Subscription payments</div>
            <div className="card-sub">Plan purchases paid by vendors from the partner app. Record a payment to activate or extend a vendor subscription.</div>
          </div>
          <button type="button" className="btn btn-sm btn-primary" onClick={openAddPayment}>
            <Plus size={15} /> Record payment
          </button>
        </div>
        <div className="card-body" style={{ paddingBottom: 8 }}>
          <div className="toolbar">
            <SearchInput value={paymentSearch} onChange={setPaymentSearch} placeholder="Search vendor, plan, reference…" />
            <select className="select" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} aria-label="Filter by payment method">
              <option value="">All methods</option>
              {paymentMethods.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <span className="spacer" />
            <span className="muted small">
              Showing {filteredPayments.length} of {payments.length}
            </span>
          </div>
        </div>
        {filteredPayments.length === 0 ? (
          <EmptyState
            icon={<IndianRupee size={22} />}
            title={payments.length === 0 ? 'No subscription payments yet' : 'No payments match these filters'}
            text={payments.length === 0 ? 'Record a vendor plan payment to see it listed here.' : 'Try clearing the search or choosing a different payment method.'}
            action={
              payments.length === 0 ? (
                <button type="button" className="btn btn-sm btn-primary" onClick={openAddPayment}>
                  <Plus size={14} /> Record payment
                </button>
              ) : (
                <button type="button" className="btn btn-sm btn-outline" onClick={() => { setPaymentSearch(''); setPaymentMethod(''); }}>
                  Clear filters
                </button>
              )
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="data" style={{ minWidth: 980 }}>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Vendor</th>
                  <th>Plan</th>
                  <th>Method</th>
                  <th>Reference</th>
                  <th>Status</th>
                  <th className="right">Amount</th>
                  <th className="right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pgPayments.pageItems.map((p) => (
                  <tr key={p.id}>
                    <td className="nowrap">{fmtDateTime(p.createdAt)}</td>
                    <td>{p.vendorCompany || <span className="muted">—</span>}</td>
                    <td>{p.planName || '—'}</td>
                    <td>{p.method}</td>
                    <td>
                      <span className="mono">{p.reference || '—'}</span>
                    </td>
                    <td>
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="right strong">{inr(p.amount)}</td>
                    <td className="right">
                      <div className="table-actions">
                        <button type="button" className="icon-btn sm" onClick={() => openEditPayment(p)} title="Edit payment" aria-label={`Edit payment ${p.reference || p.id}`}>
                          <Pencil size={14} />
                        </button>
                        <button type="button" className="icon-btn sm danger" onClick={() => setDeleting(p)} title="Delete payment" aria-label={`Delete payment ${p.reference || p.id}`}>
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
          page={pgPayments.page}
          pageCount={pgPayments.pageCount}
          total={pgPayments.total}
          start={pgPayments.start}
          end={pgPayments.end}
          pageSize={pgPayments.pageSize}
          pageSizeOptions={[8, 15, 25, 50]}
          onPageChange={pgPayments.setPage}
          onPageSizeChange={pgPayments.setPageSize}
          label="payments"
        />
      </div>

      <Modal
        open={formOpen}
        onClose={saving ? undefined : () => setFormOpen(false)}
        title={editTarget ? 'Edit subscription payment' : 'Record subscription payment'}
        subtitle={editTarget ? `Recorded ${fmtDateTime(editTarget.createdAt)}` : 'Log a vendor plan payment and optionally activate their subscription.'}
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setFormOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={savePayment} disabled={saving}>
              {saving && <span className="spinner sm" />} {editTarget ? 'Save changes' : 'Record payment'}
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
                <label htmlFor="pay-vendor">Vendor</label>
                <select id="pay-vendor" className="select" value={form.vendorId} onChange={(e) => setForm((f) => ({ ...f, vendorId: e.target.value }))}>
                  <option value="">Choose vendor…</option>
                  {vendorsAll.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.company} · {v.plan || 'No plan'} {v.subscriptionLive ? '(active)' : '(locked)'}
                    </option>
                  ))}
                </select>
              </div>

              {editTarget ? (
                <div className="field">
                  <label htmlFor="pay-plan-name">Plan name</label>
                  <input id="pay-plan-name" className="input" value={form.planName} onChange={(e) => setForm((f) => ({ ...f, planName: e.target.value }))} placeholder="e.g. Monthly" maxLength={40} />
                </div>
              ) : (
                <div className="field">
                  <label htmlFor="pay-plan">Plan</label>
                  <select id="pay-plan" className="select" value={form.planId} onChange={(e) => onPlanChange(e.target.value)}>
                    <option value="">Choose plan…</option>
                    {plansAll.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · {inr(p.price)} / {p.period}
                      </option>
                    ))}
                  </select>
                  {selectedPlan && (
                    <span className="hint">
                      {selectedPlan.months === 12 ? '365 days' : `${selectedPlan.months * 30} days`} added
                      {form.activate ? ' from the current expiry (or today if locked).' : '.'}
                    </span>
                  )}
                </div>
              )}

              <div className="field">
                <label htmlFor="pay-method">Payment method</label>
                <select id="pay-method" className="select" value={form.method} onChange={(e) => setForm((f) => ({ ...f, method: e.target.value }))}>
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="pay-amount">Amount (₹)</label>
                <input id="pay-amount" type="number" min="0" step="1" className="input" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} placeholder="e.g. 499" />
              </div>

              <div className="field">
                <label htmlFor="pay-status">Payment status</label>
                <select id="pay-status" className="select" value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}>
                  {PAYMENT_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="pay-ref">Reference (optional)</label>
                <input id="pay-ref" className="input" value={form.reference} onChange={(e) => setForm((f) => ({ ...f, reference: e.target.value }))} placeholder={form.status === 'paid' ? 'Auto-generated (PAY-…) if left blank' : 'e.g. PAY-573310'} maxLength={40} />
              </div>

              {!editTarget && (
                <div className="field span-2">
                  <label className="checkbox-row" htmlFor="pay-activate">
                    <input id="pay-activate" type="checkbox" checked={form.activate} onChange={(e) => setForm((f) => ({ ...f, activate: e.target.checked }))} />
                    Activate / extend this vendor's subscription using the selected plan
                  </label>
                  <span className="hint">Requires status “paid” and a selected plan. Extends from the current expiry if the subscription is still live, otherwise from today.</span>
                </div>
              )}
            </div>
          </>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => (deleteBusy ? null : setDeleting(null))}
        onConfirm={confirmDeletePayment}
        busy={deleteBusy}
        title="Delete this subscription payment?"
        message={
          deleting
            ? `${deleting.vendorCompany || 'Vendor'} · ${deleting.planName || 'Plan'} · ${inr(deleting.amount)} (${deleting.reference || 'no reference'}). The payment record will be removed from reports; an already-activated subscription is not changed.`
            : ''
        }
        confirmLabel="Delete payment"
      />
    </div>
  );
}
