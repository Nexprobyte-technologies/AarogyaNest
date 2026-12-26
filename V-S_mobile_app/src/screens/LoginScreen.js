import React, { useMemo, useRef, useState } from 'react';
import { APP_MODE } from '../appMode.js';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Text } from '../components/LocalizedText.jsx';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api/client.js';
import { useAuth } from '../auth/AuthContext.js';
import { useNav } from '../navigation/NavContext.js';
import { useTheme } from '../theme/ThemeContext.js';
import { toneColors } from '../lib/format.js';
import { useLoad } from '../lib/useLoad.js';
import {
  Button,
  Card,
  ErrorBox,
  Field,
  Header,
  Input,
  LinkText,
  Screen,
  SectionLabel,
  ThemeButton,
} from '../components/UI.jsx';

const PORTAL_META = {
  customer: {
    title: 'Customer sign in',
    subtitle: 'Welcome back — book care and track every visit.',
    icon: 'home-outline',
    tone: 'green',
    demoLabel: 'Customer App',
    carouselLabel: 'Book and track care',
  },
  vendor: {
    title: 'Vendor partner sign in',
    subtitle: 'Manage bookings, staff, earnings and your subscription.',
    icon: 'storefront-outline',
    tone: 'blue',
    demoLabel: 'Vendor',
    carouselLabel: 'Manage your services',
  },
  staff: {
    title: 'Staff partner sign in',
    subtitle: 'View your duties, available work and patient reports.',
    icon: 'medkit-outline',
    tone: 'violet',
    demoLabel: 'Staff',
    carouselLabel: 'View your care duties',
  },
};

const PORTAL_KEYS = Object.keys(PORTAL_META).filter((key) => APP_MODE === 'partner' ? key !== 'customer' : key === 'customer');

export default function LoginScreen({ params = {} }) {
  const initialPortal = PORTAL_KEYS.includes(params.portal) ? params.portal : PORTAL_KEYS[0];
  const [portal, setPortal] = useState(initialPortal);
  const meta = PORTAL_META[portal];
  const { c } = useTheme();
  const nav = useNav();
  const { login } = useAuth();
  const roleCarouselRef = useRef(null);
  const { width: screenWidth } = useWindowDimensions();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const roleCardWidth = Math.min(screenWidth - 72, 300);
  const roleCardStride = roleCardWidth + 12;

  const updatePortal = (nextPortal) => {
    if (nextPortal === portal) return;
    setPortal(nextPortal);
    setIdentifier('');
    setPassword('');
    setShowPw(false);
    setError('');
  };

  const selectPortal = (nextPortal) => {
    updatePortal(nextPortal);
    const index = PORTAL_KEYS.indexOf(nextPortal);
    roleCarouselRef.current?.scrollTo({ x: index * roleCardStride, animated: true });
  };

  const {
    data: demos,
    loading: demosLoading,
    error: demosError,
    reload: reloadDemos,
  } = useLoad(() => api('/auth/demo-accounts', { token: null }), []);
  const demo = useMemo(() => {
    if (!Array.isArray(demos)) return null;
    return demos.find((d) => d.label === meta.demoLabel) || null;
  }, [demos, meta.demoLabel]);

  const submit = async (idValue, pwValue, mode = 'form') => {
    if (busy) return;
    const id = String(idValue ?? identifier).trim();
    const pw = String(pwValue ?? password);
    if (!id) {
      setError('Enter your email or phone number.');
      return;
    }
    if (!pw) {
      setError('Enter your password.');
      return;
    }
    setError('');
    setBusy(mode);
    try {
      await login(id, pw, portal);
      // NavProvider automatically switches to the role home once the profile is set.
    } catch (err) {
      setError(err?.message || 'Unable to sign in. Please try again.');
    } finally {
      setBusy('');
    }
  };

  const t = toneColors(c, meta.tone);
  const selectedPortalIndex = PORTAL_KEYS.indexOf(portal);

  return (
    <Screen contentStyle={{ gap: 14 }}>
      <Header title={meta.title} subtitle={meta.subtitle} right={<ThemeButton />} />

      <SectionLabel>Choose your sign-in</SectionLabel>
      <ScrollView
        ref={roleCarouselRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={roleCardStride}
        decelerationRate="fast"
        scrollEnabled={!busy}
        contentOffset={{ x: selectedPortalIndex * roleCardStride, y: 0 }}
        contentContainerStyle={{
          gap: 12,
          paddingHorizontal: Math.max(0, (screenWidth - roleCardWidth) / 2),
        }}
        onMomentumScrollEnd={(event) => {
          const index = Math.max(
            0,
            Math.min(Math.round(event.nativeEvent.contentOffset.x / roleCardStride), PORTAL_KEYS.length - 1),
          );
          updatePortal(PORTAL_KEYS[index]);
        }}
        style={{ marginHorizontal: -16, flexGrow: 0 }}
      >
        {PORTAL_KEYS.map((key) => {
          const option = PORTAL_META[key];
          const selected = key === portal;
          const optionTone = toneColors(c, option.tone);
          return (
            <Pressable
              key={key}
              onPress={() => selectPortal(key)}
              disabled={Boolean(busy)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              style={({ pressed }) => ({
                width: roleCardWidth,
                minHeight: 98,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                padding: 16,
                borderRadius: 20,
                borderWidth: 1.5,
                borderColor: selected ? c.primary : c.border,
                backgroundColor: selected ? c.primarySoft : c.surface,
                opacity: pressed ? 0.84 : 1,
              })}
            >
              <View
                style={{
                  width: 46,
                  height: 46,
                  borderRadius: 15,
                  backgroundColor: optionTone.bg,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name={option.icon} size={22} color={optionTone.fg} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.text, fontSize: 15, fontWeight: '800' }}>{option.demoLabel}</Text>
                <Text style={{ color: c.muted, fontSize: 12.2, marginTop: 4 }}>{option.carouselLabel}</Text>
              </View>
              <Ionicons
                name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                size={21}
                color={selected ? c.primary : c.faint}
              />
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 7, marginTop: -4 }}>
        {PORTAL_KEYS.map((key, index) => (
          <View
            key={key}
            style={{
              width: index === selectedPortalIndex ? 18 : 6,
              height: 6,
              borderRadius: 3,
              backgroundColor: index === selectedPortalIndex ? c.primary : c.border,
            }}
          />
        ))}
      </View>

      <Animated.View key={portal} entering={FadeInDown.springify().damping(18).stiffness(170)}>
        <Card style={{ gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View
              style={{
                width: 42,
                height: 42,
                borderRadius: 14,
                backgroundColor: t.bg,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name={meta.icon} size={21} color={t.fg} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14.5, fontWeight: '800', color: c.text }}>
                {portal === 'customer' ? 'Customer account' : portal === 'vendor' ? 'Vendor partner account' : 'Staff partner account'}
              </Text>
              <Text style={{ fontSize: 12.3, color: c.muted, marginTop: 1 }}>
                {portal === 'staff'
                  ? 'Staff accounts are free — no subscription needed.'
                  : portal === 'vendor'
                    ? 'Vendors need an active subscription to receive bookings.'
                    : 'Your bookings, reports and payments in one place.'}
              </Text>
            </View>
          </View>

          <Field label="Email or phone">
            <Input
              value={identifier}
              onChangeText={(v) => {
                setIdentifier(v);
                if (error) setError('');
              }}
              placeholder={portal === 'customer' ? 'you@example.com or 98765 43210' : `${portal}@aarogyanest.in`}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="username"
              autoComplete="username"
            />
          </Field>

          <Field label="Password">
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Input
                value={password}
                onChangeText={(v) => {
                  setPassword(v);
                  if (error) setError('');
                }}
                placeholder="Enter your password"
                secureTextEntry={!showPw}
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="password"
                autoComplete="password"
                style={{ flex: 1 }}
                onSubmitEditing={() => submit()}
                returnKeyType="done"
              />
              <Pressable
                onPress={() => setShowPw((v) => !v)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={showPw ? 'Hide password' : 'Show password'}
                style={({ pressed }) => ({
                  width: 44,
                  height: 46,
                  borderRadius: 12,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderWidth: 1,
                  borderColor: c.border,
                  backgroundColor: c.surface2,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Ionicons name={showPw ? 'eye-off-outline' : 'eye-outline'} size={19} color={c.muted} />
              </Pressable>
            </View>
          </Field>

          {error ? <ErrorBox message={error} /> : null}

          <Button
            title="Sign in"
            icon="log-in-outline"
            onPress={() => submit()}
            loading={busy === 'form'}
            disabled={busy !== ''}
          />
        </Card>

        <SectionLabel>Demo account</SectionLabel>
        {demo ? (
          <Card
            onPress={() => submit(demo.email, demo.password, 'demo')}
            tint={c.surface2}
            style={{ padding: 14, opacity: busy && busy !== 'demo' ? 0.6 : 1 }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 13,
                  backgroundColor: c.primarySoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="sparkles-outline" size={19} color={c.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13.5, fontWeight: '800', color: c.text }}>
                  {busy === 'demo' ? 'Signing in…' : 'Tap to sign in with the demo account'}
                </Text>
                <Text style={{ fontSize: 12.3, color: c.muted, marginTop: 2 }}>
                  {demo.email} · {demo.password}
                </Text>
              </View>
              <Ionicons name="arrow-forward-circle" size={26} color={c.primary} />
            </View>
          </Card>
        ) : demosError ? (
          <View style={{ gap: 8 }}>
            <ErrorBox message={demosError} />
            <Pressable
              onPress={reloadDemos}
              accessibilityRole="button"
              accessibilityLabel="Retry loading demo accounts"
              style={({ pressed }) => ({
                alignSelf: 'flex-start',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                paddingVertical: 6,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <Ionicons name="refresh-outline" size={16} color={c.primary} />
              <Text style={{ color: c.primary, fontSize: 13, fontWeight: '700' }}>Retry</Text>
            </Pressable>
          </View>
        ) : demosLoading ? (
          <Text style={{ fontSize: 12.5, color: c.muted }}>Loading demo accounts…</Text>
        ) : (
          <Text style={{ fontSize: 12.5, color: c.muted, lineHeight: 18 }}>
            No demo accounts are currently available from the server.
          </Text>
        )}
      </Animated.View>

      <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 5, marginTop: 4 }}>
        <Text style={{ fontSize: 13, color: c.muted }}>New to Trunestt?</Text>
        <LinkText onPress={() => nav.push('Register', { portal })}>Create an account</LinkText>
      </View>
    </Screen>
  );
}
