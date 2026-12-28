import React, { useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { Text } from '../../components/LocalizedText.jsx';
import { api } from '../../api/client.js';
import { useNav } from '../../navigation/NavContext.js';
import { useTheme } from '../../theme/ThemeContext.js';
import { useLoad } from '../../lib/useLoad.js';
import {
  Button,
  EmptyState,
  ErrorBox,
  Header,
  Loader,
  Notice,
  Screen,
  ThemeButton,
  useToast,
} from '../../components/UI.jsx';
import { BookingCard } from '../../components/BookingBits.jsx';

export default function StaffWorksScreen() {
  const { c } = useTheme();
  const nav = useNav();
  const { show } = useToast();

  const { data, loading, refreshing, error, reload, refresh, setData } = useLoad(async () => {
    const list = await api('/staff/works');
    return Array.isArray(list) ? list : [];
  }, [], { pollInterval: 15000 });

  const [busyId, setBusyId] = useState('');

  const works = Array.isArray(data) ? data : [];

  const accept = async (booking) => {
    if (busyId) return;
    setBusyId(booking.id);
    try {
      await api(`/staff/duties/${encodeURIComponent(booking.id)}/accept`, { method: 'POST' });
      setData((prev) => (Array.isArray(prev) ? prev.filter((w) => w.id !== booking.id) : prev));
      show(`Duty ${booking.code} accepted. Open My Duties to punch in and begin.`);
      await reload();
    } catch (err) {
      show(err?.message || 'Unable to accept this work.', 'error');
      if (err?.code === 'WORK_UNAVAILABLE') await reload();
    } finally {
      setBusyId('');
    }
  };

  if (loading && !data) {
    return (
      <Screen>
        <Header title="Available Work" subtitle="Open duties you can accept" right={<ThemeButton />} />
        <Loader label="Loading available work…" />
      </Screen>
    );
  }

  if (!data) {
    return (
      <Screen>
        <Header title="Available Work" subtitle="Open duties you can accept" right={<ThemeButton />} />
        <ErrorBox message={error || 'Unable to load available work.'} onRetry={reload} />
      </Screen>
    );
  }

  return (
    <Screen
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.primary} colors={[c.primary]} />}
    >
      <Header
        title="Available Work"
        subtitle="Accept open duties before other staff take them"
        right={
          <>
            <Button
              title="My Duties"
              variant="outline"
              size="sm"
              full={false}
              icon="clipboard-outline"
              onPress={() => nav.push('StaffDuties')}
            />
            <ThemeButton />
          </>
        }
      />

      {error ? <ErrorBox message={error} onRetry={reload} /> : null}

      <Notice
        tone="blue"
        icon="briefcase-outline"
        title="Open pool bookings"
        text="These bookings are waiting for a staff partner. Accepting a duty assigns it to you, notifies the customer and adds it to My Duties."
      />

      {works.length === 0 ? (
        <EmptyState
          icon="briefcase-outline"
          title="No open work right now"
          text="New bookings that need a staff partner will appear here. Pull down to refresh or check back soon."
          action={
            <Button
              title="Refresh"
              variant="outline"
              size="sm"
              full={false}
              icon="refresh-outline"
              onPress={reload}
            />
          }
        />
      ) : (
        <>
          <Text style={{ fontSize: 12.5, color: c.muted, fontWeight: '600' }}>
            {works.length} open dut{works.length === 1 ? 'y' : 'ies'} available
          </Text>
          <View style={{ gap: 10 }}>
            {works.map((b) => {
              const accepting = busyId === b.id;
              return (
                <BookingCard
                  key={b.id}
                  booking={b}
                  onPress={() => nav.push('BookingDetail', { bookingId: b.id, booking: b })}
                  footer={
                    <Button
                      title={accepting ? 'Accepting…' : 'Accept duty'}
                      variant="primary"
                      size="sm"
                      full={false}
                      icon="checkmark-circle-outline"
                      onPress={() => accept(b)}
                      loading={accepting}
                      disabled={Boolean(busyId)}
                    />
                  }
                />
              );
            })}
          </View>
        </>
      )}
    </Screen>
  );
}
