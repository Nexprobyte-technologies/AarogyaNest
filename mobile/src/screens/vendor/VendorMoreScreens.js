import React, { useMemo, useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { Text } from '../../components/LocalizedText.jsx';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../api/client.js';
import { useNav } from '../../navigation/NavContext.js';
import { useTheme } from '../../theme/ThemeContext.js';
import { fmtDateTime, fmtDay, inr, toneColors } from '../../lib/format.js';
import { useLoad } from '../../lib/useLoad.js';
import {
  Badge,
  Button,
  Card,
  Chips,
  EmptyState,
  ErrorBox,
  Header,
  Input,
  KV,
  Loader,
  Notice,
  Screen,
  SectionLabel,
  StatusPill,
  ThemeButton,
  useToast,
} from '../../components/UI.jsx';
import { ReportCard } from '../../components/BookingBits.jsx';

/* ------------------------------------------------------------------ earnings */

function StatTile({ icon, tone, value, label, c }) {
  const t = toneColors(c, tone);
  return (
    <View
      style={{
        flexBasis: '47%',
        flexGrow: 1,
        backgroundColor: c.surface,
        borderWidth: 1,
        borderColor: c.border,
        borderRadius: 16,
        padding: 13,
        gap: 8,
      }}
    >
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 12,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: t.bg,
        }}
      >
        <Ionicons name={icon} size={18} color={t.fg} />
      </View>
      <View>
        <Text style={{ fontSize: 19, fontWeight: '800', color: c.text, letterSpacing: -0.3 }}>{value}</Text>
        <Text style={{ fontSize: 12, color: c.muted, marginTop: 1 }}>{label}</Text>
      </View>
    </View>
  );
}

function PaymentRow({ payment, c }) {
  const isSubscription = payment.kind === 'subscription';
  const tone = isSubscription ? 'violet' : 'green';
  const t = toneColors(c, tone);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View
        style={{
          width: 38,
          height: 38,
          borderRadius: 12,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: t.bg,
        }}
      >
        <Ionicons name={isSubscription ? 'card-outline' : 'receipt-outline'} size={18} color={t.fg} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontSize: 13.5, fontWeight: '700', color: c.text }}>
          {isSubscription ? `${payment.planName || 'Subscription'} plan` : `Booking ${payment.bookingCode || ''}`.trim()}
        </Text>
        <Text numberOfLines={1} style={{ fontSize: 11.8, color: c.muted, marginTop: 1 }}>
          {[payment.method, payment.reference, fmtDateTime(payment.createdAt)].filter(Boolean).join(' · ')}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 3 }}>
        <Text style={{ fontSize: 14, fontWeight: '800', color: c.text }}>{inr(payment.amount)}</Text>
        <StatusPill status={payment.status === 'paid' ? 'Paid' : payment.status} />
      </View>
    </View>
  );
}

export function VendorEarningsScreen() {
  const { c } = useTheme();
  const nav = useNav();
  const { data, loading, refreshing, error, reload, refresh } = useLoad(() => api('/vendor/earnings'));

  if (loading && !data) {
    return (
      <Screen>
        <Header title="Earnings" subtitle="Booking revenue & payments" right={<ThemeButton />} />
        <Loader label="Loading earnings…" />
      </Screen>
    );
  }

  if (!data) {
    return (
      <Screen>
        <Header title="Earnings" subtitle="Booking revenue & payments" right={<ThemeButton />} />
        <ErrorBox message={error || 'Unable to load earnings.'} onRetry={reload} />
      </Screen>
    );
  }

  const items = data.items || [];
  const payments = data.payments || [];
  const subscriptionSpend = payments
    .filter((p) => p.kind === 'subscription' && p.status === 'paid')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const paidOnline = payments
    .filter((p) => p.kind === 'booking' && p.status === 'paid')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);

  return (
    <Screen
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.primary} colors={[c.primary]} />}
    >
      <Header title="Earnings" subtitle="Booking revenue & payments" right={<ThemeButton />} />

      {error ? <ErrorBox message={error} onRetry={reload} /> : null}

      <Card
        style={{
          backgroundColor: c.brand,
          borderColor: 'transparent',
          gap: 4,
        }}
      >
        <Text style={{ fontSize: 12, fontWeight: '800', color: '#7EE8C0', letterSpacing: 1 }}>TOTAL BOOKING VALUE</Text>
        <Text style={{ fontSize: 30, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.6 }}>{inr(data.total)}</Text>
        <Text style={{ fontSize: 12.5, color: 'rgba(255,255,255,0.8)', lineHeight: 18 }}>
          Across {data.count} non-cancelled booking{data.count === 1 ? '' : 's'} · {inr(data.completedTotal)} from
          completed visits
        </Text>
      </Card>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <StatTile c={c} icon="checkmark-done-outline" tone="green" value={inr(data.completedTotal)} label="Completed bookings" />
        <StatTile c={c} icon="cash-outline" tone="blue" value={inr(paidOnline)} label="Paid online (bookings)" />
        <StatTile c={c} icon="calendar-outline" tone="violet" value={data.count} label="Booking records" />
        <StatTile c={c} icon="card-outline" tone="amber" value={inr(subscriptionSpend)} label="Subscription spend" />
      </View>

      <Notice
        tone="blue"
        icon="information-circle-outline"
        text="Booking totals include service price, platform fee and approved extra hours. Cash-after-service bookings stay pending until the staff collects the cash."
      />

      <SectionLabel
        right={<Badge tone="gray">{items.length} booking{items.length === 1 ? '' : 's'}</Badge>}
      >
        Booking revenue
      </SectionLabel>
      {items.length === 0 ? (
        <EmptyState
          icon="wallet-outline"
          title="No booking revenue yet"
          text="Once customers book and your staff complete visits, the revenue breakdown will appear here."
        />
      ) : (
        <View style={{ gap: 10 }}>
          {items.map((b) => (
            <Card
              key={b.id}
              onPress={() => nav.push('BookingDetail', { bookingId: b.id, booking: b })}
              style={{ padding: 13, gap: 7 }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <Text style={{ fontSize: 12.8, fontWeight: '800', color: c.muted, letterSpacing: 0.4 }}>{b.code}</Text>
                <StatusPill status={b.status} />
              </View>
              <Text style={{ fontSize: 14.8, fontWeight: '800', color: c.text }}>{b.serviceName}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="calendar-outline" size={13} color={c.muted} />
                <Text numberOfLines={1} style={{ fontSize: 12.3, color: c.muted, flex: 1 }}>
                  {fmtDay(b.date)} · {b.time} · {b.customerName}
                </Text>
              </View>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  borderTopWidth: 1,
                  borderTopColor: c.border,
                  paddingTop: 9,
                }}
              >
                <Text numberOfLines={1} style={{ fontSize: 12, color: c.muted, flex: 1 }}>
                  {b.paymentMethod || '—'}
                  {b.paymentId ? ` · ${b.paymentId}` : ''}
                </Text>
                <Text style={{ fontSize: 16, fontWeight: '800', color: c.text }}>{inr(b.total)}</Text>
              </View>
            </Card>
          ))}
        </View>
      )}

      <SectionLabel
        right={<Badge tone="gray">{payments.length} payment{payments.length === 1 ? '' : 's'}</Badge>}
      >
        Payment ledger
      </SectionLabel>
      {payments.length === 0 ? (
        <Card style={{ padding: 14 }}>
          <Text style={{ fontSize: 13, color: c.muted, lineHeight: 19 }}>
            No payments recorded yet. Booking payments and subscription invoices will be listed here.
          </Text>
        </Card>
      ) : (
        <Card style={{ gap: 12 }}>
          {payments.map((p, index) => (
            <View key={p.id || index}>
              {index > 0 ? <View style={{ height: 1, backgroundColor: c.border, marginBottom: 12 }} /> : null}
              <PaymentRow payment={p} c={c} />
            </View>
          ))}
        </Card>
      )}
    </Screen>
  );
}

/* --------------------------------------------------------------- extra hours */

const EXTRA_FILTERS = ['all', 'Pending', 'Approved', 'Rejected'];

export function VendorExtraHoursScreen() {
  const { c } = useTheme();
  const { show } = useToast();

  const { data, loading, refreshing, error, reload, refresh, setData } = useLoad(async () => {
    const list = await api('/vendor/extra-hours');
    return Array.isArray(list) ? list : [];
  });

  const [filter, setFilter] = useState('all');
  const [busyId, setBusyId] = useState('');

  const requests = Array.isArray(data) ? data : [];

  const counts = useMemo(() => {
    const out = { all: requests.length, Pending: 0, Approved: 0, Rejected: 0 };
    requests.forEach((r) => {
      if (out[r.status] !== undefined) out[r.status] += 1;
    });
    return out;
  }, [requests]);

  const visible = useMemo(
    () => (filter === 'all' ? requests : requests.filter((r) => r.status === filter)),
    [requests, filter],
  );

  const decide = async (req, approve) => {
    if (busyId) return;
    setBusyId(`${req.id}-${approve ? 'approve' : 'reject'}`);
    try {
      const updated = await api(`/vendor/extra-hours/${encodeURIComponent(req.id)}`, {
        method: 'PATCH',
        body: { approve },
      });
      setData((prev) =>
        Array.isArray(prev) ? prev.map((r) => (r.id === req.id ? { ...r, ...updated } : r)) : prev,
      );
      show(
        approve
          ? `Extra hours approved for ${req.bookingCode}. The booking total has been updated.`
          : `Extra hours rejected for ${req.bookingCode}.`,
      );
    } catch (err) {
      show(err?.message || 'Unable to update the extra hours request.', 'error');
    } finally {
      setBusyId('');
    }
  };

  if (loading && !data) {
    return (
      <Screen>
        <Header title="Extra Hours" subtitle="Approve or reject requests" right={<ThemeButton />} />
        <Loader label="Loading extra hours requests…" />
      </Screen>
    );
  }

  if (!data) {
    return (
      <Screen>
        <Header title="Extra Hours" subtitle="Approve or reject requests" right={<ThemeButton />} />
        <ErrorBox message={error || 'Unable to load extra hours requests.'} onRetry={reload} />
      </Screen>
    );
  }

  return (
    <Screen
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.primary} colors={[c.primary]} />}
    >
      <Header title="Extra Hours" subtitle="Approve or reject staff requests" right={<ThemeButton />} />

      {error ? <ErrorBox message={error} onRetry={reload} /> : null}

      <Notice
        tone="amber"
        icon="time-outline"
        title="Extra hours need your approval"
        text="When a staff member works longer than the booked duration, they request extra hours. Approving adds the charge to the customer's booking total and notifies everyone."
      />

      <Chips
        options={EXTRA_FILTERS.map((key) => ({
          value: key,
          label: `${key === 'all' ? 'All' : key} (${counts[key]})`,
        }))}
        value={filter}
        onChange={setFilter}
      />

      {visible.length === 0 ? (
        <EmptyState
          icon="time-outline"
          title={
            requests.length === 0
              ? 'No extra hours requests'
              : `No ${filter === 'all' ? '' : `${filter.toLowerCase()} `}requests`
          }
          text={
            requests.length === 0
              ? 'If your staff work beyond the booked hours, their requests will appear here for approval.'
              : 'Try a different filter to see other requests.'
          }
        />
      ) : (
        <View style={{ gap: 10 }}>
          {visible.map((req) => {
            const approving = busyId === `${req.id}-approve`;
            const rejecting = busyId === `${req.id}-reject`;
            const pending = req.status === 'Pending';
            const statusTone = toneColors(c, req.status === 'Pending' ? 'amber' : req.status === 'Approved' ? 'green' : 'red');
            return (
              <Card key={req.id} style={{ gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <Text style={{ fontSize: 12.8, fontWeight: '800', color: c.muted, letterSpacing: 0.4 }}>
                    {req.bookingCode || 'Booking'}
                  </Text>
                  <StatusPill status={req.status} />
                </View>

                <View>
                  <Text style={{ fontSize: 15.5, fontWeight: '800', color: c.text }}>{req.serviceName}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 }}>
                    <Ionicons name="person-outline" size={13} color={c.muted} />
                    <Text style={{ fontSize: 12.5, color: c.muted }}>{req.staffName || 'Staff'}</Text>
                  </View>
                </View>

                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 10,
                    backgroundColor: statusTone.bg,
                    borderRadius: 12,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 11, fontWeight: '800', color: c.faint, letterSpacing: 0.6 }}>EXTRA HOURS</Text>
                    <Text style={{ fontSize: 16, fontWeight: '800', color: c.text, marginTop: 1 }}>
                      {req.hours} hour{Number(req.hours) === 1 ? '' : 's'}
                    </Text>
                    <Text style={{ fontSize: 11.8, color: c.muted, marginTop: 1 }}>
                      {inr(req.hourlyRate)} per hour
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ fontSize: 11, fontWeight: '800', color: c.faint, letterSpacing: 0.6 }}>EXTRA CHARGE</Text>
                    <Text style={{ fontSize: 19, fontWeight: '800', color: c.text, marginTop: 1 }}>{inr(req.amount)}</Text>
                  </View>
                </View>

                <View style={{ backgroundColor: c.surface2, borderRadius: 12, padding: 11, gap: 3 }}>
                  <Text style={{ fontSize: 10.5, fontWeight: '800', color: c.faint, letterSpacing: 0.6 }}>REASON</Text>
                  <Text style={{ fontSize: 13, color: c.text, lineHeight: 19 }}>{req.reason}</Text>
                </View>

                <Text style={{ fontSize: 11.5, color: c.faint }}>
                  Requested {fmtDateTime(req.createdAt)}
                  {req.decidedAt ? ` · Decided ${fmtDateTime(req.decidedAt)}` : ''}
                </Text>

                {pending ? (
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Button
                      title={rejecting ? 'Rejecting…' : 'Reject'}
                      variant="danger"
                      size="sm"
                      icon="close-circle-outline"
                      onPress={() => decide(req, false)}
                      loading={rejecting}
                      disabled={Boolean(busyId)}
                      style={{ flex: 1 }}
                    />
                    <Button
                      title={approving ? 'Approving…' : 'Approve'}
                      variant="primary"
                      size="sm"
                      icon="checkmark-circle-outline"
                      onPress={() => decide(req, true)}
                      loading={approving}
                      disabled={Boolean(busyId)}
                      style={{ flex: 1 }}
                    />
                  </View>
                ) : null}
              </Card>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

/* ------------------------------------------------------------ patient reports */

export function VendorReportsScreen() {
  const { c } = useTheme();

  const { data, loading, refreshing, error, reload, refresh } = useLoad(async () => {
    const list = await api('/vendor/reports');
    return Array.isArray(list) ? list : [];
  });

  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');

  const reports = Array.isArray(data) ? data : [];

  const counts = useMemo(() => {
    const out = { all: reports.length, Stable: 0, 'Needs Attention': 0, Critical: 0 };
    reports.forEach((r) => {
      const key = r.condition || 'Stable';
      if (out[key] !== undefined) out[key] += 1;
    });
    return out;
  }, [reports]);

  const visible = useMemo(() => {
    let list = reports;
    if (filter !== 'all') list = list.filter((r) => (r.condition || 'Stable') === filter);
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter((r) =>
      [r.bookingCode, r.serviceName, r.staffName, r.notes, r.medicines]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q)),
    );
  }, [reports, filter, query]);

  if (loading && !data) {
    return (
      <Screen>
        <Header title="Patient Reports" subtitle="Reports submitted by your staff" right={<ThemeButton />} />
        <Loader label="Loading patient reports…" />
      </Screen>
    );
  }

  if (!data) {
    return (
      <Screen>
        <Header title="Patient Reports" subtitle="Reports submitted by your staff" right={<ThemeButton />} />
        <ErrorBox message={error || 'Unable to load patient reports.'} onRetry={reload} />
      </Screen>
    );
  }

  return (
    <Screen
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.primary} colors={[c.primary]} />}
    >
      <Header title="Patient Reports" subtitle="Reports submitted by your staff" right={<ThemeButton />} />

      {error ? <ErrorBox message={error} onRetry={reload} /> : null}

      <Notice
        tone="teal"
        icon="document-text-outline"
        title="Reports are shared instantly"
        text="When your staff add vitals, medicines or notes after a visit, the report is visible to the customer and appears here."
      />

      <Input
        value={query}
        onChangeText={setQuery}
        placeholder="Search by booking, staff, notes…"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        style={{ minHeight: 44 }}
      />

      <Chips
        options={[
          { value: 'all', label: `All (${counts.all})` },
          { value: 'Stable', label: `Stable (${counts.Stable})` },
          { value: 'Needs Attention', label: `Needs Attention (${counts['Needs Attention']})` },
          { value: 'Critical', label: `Critical (${counts.Critical})` },
        ]}
        value={filter}
        onChange={setFilter}
      />

      {visible.length === 0 ? (
        <EmptyState
          icon="document-text-outline"
          title={reports.length === 0 ? 'No patient reports yet' : 'No matching reports'}
          text={
            reports.length === 0
              ? 'Reports your staff submit after completing duties will appear here.'
              : 'Try a different filter or search term.'
          }
        />
      ) : (
        <View style={{ gap: 10 }}>
          {visible.map((report) => (
            <ReportCard key={report.id} report={report} />
          ))}
        </View>
      )}

      {reports.length > 0 ? (
        <Card style={{ padding: 12 }}>
          <KV k="Total reports" v={String(reports.length)} strong />
        </Card>
      ) : null}
    </Screen>
  );
}
