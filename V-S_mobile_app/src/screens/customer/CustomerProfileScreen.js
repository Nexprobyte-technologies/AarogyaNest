import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Text } from '../../components/LocalizedText.jsx';
import { api } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.js';
import { CustomerTabs } from '../../components/BookingBits.jsx';
import {
  Button,
  Card,
  ErrorBox,
  Field,
  Header,
  Input,
  Notice,
  Screen,
  SectionLabel,
  ThemeButton,
  useToast,
} from '../../components/UI.jsx';
import { digitsOnly } from '../../lib/format.js';
import { useTheme } from '../../theme/ThemeContext.js';

const profileForm = (user) => ({
  name: user?.name || '',
  phone: user?.phone || '',
  email: user?.email || '',
  city: user?.city || '',
  address: user?.address || '',
});

export default function CustomerProfileScreen() {
  const { c } = useTheme();
  const { user, updateProfile } = useAuth();
  const { show } = useToast();
  const [form, setForm] = useState(() => profileForm(user));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => setForm(profileForm(user)), [user]);

  const set = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setError('');
  };

  const save = async () => {
    if (saving) return;
    const name = form.name.trim();
    const phone = digitsOnly(form.phone);
    const email = form.email.trim();
    const city = form.city.trim();
    const address = form.address.trim();

    if (name.length < 2) return setError('Enter your full name.');
    if (phone.length < 10 || phone.length > 15) return setError('Enter a valid phone number.');
    if (email && !/^\S+@\S+\.\S{2,}$/.test(email)) return setError('Enter a valid email address.');
    if (city.length < 2) return setError('Enter your city.');

    setSaving(true);
    setError('');
    try {
      const profile = await api('/auth/me', {
        method: 'PATCH',
        body: { name, phone, email: email || null, city, address: address || null },
      });
      updateProfile({ user: profile.user });
      setForm(profileForm(profile.user));
      show('Profile saved.');
    } catch (saveError) {
      setError(saveError?.message || 'Unable to save your profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen floatingFooter footer={<CustomerTabs active="profile" />}>
      <Header title="Profile" subtitle="Manage your account and service address" right={<ThemeButton />} />

      <SectionLabel>Personal details</SectionLabel>
      <Card style={{ gap: 13 }}>
        <Field label="Full name" required>
          <Input value={form.name} onChangeText={(value) => set('name', value)} autoCapitalize="words" />
        </Field>
        <Field label="Phone number" required hint="Use this number to sign in.">
          <Input
            value={form.phone}
            onChangeText={(value) => set('phone', value)}
            keyboardType="phone-pad"
            maxLength={18}
          />
        </Field>
        <Field label="Email">
          <Input
            value={form.email}
            onChangeText={(value) => set('email', value)}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
          />
        </Field>
        <Field label="City" required>
          <Input value={form.city} onChangeText={(value) => set('city', value)} autoCapitalize="words" />
        </Field>
      </Card>

      <SectionLabel>Service address</SectionLabel>
      <Card style={{ gap: 10 }}>
        <Field
          label="Full address"
          hint="Add your house / flat, street, area and landmark. This will prefill future bookings."
        >
          <Input
            value={form.address}
            onChangeText={(value) => set('address', value)}
            placeholder="e.g. 12, Anna Nagar, Avanashi, Tiruppur - 641654"
            multiline
            style={{ minHeight: 88 }}
          />
        </Field>
        {!form.address.trim() ? (
          <Notice
            tone="blue"
            icon="information-circle-outline"
            text="A complete service address is needed before confirming a booking."
          />
        ) : null}
      </Card>

      {error ? <ErrorBox message={error} /> : null}
      <Button title="Save profile" icon="checkmark-circle-outline" onPress={save} loading={saving} />
      <View style={{ alignItems: 'center' }}>
        <Text style={{ color: c.faint, fontSize: 11.5 }}>Your profile changes are saved securely to your account.</Text>
      </View>
    </Screen>
  );
}
