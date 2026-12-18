import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, View } from 'react-native';
import { Text } from '../../components/LocalizedText.jsx';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../api/client.js';
import { useNav } from '../../navigation/NavContext.js';
import { useTheme } from '../../theme/ThemeContext.js';
import { LANGUAGE_STORAGE_KEY, useLocalization } from '../../lib/LocalizationContext.js';
import {
  VOICE_LANGUAGES,
  categoryIcon,
  inr,
  withAlpha,
} from '../../lib/format.js';
import { speakText, stopSpeaking } from '../../lib/speech.js';
import { useLoad } from '../../lib/useLoad.js';
import {
  Badge,
  Button,
  Card,
  Chips,
  EmptyState,
  ErrorBox,
  Header,
  Input,
  Loader,
  Screen,
  SectionLabel,
  ThemeButton,
  useToast,
} from '../../components/UI.jsx';

const VOICE_ACCESS_KEY = 'aarogyanest_voice_enabled';

/* ------------------------------------------------------ category → groups */

export function CategoryGroupsScreen({ params = {} }) {
  const { category } = params;
  const { c } = useTheme();
  const nav = useNav();
  const { data, loading, refreshing, error, reload, refresh } = useLoad(() =>
    api(`/catalog/categories/${encodeURIComponent(category?.slug || '')}/groups`),
  );

  const groups = Array.isArray(data) ? data : [];
  const accent = category?.color || c.primary;
  const tint = withAlpha(accent, 0.15);

  return (
    <Screen
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.primary} colors={[c.primary]} />}
    >
      <Header
        title={category?.label || 'Service groups'}
        subtitle={category?.name ? `${category.name} · choose a group` : 'Choose a service group'}
        right={<ThemeButton />}
      />

      {category ? (
        <Card style={{ backgroundColor: tint || c.primarySoft, borderColor: 'transparent', padding: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View
              style={{
                width: 46,
                height: 46,
                borderRadius: 15,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: c.surface,
              }}
            >
              <Ionicons name={categoryIcon(category.slug)} size={23} color={accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14.5, fontWeight: '800', color: c.text }}>{category.label}</Text>
              <Text style={{ fontSize: 12.6, color: c.muted, lineHeight: 18, marginTop: 2 }}>{category.blurb}</Text>
            </View>
          </View>
        </Card>
      ) : null}

      {error ? <ErrorBox message={error} onRetry={reload} /> : null}

      {loading && !data ? (
        <Loader label="Loading groups…" />
      ) : groups.length === 0 && !error ? (
        <EmptyState
          icon="albums-outline"
          title="No groups yet"
          text="Service groups for this category will appear here once added by the admin."
        />
      ) : (
        <View style={{ gap: 10 }}>
          {groups.map((group, index) => (
            <Card
              key={group.id}
              onPress={() => nav.push('GroupServices', { group, category })}
              style={{ padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}
            >
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 13,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: tint || c.primarySoft,
                }}
              >
                <Text style={{ fontSize: 15, fontWeight: '800', color: c.mode === 'dark' ? c.text : accent }}>
                  {String(index + 1).padStart(2, '0')}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15, fontWeight: '800', color: c.text }}>{group.name}</Text>
                <Text style={{ fontSize: 12.4, color: c.muted, marginTop: 2 }}>
                  {group.serviceCount} service{group.serviceCount === 1 ? '' : 's'} available
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={19} color={c.faint} />
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}

/* --------------------------------------------------------- group → services */

export function GroupServicesScreen({ params = {} }) {
  const { group, category } = params;
  const { c } = useTheme();
  const nav = useNav();
  const [search, setSearch] = useState('');

  const { data, loading, refreshing, error, reload, refresh } = useLoad(
    () => api(`/catalog/services?groupId=${encodeURIComponent(group?.id || '')}`),
    [group?.id],
  );

  const services = useMemo(() => {
    const list = Array.isArray(data) ? data : [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter((s) =>
      [s.name, s.description, s.groupName].filter(Boolean).some((v) => String(v).toLowerCase().includes(q)),
    );
  }, [data, search]);

  return (
    <Screen
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.primary} colors={[c.primary]} />}
    >
      <Header
        title={group?.name || 'Services'}
        subtitle={category?.label ? `${category.label} · ${(data || []).length} services` : 'Choose a service to continue'}
        right={<ThemeButton />}
      />

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          backgroundColor: c.surface,
          borderWidth: 1,
          borderColor: c.border,
          borderRadius: 13,
          paddingHorizontal: 12,
        }}
      >
        <Ionicons name="search-outline" size={17} color={c.muted} />
        <Input
          value={search}
          onChangeText={setSearch}
          placeholder="Search services in this group"
          autoCapitalize="none"
          autoCorrect={false}
          style={{ flex: 1, borderWidth: 0, backgroundColor: 'transparent', paddingHorizontal: 0, minHeight: 42 }}
        />
        {search ? (
          <Pressable onPress={() => setSearch('')} hitSlop={8} accessibilityLabel="Clear search">
            <Ionicons name="close-circle" size={18} color={c.faint} />
          </Pressable>
        ) : null}
      </View>

      {error ? <ErrorBox message={error} onRetry={reload} /> : null}

      {loading && !data ? (
        <Loader label="Loading services…" />
      ) : services.length === 0 ? (
        <EmptyState
          icon="search-outline"
          title={search ? 'No matching services' : 'No services in this group yet'}
          text={search ? 'Try a different search term or clear the search.' : 'Please check another group — new services are added regularly.'}
        />
      ) : (
        <View style={{ gap: 10 }}>
          {services.map((service) => (
            <Card
              key={service.id}
              onPress={() => nav.push('ServiceDetail', { serviceId: service.id, service })}
              style={{ padding: 14, gap: 7 }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 15.5, fontWeight: '800', color: c.text, lineHeight: 21 }}>{service.name}</Text>
                  <Text style={{ fontSize: 12.3, color: c.muted, marginTop: 2 }}>{service.groupName}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ fontSize: 17, fontWeight: '800', color: c.text }}>{inr(service.price)}</Text>
                  <Text style={{ fontSize: 10.5, color: c.faint, fontWeight: '700' }}>+ platform fee</Text>
                </View>
              </View>
              <Text numberOfLines={2} style={{ fontSize: 12.8, color: c.muted, lineHeight: 18 }}>
                {service.description}
              </Text>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  borderTopWidth: 1,
                  borderTopColor: c.border,
                  paddingTop: 9,
                  marginTop: 2,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ionicons name="time-outline" size={14} color={c.muted} />
                  <Text style={{ fontSize: 12.2, color: c.muted, fontWeight: '600' }}>{service.duration}</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ionicons name="star" size={13} color="#F59E0B" />
                  <Text style={{ fontSize: 12.2, color: c.muted, fontWeight: '600' }}>{service.rating}</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flex: 1 }}>
                  <Ionicons name="volume-high-outline" size={14} color={c.muted} />
                  <Text style={{ fontSize: 12.2, color: c.muted, fontWeight: '600' }}>6 languages</Text>
                </View>
                <View
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 14,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: c.surface3,
                  }}
                >
                  <Ionicons name="chevron-forward" size={16} color={c.text} />
                </View>
              </View>
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}

/* ------------------------------------------------------------ service detail */

export function ServiceDetailScreen({ params = {} }) {
  const { serviceId, service: initial } = params;
  const { c } = useTheme();
  const nav = useNav();
  const { show } = useToast();
  const { setLanguage: setAppLanguage } = useLocalization();

  const id = serviceId || initial?.id;
  const { data, loading, error, reload } = useLoad(() => api(`/catalog/services/${id}`), [id]);
  const service = data || initial || null;

  const [lang, setLang] = useState('en');
  const [voiceText, setVoiceText] = useState('');
  const [voiceLangCode, setVoiceLangCode] = useState('en-IN');
  const [voiceLoading, setVoiceLoading] = useState(true);
  const [voiceError, setVoiceError] = useState('');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [speaking, setSpeaking] = useState(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    AsyncStorage.multiGet([LANGUAGE_STORAGE_KEY, VOICE_ACCESS_KEY])
      .then(([[, savedLanguage], [, savedVoiceAccess]]) => {
        if (mounted.current && savedLanguage && VOICE_LANGUAGES.some((l) => l.code === savedLanguage)) {
          setLang(savedLanguage);
        }
        if (mounted.current && savedVoiceAccess === 'false') setVoiceEnabled(false);
      })
      .catch((error) => {
        if (mounted.current) show(error?.message || 'Could not load saved voice settings.', 'error');
      });
    return () => {
      mounted.current = false;
      stopSpeaking();
    };
  }, []);

  useEffect(() => {
    if (!id) return undefined;
    let alive = true;
    stopSpeaking();
    setSpeaking(false);
    setVoiceLoading(true);
    setVoiceError('');
    api(`/catalog/services/${encodeURIComponent(id)}/voice?lang=${lang}`)
      .then((res) => {
        if (!alive) return;
        setVoiceText(res?.text || '');
        setVoiceLangCode(res?.langCode || VOICE_LANGUAGES.find((l) => l.code === lang)?.lang || 'en-IN');
      })
      .catch((err) => {
        if (!alive) return;
        const fallback = service?.voice?.[lang] || '';
        setVoiceText(fallback);
        setVoiceLangCode(VOICE_LANGUAGES.find((l) => l.code === lang)?.lang || 'en-IN');
        setVoiceError(fallback ? '' : err?.message || 'Unable to load the voice description.');
      })
      .finally(() => {
        if (alive) setVoiceLoading(false);
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, lang]);

  const changeLang = (code) => {
    if (code === lang) return;
    stopSpeaking();
    setSpeaking(false);
    setLang(code);
    setAppLanguage(code);
    AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, code).catch((error) => {
      show(error?.message || 'Could not save your language preference.', 'error');
    });
  };

  const play = () => {
    if (!voiceText) {
      show('Voice text is not available for this language yet.', 'error');
      return;
    }
    speakText(voiceText, voiceLangCode, {
      onStart: () => setSpeaking(true),
      onDone: () => setSpeaking(false),
      onStopped: () => setSpeaking(false),
      onError: () => {
        setSpeaking(false);
        show('Voice playback is not available on this device. Check the text-to-speech language pack.', 'error');
      },
    });
  };

  const stop = () => {
    stopSpeaking();
    setSpeaking(false);
  };

  const enableVoice = async () => {
    try {
      await AsyncStorage.setItem(VOICE_ACCESS_KEY, 'true');
      setVoiceEnabled(true);
    } catch (err) {
      show(err?.message || 'Could not enable voice assistance.', 'error');
    }
  };

  if (loading && !service) {
    return (
      <Screen>
        <Header title="Service details" right={<ThemeButton />} />
        <Loader label="Loading service…" />
      </Screen>
    );
  }

  if (!service) {
    return (
      <Screen>
        <Header title="Service details" right={<ThemeButton />} />
        <ErrorBox message={error || 'Service not found.'} onRetry={reload} />
      </Screen>
    );
  }

  const selectedLanguage = VOICE_LANGUAGES.find((l) => l.code === lang) || VOICE_LANGUAGES[0];

  return (
    <Screen
      footer={
        <Button
          title={`Book now · ${inr(service.price)}`}
          icon="calendar-outline"
          size="lg"
          onPress={() => nav.push('Booking', { service })}
        />
      }
    >
      <Header
        title={service.groupName || 'Service details'}
        subtitle={service.categoryLabel || 'AarogyaNest service'}
        right={<ThemeButton />}
      />

      {error ? <ErrorBox message={error} onRetry={reload} /> : null}

      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Badge tone="green" dot>
            {service.categoryLabel || 'Care service'}
          </Badge>
          {service.active === false ? <Badge tone="red">Currently unavailable</Badge> : null}
        </View>
        <Text style={{ fontSize: 23, fontWeight: '800', color: c.text, lineHeight: 29, letterSpacing: -0.4 }}>
          {service.name}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="star" size={15} color="#F59E0B" />
            <Text style={{ fontSize: 13, fontWeight: '700', color: c.text }}>{service.rating}</Text>
            <Text style={{ fontSize: 12.5, color: c.muted }}>rating</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Ionicons name="time-outline" size={15} color={c.muted} />
            <Text style={{ fontSize: 13, color: c.muted, fontWeight: '600' }}>{service.duration}</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Ionicons name="shield-checkmark-outline" size={15} color={c.muted} />
            <Text style={{ fontSize: 13, color: c.muted, fontWeight: '600' }}>Verified partner</Text>
          </View>
        </View>
      </View>

      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 11.5, fontWeight: '800', color: c.faint, letterSpacing: 0.6 }}>SERVICE PRICE</Text>
          <Text style={{ fontSize: 27, fontWeight: '800', color: c.text, letterSpacing: -0.5 }}>{inr(service.price)}</Text>
        </View>
        <View style={{ maxWidth: 150 }}>
          <Text style={{ fontSize: 12, color: c.muted, lineHeight: 17, textAlign: 'right' }}>
            Platform fee is shown at checkout before you pay.
          </Text>
        </View>
      </Card>

      <Card style={{ gap: 8 }}>
        <SectionLabel style={{ marginTop: 0 }}>About this service</SectionLabel>
        <Text style={{ fontSize: 13.8, color: c.text, lineHeight: 21 }}>{service.description}</Text>
      </Card>

      <Card style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: 13,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: c.primarySoft,
            }}
          >
            <Ionicons name="volume-high-outline" size={20} color={c.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 15.5, fontWeight: '800', color: c.text }}>Voice assistance</Text>
            <Text style={{ fontSize: 12.4, color: c.muted, marginTop: 1 }}>
              Choose a language to read and hear this service
            </Text>
          </View>
        </View>

        <Chips
          scroll
          options={VOICE_LANGUAGES.map((l) => ({ value: l.code, label: l.native }))}
          value={lang}
          onChange={changeLang}
        />

        <View
          style={{
            backgroundColor: c.surface2,
            borderWidth: 1,
            borderColor: c.border,
            borderRadius: 14,
            padding: 13,
            gap: 10,
            minHeight: 88,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="language-outline" size={14} color={c.muted} />
            <Text style={{ fontSize: 11.5, fontWeight: '800', color: c.muted, letterSpacing: 0.5 }}>
              {selectedLanguage.label.toUpperCase()} · {selectedLanguage.native}
            </Text>
          </View>

          {voiceLoading ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <ActivityIndicator size="small" color={c.primary} />
              <Text style={{ fontSize: 13, color: c.muted }}>Loading voice description…</Text>
            </View>
          ) : voiceText ? (
            <Text style={{ fontSize: 14.2, color: c.text, lineHeight: 22 }}>{voiceText}</Text>
          ) : (
            <Text style={{ fontSize: 13.2, color: c.muted, lineHeight: 19 }}>
              Voice description is not available for this language yet.
            </Text>
          )}

          {voiceError ? <Text style={{ fontSize: 12, color: c.red, lineHeight: 17 }}>{voiceError}</Text> : null}

          {voiceEnabled ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 }}>
              <Button
                title={speaking ? 'Stop voice' : 'Play voice'}
                icon={speaking ? 'stop-circle-outline' : 'play-circle-outline'}
                variant={speaking ? 'danger' : 'soft'}
                size="sm"
                full={false}
                onPress={speaking ? stop : play}
                disabled={voiceLoading || !voiceText}
              />
              {speaking ? <Text style={{ fontSize: 12, color: c.muted, flex: 1 }}>Speaking…</Text> : null}
            </View>
          ) : (
            <Button
              title="Enable voice assistance"
              icon="volume-high-outline"
              variant="soft"
              size="sm"
              full={false}
              onPress={enableVoice}
            />
          )}
        </View>

        <Text style={{ fontSize: 11.5, color: c.faint, lineHeight: 16 }}>
          Voice uses your device's text-to-speech engine. Playback quality depends on the language pack installed on your phone.
        </Text>
      </Card>
    </Screen>
  );
}
