import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  CalendarCheck,
  Clock3,
  FileHeart,
  IndianRupee,
  RefreshCw,
  Store,
  TrendingUp,
  UserRound,
  UsersRound,
} from 'lucide-react';
import { api } from '../api.js';
import { EmptyState, ErrorBox, Loading, StatusBadge } from '../components/ui.jsx';
import { compactInr, fmtDateTime, fmtDay, inr } from '../lib/format.js';

const STATUS_COLORS = {
  Booked: '#3b82f6',
  'Staff Assigned': '#8b5cf6',
  'On the Way': '#f59e0b',
  'In Service': '#14b8a6',
  Completed: '#16a34a',
  Cancelled: '#ef4444',
};

function StatCard({ icon, tone = '', value, label, hint }) {
  return (
    <div className="stat-card">
      <div className={`stat-icon ${tone}`}>{icon}</div>
      <div className="grow">
        <div className="stat-value">{value}</div>
        <div className="stat-label">{label}</div>
        {hint && <div className="stat-hint">{hint}</div>}
      </div>
    </div>
  );
}

function BreakdownRow({ label, value }) {
  return (
    <div className="row between" style={{ padding: '8px 0', borderBottom: '1px solid var(--border)', fontSize: 13 }}>
      <span className="muted">{label}</span>
      <b>{value}</b>
    </div>
  );
}

export default function Overview() {
  const [stats, setStats] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [statsData, bookingData] = await Promise.all([api('/admin/stats'), api('/admin/bookings')]);
      setStats(statsData);
      setBookings(bookingData);
    } catch (err) {
      setError(err.message || 'Unable to load overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !stats) return <Loading label="Loading overview…" />;
  if (error && !stats) return <ErrorBox message={error} onRetry={load} />;
  if (!stats) return null;

  const { totals, revenueTrend = [], categoryBreakdown = [], statusBreakdown = [] } = stats;
  const maxRevenue = Math.max(1, ...revenueTrend.map((m) => m.revenue));
  const maxCat = Math.max(1, ...categoryBreakdown.map((c) => c.revenue));
  const totalStatus = Math.max(1, statusBreakdown.reduce((sum, s) => sum + s.count, 0));
  const recent = bookings.slice(0, 6);
  const activeSubs = revenueTrend.reduce((sum, m) => sum + m.revenue, 0);

  return (
    <div className="page-stack">
      {error && <ErrorBox message={error} onRetry={load} />}

      <div className="stats-grid">
        <StatCard icon={<CalendarCheck size={20} />} value={totals.bookings} label="Total bookings" hint="All time, every category" />
        <StatCard icon={<IndianRupee size={20} />} tone="teal" value={inr(totals.bookingValue)} label="Booking value" hint="Excludes cancelled bookings" />
        <StatCard icon={<Store size={20} />} tone="blue" value={`${totals.activeVendors} / ${totals.vendors}`} label="Active vendor subscriptions" hint={`${totals.pendingVendors} awaiting approval`} />
        <StatCard icon={<UsersRound size={20} />} tone="violet" value={totals.staff} label="Field staff" hint="Across all vendors + pool" />
        <StatCard icon={<UserRound size={20} />} value={totals.customers} label="Customers" hint="Registered app users" />
        <StatCard icon={<FileHeart size={20} />} tone="amber" value={totals.patientReports} label="Patient reports" hint="Submitted after visits" />
        <StatCard icon={<Clock3 size={20} />} tone={totals.pendingExtraRequests ? 'red' : ''} value={totals.pendingExtraRequests} label="Extra-hour requests pending" hint="Need vendor or admin approval" />
        <StatCard icon={<Store size={20} />} tone={totals.pendingVendors ? 'amber' : ''} value={totals.pendingVendors} label="Vendor approvals pending" hint="New partner applications" />
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-head">
            <div className="grow">
              <div className="card-title">Vendor partner details</div>
              <div className="card-sub">All vendor accounts and subscription status</div>
            </div>
            <Link to="/vendors" className="btn btn-sm btn-outline">View vendors <ArrowRight size={14} /></Link>
          </div>
          <div className="card-body">
            <BreakdownRow label="Total vendors" value={totals.vendors} />
            <BreakdownRow label="Approved" value={totals.approvedVendors} />
            <BreakdownRow label="Awaiting approval" value={totals.pendingVendors} />
            <BreakdownRow label="Blocked" value={totals.blockedVendors} />
            <BreakdownRow label="Active subscriptions" value={totals.activeVendors} />
            <BreakdownRow label="Inactive or expired subscriptions" value={Math.max(0, totals.vendors - totals.activeVendors)} />
          </div>
        </div>

        <div className="card">
          <div className="card-head">
            <div className="grow">
              <div className="card-title">Staff partner details</div>
              <div className="card-sub">Availability and vendor or pool assignment</div>
            </div>
            <Link to="/staff" className="btn btn-sm btn-outline">View staff <ArrowRight size={14} /></Link>
          </div>
          <div className="card-body">
            <BreakdownRow label="Total field staff" value={totals.staff} />
            <BreakdownRow label="Available" value={totals.availableStaff} />
            <BreakdownRow label="On duty" value={totals.onDutyStaff} />
            <BreakdownRow label="Inactive" value={totals.inactiveStaff} />
            <BreakdownRow label="Assigned to vendors" value={totals.vendorStaff} />
            <BreakdownRow label="In shared staff pool" value={totals.poolStaff} />
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-head">
            <div className="grow">
              <div className="card-title">Revenue trend</div>
              <div className="card-sub">Booking value over the last 6 months · {compactInr(activeSubs)} total</div>
            </div>
            <span className="badge green">
              <TrendingUp size={12} /> Live from bookings
            </span>
          </div>
          <div className="card-body">
            {revenueTrend.length === 0 ? (
              <EmptyState icon={<BarChart3 size={22} />} title="No revenue data yet" text="Completed and active bookings will appear here." />
            ) : (
              <div className="chart-bars">
                {revenueTrend.map((m) => (
                  <div className="bar-col" key={m.month} title={`${m.label} ${m.month}: ${inr(m.revenue)} from ${m.bookings} bookings`}>
                    <span className="bar-val">{compactInr(m.revenue)}</span>
                    <div className="bar-track">
                      <div className="bar-fill" style={{ height: `${Math.max(4, Math.round((m.revenue / maxRevenue) * 100))}%` }} />
                    </div>
                    <span className="bar-label">{m.label}</span>
                    <span className="bar-count">{m.bookings} bookings</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-head">
            <div className="grow">
              <div className="card-title">Category mix</div>
              <div className="card-sub">Revenue share by service category</div>
            </div>
          </div>
          <div className="card-body">
            {categoryBreakdown.map((c) => (
              <div className="progress-row" key={c.name}>
                <div className="progress-top">
                  <span className="name">
                    <span className="cat-swatch" style={{ background: c.color, display: 'inline-block', marginRight: 7 }} />
                    {c.label}
                  </span>
                  <span className="muted">
                    <b style={{ color: 'var(--text)' }}>{inr(c.revenue)}</b> · {c.bookings} bookings
                  </span>
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${Math.max(3, Math.round((c.revenue / maxCat) * 100))}%`, background: c.color }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-head">
            <div className="grow">
              <div className="card-title">Recent bookings</div>
              <div className="card-sub">Latest requests across all customers</div>
            </div>
            <Link to="/bookings" className="btn btn-sm btn-outline">
              All bookings <ArrowRight size={14} />
            </Link>
          </div>
          {recent.length === 0 ? (
            <EmptyState icon={<CalendarCheck size={22} />} title="No bookings yet" text="New bookings from the mobile app show up here." />
          ) : (
            <div className="table-wrap">
              <table className="data" style={{ minWidth: 560 }}>
                <thead>
                  <tr>
                    <th>Booking</th>
                    <th>Service</th>
                    <th>Schedule</th>
                    <th>Status</th>
                    <th className="right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((b) => (
                    <tr key={b.id}>
                      <td>
                        <span className="mono strong">{b.code}</span>
                        <span className="sub">{b.customerName}</span>
                      </td>
                      <td>
                        {b.serviceName}
                        <span className="sub">
                          {b.categoryLabel} · {b.vendorName}
                        </span>
                      </td>
                      <td>
                        {fmtDay(b.date)}
                        <span className="sub">{b.time}</span>
                      </td>
                      <td>
                        <StatusBadge status={b.status} />
                      </td>
                      <td className="right strong">{inr(b.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-head">
            <div className="grow">
              <div className="card-title">Booking status</div>
              <div className="card-sub">Where every booking stands right now</div>
            </div>
          </div>
          <div className="card-body">
            {statusBreakdown.length === 0 ? (
              <EmptyState title="No status data" />
            ) : (
              <div className="donut-legend">
                {statusBreakdown.map((s) => (
                  <div className="legend-row" key={s.status}>
                    <span className="legend-dot" style={{ background: STATUS_COLORS[s.status] || '#94a3b8' }} />
                    <span>{s.status}</span>
                    <span className="count">
                      {s.count} <span className="muted small">({Math.round((s.count / totalStatus) * 100)}%)</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
            <div className="quick-list mt-16">
              {totals.pendingExtraRequests > 0 && (
                <Link to="/extra-hours" className="quick-item">
                  <span className="qi-icon">
                    <Clock3 size={16} />
                  </span>
                  <span className="grow">
                    <span className="qi-title">{totals.pendingExtraRequests} extra-hour request(s) waiting</span>
                    <span className="qi-sub">Review and approve to update booking totals</span>
                  </span>
                  <ArrowRight size={16} className="muted" />
                </Link>
              )}
              {totals.pendingVendors > 0 && (
                <Link to="/vendors" className="quick-item">
                  <span className="qi-icon">
                    <Store size={16} />
                  </span>
                  <span className="grow">
                    <span className="qi-title">{totals.pendingVendors} vendor(s) awaiting approval</span>
                    <span className="qi-sub">Approve partners before they subscribe and take bookings</span>
                  </span>
                  <ArrowRight size={16} className="muted" />
                </Link>
              )}
              <Link to="/bookings" className="quick-item">
                <span className="qi-icon">
                  <CalendarCheck size={16} />
                </span>
                <span className="grow">
                  <span className="qi-title">Allocate unassigned bookings</span>
                  <span className="qi-sub">{bookings.filter((b) => !b.vendorId && !['Completed', 'Cancelled'].includes(b.status)).length} booking(s) without a vendor</span>
                </span>
                <ArrowRight size={16} className="muted" />
              </Link>
            </div>
          </div>
        </div>
      </div>

      <div className="row between wrap">
        <span className="muted small">
          Snapshot generated at {fmtDateTime(new Date().toISOString())} · <RefreshCw size={12} style={{ verticalAlign: -2 }} /> refreshes whenever you change pages
        </span>
        <button type="button" className="btn btn-sm btn-outline" onClick={load} disabled={loading}>
          {loading ? <span className="spinner sm" /> : <RefreshCw size={14} />} Refresh
        </button>
      </div>
    </div>
  );
}
