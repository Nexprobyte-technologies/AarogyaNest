import React, { useMemo, useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { Text } from '../../components/LocalizedText.jsx';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../api/client.js';
import { useNav } from '../../navigation/NavContext.js';
import { useTheme } from '../../theme/ThemeContext.js';
import { fmtDay } from '../../lib/format.js';
import { useLoad } from '../../lib/useLoad.js';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Chips,
  EmptyState,
  ErrorBox,
  Header,
  Input,
  Loader,
  ModalSheet,
  Screen,
  StatusPill,
  ThemeButton,
  useToast,
} from '../../components/UI.jsx';
import { BookingCard } from '../../components/BookingBits.jsx';

const isPool = (b) => b.vendorId === null || b.vendorId === undefined;
const isActive = (b) => !['Completed', 'Cancelled'].includes(b.status);
const isAssignable = (b) => !['Completed', 'Cancelled'].includes(b.status);

export default function VendorBookingsScreen() {
  const { c } = useTheme();
  const nav = useNav();
  const { show } = useToast();

  const { data, loading, refreshing, error, reload, refresh, setData } = useLoad(async () => {
    const [bookings, staff] = await Promise.all([api('/vendor/bookings'), api('/vendor/staff')]);
    return {
      bookings: Array.isArray(bookings) ? bookings : [],
      staff: Array.isArray(staff) ? staff : [],
    };
  }, [], { pollInterval: 15000 });

  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [assignTarget, setAssignTarget] = useState(null);
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [saving, setSaving] = useState(false);

  const bookings = data?.bookings || [];
  const staff = data?.staff || [];

  const counts = useMemo(
    () => ({
      all: bookings.length,
      pool: bookings.filter((b) => isPool(b) && b.status === 'Booked').length,
      active: bookings.filter(isActive).length,
      completed: bookings.filter((b) => b.status === 'Completed').length,
      cancelled: bookings.filter((b) => b.status === 'Cancelled').length,
    }),
    [bookings],
  );

  const visible = useMemo(() => {
    let list = bookings;
    if (filter === 'pool') list = list.filter((b) => isPool(b) && b.status === 'Booked');
    else if (filter === 'active') list = list.filter(isActive);
    else if (filter === 'completed') list = list.filter((b) => b.status === 'Completed');
    else if (filter === 'cancelled') list = list.filter((b) => b.status === 'Cancelled');
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter((b) =>
      [b.code, b.serviceName, b.customerName, b.staffName, b.address]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q)),
    );
  }, [bookings, filter, query]);

  const openAssign = (booking) => {
    setSelectedStaffId(booking.staffId ? String(booking.staffId) : '');
    setAssignTarget(booking);
  };

  const closeAssign = () => {
    if (saving) return;
    setAssignTarget(null);
  };

  const saveAssignment = async () => {
    if (!assignTarget || saving) return;
    const nextId = selectedStaffId || null;
    const currentId = assignTarget.staffId ? String(assignTarget.staffId) : null;
    if (nextId === currentId) {
      setAssignTarget(null);
      return;
    }
    setSaving(true);
    try {
      const updated = await api(`/vendor/bookings/${encodeURIComponent(assignTarget.id)}/assign`, {
        method: 'PATCH',
        body: { staffId: nextId },
      });
      if (updated?.id) {
        setData((prev) =>
          prev
            ? {
                ...prev,
                bookings: prev.bookings.map((b) => (b.id === updated.id ? { ...b, ...updated } : b)),
              }
            : prev,
        );
      }
      show(
        updated?.staffId
          ? `${updated.staffName || 'Staff'} assigned to ${updated.code}.`
          : `Assignment cleared for ${assignTarget.code}. Booking returned to the open pool.`,
      );
      setAssignTarget(null);
      await reload();
    } catch (err) {
      show(err?.message || 'Unable to update the staff assignment.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const currentId = assignTarget?.staffId ? String(assignTarget.staffId) : '';
  const unchanged = Boolean(assignTarget) && selectedStaffId === currentId;

  if (loading && !data) {
    return (
      <Screen>
        <Header title="Bookings & Assign" subtitle="Accept open work & assign staff" right={<ThemeButton />} />
        <Loader label="Loading bookings…" />
      </Screen>
    );
  }

  if (!data) {
    return (
      <Screen>
        <Header title="Bookings & Assign" subtitle="Accept open work & assign staff" right={<ThemeButton />} />
        <ErrorBox message={error || 'Unable to load bookings.'} onRetry={reload} />
      </Screen>
    );
  }

  return (
    <Screen
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.primary} colors={[c.primary]} />}
    >
      <Header
        title="Bookings & Assign"
        subtitle="Accept open pool work and assign it to your staff"
        right={
          <>
            <Button
              title="Staff"
              variant="outline"
              size="sm"
              full={false}
              icon="people-outline"
              onPress={() => nav.push('VendorStaff')}
            />
            <ThemeButton />
          </>
        }
      />

      {error ? <ErrorBox message={error} onRetry={reload} /> : null}

      {counts.pool > 0 ? (
        <Card
          tint={c.blueSoft}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 11, borderColor: 'transparent', padding: 13 }}
        >
          <Ionicons name="briefcase-outline" size={20} color={c.blue} />
          <Text style={{ flex: 1, fontSize: 12.8, color: c.text, lineHeight: 18 }}>
            <Text style={{ fontWeight: '800' }}>{counts.pool} open booking{counts.pool === 1 ? '' : 's'}</Text> waiting
            for a vendor. Assign a staff member to claim the booking for your company.
          </Text>
        </Card>
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Input
            value={query}
            onChangeText={setQuery}
            placeholder="Search by code, service, customer…"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            style={{ minHeight: 44 }}
          />
        </View>
        {query ? (
          <Button title="Clear" variant="ghost" size="sm" full={false} onPress={() => setQuery('')} />
        ) : null}
      </View>

      <Chips
        options={[
          { value: 'all', label: `All (${counts.all})` },
          { value: 'pool', label: `Open pool (${counts.pool})` },
          { value: 'active', label: `Active (${counts.active})` },
          { value: 'completed', label: `Completed (${counts.completed})` },
          { value: 'cancelled', label: `Cancelled (${counts.cancelled})` },
        ]}
        value={filter}
        onChange={setFilter}
      />

      {visible.length === 0 ? (
        <EmptyState
          icon="calendar-outline"
          title={bookings.length === 0 ? 'No bookings yet' : 'No matching bookings'}
          text={
            bookings.length === 0
              ? 'New customer bookings will appear here. Unassigned bookings can be claimed by assigning one of your staff.'
              : 'Try a different filter or search term.'
          }
          action={
            bookings.length === 0 ? (
              <Button
                title="Refresh"
                variant="outline"
                size="sm"
                full={false}
                icon="refresh-outline"
                onPress={reload}
              />
            ) : null
          }
        />
      ) : (
        <View style={{ gap: 10 }}>
          {visible.map((b) => {
            const pool = isPool(b) && b.status === 'Booked';
            const assignable = isAssignable(b);
            return (
              <BookingCard
                key={b.id}
                booking={b}
                onPress={() => nav.push('BookingDetail', { bookingId: b.id, booking: b })}
                footer={
                  assignable || pool ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      {pool ? <Badge tone="blue">Open pool</Badge> : null}
                      {assignable ? (
                        <Button
                          title={b.staffId ? 'Reassign' : 'Assign staff'}
                          variant="soft"
                          size="sm"
                          full={false}
                          icon="person-add-outline"
                          onPress={() => openAssign(b)}
                        />
                      ) : null}
                    </View>
                  ) : null
                }
              />
            );
          })}
        </View>
      )}

      <ModalSheet
        visible={Boolean(assignTarget)}
        onClose={closeAssign}
        title={assignTarget ? `Assign staff · ${assignTarget.code}` : 'Assign staff'}
        subtitle={
          assignTarget
            ? `${assignTarget.serviceName} · ${fmtDay(assignTarget.date)} · ${assignTarget.time}`
            : undefined
        }
        footer={
          <View style={{ gap: 8 }}>
            {assignTarget && !assignTarget.vendorId ? (
              <Text style={{ fontSize: 11.8, color: c.faint, textAlign: 'center', lineHeight: 16 }}>
                Saving an assignment claims this open-pool booking for your company.
              </Text>
            ) : null}
            <Button
              title={unchanged ? 'No changes to save' : selectedStaffId ? 'Save assignment' : 'Clear assignment'}
              icon={selectedStaffId ? 'checkmark-circle-outline' : 'close-circle-outline'}
              onPress={saveAssignment}
              loading={saving}
              disabled={unchanged || saving}
            />
          </View>
        }
      >
        {assignTarget ? (
          <>
            <Pressable
              onPress={() => setSelectedStaffId('')}
              accessibilityRole="radio"
              accessibilityState={{ selected: selectedStaffId === '' }}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                padding: 12,
                borderRadius: 14,
                borderWidth: selectedStaffId === '' ? 2 : 1,
                borderColor: selectedStaffId === '' ? c.primary : c.border,
                backgroundColor: selectedStaffId === '' ? c.primarySoft : c.surface,
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 12,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: c.surface3,
                }}
              >
                <Ionicons name="people-outline" size={18} color={c.muted} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: '800', color: c.text }}>No staff assigned</Text>
                <Text style={{ fontSize: 12, color: c.muted, marginTop: 1 }}>
                  Keep the booking in the open pool for any vendor to claim.
                </Text>
              </View>
              <Ionicons
                name={selectedStaffId === '' ? 'radio-button-on' : 'radio-button-off'}
                size={20}
                color={selectedStaffId === '' ? c.primary : c.faint}
              />
            </Pressable>

            {staff.length === 0 ? (
              <EmptyState
                icon="people-outline"
                title="No staff in your company"
                text="Add your first staff member to start assigning bookings."
                action={
                  <Button
                    title="Go to Staff"
                    size="sm"
                    full={false}
                    icon="add-circle-outline"
                    onPress={() => {
                      setAssignTarget(null);
                      nav.push('VendorStaff');
                    }}
                  />
                }
              />
            ) : (
              staff.map((member) => {
                const value = String(member.id);
                const active = selectedStaffId === value;
                const inactive = member.status === 'Inactive';
                return (
                  <Pressable
                    key={member.id}
                    onPress={() => {
                      if (!inactive) setSelectedStaffId(value);
                    }}
                    disabled={inactive}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active, disabled: inactive }}
                    style={({ pressed }) => ({
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 10,
                      padding: 12,
                      borderRadius: 14,
                      borderWidth: active ? 2 : 1,
                      borderColor: active ? c.primary : c.border,
                      backgroundColor: active ? c.primarySoft : c.surface,
                      opacity: inactive ? 0.45 : pressed ? 0.85 : 1,
                    })}
                  >
                    <Avatar name={member.name} size={36} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '800', color: c.text }}>
                        {member.name}
                      </Text>
                      <Text numberOfLines={1} style={{ fontSize: 12, color: c.muted, marginTop: 1 }}>
                        {[member.skill, member.experience].filter(Boolean).join(' · ')}
                      </Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 5 }}>
                        <StatusPill status={member.status} />
                      </View>
                    </View>
                    <Ionicons
                      name={active ? 'radio-button-on' : 'radio-button-off'}
                      size={20}
                      color={active ? c.primary : c.faint}
                    />
                  </Pressable>
                );
              })
            )}
          </>
        ) : null}
      </ModalSheet>
    </Screen>
  );
}
