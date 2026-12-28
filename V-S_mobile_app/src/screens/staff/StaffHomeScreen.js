import React, { useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { Text } from '../../components/LocalizedText.jsx';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.js';
import { useNav } from '../../navigation/NavContext.js';
import { useTheme } from '../../theme/ThemeContext.js';
import { firstName, fmtDay, toneColors } from '../../lib/format.js';
import { useLoad } from '../../lib/useLoad.js';
import {
  Avatar,
  Card,
  EmptyState,
  ErrorBox,
  IconButton,
  LinkText,
  Loader,
  Notice,
  Screen,
  SectionLabel,
  StatusPill,
  ThemeButton,
  Toggle,
  useToast,
  useLocalizedAlert,
} from '../../components/UI.jsx';

const QUICK_ACTIONS = [
  {
    screen: 'StaffWorks',
    icon: 'briefcase-outline',
    tone: 'blue',
    title: 'Available Work',
    sub: 'Accept open duties from the pool',
  },
  {
    screen: 'StaffDuties',
    icon: 'clipboard-outline',
    tone: 'violet',
    title: 'My Duties',
    sub: 'Punch in, start & complete visits',
  },
  {
    screen: 'StaffExtraHours',
    icon: 'time-outline',
    tone: 'amber',
    title: 'Extra Hours',
    sub: 'Track your requests & approvals',
  },
  {
    screen: 'StaffReports',
    icon: 'document-text-outline',
    tone: 'teal',
    title: 'My Reports',
    sub: 'Patient reports you submitted',
  },
];

function StatTile({ icon, tone, value, label, c }) {
  const t = toneColors(c, tone);
  return (
    <View
      style={{
        flexBasis: '30%',
        flexGrow: 1,
        backgroundColor: c.surface,
        borderWidth: 1,
        borderColor: c.border,
        borderRadius: 16,
        padding: 12,
        gap: 7,
      }}
    >
      <View
        style={{
          width: 34,
          height: 34,
          borderRadius: 11,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: t.bg,
        }}
      >
        <Ionicons name={icon} size={17} color={t.fg} />
      </View>
      <View>
        <Text style={{ fontSize: 19, fontWeight: '800', color: c.text, letterSpacing: -0.3 }}>{value}</Text>
        <Text style={{ fontSize: 11.5, color: c.muted, marginTop: 1, lineHeight: 15 }}>{label}</Text>
      </View>
    </View>
  );
}

export default function StaffHomeScreen() {
  const { c } = useTheme();
  const nav = useNav();
  const { show } = useToast();
  const { user, staff: ctxStaff, updateProfile, logout } = useAuth();
  const localizedAlert = useLocalizedAlert();
  const [toggling, setToggling] = useState(false);

  const { data, loading, refreshing, error, reload, refresh, setData } = useLoad(async () => {
    const [me, duties, notif] = await Promise.all([
      api('/staff/me'),
      api('/staff/duties').catch(() => []),
      api('/notifications?limit=1').catch(() => ({ unread: 0 })),
    ]);
    if (me?.staff) updateProfile({ staff: me.staff });
    return {
      staff: me?.staff || null,
      stats: me?.stats || {},
      duties: Array.isArray(duties) ? duties : [],
      unread: notif?.unread || 0,
    };
  }, [], { pollInterval: 15000 });

  const staff = data?.staff || ctxStaff || {};
  const stats = data?.stats || {};
  const available = Boolean(staff.available);
  const duties = data?.duties || [];

  const confirmLogout = () => {
    localizedAlert('Sign out?', 'You can sign back in with your staff account anytime.', [
      { text: 'Stay signed in', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => logout() },
    ]);
  };

  const toggleAvailable = async (next) => {
    if (toggling) return;
    setToggling(true);
    try {
      const updated = await api('/staff/availability', {
        method: 'PATCH',
        body: { available: Boolean(next) },
      });
      updateProfile({ staff: updated });
      setData((prev) =>
        prev ? { ...prev, staff: { ...prev.staff, ...updated } } : prev,
      );
      show(
        updated?.available
          ? 'You are now available for new duties.'
          : 'You are now marked On Duty. New duties will not be suggested to you.',
      );
    } catch (err) {
      show(err?.message || 'Unable to update your availability.', 'error');
    } finally {
      setToggling(false);
    }
  };

  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 4 }}>
      <Avatar name={staff.name || user?.name || 'Staff'} size={42} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 12.5, color: c.muted, fontWeight: '600' }}>
          Hello, {firstName(staff.name || user?.name)}
        </Text>
        <Text numberOfLines={1} style={{ fontSize: 18, fontWeight: '800', color: c.text, letterSpacing: -0.2 }}>
          {staff.vendorCompany || 'Staff Partner'}
        </Text>
      </View>
      <IconButton
        name="notifications-outline"
        badge={data?.unread || 0}
        onPress={() => nav.push('Notifications')}
        accessibilityLabel="Notifications"
      />
      <ThemeButton />
      <IconButton name="log-out-outline" onPress={confirmLogout} accessibilityLabel="Sign out" />
    </View>
  );

  if (loading && !data) {
    return (
      <Screen>
        {header}
        <Loader label="Loading your dashboard…" />
      </Screen>
    );
  }

  if (!data) {
    return (
      <Screen>
        {header}
        <ErrorBox message={error || 'Unable to load your dashboard.'} onRetry={reload} />
      </Screen>
    );
  }

  const availTone = toneColors(c, available ? 'green' : 'amber');

  return (
    <Screen
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.primary} colors={[c.primary]} />}
    >
      {header}
      {error ? <ErrorBox message={error} onRetry={reload} /> : null}

      <Card style={{ gap: 12, borderColor: availTone.fg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
          <View
            style={{
              width: 42,
              height: 42,
              borderRadius: 14,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: availTone.bg,
            }}
          >
            <Ionicons
              name={available ? 'checkmark-circle' : 'moon-outline'}
              size={21}
              color={availTone.fg}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 15.5, fontWeight: '800', color: c.text }}>
              {available ? 'Available for new duties' : 'Currently On Duty'}
            </Text>
            <Text style={{ fontSize: 12.4, color: c.muted, lineHeight: 17.5, marginTop: 2 }}>
              {available
                ? 'Vendors can assign you new bookings. Turn this off when you are not taking work.'
                : 'Existing duties stay assigned to you. Turn availability on to receive new work.'}
            </Text>
          </View>
          <Toggle value={available} onValueChange={toggleAvailable} disabled={toggling} />
        </View>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            borderTopWidth: 1,
            borderTopColor: c.border,
            paddingTop: 10,
            flexWrap: 'wrap',
          }}
        >
          <StatusPill status={staff.status || (available ? 'Available' : 'On Duty')} />
          <Text style={{ fontSize: 12, color: c.muted }}>
            {[staff.skill, staff.experience].filter(Boolean).join(' · ') || 'Staff Partner'}
          </Text>
        </View>
      </Card>

      <SectionLabel>At a glance</SectionLabel>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <StatTile c={c} icon="briefcase-outline" tone="blue" value={stats.duties ?? duties.length} label="Active duties" />
        <StatTile c={c} icon="checkmark-done-outline" tone="green" value={stats.completed ?? 0} label="Completed visits" />
        <StatTile c={c} icon="time-outline" tone="amber" value={stats.pendingExtra ?? 0} label="Pending extra hours" />
      </View>

      <SectionLabel>Quick actions</SectionLabel>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {QUICK_ACTIONS.map((action) => {
          const t = toneColors(c, action.tone);
          return (
            <Pressable
              key={action.screen}
              onPress={() => nav.push(action.screen)}
              accessibilityRole="button"
              style={({ pressed }) => ({
                flexBasis: '47%',
                flexGrow: 1,
                backgroundColor: c.surface,
                borderWidth: 1,
                borderColor: c.border,
                borderRadius: 16,
                padding: 13,
                gap: 8,
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <View
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 13,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: t.bg,
                }}
              >
                <Ionicons name={action.icon} size={19} color={t.fg} />
              </View>
              <View>
                <Text style={{ fontSize: 13.8, fontWeight: '800', color: c.text }}>{action.title}</Text>
                <Text style={{ fontSize: 11.8, color: c.muted, marginTop: 1, lineHeight: 16 }}>{action.sub}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      <SectionLabel
        right={<LinkText onPress={() => nav.push('StaffDuties')}>Open My Duties</LinkText>}
      >
        Upcoming duties
      </SectionLabel>
      {duties.length === 0 ? (
        <EmptyState
          icon="clipboard-outline"
          title="No active duties"
          text="Accept open work from the Available Work pool, or wait for your vendor to assign you a booking."
          action={
            <Pressable
              onPress={() => nav.push('StaffWorks')}
              accessibilityRole="button"
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 7,
                paddingHorizontal: 14,
                paddingVertical: 10,
                borderRadius: 12,
                backgroundColor: c.primary,
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <Ionicons name="briefcase-outline" size={15} color={c.onPrimary} />
              <Text style={{ color: c.onPrimary, fontWeight: '700', fontSize: 13 }}>Browse available work</Text>
            </Pressable>
          }
        />
      ) : (
        <View style={{ gap: 10 }}>
          {duties.slice(0, 3).map((b) => (
            <Card
              key={b.id}
              onPress={() => nav.push('StaffDuties')}
              style={{ padding: 13, gap: 6 }}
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
            </Card>
          ))}
        </View>
      )}

      <Notice
        tone="blue"
        icon="lock-closed-outline"
        title="Customer payment details stay private"
        text="Staff accounts never see booking prices, payment methods or customer billing. Trunestt handles all payments — you focus on great care."
      />

      <Notice
        tone="green"
        icon="ribbon-outline"
        title="Staff accounts are always free"
        text="No subscription is ever needed for staff partners. Only vendor companies pay for a plan."
      />
    </Screen>
  );
}
