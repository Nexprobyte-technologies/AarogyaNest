import React, { useRef, useState } from 'react';
import { Animated, Image, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { Text } from '../../components/LocalizedText.jsx';
import { FontAwesome, Ionicons } from '@expo/vector-icons';
import { api } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.js';
import { useNav } from '../../navigation/NavContext.js';
import { useTheme } from '../../theme/ThemeContext.js';
import { firstName, fmtDate, fmtDateTime, inr, toneColors } from '../../lib/format.js';
import { useLoad } from '../../lib/useLoad.js';
import {
  Avatar,
  Badge,
  Button,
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
  useToast,
  useLocalizedAlert,
} from '../../components/UI.jsx';
import { SubscriptionPanel } from '../../components/BookingBits.jsx';

const QUICK_ACTIONS = [
  {
    screen: 'VendorBookings',
    image: require('../../../assets/quick-actions/available-work.jpg'),
    tone: 'blue',
    title: 'Bookings & Assign',
    sub: 'Accept open work & assign staff',
  },
  {
    screen: 'VendorStaff',
    image: require('../../../assets/quick-actions/my-duties.jpg'),
    tone: 'violet',
    title: 'Staff',
    sub: 'Add, edit & set availability',
  },
  {
    screen: 'VendorEarnings',
    image: require('../../../assets/quick-actions/my-reports.jpg'),
    tone: 'green',
    title: 'Earnings',
    sub: 'Booking revenue & payments',
  },
  {
    screen: 'VendorExtraHours',
    image: require('../../../assets/quick-actions/extra-hours.jpg'),
    tone: 'amber',
    title: 'Extra Hours',
    sub: 'Approve or reject requests',
  },
  {
    screen: 'VendorReports',
    image: require('../../../assets/quick-actions/my-reports.jpg'),
    tone: 'teal',
    title: 'Patient Reports',
    sub: 'Reports from your staff',
  },
  {
    screen: 'VendorSubscription',
    image: require('../../../assets/quick-actions/extra-hours.jpg'),
    tone: 'gray',
    title: 'Subscription',
    sub: 'Plan, expiry & billing',
  },
];

function StatTile({ icon, tone, value, label, c }) {
  const t = toneColors(c, tone);
  return (
    <View
      style={{
        width: 84,
        height: 104,
        alignItems: 'center',
        justifyContent: 'flex-start',
        paddingVertical: 5,
        flexShrink: 0,
      }}
    >
      <View
        style={{
          width: 42,
          height: 42,
          borderRadius: 12,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: t.bg,
        }}
      >
        <FontAwesome name={icon} size={19} color={t.fg} />
      </View>
      <View style={{ alignItems: 'center', width: '100%', marginTop: 5 }}>
        <Text style={{ fontSize: 16, fontWeight: '800', color: c.text, lineHeight: 19 }}>{value}</Text>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.78}
          style={{ width: '100%', textAlign: 'center', fontSize: 10, color: c.muted, lineHeight: 12, marginTop: 1 }}
        >
          {label}
        </Text>
      </View>
    </View>
  );
}

function PaymentRow({ payment, c }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 12,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: c.primarySoft,
        }}
      >
        <Ionicons name="receipt-outline" size={17} color={c.primary} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 13.5, fontWeight: '700', color: c.text }}>
          {payment.planName || 'Subscription'} plan · {payment.method}
        </Text>
        <Text style={{ fontSize: 11.8, color: c.muted, marginTop: 1 }}>
          {payment.reference || '—'} · {fmtDateTime(payment.createdAt)}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 3 }}>
        <Text style={{ fontSize: 14, fontWeight: '800', color: c.text }}>{inr(payment.amount)}</Text>
        <StatusPill status={payment.status === 'paid' ? 'Paid' : payment.status} />
      </View>
    </View>
  );
}

export default function VendorHomeScreen() {
  const { c } = useTheme();
  const nav = useNav();
  const { show: showToast } = useToast();
  const { user, vendor: ctxVendor, updateProfile, logout } = useAuth();
  const localizedAlert = useLocalizedAlert();

  const { data, loading, refreshing, error, reload, refresh } = useLoad(async () => {
    const [me, notif] = await Promise.all([
      api('/vendor/me'),
      api('/notifications?limit=1').catch(() => ({ unread: 0 })),
    ]);
    updateProfile({ vendor: me.vendor });
    let dash = null;
    let locked = Boolean(me.locked);
    if (!locked) {
      try {
        dash = await api('/vendor/dashboard');
      } catch (err) {
        if (err?.code === 'SUBSCRIPTION_REQUIRED' || err?.status === 402) locked = true;
        else throw err;
      }
    }
    return {
      vendor: me.vendor,
      locked,
      plans: me.plans || [],
      payments: me.payments || [],
      dash,
      unread: notif?.unread || 0,
    };
  }, [], { pollInterval: 15000 });

  const vendor = data?.vendor || ctxVendor;
  const blocked = vendor?.status === 'Blocked' || (!data && error && /blocked/i.test(error));

  const confirmLogout = () => {
    localizedAlert('Sign out?', 'You can sign back in with your vendor account anytime.', [
      { text: 'Stay signed in', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => logout() },
    ]);
  };

  const onPaid = async (paid) => {
    showToast(paid?.message || 'Subscription activated. Bookings are now unlocked.');
    await reload();
  };

  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 4 }}>
      <Avatar name={vendor?.company || user?.name || 'Vendor'} size={42} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 12.5, color: c.muted, fontWeight: '600' }}>
          Hello, {firstName(vendor?.ownerName || user?.name)}
        </Text>
        <Text numberOfLines={1} style={{ fontSize: 18, fontWeight: '800', color: c.text, letterSpacing: -0.2 }}>
          {vendor?.company || 'Vendor Dashboard'}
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

  if (blocked) {
    return (
      <Screen>
        {header}
        <EmptyState
          icon="lock-closed-outline"
          title="Vendor account blocked"
          text="Your vendor account has been blocked by the Trunestt admin. Please contact support to restore access."
          action={
            <Button title="Sign out" variant="outline" size="sm" full={false} icon="log-out-outline" onPress={() => logout()} />
          }
        />
      </Screen>
    );
  }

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

  const { locked, plans, payments, dash } = data;
  const pendingApproval = vendor?.status === 'Pending';

  if (locked) {
    return (
      <Screen
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.primary} colors={[c.primary]} />}
      >
        {header}
        {error ? <ErrorBox message={error} onRetry={reload} /> : null}

        <Card
          style={{
            backgroundColor: toneColors(c, 'amber').bg,
            borderColor: 'transparent',
            flexDirection: 'row',
            gap: 12,
            alignItems: 'center',
          }}
        >
          <View
            style={{
              width: 48,
              height: 48,
              borderRadius: 16,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: c.surface,
            }}
          >
            <Ionicons name="lock-closed" size={23} color={toneColors(c, 'amber').fg} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 17, fontWeight: '800', color: c.text }}>Subscription required</Text>
            <Text style={{ fontSize: 12.8, color: c.muted, lineHeight: 18, marginTop: 2 }}>
              Activate a vendor plan to unlock bookings, staff management and earnings.
            </Text>
          </View>
        </Card>

        {pendingApproval ? (
          <Notice
            tone="amber"
            icon="hourglass-outline"
            title="Pending admin approval"
            text="Your vendor account is awaiting approval from the Trunestt admin. You can subscribe now — approval usually happens quickly."
          />
        ) : null}

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <StatusPill status={vendor?.status || 'Pending'} />
          <Badge tone="amber" dot>
            Bookings locked
          </Badge>
        </View>

        <SectionLabel>Choose a subscription plan</SectionLabel>
        <SubscriptionPanel plans={plans} onPaid={onPaid} />

        <Notice
          tone="blue"
          icon="people-outline"
          title="Staff never pay"
          text="Only vendor accounts need a subscription. Your staff sign in for free with their own accounts."
        />

        {payments.length > 0 ? (
          <>
            <SectionLabel>Subscription payments</SectionLabel>
            <Card style={{ gap: 12 }}>
              {payments.map((p, index) => (
                <View key={p.id || index}>
                  {index > 0 ? <View style={{ height: 1, backgroundColor: c.border, marginBottom: 12 }} /> : null}
                  <PaymentRow payment={p} c={c} />
                </View>
              ))}
            </Card>
          </>
        ) : null}
      </Screen>
    );
  }

  const stats = dash?.stats || {};
  const recent = dash?.recentBookings || [];

  return (
    <Screen
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.primary} colors={[c.primary]} />}
    >
      {header}
      {error ? <ErrorBox message={error} onRetry={reload} /> : null}

      {pendingApproval ? (
        <Notice
          tone="amber"
          icon="hourglass-outline"
          title="Pending admin approval"
          text="Your account is still awaiting admin approval. You can explore the dashboard in the meantime."
        />
      ) : null}

      <Card
        onPress={() => nav.push('VendorSubscription')}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          padding: 14,
          backgroundColor: toneColors(c, 'green').bg,
          borderColor: 'transparent',
        }}
      >
        <View
          style={{
            width: 42,
            height: 42,
            borderRadius: 14,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: c.surface,
          }}
        >
          <Ionicons name="shield-checkmark" size={21} color={toneColors(c, 'green').fg} />
        </View>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Text style={{ fontSize: 14.5, fontWeight: '800', color: c.text }}>
              {vendor?.plan || 'Subscription'} plan active
            </Text>
            <Badge tone="green" dot>
              Active
            </Badge>
          </View>
          <Text style={{ fontSize: 12.3, color: c.muted, marginTop: 2 }}>
            Valid until {fmtDate(vendor?.subscriptionExpiresAt)} · Tap to manage or renew
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={c.muted} />
      </Card>

      <SectionLabel
        right={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            <Text style={{ color: c.primary, fontSize: 11, fontWeight: '700' }}>4 stats · Swipe</Text>
            <Ionicons name="chevron-forward" size={14} color={c.primary} />
          </View>
        }
      >
        At a glance
      </SectionLabel>
      <ScrollView
        horizontal
        nestedScrollEnabled
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToAlignment="start"
        snapToInterval={94}
        contentContainerStyle={{ gap: 10, paddingRight: 20 }}
      >
        <StatTile c={c} icon="calendar" tone="blue" value={stats.bookings ?? 0} label="Visible bookings" />
        <StatTile c={c} icon="tasks" tone="amber" value={stats.activeBookings ?? 0} label="Active duties" />
        <StatTile c={c} icon="users" tone="violet" value={stats.staffCount ?? 0} label="Team members" />
        <StatTile c={c} icon="money" tone="green" value={inr(stats.totalBookingValue ?? 0)} label="Booking value" />
      </ScrollView>

      <SectionLabel>Quick actions</SectionLabel>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {QUICK_ACTIONS.map((action) => (
          <QuickActionTile key={action.screen} action={action} c={c} onPress={() => nav.push(action.screen)} />
        ))}
      </View>

      <SectionLabel
        right={<LinkText onPress={() => nav.push('VendorBookings')}>View all</LinkText>}
      >
        Recent bookings
      </SectionLabel>
      {recent.length === 0 ? (
        <EmptyState
          icon="calendar-outline"
          title="No bookings yet"
          text="New bookings from customers will show up here as soon as they are created."
        />
      ) : (
        <View style={{ gap: 10 }}>
          {recent.slice(0, 4).map((b) => (
            <Card
              key={b.id}
              onPress={() => nav.push('BookingDetail', { bookingId: b.id, booking: b })}
              style={{ padding: 13, gap: 6 }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <Text style={{ fontSize: 12.8, fontWeight: '800', color: c.muted, letterSpacing: 0.4 }}>{b.code}</Text>
                <StatusPill status={b.status} />
              </View>
              <Text style={{ fontSize: 14.5, fontWeight: '800', color: c.text }}>{b.serviceName}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="calendar-outline" size={13} color={c.muted} />
                <Text style={{ fontSize: 12.3, color: c.muted, flex: 1 }} numberOfLines={1}>
                  {fmtDate(b.date)} · {b.time} · {b.customerName}
                </Text>
                {b.total !== undefined ? (
                  <Text style={{ fontSize: 13.5, fontWeight: '800', color: c.text }}>{inr(b.total)}</Text>
                ) : null}
              </View>
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}

function QuickActionTile({ action, c, onPress }) {
  const t = toneColors(c, action.tone);
  const progress = useRef(new Animated.Value(0)).current;
  const hovered = useRef(false);
  const animateTo = (active) => {
    Animated.spring(progress, {
      toValue: active ? 1 : 0,
      speed: 22,
      bounciness: 4,
      useNativeDriver: false,
    }).start();
  };
  const backgroundColor = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [c.surface, t.bg],
  });
  const borderColor = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [c.border, t.fg],
  });
  const scale = progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0.985] });

  return (
    <Pressable
      onPress={onPress}
      onHoverIn={() => {
        hovered.current = true;
        animateTo(true);
      }}
      onHoverOut={() => {
        hovered.current = false;
        animateTo(false);
      }}
      onPressIn={() => animateTo(true)}
      onPressOut={() => animateTo(hovered.current)}
      accessibilityRole="button"
      accessibilityLabel={`${action.title}. ${action.sub}`}
      style={{ width: '48%', minWidth: 0 }}
    >
      <Animated.View
        style={{
          height: 166,
          justifyContent: 'flex-start',
          backgroundColor,
          borderWidth: 1,
          borderColor,
          borderRadius: 18,
          padding: 0,
          overflow: 'hidden',
          shadowColor: c.shadow,
          shadowOpacity: c.mode === 'dark' ? 0.18 : 0.04,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 3 },
          elevation: 1,
          transform: [{ scale }],
        }}
      >
        <View
          style={{
            width: '100%',
            height: 96,
            overflow: 'hidden',
            borderRadius: 14,
          }}
        >
          <Image source={action.image} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
        </View>
        <View style={{ flex: 1, paddingHorizontal: 10, paddingVertical: 9 }}>
          <Text numberOfLines={1} style={{ fontSize: 13.8, fontWeight: '800', color: c.text, lineHeight: 18, height: 18 }}>{action.title}</Text>
          <Text numberOfLines={2} style={{ fontSize: 11.5, color: c.muted, marginTop: 2, lineHeight: 15, height: 30 }}>{action.sub}</Text>
        </View>
      </Animated.View>
    </Pressable>
  );
}
