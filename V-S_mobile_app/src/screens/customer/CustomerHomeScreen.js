import React from 'react';
import { RefreshControl, View } from 'react-native';
import { Text } from '../../components/LocalizedText.jsx';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.js';
import { useNav } from '../../navigation/NavContext.js';
import { useTheme } from '../../theme/ThemeContext.js';
import { categoryIcon, firstName, withAlpha } from '../../lib/format.js';
import { useLoad } from '../../lib/useLoad.js';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBox,
  IconButton,
  Loader,
  Notice,
  Screen,
  SectionLabel,
  ThemeButton,
  useLocalizedAlert,
} from '../../components/UI.jsx';
import { CustomerTabs } from '../../components/BookingBits.jsx';

const STEPS = [
  { icon: 'search-outline', title: 'Choose a service', text: 'MedAlpha, Clean Care or Physio Care' },
  { icon: 'calendar-outline', title: 'Pick date & pay', text: 'UPI, Card, Wallet or cash after service' },
  { icon: 'navigate-outline', title: 'Track live', text: 'Follow every step until it is completed' },
];

export default function CustomerHomeScreen() {
  const { c } = useTheme();
  const nav = useNav();
  const { user, logout } = useAuth();
  const localizedAlert = useLocalizedAlert();

  const { data, loading, refreshing, error, reload, refresh } = useLoad(async () => {
    const [categories, notif] = await Promise.all([
      api('/catalog/categories'),
      api('/notifications?limit=1').catch(() => ({ unread: 0 })),
    ]);
    return { categories: Array.isArray(categories) ? categories : [], unread: notif?.unread || 0 };
  });

  const confirmLogout = () => {
    localizedAlert('Sign out?', 'You can sign back in with your phone or email anytime.', [
      { text: 'Stay signed in', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => logout() },
    ]);
  };

  const categories = data?.categories || [];
  const unread = data?.unread || 0;
  const addressLine = user?.address || user?.city;

  return (
    <Screen
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.primary} colors={[c.primary]} />}
      floatingFooter
      footer={<CustomerTabs active="home" />}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 4 }}>
        <Avatar name={user?.name || 'Customer'} size={42} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontSize: 12.5, color: c.muted, fontWeight: '600' }}>Welcome back</Text>
          <Text numberOfLines={1} style={{ fontSize: 18, fontWeight: '800', color: c.text, letterSpacing: -0.2 }}>
            {user?.name || 'Customer'}
          </Text>
        </View>
        <IconButton
          name="notifications-outline"
          badge={unread}
          onPress={() => nav.push('Notifications')}
          accessibilityLabel="Notifications"
        />
        <ThemeButton />
        <IconButton name="log-out-outline" onPress={confirmLogout} accessibilityLabel="Sign out" />
      </View>

      <View style={{ backgroundColor: c.brand, borderRadius: 22, padding: 18, overflow: 'hidden', gap: 10 }}>
        <View
          style={{
            position: 'absolute',
            width: 130,
            height: 130,
            borderRadius: 65,
            backgroundColor: 'rgba(255,255,255,0.06)',
            right: -36,
            top: -46,
          }}
        />
        <View
          style={{
            position: 'absolute',
            width: 74,
            height: 74,
            borderRadius: 37,
            backgroundColor: 'rgba(255,255,255,0.05)',
            right: 48,
            bottom: -34,
          }}
        />
        <Text style={{ fontSize: 21, fontWeight: '800', color: '#FFFFFF', lineHeight: 27 }}>
          Hello {firstName(user?.name)}, what care do you need today?
        </Text>
        <Text style={{ fontSize: 13, color: 'rgba(255,255,255,0.8)', lineHeight: 19 }}>
          Trusted home healthcare, cleaning and physiotherapy — booked in a few taps.
        </Text>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            backgroundColor: 'rgba(255,255,255,0.1)',
            borderRadius: 12,
            paddingHorizontal: 10,
            paddingVertical: 8,
            marginTop: 2,
          }}
        >
          <Ionicons name="location-outline" size={14} color="#A7F3D0" />
          <Text numberOfLines={1} style={{ fontSize: 12.3, color: '#FFFFFF', flex: 1, fontWeight: '600' }}>
            {addressLine || 'Add your address while booking your first service'}
          </Text>
        </View>
      </View>

      {error ? <ErrorBox message={error} onRetry={reload} /> : null}

      <SectionLabel>Choose a service</SectionLabel>

      {loading && !data ? (
        <Loader label="Loading services…" />
      ) : categories.length === 0 ? (
        <EmptyState
          icon="medical-outline"
          title="No services available"
          text="The Trunestt team is updating the catalogue. Please check back soon."
          action={
            <Button
              title="Refresh"
              variant="outline"
              size="sm"
              full={false}
              icon="refresh-outline"
              onPress={reload}
            />
          }
        />
      ) : (
        <View style={{ gap: 12 }}>
          {categories.map((cat) => {
            const tint = withAlpha(cat.color, 0.16);
            return (
              <Card key={cat.id} onPress={() => nav.push('CategoryGroups', { category: cat })} style={{ padding: 14 }}>
                <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
                  <View
                    style={{
                      width: 50,
                      height: 50,
                      borderRadius: 16,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: tint || c.primarySoft,
                    }}
                  >
                    <Ionicons name={categoryIcon(cat.slug)} size={24} color={cat.color || c.primary} />
                  </View>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={{ fontSize: 16.5, fontWeight: '800', color: c.text, letterSpacing: -0.2 }}>
                      {cat.label}
                    </Text>
                    <Text numberOfLines={2} style={{ fontSize: 12.6, color: c.muted, lineHeight: 17.5 }}>
                      {cat.blurb}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 3 }}>
                      <Badge tone="green">{cat.serviceCount} services</Badge>
                      <Badge tone="gray">{cat.groupCount} groups</Badge>
                    </View>
                  </View>
                  <View
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: 15,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: c.surface3,
                      marginTop: 8,
                    }}
                  >
                    <Ionicons name="chevron-forward" size={17} color={c.text} />
                  </View>
                </View>
              </Card>
            );
          })}
        </View>
      )}

      <Notice
        tone="blue"
        icon="volume-high-outline"
        title="Voice assistance in 6 languages"
        text="Open any service and tap the language chips to hear the details in Tamil, English, Malayalam, Kannada, Telugu or Hindi."
      />

      <SectionLabel>How it works</SectionLabel>
      <View style={{ gap: 10 }}>
        {STEPS.map((step, index) => (
          <Card key={step.title} style={{ padding: 12, flexDirection: 'row', alignItems: 'center', gap: 11 }}>
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: 13,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: c.primarySoft,
              }}
            >
              <Ionicons name={step.icon} size={18} color={c.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 13.5, fontWeight: '800', color: c.text }}>
                {index + 1}. {step.title}
              </Text>
              <Text style={{ fontSize: 12.3, color: c.muted, marginTop: 1 }}>{step.text}</Text>
            </View>
          </Card>
        ))}
      </View>
    </Screen>
  );
}
