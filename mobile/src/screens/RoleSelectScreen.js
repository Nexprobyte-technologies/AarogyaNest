import React, { useState } from 'react';
import { APP_MODE } from '../appMode.js';
import { Pressable, View } from 'react-native';
import { Text } from '../components/LocalizedText.jsx';
import { Ionicons } from '@expo/vector-icons';
import {
  api,
  defaultApiBase,
  getApiBase,
  normalizeBase,
  resetApiBase,
  setApiBase,
} from '../api/client.js';
import { useTheme } from '../theme/ThemeContext.js';
import { useNav } from '../navigation/NavContext.js';
import { toneColors } from '../lib/format.js';
import {
  Button,
  Card,
  Field,
  IconButton,
  Input,
  LinkText,
  ModalSheet,
  Notice,
  Screen,
  SectionLabel,
  ThemeButton,
  useToast,
} from '../components/UI.jsx';

const PORTALS = [
  {
    key: 'customer',
    title: 'Customer',
    icon: 'home-outline',
    tone: 'green',
    text: 'Book MedAlpha home healthcare, Clean Care and Physio Care at home.',
  },
  {
    key: 'vendor',
    title: 'Vendor Partner',
    icon: 'storefront-outline',
    tone: 'blue',
    text: 'Manage bookings, assign staff, track earnings and your subscription.',
  },
  {
    key: 'staff',
    title: 'Staff Partner',
    icon: 'medkit-outline',
    tone: 'violet',
    text: 'Accept available work, manage duties and submit patient reports.',
  },
].filter((portal) => APP_MODE === 'partner' ? portal.key !== 'customer' : portal.key === 'customer');

const HERO_PILLS = [
  { icon: 'volume-high-outline', label: '6-language voice help' },
  { icon: 'shield-checkmark-outline', label: 'Verified partners' },
  { icon: 'card-outline', label: 'UPI · Card · Cash · Wallet' },
];

export default function RoleSelectScreen({ params = {} }) {
  const { c } = useTheme();
  const nav = useNav();
  const { show } = useToast();
  const mode = params.mode === 'register' ? 'register' : 'login';

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [base, setBase] = useState(getApiBase());
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);

  const openSettings = () => {
    setBase(getApiBase());
    setTestResult(null);
    setSettingsOpen(true);
  };

  const testAndSave = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const candidate = normalizeBase(base);
      if (!candidate) throw new Error('Enter your server address, for example http://192.168.1.5:4000/api');
      await api('/health', { token: null, baseUrl: candidate });
      const saved = await setApiBase(candidate);
      setBase(saved);
      setTestResult({ ok: true, text: `Connected to the Trunestt API at ${saved}` });
      show('Server connected and saved.');
    } catch (err) {
      setTestResult({ ok: false, text: err?.message || 'Could not reach that server.' });
    } finally {
      setTesting(false);
    }
  };

  const resetServer = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const saved = await resetApiBase();
      setBase(saved);
      setTestResult({ ok: true, text: `Reset to ${defaultApiBase()}` });
    } finally {
      setTesting(false);
    }
  };

  return (
    <Screen contentStyle={{ gap: 18 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {nav.canGoBack ? (
          <IconButton name="arrow-back" onPress={() => nav.goBack()} accessibilityLabel="Back to landing page" />
        ) : null}
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: 14,
            backgroundColor: c.primary,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="heart" size={22} color={c.onPrimary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 19, fontWeight: '800', color: c.text, letterSpacing: -0.3 }}>Trunestt</Text>
          <Text style={{ fontSize: 12, color: c.muted }}>{APP_MODE === 'partner' ? 'Partner workspace' : 'Care at home, on your terms'}</Text>
        </View>
        <ThemeButton />
      </View>

      <View
        style={{
          backgroundColor: c.brand,
          borderRadius: 24,
          padding: 20,
          overflow: 'hidden',
          gap: 10,
        }}
      >
        <View
          style={{
            position: 'absolute',
            width: 150,
            height: 150,
            borderRadius: 75,
            backgroundColor: 'rgba(255,255,255,0.06)',
            right: -44,
            top: -54,
          }}
        />
        <View
          style={{
            position: 'absolute',
            width: 90,
            height: 90,
            borderRadius: 45,
            backgroundColor: 'rgba(255,255,255,0.05)',
            right: 34,
            bottom: -44,
          }}
        />
        <Text style={{ fontSize: 12, fontWeight: '800', color: '#7EE8C0', letterSpacing: 1 }}>
          {APP_MODE === 'partner' ? 'VENDOR · STAFF · CARE PARTNERS' : 'HOME HEALTH · CLEAN CARE · PHYSIO'}
        </Text>
        <Text style={{ fontSize: 26, fontWeight: '800', color: '#FFFFFF', lineHeight: 32, letterSpacing: -0.5 }}>
          {APP_MODE === 'partner' ? <>Your work,{'\n'}made simpler.</> : <>Care at home,{'\n'}booked in minutes.</>}
        </Text>
        <Text style={{ fontSize: 13.5, color: 'rgba(255,255,255,0.82)', lineHeight: 20 }}>
          {APP_MODE === 'partner'
            ? 'Manage your services, bookings, staff or care duties in one partner workspace.'
            : 'Book trusted MedAlpha nursing, professional cleaning and physiotherapy visits — and track every step live.'
          }
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
          {HERO_PILLS.map((pill) => (
            <View
              key={pill.label}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                backgroundColor: 'rgba(255,255,255,0.12)',
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 99,
              }}
            >
              <Ionicons name={pill.icon} size={13} color="#A7F3D0" />
              <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#FFFFFF' }}>{pill.label}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={{ gap: 10 }}>
        <SectionLabel>{mode === 'register' ? 'Get started · choose your portal' : 'Sign in · choose your portal'}</SectionLabel>
        {PORTALS.map((portal) => {
          const t = toneColors(c, portal.tone);
          return (
            <Card
              key={portal.key}
              onPress={() => nav.push(mode === 'register' ? 'Register' : 'Login', { portal: portal.key })}
              style={{ padding: 14 }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View
                  style={{
                    width: 46,
                    height: 46,
                    borderRadius: 15,
                    backgroundColor: t.bg,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name={portal.icon} size={23} color={t.fg} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 15.5, fontWeight: '800', color: c.text }}>{portal.title}</Text>
                  <Text style={{ fontSize: 12.5, color: c.muted, lineHeight: 17, marginTop: 2 }}>{portal.text}</Text>
                </View>
                <Ionicons name="chevron-forward" size={19} color={c.faint} />
              </View>
            </Card>
          );
        })}
      </View>

      {mode === 'register' ? (
        <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 5, marginTop: 2 }}>
          <Text style={{ fontSize: 13, color: c.muted }}>Already have an account?</Text>
          <LinkText onPress={() => nav.replace('RoleSelect', { mode: 'login' })} style={{ fontSize: 14 }}>
            Login
          </LinkText>
        </View>
      ) : (
        <View style={{ alignItems: 'center', gap: 6, marginTop: 2 }}>
          <Text style={{ fontSize: 13, color: c.muted }}>New to Trunestt?</Text>
          <LinkText onPress={() => nav.push('Register', { portal: PORTALS[0].key })} style={{ fontSize: 14 }}>
            {APP_MODE === 'partner' ? 'Create a vendor or staff account' : 'Create a customer account'}
          </LinkText>
        </View>
      )}

      <Pressable
        onPress={openSettings}
        accessibilityRole="button"
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: 7,
          alignSelf: 'center',
          paddingHorizontal: 12,
          paddingVertical: 8,
          borderRadius: 12,
          backgroundColor: c.surface,
          borderWidth: 1,
          borderColor: c.border,
          opacity: pressed ? 0.7 : 1,
          maxWidth: '100%',
        })}
      >
        <Ionicons name="globe-outline" size={14} color={c.muted} />
        <Text numberOfLines={1} style={{ fontSize: 11.8, color: c.muted, fontWeight: '600', maxWidth: 260 }}>
          Server · {getApiBase()}
        </Text>
        <Ionicons name="settings-outline" size={13} color={c.muted} />
      </Pressable>

      <ModalSheet
        visible={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="Server settings"
        subtitle="Point the app at your Trunestt backend"
        footer={
          <View style={{ gap: 8 }}>
            <Button title="Test & save" icon="checkmark-circle-outline" onPress={testAndSave} loading={testing} />
            <Button title="Reset to default" variant="outline" icon="refresh-outline" onPress={resetServer} disabled={testing} />
          </View>
        }
      >
        <Field
          label="API base URL"
          hint="Android emulator: http://10.0.2.2:4000/api · iOS simulator / web: http://localhost:4000/api · Physical phone: http://<computer-ip>:4000/api"
        >
          <Input
            value={base}
            onChangeText={setBase}
            placeholder="http://localhost:4000/api"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
          />
        </Field>
        {testResult ? (
          <Notice
            tone={testResult.ok ? 'green' : 'red'}
            icon={testResult.ok ? 'checkmark-circle' : 'alert-circle'}
            title={testResult.ok ? 'Connection successful' : 'Connection failed'}
            text={testResult.text}
          />
        ) : (
          <Notice
            tone="blue"
            icon="information-circle"
            text="Use 10.0.2.2 instead of localhost on the Android emulator, or your computer's Wi-Fi IP when testing on a real phone."
          />
        )}
      </ModalSheet>
    </Screen>
  );
}
