import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './LocalizedText.jsx';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api/client.js';
import { useTheme } from '../theme/ThemeContext.js';
import { useNav } from '../navigation/NavContext.js';
import { digitsOnly, fmtDateTime, fmtDay, formatCardNumber, formatExpiry, inr } from '../lib/format.js';
import { useLoad } from '../lib/useLoad.js';
import {
  Badge,
  Button,
  Card,
  Chips,
  EmptyState,
  Field,
  Input,
  Notice,
  StatusPill,
} from './UI.jsx';

/* ------------------------------------------------------------- booking card */

export function BookingCard({ booking, onPress, showVendor = false, footer, style }) {
  const { c } = useTheme();
  const hasMoney = booking.total !== undefined && booking.total !== null;
  return (
    <Card onPress={onPress} style={[{ gap: 8 }, style]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <Text style={{ fontSize: 13, fontWeight: '800', color: c.muted, letterSpacing: 0.4 }}>{booking.code}</Text>
        <StatusPill status={booking.status} />
      </View>
      <View>
        <Text style={{ fontSize: 15.5, fontWeight: '800', color: c.text }}>{booking.serviceName}</Text>
        <Text style={{ fontSize: 12.3, color: c.muted, marginTop: 2 }}>
          {[booking.categoryLabel, booking.groupName].filter(Boolean).join(' · ') || 'AarogyaNest service'}
        </Text>
      </View>
      <View style={{ gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Ionicons name="calendar-outline" size={14} color={c.muted} />
          <Text style={{ fontSize: 12.8, color: c.text, flex: 1 }}>
            {fmtDay(booking.date)} · {booking.time}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Ionicons name="location-outline" size={14} color={c.muted} />
          <Text numberOfLines={1} style={{ fontSize: 12.8, color: c.muted, flex: 1 }}>
            {booking.address}
          </Text>
        </View>
        {showVendor ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="person-outline" size={14} color={c.muted} />
            <Text numberOfLines={1} style={{ fontSize: 12.8, color: c.muted, flex: 1 }}>
              {booking.staffName && booking.staffName !== 'Not assigned'
                ? `${booking.staffName} · ${booking.vendorName}`
                : 'Staff not assigned yet'}
            </Text>
          </View>
        ) : booking.customerName ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="person-outline" size={14} color={c.muted} />
            <Text numberOfLines={1} style={{ fontSize: 12.8, color: c.muted, flex: 1 }}>
              {booking.customerName}
            </Text>
          </View>
        ) : null}
      </View>
      {footer || hasMoney ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            borderTopWidth: 1,
            borderTopColor: c.border,
            paddingTop: 10,
            marginTop: 2,
          }}
        >
          {hasMoney ? (
            <View>
              <Text style={{ fontSize: 10.5, fontWeight: '700', color: c.faint, letterSpacing: 0.5 }}>TOTAL</Text>
              <Text style={{ fontSize: 16, fontWeight: '800', color: c.text }}>{inr(booking.total)}</Text>
            </View>
          ) : (
            <View />
          )}
          {footer || (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
              <Text style={{ fontSize: 12.5, fontWeight: '700', color: c.primary }}>View details</Text>
              <Ionicons name="chevron-forward" size={15} color={c.primary} />
            </View>
          )}
        </View>
      ) : null}
    </Card>
  );
}

/* ------------------------------------------------------------ patient report */

function Vital({ label, value, c }) {
  return (
    <View
      style={{
        flexBasis: '47%',
        flexGrow: 1,
        backgroundColor: c.surface2,
        borderWidth: 1,
        borderColor: c.border,
        borderRadius: 10,
        paddingHorizontal: 10,
        paddingVertical: 8,
      }}
    >
      <Text style={{ fontSize: 10, fontWeight: '800', color: c.faint, letterSpacing: 0.6 }}>{label.toUpperCase()}</Text>
      <Text style={{ fontSize: 13.5, fontWeight: '700', color: c.text, marginTop: 2 }}>
        {value ? String(value) : '—'}
      </Text>
    </View>
  );
}

export function ReportCard({ report, meta, style }) {
  const { c } = useTheme();
  const vitals = [report.bp, report.sugar, report.temp, report.pulse].some((v) => v && String(v).trim());
  return (
    <Card style={[{ gap: 10 }, style]}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
        <View style={{ flex: 1, gap: 3 }}>
          <StatusPill status={report.condition || 'Stable'} />
          {meta ? <Text style={{ fontSize: 12.8, color: c.text, fontWeight: '600', marginTop: 3 }}>{meta}</Text> : null}
          {report.bookingCode ? (
            <Text style={{ fontSize: 12, color: c.muted }}>
              {[report.bookingCode, report.serviceName, report.staffName].filter(Boolean).join(' · ')}
            </Text>
          ) : null}
        </View>
        <Text style={{ fontSize: 11.5, color: c.muted, textAlign: 'right' }}>
          {report.createdAt ? fmtDateTime(report.createdAt) : ''}
        </Text>
      </View>

      {vitals ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Vital label="BP" value={report.bp} c={c} />
          <Vital label="Sugar" value={report.sugar} c={c} />
          <Vital label="Temp" value={report.temp} c={c} />
          <Vital label="Pulse" value={report.pulse} c={c} />
        </View>
      ) : null}

      {report.medicines ? (
        <View>
          <Text style={{ fontSize: 10.5, fontWeight: '800', color: c.faint, letterSpacing: 0.6, marginBottom: 3 }}>
            MEDICINES
          </Text>
          <Text style={{ fontSize: 13, color: c.text, lineHeight: 19 }}>{report.medicines}</Text>
        </View>
      ) : null}
      {report.notes ? (
        <View>
          <Text style={{ fontSize: 10.5, fontWeight: '800', color: c.faint, letterSpacing: 0.6, marginBottom: 3 }}>
            NOTES
          </Text>
          <Text style={{ fontSize: 13, color: c.text, lineHeight: 19 }}>{report.notes}</Text>
        </View>
      ) : null}
      {report.photoNote ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Ionicons name="camera-outline" size={14} color={c.muted} />
          <Text style={{ fontSize: 12.3, color: c.muted, flex: 1 }}>{report.photoNote}</Text>
        </View>
      ) : null}
    </Card>
  );
}

/* -------------------------------------------------------- subscription panel */

export function SubscriptionPanel({ plans = [], onPaid }) {
  const { c } = useTheme();
  const [selectedId, setSelectedId] = useState('');
  const [method, setMethod] = useState('UPI');
  const [upiId, setUpiId] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [error, setError] = useState('');
  const [paying, setPaying] = useState(false);

  useEffect(() => {
    if (!plans.length) return;
    setSelectedId((prev) => (plans.some((p) => String(p.id) === String(prev)) ? prev : String((plans.find((p) => p.months === 3) || plans[0]).id)));
  }, [plans]);

  const plan = plans.find((p) => String(p.id) === String(selectedId)) || plans[0] || null;

  const pay = async () => {
    if (!plan || paying) return;
    setError('');
    let paymentDetails;
    if (method === 'UPI') {
      const id = upiId.trim();
      if (!/^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(id)) {
        setError('Enter a valid UPI ID, for example yourname@upi.');
        return;
      }
      paymentDetails = { upiId: id };
    } else {
      const number = digitsOnly(cardNumber);
      const cvv = digitsOnly(cardCvv);
      if (number.length < 15 || number.length > 16) {
        setError('Enter a valid 16-digit card number.');
        return;
      }
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(cardExpiry)) {
        setError('Enter card expiry as MM/YY.');
        return;
      }
      if (cvv.length < 3) {
        setError('Enter the 3-digit CVV.');
        return;
      }
      paymentDetails = { cardNumber: number, expiry: cardExpiry, cvv };
    }
    setPaying(true);
    try {
      const data = await api('/vendor/subscription', {
        method: 'POST',
        body: { planId: plan.id, paymentMethod: method, paymentDetails },
      });
      setUpiId('');
      setCardNumber('');
      setCardExpiry('');
      setCardCvv('');
      onPaid?.(data);
    } catch (err) {
      setError(err?.message || 'Unable to complete the payment.');
    } finally {
      setPaying(false);
    }
  };

  if (!plans.length) {
    return <EmptyState icon="card-outline" title="No plans available" text="Subscription plans will appear once the admin configures them." />;
  }

  return (
    <View style={{ gap: 12 }}>
      <View style={{ gap: 10 }}>
        {plans.map((p) => {
          const active = String(p.id) === String(selectedId);
          const perMonth = p.months > 0 ? Math.round(p.price / p.months) : p.price;
          return (
            <Pressable
              key={p.id}
              onPress={() => setSelectedId(String(p.id))}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              style={({ pressed }) => ({
                borderWidth: active ? 2 : 1,
                borderColor: active ? c.primary : c.border,
                backgroundColor: active ? c.primarySoft : c.surface,
                borderRadius: 16,
                padding: 14,
                gap: 6,
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ fontSize: 15.5, fontWeight: '800', color: c.text, flex: 1 }}>{p.name} plan</Text>
                {p.months === 3 ? <Badge tone="green">Most popular</Badge> : null}
                <Ionicons
                  name={active ? 'radio-button-on' : 'radio-button-off'}
                  size={20}
                  color={active ? c.primary : c.faint}
                />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
                <Text style={{ fontSize: 26, fontWeight: '800', color: c.text, letterSpacing: -0.6 }}>{inr(p.price)}</Text>
                <Text style={{ fontSize: 12.5, color: c.muted, marginBottom: 4 }}>/ {p.period}</Text>
              </View>
              <Text style={{ fontSize: 12.5, color: c.muted, lineHeight: 18 }}>{p.description}</Text>
              <Text style={{ fontSize: 12, color: c.muted }}>
                Duration: <Text style={{ fontWeight: '700', color: c.text }}>{p.months} month{p.months > 1 ? 's' : ''}</Text>
                {'  ·  '}
                Effective: <Text style={{ fontWeight: '700', color: c.text }}>{inr(perMonth)}/mo</Text>
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={{ gap: 8 }}>
        <Text style={{ fontSize: 12.5, fontWeight: '700', color: c.muted }}>Pay using</Text>
        <Chips
          options={[
            { value: 'UPI', label: 'UPI', icon: 'phone-portrait-outline' },
            { value: 'Card', label: 'Card', icon: 'card-outline' },
          ]}
          value={method}
          onChange={(v) => {
            setMethod(v);
            setError('');
          }}
        />
        {method === 'UPI' ? (
          <Field label="UPI ID" hint="Example: yourname@upi — a demo payment, no real money is charged.">
            <Input
              value={upiId}
              onChangeText={setUpiId}
              placeholder="yourname@upi"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
            />
          </Field>
        ) : (
          <View style={{ gap: 10 }}>
            <Field label="Card number">
              <Input
                value={cardNumber}
                onChangeText={(v) => setCardNumber(formatCardNumber(v))}
                placeholder="4111 1111 1111 1111"
                keyboardType="number-pad"
                maxLength={19}
              />
            </Field>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Field label="Expiry (MM/YY)" style={{ flex: 1 }}>
                <Input
                  value={cardExpiry}
                  onChangeText={(v) => setCardExpiry(formatExpiry(v))}
                  placeholder="12/29"
                  keyboardType="number-pad"
                  maxLength={5}
                />
              </Field>
              <Field label="CVV" style={{ flex: 1 }}>
                <Input
                  value={cardCvv}
                  onChangeText={(v) => setCardCvv(digitsOnly(v).slice(0, 4))}
                  placeholder="123"
                  keyboardType="number-pad"
                  secureTextEntry
                  maxLength={4}
                />
              </Field>
            </View>
          </View>
        )}
      </View>

      {error ? <Notice tone="red" icon="alert-circle" text={error} /> : null}

      <Button
        title={plan ? `Pay ${inr(plan.price)} & activate` : 'Pay & activate'}
        icon="lock-closed-outline"
        onPress={pay}
        loading={paying}
        disabled={!plan}
      />
      <Text style={{ fontSize: 11.5, color: c.faint, textAlign: 'center', lineHeight: 16 }}>
        Plans activate instantly and extend from your current expiry date. Demo checkout — no real money is charged.
      </Text>
    </View>
  );
}

/* --------------------------------------------------------------- customer tabs */

const CUSTOMER_TAB_ITEMS = [
  { key: 'home', name: 'CustomerHome', label: 'Home', icon: 'home-outline', iconActive: 'home' },
  { key: 'bookings', name: 'Bookings', label: 'Bookings', icon: 'calendar-outline', iconActive: 'calendar' },
  { key: 'alerts', name: 'Notifications', label: 'Alerts', icon: 'notifications-outline', iconActive: 'notifications' },
  { key: 'profile', name: 'CustomerProfile', label: 'Profile', icon: 'person-circle-outline', iconActive: 'person-circle' },
  { key: 'settings', name: 'CustomerSettings', label: 'Settings', icon: 'settings-outline', iconActive: 'settings' },
];

export function CustomerTabs({ active }) {
  const { c } = useTheme();
  const nav = useNav();
  const { data } = useLoad(() => api('/notifications?limit=1'));
  const unread = data?.unread || 0;

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginHorizontal: -4 }}>
      {CUSTOMER_TAB_ITEMS.map((item) => {
        const isActive = item.key === active;
        const tint = isActive ? c.primary : c.muted;
        return (
          <Pressable
            key={item.key}
            onPress={() => {
              if (isActive) return;
              if (item.key === 'alerts') nav.reset('Notifications', { tab: true });
              else nav.reset(item.name, { tab: true });
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: isActive }}
            style={({ pressed }) => ({
              flex: 1,
              alignItems: 'center',
              justifyContent: 'center',
              paddingVertical: 6,
              gap: 3,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <View>
              <Ionicons name={isActive ? item.iconActive : item.icon} size={22} color={tint} />
              {item.key === 'alerts' && unread > 0 ? (
                <View
                  style={{
                    position: 'absolute',
                    top: -4,
                    right: -9,
                    minWidth: 16,
                    height: 16,
                    paddingHorizontal: 4,
                    borderRadius: 8,
                    backgroundColor: c.red,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ color: c.mode === 'dark' ? '#2A0808' : '#fff', fontSize: 9, fontWeight: '800' }}>
                    {unread > 9 ? '9+' : unread}
                  </Text>
                </View>
              ) : null}
            </View>
            <Text style={{ fontSize: 11, fontWeight: isActive ? '800' : '600', color: tint }}>{item.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* --------------------------------------------------------- small info pieces */

export function PaymentSummary({ booking, c }) {
  if (booking.total === undefined) return null;
  const isCash = booking.paymentMethod === 'Cash After Service';
  return (
    <View style={{ gap: 8 }}>
      <Row k="Service price" v={inr(booking.price)} c={c} />
      <Row k="Platform fee" v={inr(booking.platformFee)} c={c} />
      {Number(booking.extraAmount) > 0 || Number(booking.extraHours) > 0 ? (
        <Row k={`Extra hours (${booking.extraHours || 0} hr)`} v={inr(booking.extraAmount || 0)} c={c} />
      ) : null}
      <View style={{ height: 1, backgroundColor: c.border, marginVertical: 2 }} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ fontSize: 14, fontWeight: '800', color: c.text }}>Total</Text>
        <Text style={{ fontSize: 19, fontWeight: '800', color: c.text }}>{inr(booking.total)}</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 4 }}>
        <Text style={{ fontSize: 12.5, color: c.muted }}>Payment</Text>
        <Text style={{ fontSize: 12.8, color: c.text, fontWeight: '600', textAlign: 'right', flex: 1 }}>
          {booking.paymentMethod || '—'}
          {booking.paymentId ? ` · ${booking.paymentId}` : ''}
        </Text>
      </View>
      <Badge tone={isCash ? 'amber' : 'green'} dot style={{ alignSelf: 'flex-start' }}>
        {isCash ? 'Pay cash after the service' : 'Paid online'}
      </Badge>
    </View>
  );
}

function Row({ k, v, c }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
      <Text style={{ fontSize: 13, color: c.muted }}>{k}</Text>
      <Text style={{ fontSize: 13.5, color: c.text, fontWeight: '600' }}>{v}</Text>
    </View>
  );
}

