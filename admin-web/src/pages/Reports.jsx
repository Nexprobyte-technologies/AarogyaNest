import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarCheck,
  CreditCard,
  IndianRupee,
  Layers,
  RefreshCw,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import { api } from '../api.js';
import { EmptyState, ErrorBox, Loading, Pagination } from '../components/ui.jsx';
import { compactInr, inr } from '../lib/format.js';
import { usePagination } from '../lib/usePagination.js';

const STATUS_COLORS = {
  Booked: '#3b82f6',
  'Staff Assigned': '#8b5cf6',
  'On the Way': '#f59e0b',
  'In Service': '#14b8a6',
  Completed: '#16a34a',
  Cancelled: '#ef4444',
};

const PAYMENT_COLORS = {
  UPI: '#16a34a',
  Card: '#3b82f6',
  Cash: '#f59e0b',
  'Cash After Service': '#f59e0b',
  Wallet: '#8b5cf6',
};

const METHOD_LABELS = {
  'Cash After Service': 'Cash After Service',
  Cash: 'Cash After Service',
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

export default function Reports() {
  const [reports, setReports] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [reportData, bookingData] = await Promise.all([api('/admin/reports'), api('/admin/bookings')]);
      setReports(reportData);
      setBookings(Array.isArray(bookingData) ? bookingData : []);
    } catch (err) {
      setError(err.message || 'Unable to load analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const derived = useMemo(() => {
    const trend = reports?.revenueTrend || [];
    const categories = reports?.categoryBreakdown || [];
    const statuses = reports?.statusBreakdown || [];

    const windowRevenue = trend.reduce((sum, m) => sum + Number(m.revenue || 0), 0);
    const windowBookings = trend.reduce((sum, m) => sum + Number(m.bookings || 0), 0);
    const categoryRevenue = categories.reduce((sum, c) => sum + Number(c.revenue || 0), 0);
    const categoryBookings = categories.reduce((sum, c) => sum + Number(c.bookings || 0), 0);
    const topCategory = [...categories].sort((a, b) => b.revenue - a.revenue)[0] || null;

    const activeBookings = bookings.filter((b) => b.status !== 'Cancelled');
    const allTimeRevenue = activeBookings.reduce((sum, b) => sum + Number(b.total || 0), 0);
    const allTimeAvg = activeBookings.length ? Math.round(allTimeRevenue / activeBookings.length) : 0;

    const serviceMap = new Map();
    for (const b of activeBookings) {
      const key = b.serviceId || b.serviceName;
      const prev = serviceMap.get(key) || {
        name: b.serviceName,
        category: b.categoryLabel || '',
        bookings: 0,
        revenue: 0,
      };
      prev.bookings += 1;
      prev.revenue += Number(b.total || 0);
      serviceMap.set(key, prev);
    }
    const topServices = [...serviceMap.values()].sort((a, b) => b.revenue - a.revenue);

    const methodMap = new Map();
    for (const b of activeBookings) {
      const raw = b.paymentMethod || 'Unknown';
      const key = METHOD_LABELS[raw] || raw;
      const prev = methodMap.get(key) || { method: key, count: 0, revenue: 0 };
      prev.count += 1;
      prev.revenue += Number(b.total || 0);
      methodMap.set(key, prev);
    }
    const paymentMix = [...methodMap.values()].sort((a, b) => b.revenue - a.revenue);

    return {
      trend,
      categories,
      statuses,
      windowRevenue,
      windowBookings,
      windowAvg: windowBookings ? Math.round(windowRevenue / windowBookings) : 0,
      categoryRevenue,
      categoryBookings,
      topCategory,
      allTimeRevenue,
      allTimeAvg,
      topServices,
      paymentMix,
      maxServiceRevenue: Math.max(1, ...topServices.map((s) => s.revenue)),
    };
  }, [reports, bookings]);

  const topPg = usePagination(derived.topServices, { pageSize: 5 });

  if (loading && !reports) return <Loading label="Loading analytics…" />;
  if (error && !reports) return <ErrorBox message={error} onRetry={load} />;
  if (!reports) return null;

  const {
    trend,
    categories,
    statuses,
    windowRevenue,
    windowBookings,
    windowAvg,
    categoryRevenue,
    categoryBookings,
    topCategory,
    allTimeRevenue,
    allTimeAvg,
    topServices,
    paymentMix,
    maxServiceRevenue,
  } = derived;

  const maxRevenue = Math.max(1, ...trend.map((m) => m.revenue));
  const maxCat = Math.max(1, ...categories.map((c) => c.revenue));
  const totalStatus = Math.max(1, statuses.reduce((sum, s) => sum + s.count, 0));
  const paymentTotal = Math.max(1, paymentMix.reduce((sum, p) => sum + p.revenue, 0));

  return (
    <div className="page-stack">
      {error && <ErrorBox message={error} onRetry={load} />}

      <div className="stats-grid">
        <StatCard
          icon={<IndianRupee size={20} />}
          tone="teal"
          value={inr(windowRevenue)}
          label="Revenue · last 6 months"
          hint={`${windowBookings} non-cancelled bookings`}
        />
        <StatCard
          icon={<TrendingUp size={20} />}
          value={inr(windowAvg)}
          label="Avg booking value · 6 months"
          hint="Including platform fee + extras"
        />
        <StatCard
          icon={<CalendarCheck size={20} />}
          tone="blue"
          value={inr(allTimeRevenue)}
          label="All-time booking value"
          hint={`${allTimeAvg ? `${inr(allTimeAvg)} average` : 'No bookings yet'} · excludes cancelled`}
        />
        <StatCard
          icon={<Trophy size={20} />}
          tone="amber"
          value={topCategory ? topCategory.label.split(' ')[0] : '—'}
          label="Top category by revenue"
          hint={topCategory ? `${inr(topCategory.revenue)} · ${topCategory.bookings} bookings` : 'No category data'}
        />
      </div>

      <div className="card">
        <div className="card-head">
          <div className="grow">
            <div className="card-title">Revenue trend</div>
            <div className="card-sub">Booking value per month over the last 6 months · {compactInr(windowRevenue)} total</div>
          </div>
          <button type="button" className="btn btn-sm btn-outline" onClick={load} disabled={loading}>
            {loading ? <span className="spinner sm" /> : <RefreshCw size={14} />} Refresh
          </button>
        </div>
        <div className="card-body">
          {trend.length === 0 ? (
            <EmptyState icon={<BarChart3 size={22} />} title="No revenue data yet" text="Bookings will start showing up here as customers order." />
          ) : (
            <>
              <div className="chart-bars">
                {trend.map((m) => (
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
              <div className="table-wrap" style={{ marginTop: 18, borderTop: '1px solid var(--border)' }}>
                <table className="data" style={{ minWidth: 420 }}>
                  <thead>
                    <tr>
                      <th>Month</th>
                      <th className="right">Bookings</th>
                      <th className="right">Revenue</th>
                      <th className="right">Avg value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {trend.map((m) => (
                      <tr key={m.month}>
                        <td className="strong">
                          {m.label} <span className="muted small">({m.month})</span>
                        </td>
                        <td className="right">{m.bookings}</td>
                        <td className="right strong">{inr(m.revenue)}</td>
                        <td className="right">{m.bookings ? inr(Math.round(m.revenue / m.bookings)) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="grid-2 even">
        <div className="card">
          <div className="card-head">
            <div className="grow">
              <div className="card-title">Category performance</div>
              <div className="card-sub">Bookings and revenue share across the three service lines</div>
            </div>
            <span className="badge blue">
              <Layers size={12} /> {categories.length} categories
            </span>
          </div>
          {categories.length === 0 ? (
            <EmptyState icon={<Layers size={22} />} title="No categories" text="Add service categories to see performance here." />
          ) : (
            <div className="table-wrap">
              <table className="data" style={{ minWidth: 520 }}>
                <thead>
                  <tr>
                    <th>Category</th>
                    <th className="right">Bookings</th>
                    <th className="right">Revenue</th>
                    <th className="right">Share</th>
                  </tr>
                </thead>
                <tbody>
                  {categories.map((c) => {
                    const share = categoryRevenue ? (c.revenue / categoryRevenue) * 100 : 0;
                    return (
                      <tr key={c.name}>
                        <td>
                          <span className="row" style={{ gap: 8 }}>
                            <span className="cat-swatch" style={{ background: c.color }} />
                            <span>
                              <span className="strong">{c.label}</span>
                              <span className="sub">
                                {inr(c.bookings ? Math.round(c.revenue / c.bookings) : 0)} avg per booking
                              </span>
                            </span>
                          </span>
                        </td>
                        <td className="right">{c.bookings}</td>
                        <td className="right strong">{inr(c.revenue)}</td>
                        <td className="right">{share.toFixed(1)}%</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <td className="strong">Total</td>
                    <td className="right strong">{categoryBookings}</td>
                    <td className="right strong">{inr(categoryRevenue)}</td>
                    <td className="right strong">100%</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          <div className="card-body" style={{ paddingTop: 14 }}>
            {categories.map((c) => (
              <div className="progress-row" key={c.name}>
                <div className="progress-top">
                  <span className="name">{c.label}</span>
                  <span className="muted">
                    <b style={{ color: 'var(--text)' }}>{inr(c.revenue)}</b> · {c.bookings} bookings
                  </span>
                </div>
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{ width: `${Math.max(3, Math.round((c.revenue / maxCat) * 100))}%`, background: c.color }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="card-head">
            <div className="grow">
              <div className="card-title">Booking status split</div>
              <div className="card-sub">Every booking in the system by its current status</div>
            </div>
          </div>
          <div className="card-body">
            {statuses.length === 0 ? (
              <EmptyState title="No status data" />
            ) : (
              <div className="progress-row" style={{ marginBottom: 0 }}>
                <div style={{ display: 'flex', height: 12, borderRadius: 99, overflow: 'hidden', background: 'var(--surface-3)', marginBottom: 16 }}>
                  {statuses.map((s) => (
                    <div
                      key={s.status}
                      title={`${s.status}: ${s.count} (${Math.round((s.count / totalStatus) * 100)}%)`}
                      style={{
                        width: `${(s.count / totalStatus) * 100}%`,
                        background: STATUS_COLORS[s.status] || '#94a3b8',
                      }}
                    />
                  ))}
                </div>
                {statuses.map((s) => (
                  <div className="progress-row" key={s.status}>
                    <div className="progress-top">
                      <span className="name">
                        <span
                          className="legend-dot"
                          style={{ background: STATUS_COLORS[s.status] || '#94a3b8', display: 'inline-block', marginRight: 8 }}
                        />
                        {s.status}
                      </span>
                      <span className="muted">
                        <b style={{ color: 'var(--text)' }}>{s.count}</b> · {Math.round((s.count / totalStatus) * 100)}%
                      </span>
                    </div>
                    <div className="progress-track">
                      <div
                        className="progress-fill"
                        style={{
                          width: `${Math.max(3, Math.round((s.count / totalStatus) * 100))}%`,
                          background: STATUS_COLORS[s.status] || '#94a3b8',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="grid-2 even">
        <div className="card">
          <div className="card-head">
            <div className="grow">
              <div className="card-title">Top services by revenue</div>
              <div className="card-sub">Highest earning services across non-cancelled bookings</div>
            </div>
            <span className="badge green">
              <TrendingUp size={12} /> Live
            </span>
          </div>
          {topServices.length === 0 ? (
            <EmptyState icon={<BarChart3 size={22} />} title="No service revenue yet" text="Confirmed bookings will rank services here." />
          ) : (
            <div className="table-wrap">
              <table className="data" style={{ minWidth: 480 }}>
                <thead>
                  <tr>
                    <th>Service</th>
                    <th className="right">Bookings</th>
                    <th className="right">Revenue</th>
                    <th style={{ width: 120 }}>Relative</th>
                  </tr>
                </thead>
                <tbody>
                  {topPg.pageItems.map((s, index) => (
                    <tr key={s.name}>
                      <td>
                        <span className="strong">
                          <span className="muted" style={{ marginRight: 6 }}>
                            {topPg.startIndex + index + 1}.
                          </span>
                          {s.name}
                        </span>
                        <span className="sub">{s.category}</span>
                      </td>
                      <td className="right">{s.bookings}</td>
                      <td className="right strong">{inr(s.revenue)}</td>
                      <td>
                        <div className="progress-track">
                          <div
                            className="progress-fill"
                            style={{ width: `${Math.max(6, Math.round((s.revenue / maxServiceRevenue) * 100))}%` }}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pagination
            page={topPg.page}
            pageCount={topPg.pageCount}
            total={topPg.total}
            start={topPg.start}
            end={topPg.end}
            pageSize={topPg.pageSize}
            onPageChange={topPg.setPage}
            label="services"
          />
        </div>

        <div className="card">
          <div className="card-head">
            <div className="grow">
              <div className="card-title">Payment methods</div>
              <div className="card-sub">How customers pay across confirmed and completed bookings</div>
            </div>
            <span className="badge violet">
              <CreditCard size={12} /> {paymentMix.reduce((sum, p) => sum + p.count, 0)} payments
            </span>
          </div>
          <div className="card-body">
            {paymentMix.length === 0 ? (
              <EmptyState icon={<CreditCard size={22} />} title="No payments yet" text="Payment method distribution will appear here." />
            ) : (
              <>
                <div style={{ display: 'flex', height: 12, borderRadius: 99, overflow: 'hidden', background: 'var(--surface-3)', marginBottom: 18 }}>
                  {paymentMix.map((p) => (
                    <div
                      key={p.method}
                      title={`${p.method}: ${inr(p.revenue)} (${p.count})`}
                      style={{
                        width: `${(p.revenue / paymentTotal) * 100}%`,
                        background: PAYMENT_COLORS[p.method] || '#64748b',
                      }}
                    />
                  ))}
                </div>
                {paymentMix.map((p) => (
                  <div className="progress-row" key={p.method}>
                    <div className="progress-top">
                      <span className="name">
                        <span
                          className="legend-dot"
                          style={{ background: PAYMENT_COLORS[p.method] || '#64748b', display: 'inline-block', marginRight: 8 }}
                        />
                        {p.method}
                      </span>
                      <span className="muted">
                        <b style={{ color: 'var(--text)' }}>{inr(p.revenue)}</b> · {p.count} booking{p.count === 1 ? '' : 's'} ·{' '}
                        {Math.round((p.revenue / paymentTotal) * 100)}%
                      </span>
                    </div>
                    <div className="progress-track">
                      <div
                        className="progress-fill"
                        style={{
                          width: `${Math.max(3, Math.round((p.revenue / paymentTotal) * 100))}%`,
                          background: PAYMENT_COLORS[p.method] || '#64748b',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
