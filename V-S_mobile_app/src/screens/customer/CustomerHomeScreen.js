import React, { useMemo, useRef, useState } from 'react';
import {
  Animated,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Text } from '../../components/LocalizedText.jsx';
import { FontAwesome, Ionicons } from '@expo/vector-icons';
import { api } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.js';
import { useNav } from '../../navigation/NavContext.js';
import { useTheme } from '../../theme/ThemeContext.js';
import { categoryIcon, firstName, fmtDay, inr, toneColors, withAlpha } from '../../lib/format.js';
import { useLoad } from '../../lib/useLoad.js';
import {
  Avatar,
  Button,
  Card,
  EmptyState,
  ErrorBox,
  IconButton,
  Input,
  Loader,
  Notice,
  Screen,
  SectionLabel,
  StatusPill,
  ThemeButton,
  useLocalizedAlert,
} from '../../components/UI.jsx';
import { CustomerTabs } from '../../components/BookingBits.jsx';

const QUICK_ACTIONS = [
  {
    key: 'book',
    image: require('../../../assets/quick-actions/available-work.jpg'),
    tone: 'blue',
    title: 'Book a Service',
    sub: 'Nursing, cleaning & physio care',
  },
  {
    key: 'bookings',
    screen: 'Bookings',
    image: require('../../../assets/quick-actions/my-duties.jpg'),
    tone: 'violet',
    title: 'My Bookings',
    sub: 'Track & manage your visits',
  },
  {
    key: 'alerts',
    screen: 'Notifications',
    image: require('../../../assets/quick-actions/extra-hours.jpg'),
    tone: 'amber',
    title: 'Notifications',
    sub: 'Updates on your bookings',
  },
  {
    key: 'profile',
    screen: 'CustomerProfile',
    image: require('../../../assets/quick-actions/my-reports.jpg'),
    tone: 'teal',
    title: 'My Profile',
    sub: 'Account & service address',
  },
];

const DARK_ACCENTS = {
  medalpha: '#34D399',
  cleaning: '#38BDF8',
  physio: '#A78BFA',
};

export default function CustomerHomeScreen() {
  const { c } = useTheme();
  const nav = useNav();
  const { user, logout } = useAuth();
  const localizedAlert = useLocalizedAlert();
  const { width } = useWindowDimensions();
  const scrollRef = useRef(null);
  const servicesY = useRef(0);
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [favorites, setFavorites] = useState({});

  const { data, loading, refreshing, error, reload, refresh } = useLoad(
    async () => {
      const [categories, services, bookings, notif] = await Promise.all([
        api('/catalog/categories'),
        api('/catalog/services').catch(() => []),
        api('/bookings').catch(() => []),
        api('/notifications?limit=1').catch(() => ({ unread: 0 })),
      ]);
      return {
        categories: Array.isArray(categories) ? categories : [],
        services: Array.isArray(services) ? services : [],
        bookings: Array.isArray(bookings) ? bookings : [],
        unread: notif?.unread || 0,
      };
    },
    [],
    { pollInterval: 15000 },
  );

  const confirmLogout = () => {
    localizedAlert('Sign out?', 'You can sign back in with your phone or email anytime.', [
      { text: 'Stay signed in', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => logout() },
    ]);
  };

  const categories = data?.categories || [];
  const services = data?.services || [];
  const bookings = data?.bookings || [];
  const unread = data?.unread || 0;
  const addressLine = user?.address || user?.city;
  const activeBookings = bookings.filter((b) => !['Completed', 'Cancelled'].includes(b.status));
  const completedBookings = bookings.filter((b) => b.status === 'Completed');
  const nextBooking =
    activeBookings
      .slice()
      .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))[0] || null;

  const categoryBySlug = useMemo(() => {
    const map = {};
    categories.forEach((cat) => {
      map[cat.slug] = cat;
    });
    return map;
  }, [categories]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return services.filter((service) => {
      if (activeCategory !== 'all' && service.categorySlug !== activeCategory) return false;
      if (!q) return true;
      return [service.name, service.description, service.groupName, service.categoryLabel, service.categoryName]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q));
    });
  }, [services, activeCategory, search]);

  const activeCat = activeCategory === 'all' ? null : categoryBySlug[activeCategory];
  const hasFilters = activeCategory !== 'all' || search.trim().length > 0;
  const columns = width >= 700 ? 3 : 2;
  const gridWidth = Math.min(width, 720);
  const cardWidth = (gridWidth - 32 - 12 * (columns - 1)) / columns;

  const accentFor = (slug, fallback) => {
    if (c.mode === 'dark') return DARK_ACCENTS[slug] || fallback || c.primary;
    return fallback || c.primary;
  };

  const toggleFavorite = (id) => {
    setFavorites((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const clearFilters = () => {
    setSearch('');
    setActiveCategory('all');
  };

  const scrollToServices = () => {
    scrollRef.current?.scrollTo?.({ y: Math.max(servicesY.current - 8, 0), animated: true });
  };

  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 4 }}>
      <Avatar name={user?.name || 'Customer'} size={42} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 12.5, color: c.muted, fontWeight: '600' }}>
          Hello, {firstName(user?.name)}
        </Text>
        <Text numberOfLines={1} style={{ fontSize: 18, fontWeight: '800', color: c.text, letterSpacing: -0.2 }}>
          {addressLine || 'Customer Home'}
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
  );

  if (loading && !data) {
    return (
      <Screen
        contentStyle={{ paddingBottom: 120 }}
        floatingFooter
        footer={<CustomerTabs active="home" />}
      >
        {header}
        <Loader label="Loading your dashboard…" />
      </Screen>
    );
  }

  if (!data) {
    return (
      <Screen
        contentStyle={{ paddingBottom: 120 }}
        floatingFooter
        footer={<CustomerTabs active="home" />}
      >
        {header}
        <ErrorBox message={error || 'Unable to load your home.'} onRetry={reload} />
      </Screen>
    );
  }

  const careTone = toneColors(c, nextBooking ? 'green' : 'blue');
  const careCard =
    c.mode === 'dark'
      ? nextBooking
        ? { bg: '#0C2A1E', border: '#1E5C43', iconBg: '#143D2B', iconFg: '#4ADE80' }
        : { bg: '#0B2236', border: '#18466B', iconBg: '#12304A', iconFg: '#60A5FA' }
      : { bg: careTone.bg, border: careTone.fg, iconBg: c.surface, iconFg: careTone.fg };

  return (
    <Screen
      scrollRef={scrollRef}
      contentStyle={{ paddingBottom: 120 }}
      floatingFooter
      footer={<CustomerTabs active="home" />}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.primary} colors={[c.primary]} />}
    >
      {header}
      {error ? <ErrorBox message={error} onRetry={reload} /> : null}

      <Card
        onPress={() => {
          if (nextBooking) nav.push('BookingDetail', { bookingId: nextBooking.id, booking: nextBooking });
          else scrollToServices();
        }}
        style={{ gap: 12, backgroundColor: careCard.bg, borderColor: careCard.border }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
          <View
            style={{
              width: 42,
              height: 42,
              borderRadius: 14,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: careCard.iconBg,
            }}
          >
            <Ionicons name={nextBooking ? 'calendar' : 'home'} size={21} color={careCard.iconFg} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 15.5, fontWeight: '800', color: c.text }}>
              {nextBooking ? nextBooking.serviceName : 'Care at home, made simple'}
            </Text>
            <Text style={{ fontSize: 12.4, color: c.muted, lineHeight: 17.5, marginTop: 2 }}>
              {nextBooking
                ? `${fmtDay(nextBooking.date)} · ${nextBooking.time} · ${nextBooking.address || ''}`
                : 'Book trusted MedAlpha nursing, cleaning and physiotherapy visits — and track every step live.'}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={c.muted} />
        </View>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            borderTopWidth: 1,
            borderTopColor: c.mode === 'dark' ? careCard.border : c.border,
            paddingTop: 10,
            flexWrap: 'wrap',
          }}
        >
          {nextBooking ? (
            <>
              <StatusPill
                status={nextBooking.status}
                style={{ backgroundColor: c.mode === 'dark' ? careCard.iconBg : c.surface }}
              />
              <Text style={{ fontSize: 12, color: c.muted }}>
                {nextBooking.code} · {inr(nextBooking.total)}
              </Text>
            </>
          ) : (
            <>
              <Text style={{ fontSize: 12, fontWeight: '700', color: c.primary }}>Explore services below</Text>
              <Ionicons name="arrow-down-circle-outline" size={18} color={c.primary} />
            </>
          )}
        </View>
      </Card>

      <SectionLabel
        right={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            <Text style={{ color: c.primary, fontSize: 11, fontWeight: '700' }}>5 stats · Swipe</Text>
            <Ionicons name="chevron-forward" size={14} color={c.primary} />
          </View>
        }
      >
        At a glance
      </SectionLabel>
      <ScrollView
        horizontal
        nestedScrollEnabled
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToAlignment="start"
        snapToInterval={94}
        contentContainerStyle={{ gap: 10, paddingRight: 20 }}
      >
        <StatTile c={c} icon="calendar" tone="blue" value={activeBookings.length} label="Active bookings" />
        <StatTile c={c} icon="check" tone="green" value={completedBookings.length} label="Completed visits" />
        <StatTile c={c} icon="history" tone="violet" value={bookings.length} label="Total bookings" />
        <StatTile c={c} icon="medkit" tone="teal" value={services.length} label="Services available" />
        <StatTile c={c} icon="bell" tone="amber" value={unread} label="Notifications" />
      </ScrollView>

      <SectionLabel>Quick actions</SectionLabel>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {QUICK_ACTIONS.map((action) => (
          <QuickActionTile
            key={action.key}
            action={action}
            c={c}
            onPress={() => {
              if (action.key === 'book') scrollToServices();
              else nav.push(action.screen);
            }}
          />
        ))}
      </View>

      <View onLayout={(event) => { servicesY.current = event.nativeEvent.layout.y; }}>
        <SectionLabel
          right={<Text style={{ color: c.muted, fontSize: 11, fontWeight: '700' }}>{filtered.length} services</Text>}
        >
          Our services
        </SectionLabel>

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            backgroundColor: c.surface,
            borderWidth: 1,
            borderColor: c.border,
            borderRadius: 12,
            paddingHorizontal: 12,
            marginBottom: 10,
          }}
        >
          <Ionicons name="search" size={18} color={c.muted} />
          <Input
            value={search}
            onChangeText={setSearch}
            placeholder="Search services, e.g. nursing, cleaning"
            autoCapitalize="none"
            autoCorrect={false}
            style={{ flex: 1, borderWidth: 0, backgroundColor: 'transparent', paddingHorizontal: 0, minHeight: 44 }}
          />
          {search ? (
            <Pressable onPress={() => setSearch('')} hitSlop={8} accessibilityLabel="Clear search">
              <Ionicons name="close-circle" size={18} color={c.faint} />
            </Pressable>
          ) : null}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 8, paddingBottom: 10 }}>
          <CategoryPill
            label="All"
            icon="grid-outline"
            active={activeCategory === 'all'}
            onPress={() => setActiveCategory('all')}
          />
          {categories.map((cat) => (
            <CategoryPill
              key={cat.id}
              label={cat.label}
              icon={categoryIcon(cat.slug)}
              accent={accentFor(cat.slug, cat.color)}
              active={activeCategory === cat.slug}
              onPress={() => setActiveCategory(cat.slug)}
            />
          ))}
        </ScrollView>

        {services.length === 0 && categories.length === 0 ? (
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
        ) : filtered.length === 0 ? (
          <EmptyState
            icon="search-outline"
            title="No matching services"
            text="Try a different search term or pick another category."
            action={
              <Button
                title="Clear filters"
                variant="outline"
                size="sm"
                full={false}
                icon="refresh-outline"
                onPress={clearFilters}
              />
            }
          />
        ) : (
          <>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                marginBottom: 10,
              }}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontSize: 15, fontWeight: '800', color: c.text, letterSpacing: -0.2 }}>
                  {activeCategory === 'all' ? 'Fresh recommendations' : activeCat?.label || 'Services'}
                </Text>
                <Text style={{ fontSize: 12, color: c.muted, marginTop: 2 }}>
                  {filtered.length} service{filtered.length === 1 ? '' : 's'} available near you
                </Text>
              </View>
              {hasFilters ? (
                <Pressable onPress={clearFilters} hitSlop={8} accessibilityRole="button">
                  <Text style={{ fontSize: 12.5, fontWeight: '800', color: c.primary }}>See all</Text>
                </Pressable>
              ) : null}
            </View>

            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                gap: 12,
                justifyContent: 'center',
              }}
            >
              {filtered.map((service) => {
                const cat = categoryBySlug[service.categorySlug];
                const accent = accentFor(service.categorySlug, cat?.color);
                const tint = withAlpha(accent, c.mode === 'dark' ? 0.18 : 0.13) || c.primarySoft;
                const favorite = Boolean(favorites[service.id]);
                return (
                  <Pressable
                    key={service.id}
                    onPress={() => nav.push('ServiceDetail', { serviceId: service.id, service })}
                    accessibilityRole="button"
                    accessibilityLabel={`${service.name}, ${inr(service.price)}`}
                    style={({ pressed }) => [
                      styles.listingCard,
                      {
                        width: cardWidth,
                        backgroundColor: c.surface,
                        borderColor: c.border,
                        shadowColor: c.shadow,
                        opacity: pressed ? 0.9 : 1,
                      },
                    ]}
                  >
                    <View
                      style={{
                        height: Math.min(cardWidth * 0.7, 160),
                        backgroundColor: tint,
                        alignItems: 'center',
                        justifyContent: 'center',
                        overflow: 'hidden',
                      }}
                    >
                      <View
                        style={{
                          position: 'absolute',
                          width: cardWidth * 0.78,
                          height: cardWidth * 0.78,
                          borderRadius: (cardWidth * 0.78) / 2,
                          backgroundColor: withAlpha(accent, 0.12) || 'transparent',
                        }}
                      />
                      <View
                        style={{
                          width: 62,
                          height: 62,
                          borderRadius: 20,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: c.surface,
                          shadowColor: c.shadow,
                          shadowOpacity: 0.12,
                          shadowRadius: 8,
                          shadowOffset: { width: 0, height: 4 },
                          elevation: 3,
                        }}
                      >
                        <Ionicons name={categoryIcon(service.categorySlug)} size={32} color={accent} />
                      </View>

                      {service.categoryLabel ? (
                        <View
                          style={{
                            position: 'absolute',
                            top: 8,
                            left: 8,
                            maxWidth: cardWidth - 60,
                            paddingHorizontal: 7,
                            paddingVertical: 3,
                            borderRadius: 6,
                            backgroundColor: c.mode === 'dark' ? 'rgba(0,0,0,0.5)' : 'rgba(255,255,255,0.92)',
                          }}
                        >
                          <Text
                            numberOfLines={1}
                            style={{
                              fontSize: 9,
                              fontWeight: '800',
                              letterSpacing: 0.4,
                              textTransform: 'uppercase',
                              color: accent,
                            }}
                          >
                            {service.categoryLabel}
                          </Text>
                        </View>
                      ) : null}

                      <Pressable
                        onPress={() => toggleFavorite(service.id)}
                        hitSlop={10}
                        accessibilityRole="button"
                        accessibilityLabel={favorite ? 'Remove from favourites' : 'Add to favourites'}
                        style={{
                          position: 'absolute',
                          top: 8,
                          right: 8,
                          width: 30,
                          height: 30,
                          borderRadius: 15,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: c.mode === 'dark' ? 'rgba(0,0,0,0.5)' : 'rgba(255,255,255,0.92)',
                        }}
                      >
                        <Ionicons
                          name={favorite ? 'heart' : 'heart-outline'}
                          size={17}
                          color={favorite ? '#EF4444' : c.text}
                        />
                      </Pressable>
                    </View>

                    <View style={{ paddingHorizontal: 10, paddingTop: 9, paddingBottom: 10, gap: 4 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                        <Text
                          numberOfLines={1}
                          style={{ fontSize: 17.5, fontWeight: '800', color: c.text, letterSpacing: -0.4, flex: 1 }}
                        >
                          {inr(service.price)}
                        </Text>
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 3,
                            paddingHorizontal: 6,
                            paddingVertical: 2,
                            borderRadius: 6,
                            backgroundColor: c.mode === 'dark' ? 'rgba(245,158,11,0.16)' : '#FFF6DC',
                          }}
                        >
                          <Ionicons name="star" size={11} color="#F59E0B" />
                          <Text
                            style={{
                              fontSize: 11,
                              fontWeight: '800',
                              color: c.mode === 'dark' ? '#FBBF24' : '#92400E',
                            }}
                          >
                            {Number(service.rating || 0).toFixed(1)}
                          </Text>
                        </View>
                      </View>
                      <Text
                        numberOfLines={2}
                        style={{ fontSize: 13, fontWeight: '500', color: c.text, lineHeight: 18, minHeight: 36 }}
                      >
                        {service.name}
                      </Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                        <Ionicons name="location-outline" size={12.5} color={c.muted} />
                        <Text numberOfLines={1} style={{ fontSize: 11.5, color: c.muted, flex: 1 }}>
                          {[service.groupName || service.categoryLabel || 'Trunestt service', service.duration]
                            .filter(Boolean)
                            .join(' · ')}
                        </Text>
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </>
        )}
      </View>

      <Notice
        tone="blue"
        icon="volume-high-outline"
        title="Voice assistance in 6 languages"
        text="Open any service and tap the language chips to hear the details in Tamil, English, Malayalam, Kannada, Telugu or Hindi."
      />
    </Screen>
  );
}

function StatTile({ icon, tone, value, label, c }) {
  const t = toneColors(c, tone);
  return (
    <View
      style={{
        width: 84,
        height: 104,
        alignItems: 'center',
        justifyContent: 'flex-start',
        paddingVertical: 5,
        flexShrink: 0,
      }}
    >
      <View
        style={{
          width: 42,
          height: 42,
          borderRadius: 12,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: t.bg,
        }}
      >
        <FontAwesome name={icon} size={19} color={t.fg} />
      </View>
      <View style={{ alignItems: 'center', width: '100%', marginTop: 5 }}>
        <Text style={{ fontSize: 16, fontWeight: '800', color: c.text, lineHeight: 19 }}>{value}</Text>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.78}
          style={{ width: '100%', textAlign: 'center', fontSize: 10, color: c.muted, lineHeight: 12, marginTop: 1 }}
        >
          {label}
        </Text>
      </View>
    </View>
  );
}

function QuickActionTile({ action, c, onPress }) {
  const t = toneColors(c, action.tone);
  const progress = useRef(new Animated.Value(0)).current;
  const hovered = useRef(false);
  const animateTo = (active) => {
    Animated.spring(progress, {
      toValue: active ? 1 : 0,
      speed: 22,
      bounciness: 4,
      useNativeDriver: false,
    }).start();
  };
  const backgroundColor = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [c.surface, t.bg],
  });
  const borderColor = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [c.border, t.fg],
  });
  const scale = progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0.985] });

  return (
    <Pressable
      onPress={onPress}
      onHoverIn={() => {
        hovered.current = true;
        animateTo(true);
      }}
      onHoverOut={() => {
        hovered.current = false;
        animateTo(false);
      }}
      onPressIn={() => animateTo(true)}
      onPressOut={() => animateTo(hovered.current)}
      accessibilityRole="button"
      accessibilityLabel={`${action.title}. ${action.sub}`}
      style={{ width: '48%', minWidth: 0 }}
    >
      <Animated.View
        style={{
          height: 166,
          justifyContent: 'flex-start',
          backgroundColor,
          borderWidth: 1,
          borderColor,
          borderRadius: 18,
          padding: 0,
          overflow: 'hidden',
          shadowColor: c.shadow,
          shadowOpacity: c.mode === 'dark' ? 0.18 : 0.04,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 3 },
          elevation: 1,
          transform: [{ scale }],
        }}
      >
        <View
          style={{
            width: '100%',
            height: 96,
            overflow: 'hidden',
            borderRadius: 14,
          }}
        >
          <Image source={action.image} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
        </View>
        <View style={{ flex: 1, paddingHorizontal: 10, paddingVertical: 9 }}>
          <Text numberOfLines={1} style={{ fontSize: 13.8, fontWeight: '800', color: c.text, lineHeight: 18, height: 18 }}>{action.title}</Text>
          <Text numberOfLines={2} style={{ fontSize: 11.5, color: c.muted, marginTop: 2, lineHeight: 15, height: 30 }}>{action.sub}</Text>
        </View>
      </Animated.View>
    </Pressable>
  );
}

function CategoryPill({ label, icon, active, onPress, accent }) {
  const { c } = useTheme();
  const accentColor = accent || c.primary;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: active ? accentColor : c.border,
        backgroundColor: active ? withAlpha(accentColor, 0.14) || c.primarySoft : c.surface,
        opacity: pressed ? 0.82 : 1,
      })}
    >
      <Ionicons name={icon} size={15} color={active ? accentColor : c.muted} />
      <Text style={{ fontSize: 12.5, fontWeight: active ? '800' : '600', color: active ? accentColor : c.text }}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  listingCard: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    shadowOpacity: 0.07,
    shadowRadius: 9,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
});
