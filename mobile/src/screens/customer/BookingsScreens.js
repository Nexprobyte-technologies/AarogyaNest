import React, { useMemo, useState } from 'react';
import { RefreshControl, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Text } from '../../components/LocalizedText.jsx';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.js';
import { useNav } from '../../navigation/NavContext.js';
import { useTheme } from '../../theme/ThemeContext.js';
import { fmtDateTime, fmtDay, toneColors, toneFor } from '../../lib/format.js';
import { useLoad } from '../../lib/useLoad.js';
import {
  Badge,
  Button,
  Card,
  Chips,
  EmptyState,
  ErrorBox,
  Header,
  Loader,
  Screen,
  SectionLabel,
  StatusPill,
  ThemeButton,
  useToast,
  useLocalizedAlert,
} from '../../components/UI.jsx';
import {
  BookingCard,
  CustomerTabs,
  PaymentSummary,
  ReportCard,
} from '../../components/BookingBits.jsx';

const isActive = (b) => !['Completed', 'Cancelled'].includes(b.status);

/* ------------------------------------------------------------- my bookings */

export function BookingsScreen() {
  const { c } = useTheme();
  const nav = useNav();
  const [filter, setFilter] = useState('all');
  const { data, loading, refreshing, error, reload, refresh } = useLoad(() => api('/bookings'));

  const bookings = useMemo(() => (Array.isArray(data) ? data : []), [data]);
  const counts = useMemo(
    () => ({
      all: bookings.length,
      active: bookings.filter(isActive).length,
      completed: bookings.filter((b) => b.status === 'Completed').length,
      cancelled: bookings.filter((b) => b.status === 'Cancelled').length,
    }),
    [bookings],
  );

  const visible = useMemo(() => {
    if (filter === 'active') return bookings.filter(isActive);
    if (filter === 'completed') return bookings.filter((b) => b.status === 'Completed');
    if (filter === 'cancelled') return bookings.filter((b) => b.status === 'Cancelled');
    return bookings;
  }, [bookings, filter]);

  return (
    <Screen
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.primary} colors={[c.primary]} />}
      floatingFooter
      footer={<CustomerTabs active="bookings" />}
    >
      <Header
        title="My Bookings"
        subtitle="Track every visit from booking to completion"
        right={<ThemeButton />}
      />

      {error ? <ErrorBox message={error} onRetry={reload} /> : null}

      {loading && !data ? (
        <Loader label="Loading your bookings…" />
      ) : bookings.length === 0 ? (
        <EmptyState
          icon="calendar-outline"
          title="No bookings yet"
          text="Book your first MedAlpha, Clean Care or Physio Care service from the home tab."
          action={
            <Button
              title="Book a service"
              icon="add-circle-outline"
              size="sm"
              full={false}
              onPress={() => nav.reset('CustomerHome')}
            />
          }
        />
      ) : (
        <>
          <Chips
            options={[
              { value: 'all', label: `All (${counts.all})` },
              { value: 'active', label: `Active (${counts.active})` },
              { value: 'completed', label: `Completed (${counts.completed})` },
              { value: 'cancelled', label: `Cancelled (${counts.cancelled})` },
            ]}
            value={filter}
            onChange={setFilter}
          />

          {visible.length === 0 ? (
            <EmptyState
              icon="file-tray-outline"
              title={`No ${filter} bookings`}
              text={
                filter === 'active'
                  ? 'Bookings that are booked, assigned or in service will appear here.'
                  : `You have no ${filter} bookings right now.`
              }
            />
          ) : (
            <View style={{ gap: 10 }}>
              {visible.map((b) => (
                <BookingCard
                  key={b.id}
                  booking={b}
                  onPress={() => nav.push('BookingDetail', { bookingId: b.id, booking: b })}
                />
              ))}
            </View>
          )}
        </>
      )}
    </Screen>
  );
}

/* ----------------------------------------------------------- booking detail */

export function BookingDetailScreen({ params = {} }) {
  const { bookingId, booking: initial } = params;
  const { c } = useTheme();
  const nav = useNav();
  const { user } = useAuth();
  const { show } = useToast();
  const localizedAlert = useLocalizedAlert();

  const { data, loading, refreshing, error, reload, refresh } = useLoad(
    () => api(`/bookings/${encodeURIComponent(bookingId)}/track`),
    [bookingId],
  );
  const [cancelling, setCancelling] = useState(false);

  const booking = data?.booking || null;
  const events = data?.events || [];

  const confirmCancel = () => {
    if (!booking || cancelling) return;
    localizedAlert(
      'Cancel this booking?',
      `Booking ${booking.code} (${booking.serviceName}) will be cancelled. Any online payment is marked for refund.`,
      [
        { text: 'Keep booking', style: 'cancel' },
        {
          text: 'Cancel booking',
          style: 'destructive',
          onPress: async () => {
            setCancelling(true);
            try {
              await api(`/bookings/${encodeURIComponent(booking.id)}/cancel`, {
                method: 'POST',
                body: { reason: 'Cancelled by customer from the app.' },
              });
              show(`Booking ${booking.code} cancelled.`);
              await reload();
            } catch (err) {
              show(err?.message || 'Unable to cancel the booking.', 'error');
            } finally {
              setCancelling(false);
            }
          },
        },
      ],
    );
  };

  if (loading && !data) {
    return (
      <Screen>
        <Header title={initial?.code || 'Booking details'} subtitle="Loading live status…" right={<ThemeButton />} />
        <Loader label="Loading booking…" />
      </Screen>
    );
  }

  if (!booking) {
    return (
      <Screen>
        <Header title={initial?.code || 'Booking details'} right={<ThemeButton />} />
        <ErrorBox message={error || 'Booking not found.'} onRetry={reload} />
      </Screen>
    );
  }

  const tone = toneColors(c, toneFor(booking.status));
  const canCancel =
    user?.role === 'customer' && ['Booked', 'Staff Assigned'].includes(booking.status);
  const isCash = booking.paymentMethod === 'Cash After Service';

  return (
    <Screen
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.primary} colors={[c.primary]} />}
    >
      <Header
        title={`Booking ${booking.code}`}
        subtitle={`${booking.serviceName} · ${booking.categoryLabel || 'Trunestt'}`}
        right={<ThemeButton />}
      />

      {error ? <ErrorBox message={error} onRetry={reload} /> : null}

      <Card style={{ backgroundColor: tone.bg, borderColor: 'transparent', gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <Text style={{ fontSize: 13, fontWeight: '800', color: tone.fg, letterSpacing: 0.4 }}>{booking.code}</Text>
          <StatusPill status={booking.status} />
        </View>
        <Text style={{ fontSize: 19, fontWeight: '800', color: c.text, lineHeight: 24 }}>{booking.serviceName}</Text>
        {booking.groupName ? (
          <Text style={{ fontSize: 12.5, color: c.muted }}>{booking.groupName}</Text>
        ) : null}
        <View style={{ gap: 5, marginTop: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
            <Ionicons name="calendar-outline" size={15} color={c.muted} />
            <Text style={{ fontSize: 13, color: c.text, fontWeight: '600', flex: 1 }}>
              {fmtDay(booking.date)} · {booking.time}
              {booking.duration ? ` · ${booking.duration}` : ''}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 7 }}>
            <Ionicons name="location-outline" size={15} color={c.muted} style={{ marginTop: 1 }} />
            <Text style={{ fontSize: 13, color: c.text, lineHeight: 18, flex: 1 }}>{booking.address}</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
            <Ionicons name="person-outline" size={15} color={c.muted} />
            <Text style={{ fontSize: 13, color: c.text, flex: 1 }}>
              {booking.staffId ? `${booking.staffName} · ${booking.vendorName}` : 'Staff will be assigned soon'}
            </Text>
          </View>
          {booking.eta && booking.eta !== '—' && booking.eta !== '-' ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
              <Ionicons name="time-outline" size={15} color={c.muted} />
              <Text style={{ fontSize: 13, color: c.text, flex: 1 }}>ETA: {booking.eta}</Text>
            </View>
          ) : null}
        </View>
      </Card>

      {booking.total !== undefined ? (
        <Card style={{ gap: 10 }}>
          <SectionLabel style={{ marginTop: 0 }}>Payment summary</SectionLabel>
          <PaymentSummary booking={booking} c={c} />
          {isCash && booking.status !== 'Cancelled' ? (
            <Text style={{ fontSize: 12, color: c.muted, lineHeight: 18 }}>
              Please keep the cash amount ready for the staff after the service. Once collected, the payment is marked as paid.
            </Text>
          ) : null}
        </Card>
      ) : null}

      {booking.reports && booking.reports.length > 0 ? (
        <View style={{ gap: 10 }}>
          <SectionLabel>Patient reports ({booking.reports.length})</SectionLabel>
          {booking.reports.map((report, index) => (
            <ReportCard key={report.id || index} report={report} />
          ))}
        </View>
      ) : null}

      <BookingDocuments bookingId={booking.id} />

      <Card style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <SectionLabel style={{ marginTop: 0 }}>Live tracking</SectionLabel>
          <Badge tone="gray">{events.length} update{events.length === 1 ? '' : 's'}</Badge>
        </View>

        {events.length === 0 ? (
          <Text style={{ fontSize: 13, color: c.muted, lineHeight: 19 }}>
            No tracking updates yet. Refresh in a moment to see the latest status.
          </Text>
        ) : (
          <View>
            {events.map((event, index) => {
              const last = index === events.length - 1;
              const eTone = toneColors(c, toneFor(event.status));
              return (
                <View key={event.id || index} style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ width: 18, alignItems: 'center' }}>
                    <View
                      style={{
                        width: last ? 14 : 10,
                        height: last ? 14 : 10,
                        borderRadius: 7,
                        marginTop: 3,
                        backgroundColor: eTone.fg,
                        borderWidth: last ? 3 : 0,
                        borderColor: eTone.bg,
                      }}
                    />
                    {!last ? <View style={{ width: 2, flex: 1, backgroundColor: c.border, marginVertical: 2 }} /> : null}
                  </View>
                  <View style={{ flex: 1, paddingBottom: last ? 0 : 14 }}>
                    <Text style={{ fontSize: 13.8, fontWeight: '800', color: c.text }}>{event.status}</Text>
                    {event.note ? (
                      <Text style={{ fontSize: 12.8, color: c.muted, lineHeight: 18, marginTop: 2 }}>{event.note}</Text>
                    ) : null}
                    <Text style={{ fontSize: 11.3, color: c.faint, marginTop: 3 }}>
                      {[event.actor, fmtDateTime(event.createdAt)].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </Card>

      {canCancel ? (
        <View style={{ gap: 8 }}>
          <Button
            title={cancelling ? 'Cancelling…' : 'Cancel booking'}
            variant="danger"
            icon="close-circle-outline"
            onPress={confirmCancel}
            loading={cancelling}
            disabled={cancelling}
          />
          <Text style={{ fontSize: 11.5, color: c.faint, textAlign: 'center', lineHeight: 16 }}>
            Free cancellation is available while the booking is Booked or Staff Assigned. Online payments are refunded.
          </Text>
        </View>
      ) : null}
    </Screen>
  );
}

function BookingDocuments({ bookingId }) {
  const { c } = useTheme();
  const { show } = useToast();
  const { data, loading, error, reload, setData } = useLoad(() => api(`/bookings/${encodeURIComponent(bookingId)}/documents`), [bookingId]);
  const [busy, setBusy] = useState(false);
  const documents = Array.isArray(data) ? data : [];
  const upload = async () => {
    if (busy) return;
    const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false, type: ['application/pdf', 'image/*', 'text/plain', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'] });
    const file = result.canceled ? null : result.assets?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return show('Choose a document that is 5 MB or smaller.', 'error');
    const extension = String(file.name || '').split('.').pop()?.toLowerCase();
    const mimeByExtension = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', txt: 'text/plain', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
    const mimeType = file.mimeType && file.mimeType !== 'application/octet-stream' ? file.mimeType : mimeByExtension[extension] || '';
    if (!mimeType) return show('Choose a PDF, image, text or Word document.', 'error');
    setBusy(true);
    try {
      const contentBase64 = await FileSystem.readAsStringAsync(file.uri, { encoding: FileSystem.EncodingType.Base64 });
      const saved = await api(`/bookings/${encodeURIComponent(bookingId)}/documents`, { method: 'POST', body: { fileName: file.name, mimeType, contentBase64 } });
      setData((current) => [saved, ...(Array.isArray(current) ? current : [])]);
      show('Document saved to this booking.');
    } catch (err) { show(err?.message || 'Unable to upload the document.', 'error'); }
    finally { setBusy(false); }
  };
  const open = async (document) => {
    setBusy(true);
    try {
      const saved = await api(`/bookings/documents/${encodeURIComponent(document.id)}`);
      const safeName = String(saved.fileName || 'document').replace(/[\\/:*?"<>|]/g, '_');
      const uri = `${FileSystem.cacheDirectory}${Date.now()}-${safeName}`;
      await FileSystem.writeAsStringAsync(uri, saved.contentBase64, { encoding: FileSystem.EncodingType.Base64 });
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: saved.mimeType, dialogTitle: saved.fileName });
      else show('Document saved in the app cache; sharing is unavailable on this device.', 'error');
    } catch (err) { show(err?.message || 'Unable to open the document.', 'error'); }
    finally { setBusy(false); }
  };
  const remove = async (document) => {
    try {
      await api(`/bookings/documents/${encodeURIComponent(document.id)}`, { method: 'DELETE' });
      setData((current) => (Array.isArray(current) ? current.filter((item) => item.id !== document.id) : []));
      show('Document removed.');
    } catch (err) { show(err?.message || 'Unable to remove the document.', 'error'); }
  };
  const sizeLabel = (bytes) => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return <Card style={{ gap: 11 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
      <SectionLabel style={{ marginTop: 0 }}>Booking documents ({documents.length})</SectionLabel>
      <Button title="Upload" size="sm" icon="cloud-upload-outline" onPress={upload} loading={busy} full={false} />
    </View>
    <Text style={{ color: c.muted, fontSize: 12.5, lineHeight: 18 }}>Save prescriptions, referral letters and other documents with this booking. PDF, images, text and Word files up to 5 MB.</Text>
    {loading && !data ? <Text style={{ color: c.muted, fontSize: 13 }}>Loading saved documents…</Text> : error ? <ErrorBox message={error} onRetry={reload} /> : documents.length === 0 ? <Text style={{ color: c.faint, fontSize: 13 }}>No documents saved for this booking yet.</Text> : documents.map((document) => <View key={document.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 9, borderTopWidth: 1, borderTopColor: c.border, paddingTop: 10 }}>
      <Ionicons name="document-text-outline" size={21} color={c.primary} />
      <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={{ color: c.text, fontWeight: '700', fontSize: 13 }}>{document.fileName}</Text><Text style={{ color: c.faint, fontSize: 11.5 }}>{sizeLabel(document.sizeBytes || 0)} · {fmtDateTime(document.createdAt)}</Text></View>
      <Button title="Open" size="sm" variant="outline" onPress={() => open(document)} full={false} />
      <Button title="Delete" size="sm" variant="danger" onPress={() => remove(document)} full={false} />
    </View>)}
  </Card>;
}
