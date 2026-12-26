import React, { useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { Text } from '../../components/LocalizedText.jsx';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../api/client.js';
import { useTheme } from '../../theme/ThemeContext.js';
import { digitsOnly } from '../../lib/format.js';
import { useLoad } from '../../lib/useLoad.js';
import {
  Avatar,
  Button,
  Card,
  Chips,
  EmptyState,
  ErrorBox,
  Field,
  Header,
  Input,
  Loader,
  ModalSheet,
  Notice,
  Screen,
  StatusPill,
  ThemeButton,
  Toggle,
  useToast,
  useLocalizedAlert,
} from '../../components/UI.jsx';

const SKILL_SUGGESTIONS = ['Home Care', 'Nursing', 'Physiotherapy', 'Cleaning', 'Elder Care'];
const EXP_SUGGESTIONS = ['6 months', '1 yr', '2 yrs', '5 yrs', '10 yrs'];

const EMPTY_FORM = { name: '', phone: '', skill: 'Home Care', experience: '1 yr' };

export default function VendorStaffScreen() {
  const { c } = useTheme();
  const { show } = useToast();
  const localizedAlert = useLocalizedAlert();

  const { data, loading, refreshing, error, reload, refresh, setData } = useLoad(async () => {
    const list = await api('/vendor/staff');
    return Array.isArray(list) ? list : [];
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState('');

  const staff = Array.isArray(data) ? data : [];

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (formError) setFormError('');
  };

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (member) => {
    setEditing(member);
    setForm({
      name: member.name || '',
      phone: member.phone || '',
      skill: member.skill || 'Home Care',
      experience: member.experience || '1 yr',
    });
    setFormError('');
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
    setEditing(null);
    setFormError('');
  };

  const save = async () => {
    if (saving) return;
    const name = form.name.trim();
    const phone = form.phone.trim();
    const skill = form.skill.trim() || 'Home Care';
    const experience = form.experience.trim() || '1 yr';
    if (name.length < 2) {
      setFormError('Enter the staff member name.');
      return;
    }
    if (phone && (digitsOnly(phone).length < 10 || digitsOnly(phone).length > 15)) {
      setFormError('Enter a valid phone number (10–15 digits) or leave it blank.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const body = { name, phone, skill, experience };
      if (editing?.id) {
        await api(`/vendor/staff/${encodeURIComponent(editing.id)}`, { method: 'PATCH', body });
        show(`${name}'s details updated.`);
      } else {
        await api('/vendor/staff', { method: 'POST', body });
        show(`${name} added to your team.`);
      }
      setModalOpen(false);
      setEditing(null);
      await reload();
    } catch (err) {
      setFormError(err?.message || 'Unable to save the staff member.');
    } finally {
      setSaving(false);
    }
  };

  const toggleAvailable = async (member, next) => {
    if (busyId) return;
    setBusyId(`toggle-${member.id}`);
    try {
      const updated = await api(`/vendor/staff/${encodeURIComponent(member.id)}`, {
        method: 'PATCH',
        body: { available: Boolean(next) },
      });
      setData((prev) =>
        Array.isArray(prev) ? prev.map((m) => (m.id === member.id ? { ...m, ...updated } : m)) : prev,
      );
      show(
        updated?.available
          ? `${member.name} is now available for new duties.`
          : `${member.name} is now marked On Duty and won't receive new assignments.`,
      );
    } catch (err) {
      show(err?.message || 'Unable to update availability.', 'error');
    } finally {
      setBusyId('');
    }
  };

  const confirmRemove = (member) => {
    if (busyId) return;
    localizedAlert(
      `Remove ${member.name}?`,
      'They will no longer appear in your staff list or assignment options. Staff with active duties cannot be removed until those duties are completed or reassigned.',
      [
        { text: 'Keep staff', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            setBusyId(`remove-${member.id}`);
            try {
              await api(`/vendor/staff/${encodeURIComponent(member.id)}`, { method: 'DELETE' });
              show(`${member.name} removed from your team.`);
              await reload();
            } catch (err) {
              show(err?.message || 'Unable to remove the staff member.', 'error');
            } finally {
              setBusyId('');
            }
          },
        },
      ],
    );
  };

  if (loading && !data) {
    return (
      <Screen>
        <Header title="Staff" subtitle="Add, edit & set availability" right={<ThemeButton />} />
        <Loader label="Loading your team…" />
      </Screen>
    );
  }

  if (!data) {
    return (
      <Screen>
        <Header title="Staff" subtitle="Add, edit & set availability" right={<ThemeButton />} />
        <ErrorBox message={error || 'Unable to load staff.'} onRetry={reload} />
      </Screen>
    );
  }

  return (
    <Screen
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.primary} colors={[c.primary]} />}
    >
      <Header
        title="Staff"
        subtitle={`${staff.length} team member${staff.length === 1 ? '' : 's'} · assign them to bookings`}
        right={
          <>
            <Button title="Add" size="sm" full={false} icon="add" onPress={openAdd} />
            <ThemeButton />
          </>
        }
      />

      {error ? <ErrorBox message={error} onRetry={reload} /> : null}

      <Notice
        tone="blue"
        icon="people-outline"
        title="Staff accounts are always free"
        text="Staff members you add here can be assigned to bookings right away. Staff never need a subscription — only vendor accounts do."
      />

      {staff.length === 0 ? (
        <EmptyState
          icon="people-outline"
          title="No staff yet"
          text="Add your first staff member so you can assign them to customer bookings."
          action={
            <Button
              title="Add staff member"
              size="sm"
              full={false}
              icon="add-circle-outline"
              onPress={openAdd}
            />
          }
        />
      ) : (
        <View style={{ gap: 10 }}>
          {staff.map((member) => {
            const toggling = busyId === `toggle-${member.id}`;
            const removing = busyId === `remove-${member.id}`;
            return (
              <Card key={member.id} style={{ gap: 12, opacity: removing ? 0.6 : 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
                  <Avatar name={member.name} size={44} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={{ fontSize: 15.5, fontWeight: '800', color: c.text }}>
                      {member.name}
                    </Text>
                    <Text numberOfLines={1} style={{ fontSize: 12.3, color: c.muted, marginTop: 2 }}>
                      {[member.skill, member.experience].filter(Boolean).join(' · ')}
                    </Text>
                    {member.phone ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3 }}>
                        <Ionicons name="call-outline" size={12} color={c.muted} />
                        <Text style={{ fontSize: 12, color: c.muted }}>{member.phone}</Text>
                      </View>
                    ) : null}
                  </View>
                  <StatusPill status={member.status} />
                </View>

                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 10,
                    borderTopWidth: 1,
                    borderTopColor: c.border,
                    paddingTop: 11,
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 13.2, fontWeight: '700', color: c.text }}>Available for new duties</Text>
                    <Text style={{ fontSize: 11.8, color: c.muted, marginTop: 1 }}>
                      {member.available
                        ? 'Can be assigned to new bookings'
                        : 'Marked On Duty — not assigned to new bookings by default'}
                    </Text>
                  </View>
                  <Toggle
                    value={Boolean(member.available)}
                    onValueChange={(next) => toggleAvailable(member, next)}
                    disabled={Boolean(busyId)}
                  />
                </View>

                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Button
                    title="Edit"
                    variant="outline"
                    size="sm"
                    icon="create-outline"
                    onPress={() => openEdit(member)}
                    disabled={Boolean(busyId)}
                    style={{ flex: 1 }}
                  />
                  <Button
                    title={removing ? 'Removing…' : 'Remove'}
                    variant="danger"
                    size="sm"
                    icon="trash-outline"
                    onPress={() => confirmRemove(member)}
                    loading={removing}
                    disabled={Boolean(busyId)}
                    style={{ flex: 1 }}
                  />
                </View>
              </Card>
            );
          })}
        </View>
      )}

      <ModalSheet
        visible={modalOpen}
        onClose={closeModal}
        title={editing ? `Edit ${editing.name}` : 'Add staff member'}
        subtitle={editing ? 'Update role details or contact number' : 'New team members can be assigned to bookings'}
        footer={
          <>
            {formError ? <ErrorBox message={formError} /> : null}
            <Button
              title={editing ? 'Save changes' : 'Add staff member'}
              icon={editing ? 'checkmark-circle-outline' : 'person-add-outline'}
              onPress={save}
              loading={saving}
              disabled={saving}
            />
          </>
        }
      >
        <Field label="Full name" required>
          <Input
            value={form.name}
            onChangeText={(v) => setField('name', v)}
            placeholder="e.g. Ramesh Kumar"
            autoCapitalize="words"
          />
        </Field>

        <Field label="Phone number" hint="Optional — 10 to 15 digits.">
          <Input
            value={form.phone}
            onChangeText={(v) => setField('phone', v)}
            placeholder="98765 43210"
            keyboardType="phone-pad"
            maxLength={18}
          />
        </Field>

        <Field label="Skill / role">
          <Input
            value={form.skill}
            onChangeText={(v) => setField('skill', v)}
            placeholder="Home Care"
          />
          <View style={{ marginTop: 8 }}>
            <Chips options={SKILL_SUGGESTIONS} value={form.skill} onChange={(v) => setField('skill', v)} />
          </View>
        </Field>

        <Field label="Experience">
          <Input
            value={form.experience}
            onChangeText={(v) => setField('experience', v)}
            placeholder="1 yr"
          />
          <View style={{ marginTop: 8 }}>
            <Chips options={EXP_SUGGESTIONS} value={form.experience} onChange={(v) => setField('experience', v)} />
          </View>
        </Field>
      </ModalSheet>
    </Screen>
  );
}
