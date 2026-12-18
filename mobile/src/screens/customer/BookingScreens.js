import React, { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Text } from '../../components/LocalizedText.jsx';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.js';
import { useNav } from '../../navigation/NavContext.js';
import { useTheme } from '../../theme/ThemeContext.js';
import {
  PAYMENT_METHODS,
  TIME_SLOTS,
  digitsOnly,
  fmtDay,
  formatCardNumber,
  formatExpiry,
  inr,
  toneColors,
  upcomingDays,
} from '../../lib/format.js';
import { useLoad } from '../../lib/useLoad.js';
import {
  Badge,
  Button,
  Card,
  Chips,
  EmptyState,
  ErrorBox,
  Field,
  Header,
  Input,
  KV,
  Loader,
  Screen,
  SectionLabel,
  ThemeButton,
} from '../../components/UI.jsx';
import { PaymentSummary } from '../../components/BookingBits.jsx';

const UPI_RE = /^[\w.\-]{2,}@[a-zA-Z]{2,}$/;

export function BookingScreen({ params = {} }) {
  const service = params.service;
  const { c } = useTheme();
  const nav = useNav();
  const { user } = useAuth();
  const scrollRef = useRef(null);
  const addressSectionY = useRef(0);

  const days = useMemo(() => upcomingDays(7), []);
  const {
    data: config,
    loading: loadingConfig,
    error: configError,
    reload: reloadConfig,
  } = useLoad(() => api('/catalog/config', { token: null }));

  const [date, setDate] = useState(days[0].value);
  const [time, setTime] = useState('10:00 AM');
  const [address, setAddress] = useState(user?.address || user?.city || '');
  const [addressError, setAddressError] = useState('');
  const [staffPreference, setStaffPreference] = useState('Any');
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [upiId, setUpiId] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!service) {
    return (
      <Screen>
        <Header title="Book service" right={<ThemeButton />} />
        <EmptyState
          icon="calendar-outline"
          title="Service not selected"
          text="Go back and choose a service to book."
          action={<Button title="Back" variant="outline" size="sm" full={false} onPress={() => nav.goBack()} />}
        />
      </Screen>
    );
  }

  if (loadingConfig && !config) {
    return (
      <Screen>
        <Header title="Book service" subtitle={service.name} right={<ThemeButton />} />
        <Loader label="Preparing your booking…" />
      </Screen>
    );
  }

  if (!config) {
    return (
      <Screen>
        <Header title="Book service" subtitle={service.name} right={<ThemeButton />} />
        <ErrorBox message={configError || 'Unable to load booking settings.'} onRetry={reloadConfig} />
      </Screen>
    );
  }

  const platformFee = Number(config.platformFee ?? 0);
  const total = Number(service.price || 0) + platformFee;
  const staffPreferences = Array.isArray(config.staffPreferences) && config.staffPreferences.length
    ? config.staffPreferences
    : ['Any', 'Male', 'Female'];
  const methods = PAYMENT_METHODS.filter((m) => !Array.isArray(config.paymentMethods) || config.paymentMethods.includes(m.key));

  const confirm = async () => {
    if (submitting) return;
    setError('');
    const trimmedAddress = address.trim();
    if (trimmedAddress.length < 10) {
      setAddressError('Enter your full service address — house / flat, street and area.');
      scrollRef.current?.scrollTo({ y: Math.max(0, addressSectionY.current - 16), animated: true });
      return;
    }
    setAddressError('');
    let paymentDetails;
    if (paymentMethod === 'UPI') {
      const id = upiId.trim();
      if (!UPI_RE.test(id)) {
        setError('Enter a valid UPI ID, for example yourname@upi.');
        return;
      }
      paymentDetails = { upiId: id };
    } else if (paymentMethod === 'Card') {
      const number = digitsOnly(cardNumber);
      if (number.length < 15 || number.length > 16) {
        setError('Enter a valid card number (15–16 digits).');
        return;
      }
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(cardExpiry)) {
        setError('Enter card expiry as MM/YY, for example 12/29.');
        return;
      }
      if (digitsOnly(cardCvv).length < 3) {
        setError('Enter the CVV printed on the back of your card.');
        return;
      }
      paymentDetails = { cardNumber: number, expiry: cardExpiry, cvv: digitsOnly(cardCvv) };
    }

    setSubmitting(true);
    try {
      const booking = await api('/bookings', {
        method: 'POST',
        body: {
          serviceId: service.id,
          date,
          time,
          address: trimmedAddress,
          staffPreference,
          paymentMethod,
          paymentDetails,
        },
      });
      nav.replace('BookingSuccess', { booking });
    } catch (err) {
      setError(err?.message || 'Unable to create the booking. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedDay = days.find((d) => d.value === date);

  return (
    <Screen
      scrollRef={scrollRef}
      footer={
        <View style={{ gap: 8 }}>
          {error ? <ErrorBox message={error} /> : null}
          <Button
            title={
              paymentMethod === 'Cash After Service'
                ? `Confirm booking · ${inr(total)}`
                : `Confirm & pay · ${inr(total)}`
            }
            icon={paymentMethod === 'Cash After Service' ? 'checkmark-circle-outline' : 'lock-closed-outline'}
            size="lg"
            onPress={confirm}
            loading={submitting}
            disabled={submitting}
          />
        </View>
      }
    >
      <Header title="Book service" subtitle={`${service.name} · ${service.duration}`} right={<ThemeButton />} />

      <Card style={{ padding: 14, gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
          <View
            style={{
              width: 42,
              height: 42,
              borderRadius: 14,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: c.primarySoft,
            }}
          >
            <Ionicons name="medkit-outline" size={20} color={c.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 14.8, fontWeight: '800', color: c.text }}>{service.name}</Text>
            <Text style={{ fontSize: 12.3, color: c.muted, marginTop: 1 }}>
              {[service.categoryLabel, service.groupName].filter(Boolean).join(' · ')}
            </Text>
          </View>
          <Text style={{ fontSize: 17, fontWeight: '800', color: c.text }}>{inr(service.price)}</Text>
        </View>
      </Card>

      <SectionLabel>1 · Choose date & time</SectionLabel>
      <Card style={{ gap: 12 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 4 }}>
          {days.map((d) => {
            const active = d.value === date;
            return (
              <Pressable
                key={d.value}
                onPress={() => setDate(d.value)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={({ pressed }) => ({
                  width: 82,
                  paddingVertical: 10,
                  borderRadius: 14,
                  alignItems: 'center',
                  gap: 2,
                  borderWidth: 1,
                  borderColor: active ? c.primary : c.border,
                  backgroundColor: active ? c.primary : c.surface2,
                  opacity: pressed ? 0.8 : 1,
                })}
              >
                <Text style={{ fontSize: 11.5, fontWeight: '700', color: active ? c.onPrimary : c.muted }}>
                  {d.label}
                </Text>
                <Text style={{ fontSize: 13.5, fontWeight: '800', color: active ? c.onPrimary : c.text }}>
                  {d.sub}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={{ gap: 7 }}>
          <Text style={{ fontSize: 12.5, fontWeight: '700', color: c.muted }}>Preferred time slot</Text>
          <Chips options={TIME_SLOTS} value={time} onChange={setTime} />
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Ionicons name="calendar-outline" size={14} color={c.muted} />
          <Text style={{ fontSize: 12.5, color: c.muted }}>
            Selected: <Text style={{ fontWeight: '700', color: c.text }}>{fmtDay(date)} · {time}</Text>
          </Text>
        </View>
      </Card>

      <View onLayout={(event) => { addressSectionY.current = event.nativeEvent.layout.y; }}>
        <SectionLabel>2 · Service address</SectionLabel>
        <Card style={{ gap: 10 }}>
          <Field
            label="Full address"
            hint="House / flat, street, area and landmark. Our staff will reach this address."
            error={addressError}
          >
            <Input
              value={address}
              onChangeText={(v) => {
                setAddress(v);
                setAddressError('');
                if (error) setError('');
              }}
              placeholder="e.g. 12, Anna Nagar, Avanashi, Tiruppur - 641654"
              multiline
              error={Boolean(addressError)}
              style={{ minHeight: 76 }}
            />
          </Field>
          <View style={{ gap: 7 }}>
            <Text style={{ fontSize: 12.5, fontWeight: '700', color: c.muted }}>Staff preference</Text>
            <Chips options={staffPreferences} value={staffPreference} onChange={setStaffPreference} />
          </View>
        </Card>
      </View>

      <SectionLabel>3 · Payment method</SectionLabel>
      <View style={{ gap: 10 }}>
        {methods.map((m) => {
          const active = paymentMethod === m.key;
          return (
            <Pressable
              key={m.key}
              onPress={() => {
                setPaymentMethod(m.key);
                if (error) setError('');
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              style={({ pressed }) => ({
                borderWidth: active ? 2 : 1,
                borderColor: active ? c.primary : c.border,
                backgroundColor: active ? c.primarySoft : c.surface,
                borderRadius: 16,
                padding: 13,
                gap: 10,
                opacity: pressed ? 0.9 : 1,
              })}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Ionicons
                  name={active ? 'radio-button-on' : 'radio-button-off'}
                  size={20}
                  color={active ? c.primary : c.faint}
                />
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 12,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: active ? c.surface : c.surface3,
                  }}
                >
                  <Ionicons name={m.icon} size={18} color={active ? c.primary : c.muted} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14.5, fontWeight: '800', color: c.text }}>{m.label}</Text>
                  <Text style={{ fontSize: 12, color: c.muted, marginTop: 1, lineHeight: 16 }}>{m.hint}</Text>
                </View>
              </View>

              {active && m.key === 'UPI' ? (
                <Field label="UPI ID" hint="Example: yourname@upi. A payment reference is generated instantly.">
                  <Input
                    value={upiId}
                    onChangeText={(v) => {
                      setUpiId(v);
                      if (error) setError('');
                    }}
                    placeholder="yourname@upi"
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                  />
                </Field>
              ) : null}

              {active && m.key === 'Card' ? (
                <View style={{ gap: 10 }}>
                  <Field label="Card number">
                    <Input
                      value={cardNumber}
                      onChangeText={(v) => {
                        setCardNumber(formatCardNumber(v));
                        if (error) setError('');
                      }}
                      placeholder="4111 1111 1111 1111"
                      keyboardType="number-pad"
                      maxLength={19}
                    />
                  </Field>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <Field label="Expiry (MM/YY)" style={{ flex: 1 }}>
                      <Input
                        value={cardExpiry}
                        onChangeText={(v) => {
                          setCardExpiry(formatExpiry(v));
                          if (error) setError('');
                        }}
                        placeholder="12/29"
                        keyboardType="number-pad"
                        maxLength={5}
                      />
                    </Field>
                    <Field label="CVV" style={{ flex: 1 }}>
                      <Input
                        value={cardCvv}
                        onChangeText={(v) => {
                          setCardCvv(digitsOnly(v).slice(0, 4));
                          if (error) setError('');
                        }}
                        placeholder="123"
                        keyboardType="number-pad"
                        secureTextEntry
                        maxLength={4}
                      />
                    </Field>
                  </View>
                  <Text style={{ fontSize: 11.5, color: c.faint, lineHeight: 16 }}>
                    Only the last 4 digits are stored. This is a demo checkout — no real money is charged.
                  </Text>
                </View>
              ) : null}

              {active && m.key === 'Wallet' ? (
                <Text style={{ fontSize: 12.5, color: c.muted, lineHeight: 18 }}>
                  Paid instantly from your AarogyaNest Wallet. A payment reference is generated right away.
                </Text>
              ) : null}

              {active && m.key === 'Cash After Service' ? (
                <Text style={{ fontSize: 12.5, color: c.amber, lineHeight: 18, fontWeight: '600' }}>
                  Pay cash directly to the staff after the visit. The booking is confirmed now and payment stays pending until collected.
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>

      <SectionLabel>4 · Fare summary</SectionLabel>
      <Card style={{ gap: 9, padding: 14 }}>
        <KV k="Service price" v={inr(service.price)} />
        <KV k="Platform fee" v={inr(platformFee)} />
        <View style={{ height: 1, backgroundColor: c.border, marginVertical: 1 }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ fontSize: 14.5, fontWeight: '800', color: c.text }}>Total payable</Text>
          <Text style={{ fontSize: 21, fontWeight: '800', color: c.text }}>{inr(total)}</Text>
        </View>
        {selectedDay ? (
          <Text style={{ fontSize: 12, color: c.muted }}>
            For {fmtDay(date)} at {time} · {service.duration}
          </Text>
        ) : null}
      </Card>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, justifyContent: 'center', paddingBottom: 4 }}>
        <Ionicons name="shield-checkmark-outline" size={14} color={c.faint} />
        <Text style={{ fontSize: 11.5, color: c.faint }}>Your payment details are never shared with staff.</Text>
      </View>
    </Screen>
  );
}

/* ---------------------------------------------------------- booking success */

export function BookingSuccessScreen({ params = {} }) {
  const { booking } = params;
  const { c } = useTheme();
  const nav = useNav();
  const gt = toneColors(c, 'green');

  if (!booking) {
    return (
      <Screen>
        <Header title="Booking" right={<ThemeButton />} />
        <EmptyState
          icon="calendar-outline"
          title="Booking details unavailable"
          text="Open My Bookings to see your latest visits."
          action={<Button title="Go to My Bookings" size="sm" full={false} onPress={() => nav.reset('Bookings')} />}
        />
      </Screen>
    );
  }

  const isCash = booking.paymentMethod === 'Cash After Service';

  return (
    <Screen contentStyle={{ gap: 14 }}>
      <View style={{ alignItems: 'center', gap: 8, paddingTop: 22 }}>
        <View
          style={{
            width: 80,
            height: 80,
            borderRadius: 40,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: gt.bg,
          }}
        >
          <Ionicons name="checkmark-circle" size={54} color={gt.fg} />
        </View>
        <Text style={{ fontSize: 23, fontWeight: '800', color: c.text, letterSpacing: -0.3 }}>Booking confirmed!</Text>
        <Text style={{ fontSize: 13.5, color: c.muted, textAlign: 'center', lineHeight: 20, maxWidth: 300 }}>
          Your {booking.serviceName} visit is scheduled for {fmtDay(booking.date)} at {booking.time}.
        </Text>
        <Badge tone="green" dot style={{ alignSelf: 'center' }}>
          {booking.code}
        </Badge>
      </View>

      <Card style={{ gap: 10 }}>
        <KV k="Booking code" v={booking.code} strong />
        <KV k="Service" v={booking.serviceName} />
        <KV k="Date & time" v={`${fmtDay(booking.date)} · ${booking.time}`} />
        <KV k="Address" v={booking.address} />
        <KV k="Staff preference" v={booking.staffPreference || 'Any'} />
        <KV k="Status" v={booking.status} />
      </Card>

      <Card style={{ gap: 8 }}>
        <SectionLabel style={{ marginTop: 0 }}>Payment</SectionLabel>
        <PaymentSummary booking={booking} c={c} />
        {isCash ? (
          <Text style={{ fontSize: 12, color: c.muted, lineHeight: 18 }}>
            Please keep {inr(booking.total)} ready in cash for the staff after the service is completed.
          </Text>
        ) : null}
      </Card>

      <View style={{ gap: 10, marginTop: 4 }}>
        <Button
          title="View booking & track"
          icon="navigate-outline"
          size="lg"
          onPress={() => nav.replace('BookingDetail', { bookingId: booking.id, booking })}
        />
        <Button title="Back to home" variant="outline" icon="home-outline" onPress={() => nav.reset('CustomerHome')} />
      </View>
    </Screen>
  );
}
