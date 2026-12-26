import React, { useEffect, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '../components/LocalizedText.jsx';
import { api } from '../api/client.js';
import { useAuth } from '../auth/AuthContext.js';
import { useNav } from '../navigation/NavContext.js';
import { useTheme } from '../theme/ThemeContext.js';
import { fmtDate } from '../lib/format.js';
import { Avatar, Badge, Button, Card, ErrorBox, Field, Header, Input, Notice, Screen, SectionLabel, ThemeButton, useLocalizedAlert, useToast } from '../components/UI.jsx';

export default function PartnerSettingsScreen() {
  const { c } = useTheme();
  const nav = useNav();
  const localizedAlert = useLocalizedAlert();
  const { user, vendor, staff, logout, updateProfile } = useAuth();
  const { show } = useToast();
  const partnerType = user?.partnerType || user?.partner_type;
  const isVendor = partnerType === 'vendor';
  const displayName = isVendor ? vendor?.ownerName || user?.name : staff?.name || user?.name;
  const heading = isVendor ? vendor?.company || 'Vendor Partner' : staff?.vendorCompany || 'Staff Partner';
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [avatarData, setAvatarData] = useState(undefined);
  const makeForm = () => ({ name: user?.name || '', phone: user?.phone || '', email: user?.email || '', city: user?.city || '', company: vendor?.company || '', services: vendor?.services || '', skill: staff?.skill || '', experience: staff?.experience || '' });
  const [form, setForm] = useState(makeForm);
  useEffect(() => { setForm(makeForm()); setAvatarData(undefined); }, [user, vendor, staff]);
  const set = (key, value) => { setForm((prev) => ({ ...prev, [key]: value })); setError(''); };
  const pickAvatar = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return setError('Allow photo access to choose a profile image.');
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.55, base64: true });
    const asset = result.canceled ? null : result.assets?.[0];
    if (asset?.base64) setAvatarData(`data:${asset.mimeType || 'image/jpeg'};base64,${asset.base64}`);
  };
  const save = async () => {
    if (saving) return;
    if (form.name.trim().length < 2 || form.city.trim().length < 2 || (isVendor && (form.company.trim().length < 2 || form.services.trim().length < 2)) || (!isVendor && (form.skill.trim().length < 2 || !form.experience.trim()))) return setError('Please complete the required account fields.');
    setSaving(true); setError('');
    try {
      const profile = await api('/auth/me', { method: 'PATCH', body: { name: form.name.trim(), phone: form.phone.replace(/\D/g, ''), email: form.email.trim() || null, city: form.city.trim(), ...(isVendor ? { company: form.company.trim(), services: form.services.trim() } : { skill: form.skill.trim(), experience: form.experience.trim() }), ...(avatarData !== undefined ? { avatarData } : {}) } });
      updateProfile(profile); setAvatarData(undefined); setEditing(false); show('Partner profile saved.');
    } catch (err) { setError(err?.message || 'Unable to save your profile.'); }
    finally { setSaving(false); }
  };
  const cancelEdit = () => { setForm(makeForm()); setAvatarData(undefined); setError(''); setEditing(false); };
  const confirmLogout = () => localizedAlert('Sign out?', 'You can sign back in with this partner account anytime.', [{ text: 'Stay signed in', style: 'cancel' }, { text: 'Sign out', style: 'destructive', onPress: () => logout() }]);
  const field = (label, key, options = {}) => <Field label={label} key={key}><Input value={form[key]} onChangeText={(value) => set(key, value)} {...options} /></Field>;

  return <Screen>
    <Header title="Settings" subtitle="Your partner account and app preferences" right={<ThemeButton />} />
    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Pressable onPress={editing ? pickAvatar : undefined} accessibilityRole={editing ? 'button' : undefined}>
        {avatarData || user?.avatarUrl ? <Image source={{ uri: avatarData || user.avatarUrl }} style={{ width: 54, height: 54, borderRadius: 27 }} /> : <Avatar name={displayName || heading} size={54} />}
      </Pressable>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}><Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '800', color: c.text }}>{displayName || 'Partner'}</Text><Text numberOfLines={1} style={{ fontSize: 12.5, color: c.muted }}>{heading}</Text></View>
      <Badge tone={isVendor ? 'blue' : 'violet'}>{isVendor ? 'Vendor' : 'Staff'}</Badge>
    </Card>
    <SectionLabel right={<Button title={editing ? 'Cancel' : 'Edit'} size="sm" variant="outline" icon={editing ? 'close-outline' : 'create-outline'} onPress={editing ? cancelEdit : () => setEditing(true)} full={false} />}>Account details</SectionLabel>
    <Card style={{ gap: 13 }}>
      {editing ? <>
        <Button title="Choose profile photo" size="sm" variant="outline" icon="camera-outline" onPress={pickAvatar} full={false} />
        {field('Full name', 'name', { autoCapitalize: 'words' })}
        {field('Phone', 'phone', { keyboardType: 'phone-pad' })}
        {field('Email', 'email', { keyboardType: 'email-address', autoCapitalize: 'none' })}
        {field('City', 'city', { autoCapitalize: 'words' })}
        {isVendor ? <>{field('Company', 'company')}{field('Services', 'services', { multiline: true })}</> : <>{field('Skill / work type', 'skill')}{field('Experience', 'experience')}</>}
        {error ? <ErrorBox message={error} /> : null}
        <Button title="Save profile" icon="checkmark-circle-outline" onPress={save} loading={saving} />
      </> : <>
        <DetailRow label="Full name" value={displayName} c={c} /><DetailRow label="Email" value={user?.email} c={c} /><DetailRow label="Phone" value={user?.phone} c={c} /><DetailRow label="City" value={user?.city || (isVendor ? vendor?.city : staff?.city)} c={c} />
        <View style={{ height: 1, backgroundColor: c.border }} />
        {isVendor ? <><DetailRow label="Company" value={vendor?.company} c={c} /><DetailRow label="Services" value={vendor?.services} c={c} /><DetailRow label="Account status" value={vendor?.status} c={c} /><DetailRow label="Plan" value={vendor?.plan} c={c} /><DetailRow label="Plan valid until" value={vendor?.subscriptionExpiresAt ? fmtDate(vendor.subscriptionExpiresAt) : null} c={c} /></> : <><DetailRow label="Skill" value={staff?.skill} c={c} /><DetailRow label="Experience" value={staff?.experience} c={c} /><DetailRow label="Account status" value={staff?.status || (staff?.available ? 'Available' : 'On Duty')} c={c} /><DetailRow label="Assigned vendor" value={staff?.vendorCompany || 'Independent'} c={c} /></>}
      </>}
    </Card>
    <SectionLabel>Preferences and partner tools</SectionLabel>
    <Card style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Ionicons name="color-palette-outline" size={20} color={c.primary} /><Text style={{ flex: 1, fontSize: 13.5, fontWeight: '700', color: c.text }}>Appearance</Text><ThemeButton /></View>
      {isVendor ? <Button title="Manage subscription" variant="outline" icon="card-outline" onPress={() => nav.push('VendorSubscription')} /> : <View style={{ gap: 8 }}><Button title="My reports" variant="outline" icon="document-text-outline" onPress={() => nav.push('StaffReports')} /><Button title="Extra hours" variant="outline" icon="time-outline" onPress={() => nav.push('StaffExtraHours')} /></View>}
    </Card>
    <Notice tone="blue" icon="shield-checkmark-outline" title="Account managed in the admin panel" text={isVendor ? 'Your vendor profile, approval status and subscription are shared with the Trunestt admin panel.' : 'Your staff profile and assigned vendor details are shared with the Trunestt admin panel.'} />
    <Button title="Sign out" variant="outline" icon="log-out-outline" onPress={confirmLogout} />
  </Screen>;
}

function DetailRow({ label, value, c }) {
  return <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}><Text style={{ fontSize: 12.5, color: c.muted, flex: 1 }}>{label}</Text><Text style={{ fontSize: 13, color: c.text, fontWeight: '700', textAlign: 'right', flex: 1.4 }}>{value || 'Not added'}</Text></View>;
}
