import React, { useState } from 'react';
import { APP_MODE } from '../appMode.js';
import { View } from 'react-native';
import { Text } from '../components/LocalizedText.jsx';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../auth/AuthContext.js';
import { useTheme } from '../theme/ThemeContext.js';
import { digitsOnly } from '../lib/format.js';
import {
  Button,
  Card,
  Chips,
  ErrorBox,
  Field,
  Header,
  Input,
  LinkText,
  Notice,
  Screen,
  SectionLabel,
  ThemeButton,
} from '../components/UI.jsx';
import { useNav } from '../navigation/NavContext.js';

const TYPE_META = {
  customer: {
    title: 'Customer account',
    note: 'Book MedAlpha home healthcare, Clean Care and Physio Care visits at home.',
    color: 'green',
    icon: 'home-outline',
  },
  vendor: {
    title: 'Vendor partner account',
    note: 'After signing up, choose a subscription plan. New vendor accounts are reviewed by the Trunestt admin.',
    color: 'blue',
    icon: 'storefront-outline',
  },
  staff: {
    title: 'Staff partner account',
    note: 'Staff accounts are always free — no subscription is ever needed. Accept open work and manage your duties.',
    color: 'violet',
    icon: 'medkit-outline',
  },
};

const FORM_TYPES = Object.keys(TYPE_META).filter((type) => APP_MODE === 'partner' ? type !== 'customer' : type === 'customer');
const DEFAULT_TYPE = FORM_TYPES[0];
const SKILL_SUGGESTIONS = ['Home Care', 'Nursing', 'Physiotherapy', 'Cleaning', 'Elder Care'];
const EXP_SUGGESTIONS = ['6 months', '1 yr', '2 yrs', '5 yrs'];

export default function RegisterScreen({ params = {} }) {
  const initialType = FORM_TYPES.includes(params.portal) ? params.portal : DEFAULT_TYPE;
  const { c } = useTheme();
  const nav = useNav();
  const { register } = useAuth();

  const [form, setForm] = useState({
    type: initialType,
    name: '',
    phone: '',
    email: '',
    password: '',
    confirm: '',
    company: '',
    city: '',
    services: 'MedAlpha Home Healthcare',
    skill: 'Home Care',
    experience: '1 yr',
  });
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (error) setError('');
  };

  const meta = TYPE_META[form.type] || TYPE_META.customer;

  const submit = async () => {
    if (busy) return;
    const name = form.name.trim();
    const phoneDigits = digitsOnly(form.phone);
    const email = form.email.trim();
    if (name.length < 2) {
      setError('Enter your full name.');
      return;
    }
    if (phoneDigits.length < 10 || phoneDigits.length > 15) {
      setError('Enter a valid phone number (at least 10 digits).');
      return;
    }
    if (email && !/^\S+@\S+\.\S{2,}$/.test(email)) {
      setError('Enter a valid email address, or leave it blank.');
      return;
    }
    if (form.password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (form.password !== form.confirm) {
      setError('Passwords do not match.');
      return;
    }
    if (form.type === 'vendor' && form.company.trim().length < 2) {
      setError('Enter your company / agency name.');
      return;
    }

    const payload = {
      role: form.type === 'customer' ? 'customer' : 'partner',
      name,
      phone: phoneDigits,
      password: form.password,
      email: email || undefined,
      city: form.city.trim() || undefined,
    };
    if (form.type !== 'customer') payload.partnerType = form.type;
    if (form.type === 'vendor') {
      payload.company = form.company.trim();
      payload.services = form.services.trim() || undefined;
    }
    if (form.type === 'staff') {
      payload.skill = form.skill.trim() || undefined;
      payload.experience = form.experience.trim() || undefined;
    }

    setBusy(true);
    setError('');
    try {
      await register(payload);
      // NavProvider opens the correct home screen as soon as the session is set.
    } catch (err) {
      setError(err?.message || 'Unable to create your account. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen contentStyle={{ gap: 14 }}>
      <Header
        title={APP_MODE === 'partner' ? 'Create your partner account' : 'Create your account'}
        subtitle={APP_MODE === 'partner' ? 'Join Trunestt as a vendor or staff partner' : 'Join Trunestt as a customer'}
        right={<ThemeButton />}
      />

      <SectionLabel>I am signing up as</SectionLabel>
      <Chips
        options={[
          ...FORM_TYPES.map((type) => ({
            value: type,
            label: type === 'customer' ? 'Customer' : type === 'vendor' ? 'Vendor Partner' : 'Staff Partner',
            icon: type === 'customer' ? 'home-outline' : type === 'vendor' ? 'storefront-outline' : 'medkit-outline',
          })),
        ]}
        value={form.type}
        onChange={(v) => set('type', v)}
      />

      <Notice tone={meta.color} icon={meta.icon} title={meta.title} text={meta.note} />

      <Card style={{ gap: 12 }}>
        <Field label="Full name" required>
          <Input
            value={form.name}
            onChangeText={(v) => set('name', v)}
            placeholder="e.g. Meena Raman"
            autoCapitalize="words"
          />
        </Field>

        <Field label="Phone number" required hint="10-digit mobile number. Used to sign in.">
          <Input
            value={form.phone}
            onChangeText={(v) => set('phone', v)}
            placeholder="98765 43210"
            keyboardType="phone-pad"
            maxLength={18}
          />
        </Field>

        <Field label="Email" hint="Optional — you can sign in with your phone number instead.">
          <Input
            value={form.email}
            onChangeText={(v) => set('email', v)}
            placeholder="you@example.com"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
          />
        </Field>

        <Field label="City">
          <Input
            value={form.city}
            onChangeText={(v) => set('city', v)}
            placeholder="e.g. Tiruppur"
            autoCapitalize="words"
          />
        </Field>

        {form.type === 'vendor' ? (
          <>
            <Field label="Company / agency name" required>
              <Input
                value={form.company}
                onChangeText={(v) => set('company', v)}
                placeholder="e.g. Nila Home Care"
                autoCapitalize="words"
              />
            </Field>
            <Field label="Services offered">
              <Input
                value={form.services}
                onChangeText={(v) => set('services', v)}
                placeholder="MedAlpha Home Healthcare"
              />
            </Field>
          </>
        ) : null}

        {form.type === 'staff' ? (
          <>
            <Field label="Skill / role">
              <Input value={form.skill} onChangeText={(v) => set('skill', v)} placeholder="Home Care" />
              <View style={{ marginTop: 8 }}>
                <Chips options={SKILL_SUGGESTIONS} value={form.skill} onChange={(v) => set('skill', v)} />
              </View>
            </Field>
            <Field label="Experience">
              <Input value={form.experience} onChangeText={(v) => set('experience', v)} placeholder="1 yr" />
              <View style={{ marginTop: 8 }}>
                <Chips options={EXP_SUGGESTIONS} value={form.experience} onChange={(v) => set('experience', v)} />
              </View>
            </Field>
          </>
        ) : null}
      </Card>

      <Card style={{ gap: 12 }}>
        <Field label="Password" required hint="At least 6 characters.">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Input
              value={form.password}
              onChangeText={(v) => set('password', v)}
              placeholder="Create a password"
              secureTextEntry={!showPw}
              autoCapitalize="none"
              autoCorrect={false}
              style={{ flex: 1 }}
            />
            <Button
              title={showPw ? 'Hide' : 'Show'}
              variant="outline"
              size="sm"
              full={false}
              icon={showPw ? 'eye-off-outline' : 'eye-outline'}
              onPress={() => setShowPw((v) => !v)}
              style={{ height: 46 }}
            />
          </View>
        </Field>
        <Field label="Confirm password" required>
          <Input
            value={form.confirm}
            onChangeText={(v) => set('confirm', v)}
            placeholder="Re-enter your password"
            secureTextEntry={!showPw}
            autoCapitalize="none"
            autoCorrect={false}
            onSubmitEditing={submit}
            returnKeyType="done"
          />
        </Field>
      </Card>

      {error ? <ErrorBox message={error} /> : null}

      <Button
        title={busy ? 'Creating account…' : form.type === 'vendor' ? 'Create vendor account' : 'Create account'}
        icon="person-add-outline"
        size="lg"
        onPress={submit}
        loading={busy}
        disabled={busy}
      />

      <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 5 }}>
        <Text style={{ fontSize: 13, color: c.muted }}>Already have an account?</Text>
        <LinkText onPress={() => (nav.canGoBack ? nav.goBack() : nav.reset('Landing'))}>Sign in</LinkText>
      </View>
    </Screen>
  );
}
