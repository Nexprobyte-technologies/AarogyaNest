import React from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api/client.js';
import { useAuth } from '../auth/AuthContext.js';
import { Text } from './LocalizedText.jsx';
import { useNav } from '../navigation/NavContext.js';
import { useTheme } from '../theme/ThemeContext.js';
import { useLoad } from '../lib/useLoad.js';

const VENDOR_TABS = [
  { name: 'VendorHome', label: 'Home', icon: 'home-outline', activeIcon: 'home' },
  { name: 'VendorBookings', label: 'Bookings', icon: 'calendar-outline', activeIcon: 'calendar' },
  { name: 'VendorStaff', label: 'Team', icon: 'people-outline', activeIcon: 'people' },
  { name: 'Notifications', label: 'Alerts', icon: 'notifications-outline', activeIcon: 'notifications' },
  { name: 'PartnerSettings', label: 'Settings', icon: 'settings-outline', activeIcon: 'settings' },
];

const STAFF_TABS = [
  { name: 'StaffHome', label: 'Home', icon: 'home-outline', activeIcon: 'home' },
  { name: 'StaffWorks', label: 'Work', icon: 'briefcase-outline', activeIcon: 'briefcase' },
  { name: 'StaffDuties', label: 'Duties', icon: 'clipboard-outline', activeIcon: 'clipboard' },
  { name: 'Notifications', label: 'Alerts', icon: 'notifications-outline', activeIcon: 'notifications' },
  { name: 'PartnerSettings', label: 'Settings', icon: 'settings-outline', activeIcon: 'settings' },
];

export default function PartnerTabs() {
  const { c } = useTheme();
  const nav = useNav();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const partnerType = user?.partnerType || user?.partner_type;
  const tabs = partnerType === 'vendor' ? VENDOR_TABS : STAFF_TABS;
  const activeRoot = nav.stack[0]?.name;
  const { data } = useLoad(() => api('/notifications?limit=1'), [activeRoot]);
  const unread = data?.unread || 0;

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: 62 + insets.bottom,
        paddingBottom: Math.max(insets.bottom, 6),
        paddingTop: 6,
        paddingHorizontal: 5,
        backgroundColor: c.surface,
        borderTopWidth: 1,
        borderTopColor: c.border,
      }}
    >
      {tabs.map((tab) => {
        const active = activeRoot === tab.name;
        const tint = active ? c.primary : c.muted;
        return (
          <Pressable
            key={tab.name}
            onPress={() => {
              if (!active || nav.stack.length > 1) nav.reset(tab.name);
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={tab.label}
            style={({ pressed }) => ({
              flex: 1,
              alignItems: 'center',
              justifyContent: 'center',
              gap: 3,
              paddingVertical: 5,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <View>
              <Ionicons name={active ? tab.activeIcon : tab.icon} size={21} color={tint} />
              {tab.name === 'Notifications' && unread > 0 ? (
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
                  <Text style={{ color: '#FFFFFF', fontSize: 9, fontWeight: '800' }}>{unread > 9 ? '9+' : unread}</Text>
                </View>
              ) : null}
            </View>
            <Text style={{ fontSize: 10.5, fontWeight: active ? '800' : '600', color: tint }}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
