import React, { useMemo, useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { Text } from '../components/LocalizedText.jsx';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api/client.js';
import { useTheme } from '../theme/ThemeContext.js';
import { fmtDateTime } from '../lib/format.js';
import { useLoad } from '../lib/useLoad.js';
import {
  Button,
  Card,
  EmptyState,
  ErrorBox,
  Header,
  Loader,
  Screen,
  Segmented,
  ThemeButton,
  useToast,
} from '../components/UI.jsx';
import { CustomerTabs } from '../components/BookingBits.jsx';

export default function NotificationsScreen({ params = {} }) {
  const { c } = useTheme();
  const { show } = useToast();
  const { data, loading, refreshing, error, reload, refresh, setData } = useLoad(
    () => api('/notifications?limit=50'),
    [],
    { pollInterval: 15000 },
  );
  const [filter, setFilter] = useState('all');
  const [busyId, setBusyId] = useState('');
  const [markingAll, setMarkingAll] = useState(false);

  const items = data?.items || [];
  const unread = data?.unread || 0;

  const visible = useMemo(
    () => (filter === 'unread' ? items.filter((n) => !n.read) : items),
    [items, filter],
  );

  const markRead = async (item) => {
    if (item.read || busyId) return;
    setBusyId(item.id);
    try {
      await api(`/notifications/${item.id}/read`, { method: 'POST' });
      setData((prev) => {
        if (!prev) return prev;
        return {
          unread: Math.max(0, (prev.unread || 0) - 1),
          items: prev.items.map((n) => (n.id === item.id ? { ...n, read: true } : n)),
        };
      });
    } catch (err) {
      show(err?.message || 'Unable to mark the notification as read.', 'error');
    } finally {
      setBusyId('');
    }
  };

  const markAll = async () => {
    if (markingAll || unread === 0) return;
    setMarkingAll(true);
    try {
      await api('/notifications/read-all', { method: 'POST' });
      setData((prev) => (prev ? { unread: 0, items: prev.items.map((n) => ({ ...n, read: true })) } : prev));
      show('All notifications marked as read.');
    } catch (err) {
      show(err?.message || 'Unable to mark notifications as read.', 'error');
    } finally {
      setMarkingAll(false);
    }
  };

  const total = items.length;

  return (
    <Screen
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.primary} colors={[c.primary]} />}
      floatingFooter
      footer={params.tab ? <CustomerTabs active="alerts" /> : null}
    >
      <Header
        title="Notifications"
        subtitle={unread > 0 ? `${unread} unread update${unread > 1 ? 's' : ''}` : 'Booking updates and account alerts'}
        right={<ThemeButton />}
      />

      {loading && !data ? (
        <Loader label="Loading notifications…" />
      ) : error && !data ? (
        <ErrorBox message={error} onRetry={reload} />
      ) : (
        <>
          {error ? <ErrorBox message={error} onRetry={reload} /> : null}

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Segmented
                options={[
                  { value: 'all', label: `All (${total})` },
                  { value: 'unread', label: `Unread (${unread})` },
                ]}
                value={filter}
                onChange={setFilter}
              />
            </View>
            {unread > 0 ? (
              <Button
                title="Mark all read"
                variant="soft"
                size="sm"
                full={false}
                icon="checkmark-done-outline"
                onPress={markAll}
                loading={markingAll}
              />
            ) : null}
          </View>

          {visible.length === 0 ? (
            <EmptyState
              icon="notifications-outline"
              title={filter === 'unread' && total > 0 ? "You're all caught up" : 'No notifications yet'}
              text={
                filter === 'unread' && total > 0
                  ? 'Every update has been read. Switch to All to see your history.'
                  : 'Booking confirmations, staff assignments and payment updates will appear here.'
              }
            />
          ) : (
            <View style={{ gap: 10 }}>
              {visible.map((n) => (
                <Card
                  key={n.id}
                  onPress={() => markRead(n)}
                  tint={n.read ? c.surface2 : c.surface}
                  style={{
                    padding: 13,
                    gap: 8,
                    borderColor: n.read ? c.border : c.primary,
                    opacity: busyId === n.id ? 0.6 : 1,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
                    <View
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 11,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: n.read ? c.surface3 : c.primarySoft,
                      }}
                    >
                      <Ionicons
                        name={n.read ? 'notifications-off-outline' : 'notifications'}
                        size={17}
                        color={n.read ? c.muted : c.primary}
                      />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={{ fontSize: 13.5, fontWeight: n.read ? '600' : '800', color: c.text, lineHeight: 18 }}>
                        {n.title}
                      </Text>
                      <Text style={{ fontSize: 12.8, color: c.muted, lineHeight: 18 }}>{n.body}</Text>
                      <Text style={{ fontSize: 11.3, color: c.faint, marginTop: 2 }}>{fmtDateTime(n.createdAt)}</Text>
                    </View>
                    {!n.read ? (
                      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.primary, marginTop: 5 }} />
                    ) : null}
                  </View>
                </Card>
              ))}
            </View>
          )}
        </>
      )}
    </Screen>
  );
}
