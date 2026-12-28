import React, { useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { Text } from '../../components/LocalizedText.jsx';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../api/client.js';
import { useNav } from '../../navigation/NavContext.js';
import { useTheme } from '../../theme/ThemeContext.js';
import { digitsOnly, fmtDateTime, fmtDay } from '../../lib/format.js';
import { useLoad } from '../../lib/useLoad.js';
import {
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
  SectionLabel,
  Segmented,
  StatusPill,
  ThemeButton,
  useToast,
  useLocalizedAlert,
} from '../../components/UI.jsx';
import { ReportCard } from '../../components/BookingBits.jsx';

const EXTRA_QUICK = ['1', '2', '3', '4', '5', '6'];
const CONDITIONS = ['Stable', 'Needs Attention', 'Critical'];

const EMPTY_REPORT = {
  condition: 'Stable',
  bp: '',
  sugar: '',
  temp: '',
  pulse: '',
  medicines: '',
  notes: '',
  photoNote: '',
};

function InfoRow({ icon, text, c, strong = false, color }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 7 }}>
      <Ionicons name={icon} size={14} color={color || c.muted} style={{ marginTop: 2 }} />
      <Text
        style={{
          fontSize: 12.8,
          color: color || (strong ? c.text : c.muted),
          fontWeight: strong ? '600' : '400',
          lineHeight: 18,
          flex: 1,
        }}
      >
        {text}
      </Text>
    </View>
  );
}

export default function StaffDutiesScreen() {
  const { c } = useTheme();
  const nav = useNav();
  const { show } = useToast();
  const localizedAlert = useLocalizedAlert();

  const { data, loading, refreshing, error, reload, refresh } = useLoad(async () => {
    const [duties, completed] = await Promise.all([api('/staff/duties'), api('/staff/completed')]);
    return {
      duties: Array.isArray(duties) ? duties : [],
      completed: Array.isArray(completed) ? completed : [],
    };
  }, [], { pollInterval: 15000 });

  const [tab, setTab] = useState('active');
  const [busy, setBusy] = useState('');

  const [extraTarget, setExtraTarget] = useState(null);
  const [extraHours, setExtraHours] = useState('1');
  const [extraReason, setExtraReason] = useState('');
  const [extraError, setExtraError] = useState('');
  const [extraSaving, setExtraSaving] = useState(false);

  const [reportTarget, setReportTarget] = useState(null);
  const [reportForm, setReportForm] = useState(EMPTY_REPORT);
  const [reportError, setReportError] = useState('');
  const [reportSaving, setReportSaving] = useState(false);

  const activeDuties = data?.duties || [];
  const completedDuties = data?.completed || [];

  const runAction = async (booking, action, path, successMsg) => {
    if (busy) return;
    setBusy(`${booking.id}:${action}`);
    try {
      await api(`/staff/duties/${encodeURIComponent(booking.id)}/${path}`, { method: 'POST' });
      show(successMsg(booking));
      await reload();
    } catch (err) {
      show(err?.message || 'Unable to update the duty.', 'error');
    } finally {
      setBusy('');
    }
  };

  const confirmRelease = (booking) => {
    if (busy) return;
    localizedAlert(
      'Release this duty?',
      `Duty ${booking.code} (${booking.serviceName}) will go back to the open work pool so another staff member can accept it.`,
      [
        { text: 'Keep duty', style: 'cancel' },
        {
          text: 'Release duty',
          style: 'destructive',
          onPress: () =>
            runAction(booking, 'release', 'release', (b) => `Duty ${b.code} released back to the open pool.`),
        },
      ],
    );
  };

  const confirmComplete = (booking) => {
    if (busy) return;
    localizedAlert(
      'Complete this duty?',
      `Punch out and mark ${booking.code} (${booking.serviceName}) as completed? The customer will be notified, and you can still add a patient report afterwards.`,
      [
        { text: 'Not yet', style: 'cancel' },
        {
          text: 'Complete duty',
          style: 'default',
          onPress: () =>
            runAction(booking, 'punch-out', 'punch-out', (b) => `Duty ${b.code} completed. Great work!`),
        },
      ],
    );
  };

  const onPrimary = (booking, action) => {
    if (action === 'punch-in') {
      runAction(booking, 'punch-in', 'punch-in', (b) => `Punched in for ${b.code}. You are now On the Way.`);
    } else if (action === 'start') {
      runAction(booking, 'start', 'start', (b) => `Service started for ${b.code}.`);
    } else if (action === 'punch-out') {
      confirmComplete(booking);
    }
  };

  /* ---------------------------------------------------------- extra hours */

  const openExtra = (booking) => {
    setExtraTarget(booking);
    setExtraHours('1');
    setExtraReason('');
    setExtraError('');
  };

  const closeExtra = () => {
    if (extraSaving) return;
    setExtraTarget(null);
    setExtraError('');
  };

  const submitExtra = async () => {
    if (!extraTarget || extraSaving) return;
    const hours = Number(String(extraHours).trim());
    if (!Number.isInteger(hours) || hours < 1 || hours > 12) {
      setExtraError('Extra hours must be a whole number between 1 and 12.');
      return;
    }
    const reason = extraReason.trim();
    if (reason.length < 3) {
      setExtraError('Add a short reason for the extra hours.');
      return;
    }
    setExtraSaving(true);
    setExtraError('');
    try {
      const code = extraTarget.code;
      await api(`/staff/duties/${encodeURIComponent(extraTarget.id)}/extra-hours`, {
        method: 'POST',
        body: { hours, reason },
      });
      setExtraTarget(null);
      show(`Extra hours request for ${code} sent to your vendor for approval.`);
      await reload();
    } catch (err) {
      setExtraError(err?.message || 'Unable to send the extra hours request.');
    } finally {
      setExtraSaving(false);
    }
  };

  /* -------------------------------------------------------------- reports */

  const openReport = (booking) => {
    setReportTarget(booking);
    setReportForm(EMPTY_REPORT);
    setReportError('');
  };

  const closeReport = () => {
    if (reportSaving) return;
    setReportTarget(null);
    setReportError('');
  };

  const setReportField = (key, value) => {
    setReportForm((prev) => ({ ...prev, [key]: value }));
    if (reportError) setReportError('');
  };

  const submitReport = async () => {
    if (!reportTarget || reportSaving) return;
    const form = {
      condition: reportForm.condition || 'Stable',
      bp: reportForm.bp.trim(),
      sugar: reportForm.sugar.trim(),
      temp: reportForm.temp.trim(),
      pulse: reportForm.pulse.trim(),
      medicines: reportForm.medicines.trim(),
      notes: reportForm.notes.trim(),
      photoNote: reportForm.photoNote.trim(),
    };
    if (!form.bp && !form.sugar && !form.temp && !form.pulse && !form.medicines && !form.notes) {
      setReportError('Add at least one vitals reading, medicine or note for the report.');
      return;
    }
    setReportSaving(true);
    setReportError('');
    try {
      const code = reportTarget.code;
      await api(`/staff/duties/${encodeURIComponent(reportTarget.id)}/reports`, {
        method: 'POST',
        body: form,
      });
      setReportTarget(null);
      show(`Patient report added for ${code}. The customer can see it now.`);
      await reload();
    } catch (err) {
      setReportError(err?.message || 'Unable to save the patient report.');
    } finally {
      setReportSaving(false);
    }
  };

  /* ---------------------------------------------------------------- render */

  if (loading && !data) {
    return (
      <Screen>
        <Header title="My Duties" subtitle="Punch in, start & complete your visits" right={<ThemeButton />} />
        <Loader label="Loading your duties…" />
      </Screen>
    );
  }

  if (!data) {
    return (
      <Screen>
        <Header title="My Duties" subtitle="Punch in, start & complete your visits" right={<ThemeButton />} />
        <ErrorBox message={error || 'Unable to load your duties.'} onRetry={reload} />
      </Screen>
    );
  }

  return (
    <Screen
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.primary} colors={[c.primary]} />}
    >
      <Header
        title="My Duties"
        subtitle="Punch in, start service, complete & add reports"
        right={<ThemeButton />}
      />

      {error ? <ErrorBox message={error} onRetry={reload} /> : null}

      <Segmented
        options={[
          { value: 'active', label: `Active (${activeDuties.length})` },
          { value: 'completed', label: `Completed (${completedDuties.length})` },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'active' ? (
        activeDuties.length === 0 ? (
          <EmptyState
            icon="clipboard-outline"
            title="No active duties"
            text="Accept open work from Available Work, or wait for your vendor to assign you a booking."
            action={
              <Button
                title="Browse available work"
                size="sm"
                full={false}
                icon="briefcase-outline"
                onPress={() => nav.push('StaffWorks')}
              />
            }
          />
        ) : (
          <View style={{ gap: 12 }}>
            {activeDuties.map((b) => {
              const status = b.status;
              const canRelease = ['Staff Assigned', 'On the Way', 'Booked'].includes(status);
              const busyFor = (action) => busy === `${b.id}:${action}`;
              const anyBusy = Boolean(busy);
              return (
                <Card key={b.id} style={{ gap: 10 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={{ fontSize: 13, fontWeight: '800', color: c.muted, letterSpacing: 0.4 }}>{b.code}</Text>
                    <StatusPill status={status} />
                  </View>

                  <View>
                    <Text style={{ fontSize: 17, fontWeight: '800', color: c.text, letterSpacing: -0.2 }}>
                      {b.serviceName}
                    </Text>
                    <Text style={{ fontSize: 12.3, color: c.muted, marginTop: 2 }}>
                      {[b.categoryLabel, b.groupName].filter(Boolean).join(' · ') || 'Trunestt service'}
                    </Text>
                  </View>

                  <View style={{ gap: 6 }}>
                    <InfoRow
                      c={c}
                      icon="calendar-outline"
                      strong
                      text={`${fmtDay(b.date)} · ${b.time}${b.duration ? ` · ${b.duration}` : ''}`}
                    />
                    <InfoRow c={c} icon="person-outline" text={b.customerName || 'Customer'} />
                    <InfoRow c={c} icon="location-outline" text={b.address} />
                    {b.staffPreference && b.staffPreference !== 'Any' ? (
                      <InfoRow c={c} icon="people-outline" text={`Customer staff preference: ${b.staffPreference}`} />
                    ) : null}
                    {b.eta && b.eta !== '—' && b.eta !== '-' ? (
                      <InfoRow c={c} icon="time-outline" text={`ETA: ${b.eta}`} />
                    ) : null}
                    {b.punchedInAt ? (
                      <InfoRow c={c} icon="log-in-outline" text={`Punched in ${fmtDateTime(b.punchedInAt)}`} />
                    ) : null}
                    {Number(b.extraHours) > 0 ? (
                      <InfoRow
                        c={c}
                        icon="hourglass-outline"
                        color={c.green}
                        text={`Approved extra hours: ${b.extraHours} hr`}
                      />
                    ) : null}
                    {b.vendorName && b.vendorName !== '—' ? (
                      <InfoRow c={c} icon="business-outline" text={`Vendor: ${b.vendorName}`} />
                    ) : null}
                  </View>

                  {b.reports && b.reports.length > 0 ? (
                    <View style={{ gap: 8 }}>
                      <SectionLabel style={{ marginTop: 2 }}>Patient reports ({b.reports.length})</SectionLabel>
                      {b.reports.map((report, index) => (
                        <ReportCard key={report.id || index} report={report} />
                      ))}
                    </View>
                  ) : null}

                  <View style={{ gap: 8, borderTopWidth: 1, borderTopColor: c.border, paddingTop: 11 }}>
                    {status === 'Staff Assigned' || status === 'Booked' ? (
                      <>
                        <Button
                          title={busyFor('punch-in') ? 'Punching in…' : 'Punch in · On the way'}
                          icon="navigate-outline"
                          onPress={() => onPrimary(b, 'punch-in')}
                          loading={busyFor('punch-in')}
                          disabled={anyBusy}
                        />
                        <Button
                          title={busyFor('start') ? 'Starting…' : 'Start service directly'}
                          variant="outline"
                          size="sm"
                          icon="play-outline"
                          onPress={() => onPrimary(b, 'start')}
                          loading={busyFor('start')}
                          disabled={anyBusy}
                        />
                      </>
                    ) : null}

                    {status === 'On the Way' ? (
                      <Button
                        title={busyFor('start') ? 'Starting…' : 'Start service'}
                        icon="play-circle-outline"
                        onPress={() => onPrimary(b, 'start')}
                        loading={busyFor('start')}
                        disabled={anyBusy}
                      />
                    ) : null}

                    {status === 'In Service' ? (
                      <Button
                        title={busyFor('punch-out') ? 'Completing…' : 'Complete & punch out'}
                        icon="checkmark-done-circle-outline"
                        onPress={() => onPrimary(b, 'punch-out')}
                        loading={busyFor('punch-out')}
                        disabled={anyBusy}
                      />
                    ) : null}

                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <Button
                        title="Extra hours"
                        variant="outline"
                        size="sm"
                        icon="time-outline"
                        onPress={() => openExtra(b)}
                        disabled={anyBusy}
                        style={{ flex: 1 }}
                      />
                      <Button
                        title="Add report"
                        variant="outline"
                        size="sm"
                        icon="document-text-outline"
                        onPress={() => openReport(b)}
                        disabled={anyBusy}
                        style={{ flex: 1 }}
                      />
                    </View>

                    {canRelease ? (
                      <Button
                        title={busyFor('release') ? 'Releasing…' : 'Release duty'}
                        variant="danger"
                        size="sm"
                        icon="arrow-undo-outline"
                        onPress={() => confirmRelease(b)}
                        loading={busyFor('release')}
                        disabled={anyBusy}
                      />
                    ) : null}
                  </View>
                </Card>
              );
            })}
          </View>
        )
      ) : completedDuties.length === 0 ? (
        <EmptyState
          icon="checkmark-done-outline"
          title="No completed duties yet"
          text="Once you punch out of a duty, it moves here with its completion time and patient reports."
        />
      ) : (
        <View style={{ gap: 10 }}>
          {completedDuties.map((b) => (
            <Card key={b.id} style={{ gap: 9 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <Text style={{ fontSize: 12.8, fontWeight: '800', color: c.muted, letterSpacing: 0.4 }}>{b.code}</Text>
                <StatusPill status={b.status} />
              </View>
              <View>
                <Text style={{ fontSize: 15.5, fontWeight: '800', color: c.text }}>{b.serviceName}</Text>
                <Text style={{ fontSize: 12.3, color: c.muted, marginTop: 2 }}>
                  {[b.categoryLabel, b.groupName].filter(Boolean).join(' · ') || 'Trunestt service'}
                </Text>
              </View>
              <View style={{ gap: 5 }}>
                <InfoRow c={c} icon="calendar-outline" strong text={`${fmtDay(b.date)} · ${b.time}`} />
                <InfoRow c={c} icon="person-outline" text={b.customerName || 'Customer'} />
                <InfoRow
                  c={c}
                  icon="checkmark-done-outline"
                  color={c.green}
                  text={`Completed ${fmtDateTime(b.punchedOutAt || b.updatedAt)}`}
                />
                {Number(b.extraHours) > 0 ? (
                  <InfoRow c={c} icon="hourglass-outline" text={`Approved extra hours: ${b.extraHours} hr`} />
                ) : null}
              </View>

              {b.reports && b.reports.length > 0 ? (
                <View style={{ gap: 8 }}>
                  <SectionLabel style={{ marginTop: 2 }}>Patient reports ({b.reports.length})</SectionLabel>
                  {b.reports.map((report, index) => (
                    <ReportCard key={report.id || index} report={report} />
                  ))}
                </View>
              ) : (
                <Text style={{ fontSize: 12.3, color: c.faint, lineHeight: 17 }}>
                  No patient report added for this visit yet.
                </Text>
              )}

              <Button
                title="Add patient report"
                variant="outline"
                size="sm"
                icon="document-text-outline"
                onPress={() => openReport(b)}
                disabled={Boolean(busy)}
              />
            </Card>
          ))}
        </View>
      )}

      {/* ---------------------------------------------------- extra hours modal */}
      <ModalSheet
        visible={Boolean(extraTarget)}
        onClose={closeExtra}
        title={extraTarget ? `Request extra hours · ${extraTarget.code}` : 'Request extra hours'}
        subtitle={
          extraTarget ? `${extraTarget.serviceName} · ${fmtDay(extraTarget.date)} · ${extraTarget.time}` : undefined
        }
        footer={
          <>
            {extraError ? <ErrorBox message={extraError} /> : null}
            <Button
              title="Send request to vendor"
              icon="send-outline"
              onPress={submitExtra}
              loading={extraSaving}
              disabled={extraSaving}
            />
          </>
        }
      >
        <Notice
          tone="blue"
          icon="time-outline"
          title="Needs vendor approval"
          text="Extra hours are reviewed by your vendor. You don't need to collect anything from the customer — just share the hours and the reason."
        />

        <Field label="Extra hours needed" required hint="Enter a whole number between 1 and 12.">
          <Input
            value={extraHours}
            onChangeText={(v) => {
              setExtraHours(digitsOnly(v).slice(0, 2));
              if (extraError) setExtraError('');
            }}
            placeholder="e.g. 2"
            keyboardType="number-pad"
            maxLength={2}
          />
          <View style={{ marginTop: 8 }}>
            <Chips
              options={EXTRA_QUICK}
              value={extraHours}
              onChange={(v) => {
                setExtraHours(v);
                if (extraError) setExtraError('');
              }}
            />
          </View>
        </Field>

        <Field label="Reason" required hint="Tell your vendor why the visit needs more time.">
          <Input
            value={extraReason}
            onChangeText={(v) => {
              setExtraReason(v);
              if (extraError) setExtraError('');
            }}
            placeholder="e.g. Additional dressing changes and physiotherapy exercises"
            multiline
            style={{ minHeight: 84 }}
          />
        </Field>
      </ModalSheet>

      {/* -------------------------------------------------------- report modal */}
      <ModalSheet
        visible={Boolean(reportTarget)}
        onClose={closeReport}
        title={reportTarget ? `Patient report · ${reportTarget.code}` : 'Patient report'}
        subtitle={
          reportTarget ? `${reportTarget.serviceName} · ${reportTarget.customerName || 'Customer'}` : undefined
        }
        footer={
          <>
            {reportError ? <ErrorBox message={reportError} /> : null}
            <Button
              title="Save report"
              icon="save-outline"
              onPress={submitReport}
              loading={reportSaving}
              disabled={reportSaving}
            />
          </>
        }
      >
        <Notice
          tone="teal"
          icon="document-text-outline"
          title="Shared with the customer instantly"
          text="Add at least one vitals reading, medicine or note. The report appears in the customer's booking and your vendor's report list."
        />

        <View style={{ gap: 7 }}>
          <Text style={{ fontSize: 12.5, fontWeight: '700', color: c.muted }}>Patient condition</Text>
          <Chips options={CONDITIONS} value={reportForm.condition} onChange={(v) => setReportField('condition', v)} />
        </View>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Field label="BP" style={{ flex: 1 }}>
            <Input
              value={reportForm.bp}
              onChangeText={(v) => setReportField('bp', v)}
              placeholder="120/80"
              style={{ minHeight: 44 }}
            />
          </Field>
          <Field label="Sugar" style={{ flex: 1 }}>
            <Input
              value={reportForm.sugar}
              onChangeText={(v) => setReportField('sugar', v)}
              placeholder="110 mg/dL"
              style={{ minHeight: 44 }}
            />
          </Field>
        </View>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Field label="Temp" style={{ flex: 1 }}>
            <Input
              value={reportForm.temp}
              onChangeText={(v) => setReportField('temp', v)}
              placeholder="98.6 °F"
              style={{ minHeight: 44 }}
            />
          </Field>
          <Field label="Pulse" style={{ flex: 1 }}>
            <Input
              value={reportForm.pulse}
              onChangeText={(v) => setReportField('pulse', v)}
              placeholder="76 bpm"
              style={{ minHeight: 44 }}
            />
          </Field>
        </View>

        <Field label="Medicines given">
          <Input
            value={reportForm.medicines}
            onChangeText={(v) => setReportField('medicines', v)}
            placeholder="e.g. Paracetamol 500 mg after food"
            multiline
            style={{ minHeight: 72 }}
          />
        </Field>

        <Field label="Notes for the customer">
          <Input
            value={reportForm.notes}
            onChangeText={(v) => setReportField('notes', v)}
            placeholder="e.g. Patient is stable, next dressing change after 2 days"
            multiline
            style={{ minHeight: 84 }}
          />
        </Field>

        <Field label="Photo note" hint="Optional — describe any photo or document you attached.">
          <Input
            value={reportForm.photoNote}
            onChangeText={(v) => setReportField('photoNote', v)}
            placeholder="e.g. Wound photo attached to the visit record"
          />
        </Field>
      </ModalSheet>
    </Screen>
  );
}
