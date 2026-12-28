import React from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '../api/client.js';
import { useAuth } from '../auth/AuthContext.js';
import { useNav } from '../navigation/NavContext.js';
import { useLoad } from '../lib/useLoad.js';
import BottomTabBar from './BottomTabBar.jsx';

const VENDOR_TABS = [
  { name: 'VendorHome', label: 'Home', icon: 'home-outline' },
  { name: 'VendorBookings', label: 'Bookings', icon: 'calendar-outline' },
  { name: 'VendorStaff', label: 'Team', icon: 'people-outline' },
  { name: 'Notifications', label: 'Alerts', icon: 'notifications-outline' },
  { name: 'PartnerSettings', label: 'Settings', icon: 'settings-outline' },
];

const STAFF_TABS = [
  { name: 'StaffHome', label: 'Home', icon: 'home-outline' },
  { name: 'StaffWorks', label: 'Work', icon: 'briefcase-outline' },
  { name: 'StaffDuties', label: 'Duties', icon: 'clipboard-outline' },
  { name: 'Notifications', label: 'Alerts', icon: 'notifications-outline' },
  { name: 'PartnerSettings', label: 'Settings', icon: 'settings-outline' },
];

export default function PartnerTabs() {
  const nav = useNav();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const partnerType = user?.partnerType || user?.partner_type;
  const tabs = partnerType === 'vendor' ? VENDOR_TABS : STAFF_TABS;
  const activeRoot = nav.stack[0]?.name;
  const { data } = useLoad(() => api('/notifications?limit=1'), [activeRoot], { pollInterval: 15000 });
  const unread = data?.unread || 0;

  return (
    <View
      style={{
        paddingHorizontal: 14,
        paddingTop: 6,
        paddingBottom: Math.max(insets.bottom, 12),
        backgroundColor: 'transparent',
      }}
    >
      <BottomTabBar
        tabs={tabs.map((tab) => ({
          key: tab.name,
          label: tab.label,
          icon: tab.icon,
          badge: tab.name === 'Notifications' ? unread : 0,
        }))}
        activeKey={activeRoot}
        onPress={(tab) => {
          if (tab.key !== activeRoot || nav.stack.length > 1) nav.reset(tab.key);
        }}
      />
    </View>
  );
}
