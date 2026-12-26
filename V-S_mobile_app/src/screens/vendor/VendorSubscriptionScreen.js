import React, { useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { Text } from '../../components/LocalizedText.jsx';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.js';
import { useNav } from '../../navigation/NavContext.js';
import { useTheme } from '../../theme/ThemeContext.js';
import { fmtDate, fmtDateTime, inr, toneColors } from '../../lib/format.js';
import { useLoad } from '../../lib/useLoad.js';
import {
  Badge,
  Button,
  Card,
  ErrorBox,
  Header,
  KV,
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

function daysLeft(iso) {
  if (!iso) return 0;
  const ms = new Date(iso).getTime() - Date.now();
  if (Number.isNaN(ms) || ms <= 0) return 0;
  return Math.ceil(ms / 86_400_000);
}

export default function VendorSubscriptionScreen() {
  const { c } = useTheme();
  const nav = useNav();
  const { show } = useToast();
  const localizedAlert = useLocalizedAlert();
  const { updateProfile } = useAuth();
  const [expiring, setExpiring] = useState(false);

  const { data, loading, refreshing, error, reload, refresh } = useLoad(async () => {
    const res = await api('/vendor/subscription');
    updateProfile({ vendor: res.vendor });
    return res;
  });

  const onPaid = async (paid) => {
    if (paid?.vendor) updateProfile({ vendor: paid.vendor });
    show(paid?.message || 'Subscription activated. Bookings are now unlocked.');
    await reload();
  };

  const expireNow = () => {
    if (expiring) return;
    localizedAlert(
      'Expire subscription now?',
      'This demo helper expires your plan immediately so you can preview how the vendor lock works. You can reactivate anytime from this screen.',
      [
        { text: 'Keep my plan', style: 'cancel' },
        {
          text: 'Expire now',
          style: 'destructive',
          onPress: async () => {
            setExpiring(true);
            try {
              const res = await api('/vendor/subscription/expire', { method: 'POST' });
              if (res?.vendor) updateProfile({ vendor: res.vendor });
              show(res?.message || 'Subscription expired. Vendor features are now locked.');
              await reload();
            } catch (err) {
              show(err?.message || 'Unable to expire the subscription.', 'error');
            } finally {
              setExpiring(false);
            }
          },
        },
      ],
    );
  };

  if (loading && !data) {
    return (
      <Screen>
        <Header title="Subscription" subtitle="Manage your vendor plan and billing" right={<ThemeButton />} />
        <Loader label="Loading subscription…" />
      </Screen>
    );
  }

  if (!data) {
    return (
      <Screen>
        <Header title="Subscription" subtitle="Manage your vendor plan and billing" right={<ThemeButton />} />
        <ErrorBox message={error || 'Unable to load your subscription.'} onRetry={reload} />
      </Screen>
    );
  }

  const vendor = data.vendor || {};
  const plans = data.plans || [];
  const payments = data.payments || [];
  const locked = Boolean(data.locked);
  const live = !locked && vendor.subscriptionLive;
  const remaining = daysLeft(vendor.subscriptionExpiresAt);
  const green = toneColors(c, 'green');
  const amber = toneColors(c, 'amber');

  return (
    <Screen
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.primary} colors={[c.primary]} />}
    >
      <Header
        title="Subscription"
        subtitle={`${vendor.company || 'Vendor'} · plan, expiry & billing`}
        right={
          <>
            <Button
              title="Home"
              variant="outline"
              size="sm"
              full={false}
              icon="home-outline"
              onPress={() => nav.reset('VendorHome')}
            />
            <ThemeButton />
          </>
        }
      />

      {error ? <ErrorBox message={error} onRetry={reload} /> : null}

      <Card
        style={{
          backgroundColor: live ? green.bg : amber.bg,
          borderColor: 'transparent',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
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
          <Ionicons
            name={live ? 'shield-checkmark' : 'lock-closed'}
            size={23}
            color={live ? green.fg : amber.fg}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 17, fontWeight: '800', color: c.text }}>
            {live ? `${vendor.plan || 'Subscription'} plan active` : 'Subscription locked'}
          </Text>
          <Text style={{ fontSize: 12.8, color: c.muted, lineHeight: 18, marginTop: 2 }}>
            {live
              ? `Valid until ${fmtDate(vendor.subscriptionExpiresAt)} · ${remaining} day${remaining === 1 ? '' : 's'} remaining`
              : 'Renew your plan to unlock bookings, staff management and earnings again.'}
          </Text>
        </View>
      </Card>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <StatusPill status={vendor.status || 'Active'} />
        {live ? (
          <Badge tone="green" dot>
            Subscription active
          </Badge>
        ) : (
          <Badge tone="amber" dot>
            Bookings locked
          </Badge>
        )}
      </View>

      <Card style={{ gap: 10 }}>
        <KV k="Vendor" v={vendor.company || '—'} strong />
        <KV k="Current plan" v={vendor.plan || 'No plan selected'} />
        <KV k="Status" v={live ? 'Active' : 'Locked / expired'} />
        <KV k="Expires on" v={vendor.subscriptionExpiresAt ? fmtDate(vendor.subscriptionExpiresAt) : '—'} />
        <KV k="Days remaining" v={live ? `${remaining} day${remaining === 1 ? '' : 's'}` : '0 days'} />
        {vendor.ownerEmail ? <KV k="Billing email" v={vendor.ownerEmail} /> : null}
      </Card>

      {!live ? (
        <Notice
          tone="amber"
          icon="lock-closed-outline"
          title="Vendor features are locked"
          text="Bookings, staff management and earnings stay locked until a plan is active. Choose a plan below to unlock them instantly."
        />
      ) : null}

      <SectionLabel>{live ? 'Renew or extend your plan' : 'Choose a plan to unlock'}</SectionLabel>
      <SubscriptionPanel plans={plans} onPaid={onPaid} />

      <Notice
        tone="blue"
        icon="people-outline"
        title="Staff never pay"
        text="Only vendor accounts need a subscription. Your staff sign in for free with their own staff accounts."
      />

      {live ? (
        <>
          <SectionLabel>Demo controls</SectionLabel>
          <Card style={{ gap: 10 }}>
            <Text style={{ fontSize: 12.8, color: c.muted, lineHeight: 18 }}>
              Want to preview the vendor lock? Expire the plan now — the app will lock bookings, staff and earnings
              until you subscribe again.
            </Text>
            <Button
              title="Expire subscription now (demo)"
              variant="danger"
              icon="power-outline"
              size="sm"
              onPress={expireNow}
              loading={expiring}
              disabled={expiring}
            />
          </Card>
        </>
      ) : null}

      <SectionLabel>Subscription payments</SectionLabel>
      {payments.length === 0 ? (
        <Card style={{ padding: 14 }}>
          <Text style={{ fontSize: 13, color: c.muted, lineHeight: 19 }}>
            No subscription payments yet. Your plan invoices and payment references will appear here after your
            first payment.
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
