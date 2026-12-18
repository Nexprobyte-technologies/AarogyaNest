import React, { useMemo, useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { Text } from '../../components/LocalizedText.jsx';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../api/client.js';
import { useTheme } from '../../theme/ThemeContext.js';
import { fmtDateTime, toneColors } from '../../lib/format.js';
import { useLoad } from '../../lib/useLoad.js';
import {
  Badge,
  Card,
  Chips,
  EmptyState,
  ErrorBox,
  Header,
  Input,
  Loader,
  Notice,
  Screen,
  SectionLabel,
  StatusPill,
  ThemeButton,
} from '../../components/UI.jsx';
import { ReportCard } from '../../components/BookingBits.jsx';

/* --------------------------------------------------------------- extra hours */

const EXTRA_FILTERS = ['all', 'Pending', 'Approved', 'Rejected'];

export function StaffExtraHoursScreen() {
  const { c } = useTheme();
  const [filter, setFilter] = useState('all');

  const { data, loading, refreshing, error, reload, refresh } = useLoad(async () => {
    const list = await api('/staff/extra-hours');
    return Array.isArray(list) ? list : [];
  });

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

  if (loading && !data) {
    return (
      <Screen>
        <Header title="Extra Hours" subtitle="Your requests & their approval status" right={<ThemeButton />} />
        <Loader label="Loading your extra hours requests…" />
      </Screen>
    );
  }

  if (!data) {
    return (
      <Screen>
        <Header title="Extra Hours" subtitle="Your requests & their approval status" right={<ThemeButton />} />
        <ErrorBox message={error || 'Unable to load your extra hours requests.'} onRetry={reload} />
      </Screen>
    );
  }

  return (
    <Screen
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.primary} colors={[c.primary]} />}
    >
      <Header title="Extra Hours" subtitle="Your requests & their approval status" right={<ThemeButton />} />

      {error ? <ErrorBox message={error} onRetry={reload} /> : null}

      <Notice
        tone="amber"
        icon="time-outline"
        title="How extra hours work"
        text="Request extra hours from any active duty in My Duties when a visit needs more time than booked. Your vendor reviews the request and you get a notification once it is approved or rejected."
      />

      {requests.length > 0 ? (
        <Chips
          options={EXTRA_FILTERS.map((key) => ({
            value: key,
            label: `${key === 'all' ? 'All' : key} (${counts[key]})`,
          }))}
          value={filter}
          onChange={setFilter}
        />
      ) : null}

      {visible.length === 0 ? (
        <EmptyState
          icon="time-outline"
          title={
            requests.length === 0
              ? 'No extra hours requests yet'
              : `No ${filter === 'all' ? '' : `${filter.toLowerCase()} `}requests`
          }
          text={
            requests.length === 0
              ? 'Open My Duties and tap "Extra hours" on a duty when a visit needs more time than originally booked.'
              : 'Try a different filter to see your other requests.'
          }
        />
      ) : (
        <View style={{ gap: 10 }}>
          {visible.map((req) => {
            const statusTone = toneColors(
              c,
              req.status === 'Pending' ? 'amber' : req.status === 'Approved' ? 'green' : 'red',
            );
            return (
              <Card key={req.id} style={{ gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <Text style={{ fontSize: 12.8, fontWeight: '800', color: c.muted, letterSpacing: 0.4 }}>
                    {req.bookingCode || 'Duty'}
                  </Text>
                  <StatusPill status={req.status} />
                </View>

                <View>
                  <Text style={{ fontSize: 15.5, fontWeight: '800', color: c.text }}>{req.serviceName}</Text>
                  {req.staffName ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 }}>
                      <Ionicons name="person-outline" size={13} color={c.muted} />
                      <Text style={{ fontSize: 12.5, color: c.muted }}>{req.staffName}</Text>
                    </View>
                  ) : null}
                </View>

                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 11,
                    backgroundColor: statusTone.bg,
                    borderRadius: 12,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                  }}
                >
                  <View
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 12,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: c.surface,
                    }}
                  >
                    <Ionicons name="hourglass-outline" size={19} color={statusTone.fg} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 11, fontWeight: '800', color: c.faint, letterSpacing: 0.6 }}>
                      EXTRA HOURS REQUESTED
                    </Text>
                    <Text style={{ fontSize: 17, fontWeight: '800', color: c.text, marginTop: 1 }}>
                      {req.hours} hour{Number(req.hours) === 1 ? '' : 's'}
                    </Text>
                  </View>
                  <Ionicons
                    name={
                      req.status === 'Approved'
                        ? 'checkmark-circle'
                        : req.status === 'Rejected'
                          ? 'close-circle'
                          : 'time'
                    }
                    size={26}
                    color={statusTone.fg}
                  />
                </View>

                <View style={{ backgroundColor: c.surface2, borderRadius: 12, padding: 11, gap: 3 }}>
                  <Text style={{ fontSize: 10.5, fontWeight: '800', color: c.faint, letterSpacing: 0.6 }}>REASON</Text>
                  <Text style={{ fontSize: 13, color: c.text, lineHeight: 19 }}>{req.reason}</Text>
                </View>

                <View style={{ gap: 3 }}>
                  <Text style={{ fontSize: 11.5, color: c.faint }}>Requested {fmtDateTime(req.createdAt)}</Text>
                  {req.decidedAt ? (
                    <Text style={{ fontSize: 11.5, color: c.faint }}>
                      {req.status === 'Approved' ? 'Approved' : 'Reviewed'} {fmtDateTime(req.decidedAt)}
                    </Text>
                  ) : (
                    <Text style={{ fontSize: 11.5, color: c.amber, fontWeight: '600' }}>
                      Waiting for your vendor's approval
                    </Text>
                  )}
                </View>
              </Card>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

/* ------------------------------------------------------------ patient reports */

const REPORT_FILTERS = ['all', 'Stable', 'Needs Attention', 'Critical'];

export function StaffReportsScreen() {
  const { c } = useTheme();
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');

  const { data, loading, refreshing, error, reload, refresh } = useLoad(async () => {
    const list = await api('/staff/reports');
    return Array.isArray(list) ? list : [];
  });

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
      [r.bookingCode, r.serviceName, r.notes, r.medicines]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q)),
    );
  }, [reports, filter, query]);

  if (loading && !data) {
    return (
      <Screen>
        <Header title="My Reports" subtitle="Patient reports you submitted" right={<ThemeButton />} />
        <Loader label="Loading your patient reports…" />
      </Screen>
    );
  }

  if (!data) {
    return (
      <Screen>
        <Header title="My Reports" subtitle="Patient reports you submitted" right={<ThemeButton />} />
        <ErrorBox message={error || 'Unable to load your patient reports.'} onRetry={reload} />
      </Screen>
    );
  }

  return (
    <Screen
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.primary} colors={[c.primary]} />}
    >
      <Header title="My Reports" subtitle="Patient reports you submitted" right={<ThemeButton />} />

      {error ? <ErrorBox message={error} onRetry={reload} /> : null}

      <Notice
        tone="teal"
        icon="document-text-outline"
        title="Reports help customers follow care"
        text="Reports you add after a visit are shared with the customer instantly and kept here for your records."
      />

      {reports.length > 0 ? (
        <>
          <Input
            value={query}
            onChangeText={setQuery}
            placeholder="Search by booking, service, notes…"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            style={{ minHeight: 44 }}
          />

          <Chips
            options={REPORT_FILTERS.map((key) => ({
              value: key,
              label: `${key === 'all' ? 'All' : key} (${counts[key]})`,
            }))}
            value={filter}
            onChange={setFilter}
          />
        </>
      ) : null}

      {visible.length === 0 ? (
        <EmptyState
          icon="document-text-outline"
          title={reports.length === 0 ? 'No patient reports yet' : 'No matching reports'}
          text={
            reports.length === 0
              ? 'Open My Duties and tap "Add report" on a duty to record vitals, medicines and notes for the customer.'
              : 'Try a different filter or search term.'
          }
        />
      ) : (
        <>
          <SectionLabel right={<Badge tone="gray">{visible.length} report{visible.length === 1 ? '' : 's'}</Badge>}>
            Submitted reports
          </SectionLabel>
          <View style={{ gap: 10 }}>
            {visible.map((report) => (
              <ReportCard key={report.id} report={report} />
            ))}
          </View>
        </>
      )}
    </Screen>
  );
}
