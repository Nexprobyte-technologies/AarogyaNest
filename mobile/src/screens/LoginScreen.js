import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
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
  },
  vendor: {
    title: 'Vendor partner sign in',
    subtitle: 'Manage bookings, staff, earnings and your subscription.',
    icon: 'storefront-outline',
    tone: 'blue',
    demoLabel: 'Vendor',
  },
  staff: {
    title: 'Staff partner sign in',
    subtitle: 'View your duties, available work and patient reports.',
    icon: 'medkit-outline',
    tone: 'violet',
    demoLabel: 'Staff',
  },
};

export default function LoginScreen({ params = {} }) {
  const portal = PORTAL_META[params.portal] ? params.portal : 'customer';
  const meta = PORTAL_META[portal];
  const { c } = useTheme();
  const nav = useNav();
  const { login } = useAuth();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  const { data: demos } = useLoad(() => api('/auth/demo-accounts', { token: null }), []);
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
      await login(id, pw);
      // NavProvider automatically switches to the role home once the profile is set.
    } catch (err) {
      setError(err?.message || 'Unable to sign in. Please try again.');
    } finally {
      setBusy('');
    }
  };

  const t = toneColors(c, meta.tone);

  return (
    <Screen contentStyle={{ gap: 14 }}>
      <Header title={meta.title} subtitle={meta.subtitle} right={<ThemeButton />} />

      <Card style={{ gap: 14, marginTop: 50 }}>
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
      ) : (
        <Text style={{ fontSize: 12.5, color: c.muted, lineHeight: 18 }}>
          Demo accounts are created by the backend seed. Run <Text style={{ fontWeight: '700' }}>npm run db:seed</Text> and refresh.
        </Text>
      )}

      <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 5, marginTop: 4 }}>
        <Text style={{ fontSize: 13, color: c.muted }}>New to AarogyaNest?</Text>
        <LinkText onPress={() => nav.push('Register', { portal })}>Create an account</LinkText>
      </View>
    </Screen>
  );
}
