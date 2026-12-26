import React from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '../components/LocalizedText.jsx';
import { useAuth } from '../auth/AuthContext.js';
import { useNav } from '../navigation/NavContext.js';
import { useTheme } from '../theme/ThemeContext.js';
import { fmtDate } from '../lib/format.js';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Header,
  Notice,
  Screen,
  SectionLabel,
  ThemeButton,
  useLocalizedAlert,
} from '../components/UI.jsx';

function DetailRow({ label, value, c }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
      <Text style={{ fontSize: 12.5, color: c.muted, flex: 1 }}>{label}</Text>
      <Text style={{ fontSize: 13, color: c.text, fontWeight: '700', textAlign: 'right', flex: 1.4 }}>{value || 'Not added'}</Text>
    </View>
  );
}

export default function PartnerSettingsScreen() {
  const { c } = useTheme();
  const nav = useNav();
  const localizedAlert = useLocalizedAlert();
  const { user, vendor, staff, logout } = useAuth();
  const partnerType = user?.partnerType || user?.partner_type;
  const isVendor = partnerType === 'vendor';
  const displayName = isVendor ? vendor?.ownerName || user?.name : staff?.name || user?.name;
  const heading = isVendor ? vendor?.company || 'Vendor Partner' : staff?.vendorCompany || 'Staff Partner';

  const confirmLogout = () => {
    localizedAlert('Sign out?', 'You can sign back in with this partner account anytime.', [
      { text: 'Stay signed in', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => logout() },
    ]);
  };

  return (
    <Screen>
      <Header title="Settings" subtitle="Your partner account and app preferences" />

      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Avatar name={displayName || heading} size={50} />
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '800', color: c.text }}>{displayName || 'Partner'}</Text>
          <Text numberOfLines={1} style={{ fontSize: 12.5, color: c.muted }}>{heading}</Text>
        </View>
        <Badge tone={isVendor ? 'blue' : 'violet'}>{isVendor ? 'Vendor' : 'Staff'}</Badge>
      </Card>

      <SectionLabel>Account details</SectionLabel>
      <Card style={{ gap: 13 }}>
        <DetailRow label="Full name" value={displayName} c={c} />
        <DetailRow label="Email" value={user?.email} c={c} />
        <DetailRow label="Phone" value={user?.phone} c={c} />
        <DetailRow label="City" value={user?.city || (isVendor ? vendor?.city : staff?.city)} c={c} />
        {isVendor ? (
          <>
            <View style={{ height: 1, backgroundColor: c.border }} />
            <DetailRow label="Company" value={vendor?.company} c={c} />
            <DetailRow label="Services" value={vendor?.services} c={c} />
            <DetailRow label="Account status" value={vendor?.status} c={c} />
            <DetailRow label="Plan" value={vendor?.plan} c={c} />
            <DetailRow label="Plan valid until" value={vendor?.subscriptionExpiresAt ? fmtDate(vendor.subscriptionExpiresAt) : null} c={c} />
          </>
        ) : (
          <>
            <View style={{ height: 1, backgroundColor: c.border }} />
            <DetailRow label="Skill" value={staff?.skill} c={c} />
            <DetailRow label="Experience" value={staff?.experience} c={c} />
            <DetailRow label="Account status" value={staff?.status || (staff?.available ? 'Available' : 'On Duty')} c={c} />
            <DetailRow label="Assigned vendor" value={staff?.vendorCompany || 'Independent'} c={c} />
          </>
        )}
      </Card>

      <SectionLabel>Preferences and partner tools</SectionLabel>
      <Card style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Ionicons name="color-palette-outline" size={20} color={c.primary} />
          <Text style={{ flex: 1, fontSize: 13.5, fontWeight: '700', color: c.text }}>Appearance</Text>
          <ThemeButton />
        </View>
        {isVendor ? (
          <Button title="Manage subscription" variant="outline" icon="card-outline" onPress={() => nav.push('VendorSubscription')} />
        ) : (
          <View style={{ gap: 8 }}>
            <Button title="My reports" variant="outline" icon="document-text-outline" onPress={() => nav.push('StaffReports')} />
            <Button title="Extra hours" variant="outline" icon="time-outline" onPress={() => nav.push('StaffExtraHours')} />
          </View>
        )}
      </Card>

      {isVendor ? (
        <Notice tone="blue" icon="shield-checkmark-outline" title="Account managed in the admin panel" text="Your vendor profile, approval status and subscription are shared with the Trunestt admin panel." />
      ) : (
        <Notice tone="blue" icon="shield-checkmark-outline" title="Account managed in the admin panel" text="Your staff profile and assigned vendor details are shared with the Trunestt admin panel." />
      )}

      <Button title="Sign out" variant="outline" icon="log-out-outline" onPress={confirmLogout} />
    </Screen>
  );
}
