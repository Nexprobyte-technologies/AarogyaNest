import React, { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Text } from '../../components/LocalizedText.jsx';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { api } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.js';
import { useNav } from '../../navigation/NavContext.js';
import { useTheme } from '../../theme/ThemeContext.js';
import { categoryIcon, firstName, inr, withAlpha } from '../../lib/format.js';
import { useLoad } from '../../lib/useLoad.js';
import {
  Avatar,
  Button,
  EmptyState,
  ErrorBox,
  IconButton,
  Input,
  Loader,
  Notice,
  Screen,
  ThemeButton,
  useLocalizedAlert,
} from '../../components/UI.jsx';
import { CustomerTabs } from '../../components/BookingBits.jsx';

const STEPS = [
  { icon: 'search-outline', title: 'Choose a service', text: 'MedAlpha, Clean Care or Physio Care' },
  { icon: 'calendar-outline', title: 'Pick date & pay', text: 'UPI, Card, Wallet or cash after service' },
  { icon: 'navigate-outline', title: 'Track live', text: 'Follow every step until it is completed' },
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
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [favorites, setFavorites] = useState({});

  const { data, loading, refreshing, error, reload, refresh } = useLoad(async () => {
    const [categories, services, notif] = await Promise.all([
      api('/catalog/categories'),
      api('/catalog/services').catch(() => []),
      api('/notifications?limit=1').catch(() => ({ unread: 0 })),
    ]);
    return {
      categories: Array.isArray(categories) ? categories : [],
      services: Array.isArray(services) ? services : [],
      unread: notif?.unread || 0,
    };
  });

  const confirmLogout = () => {
    localizedAlert('Sign out?', 'You can sign back in with your phone or email anytime.', [
      { text: 'Stay signed in', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => logout() },
    ]);
  };

  const categories = data?.categories || [];
  const services = data?.services || [];
  const unread = data?.unread || 0;
  const addressLine = user?.address || user?.city;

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

  // OLX-style two-column card grid (three columns on wider screens).
  const columns = width >= 700 ? 3 : 2;
  const gridWidth = Math.min(width, 720);
  const cardWidth = (gridWidth - 32 - 12 * (columns - 1)) / columns;

  // Category rail: about 4 full cards plus a peeking next card.
  const categoryCardWidth = Math.max(72, Math.min(88, Math.floor((width - 32) / 4.6)));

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

  return (
    <Screen
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.primary} colors={[c.primary]} />}
      contentStyle={{ paddingHorizontal: 0, paddingTop: 0, gap: 0, paddingBottom: 120 }}
      floatingFooter
      footer={<CustomerTabs active="home" />}
    >
      {/* ---------------------------------------------------- OLX-style top */}
      <View
        style={{
          backgroundColor: c.surface,
          paddingHorizontal: 16,
          paddingTop: 10,
          paddingBottom: 14,
          borderBottomWidth: 1,
          borderBottomColor: c.border,
          gap: 12,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Avatar name={user?.name || 'Customer'} size={42} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontSize: 11.5, color: c.muted, fontWeight: '700' }}>
              Hi {firstName(user?.name)} · Your location
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 1 }}>
              <Ionicons name="location-sharp" size={13} color={c.primary} />
              <Text numberOfLines={1} style={{ fontSize: 14.5, fontWeight: '800', color: c.text, flex: 1 }}>
                {addressLine || 'Add your address while booking'}
              </Text>
            </View>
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

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            backgroundColor: c.inputBg,
            borderWidth: 1,
            borderColor: c.border,
            borderRadius: 12,
            paddingHorizontal: 12,
          }}
        >
          <Ionicons name="search" size={18} color={c.muted} />
          <Input
            value={search}
            onChangeText={setSearch}
            placeholder="Search for services, e.g. nursing, cleaning"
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
      </View>

      <PromoBanner onPress={clearFilters} />

      {/* --------------------------------------------------- category rail */}
      <View
        style={{
          backgroundColor: c.mode === 'dark' ? c.surface : '#FFFFFF',
          paddingTop: 14,
          paddingBottom: 12,
        }}
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}
        >
          <CategoryCard
            label="All"
            icon="grid-outline"
            active={activeCategory === 'all'}
            onPress={() => setActiveCategory('all')}
            width={categoryCardWidth}
          />
          {categories.map((cat) => (
            <CategoryCard
              key={cat.id}
              label={cat.label}
              icon={categoryIcon(cat.slug)}
              active={activeCategory === cat.slug}
              accent={accentFor(cat.slug, cat.color)}
              onPress={() => setActiveCategory(cat.slug)}
              width={categoryCardWidth}
            />
          ))}
        </ScrollView>
      </View>

      {error ? (
        <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
          <ErrorBox message={error} onRetry={reload} />
        </View>
      ) : null}

      {loading && !data ? (
        <Loader label="Loading services…" />
      ) : (services.length === 0 && categories.length === 0) ? (
        <View style={{ paddingHorizontal: 16, paddingTop: 16 }}>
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
        </View>
      ) : (
        <>
          {/* ------------------------------------------- listing heading */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'flex-end',
              justifyContent: 'space-between',
              gap: 10,
              paddingHorizontal: 16,
              marginTop: 16,
              marginBottom: 10,
            }}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontSize: 17, fontWeight: '800', color: c.text, letterSpacing: -0.3 }}>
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

          {filtered.length === 0 ? (
            <View style={{ paddingHorizontal: 16 }}>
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
            </View>
          ) : (
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                gap: 12,
                paddingHorizontal: 16,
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
                    {/* image area */}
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

                    {/* OLX-style listing details: price first, then title, then meta */}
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
          )}
        </>
      )}

      {/* -------------------------------------------------- voice notice */}
      <View style={{ paddingHorizontal: 16, marginTop: 18 }}>
        <Notice
          tone="blue"
          icon="volume-high-outline"
          title="Voice assistance in 6 languages"
          text="Open any service and tap the language chips to hear the details in Tamil, English, Malayalam, Kannada, Telugu or Hindi."
        />
      </View>

      {/* ---------------------------------------------------- how it works */}
      <View style={{ marginTop: 18 }}>
        <Text
          style={{
            fontSize: 17,
            fontWeight: '800',
            color: c.text,
            letterSpacing: -0.3,
            paddingHorizontal: 16,
            marginBottom: 10,
          }}
        >
          How Trunestt works
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}>
          {STEPS.map((step, index) => (
            <View
              key={step.title}
              style={[
                styles.stepCard,
                { backgroundColor: c.surface, borderColor: c.border, shadowColor: c.shadow },
              ]}
            >
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 12,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: c.primarySoft,
                }}
              >
                <Ionicons name={step.icon} size={18} color={c.primary} />
              </View>
              <Text style={{ fontSize: 13.5, fontWeight: '800', color: c.text, marginTop: 8 }}>
                {index + 1}. {step.title}
              </Text>
              <Text style={{ fontSize: 12, color: c.muted, marginTop: 2, lineHeight: 17 }}>{step.text}</Text>
            </View>
          ))}
        </ScrollView>
      </View>
    </Screen>
  );
}

function PromoBanner({ onPress }) {
  return (
    <View style={{ paddingHorizontal: 10, paddingTop: 10 }}>
      <LinearGradient
        colors={['#075CE5', '#0879F9', '#06A5E8']}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={{
          minHeight: 128,
          borderRadius: 16,
          overflow: 'hidden',
          justifyContent: 'center',
          paddingHorizontal: 18,
          paddingVertical: 14,
        }}
      >
        <View
          style={{
            position: 'absolute',
            right: -14,
            top: -34,
            width: 144,
            height: 144,
            borderRadius: 72,
            backgroundColor: 'rgba(255,255,255,0.12)',
          }}
        />
        <View
          style={{
            position: 'absolute',
            right: 24,
            bottom: -34,
            width: 96,
            height: 96,
            borderRadius: 48,
            backgroundColor: 'rgba(255,255,255,0.1)',
          }}
        />
        <View style={{ width: '76%' }}>
          <Text style={{ color: '#D5F56B', fontSize: 10, fontWeight: '900', letterSpacing: 1.1 }}>
            TRUNESTT HOME CARE
          </Text>
          <Text style={{ color: '#FFFFFF', fontSize: 22, lineHeight: 26, fontWeight: '900', marginTop: 4 }}>
            Care at home,{'\n'}made simple.
          </Text>
          <Pressable
            onPress={onPress}
            accessibilityRole="button"
            style={({ pressed }) => ({
              alignSelf: 'flex-start',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 5,
              marginTop: 9,
              borderRadius: 20,
              backgroundColor: '#D5F56B',
              paddingHorizontal: 11,
              paddingVertical: 6,
              opacity: pressed ? 0.82 : 1,
            })}
          >
            <Text style={{ color: '#073A89', fontSize: 11.5, fontWeight: '900' }}>Explore services</Text>
            <Ionicons name="arrow-forward-circle" size={15} color="#073A89" />
          </Pressable>
        </View>
        <View
          style={{
            position: 'absolute',
            right: 17,
            top: 31,
            width: 58,
            height: 58,
            borderRadius: 18,
            backgroundColor: 'rgba(255,255,255,0.2)',
            alignItems: 'center',
            justifyContent: 'center',
            transform: [{ rotate: '8deg' }],
          }}
        >
          <Ionicons name="medkit" size={34} color="#FFFFFF" />
        </View>
      </LinearGradient>
    </View>
  );
}

function CategoryCard({ label, icon, active, onPress, accent, width }) {
  const { c } = useTheme();
  const dark = c.mode === 'dark';
  const accentColor = accent || c.primary;
  const tileWidth = Math.min(66, width);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={({ pressed }) => ({
        width,
        alignItems: 'center',
        opacity: pressed ? 0.82 : 1,
      })}
    >
      <View
        style={{
          width: tileWidth,
          height: 64,
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 9,
          backgroundColor: dark ? c.surface3 : '#F4F5F6',
          borderWidth: active ? 1.5 : 0,
          borderColor: active ? accentColor : 'transparent',
        }}
      >
        <Ionicons name={icon} size={34} color={accentColor} />
      </View>
      <Text
        numberOfLines={2}
        style={{
          marginTop: 5,
          fontSize: 10.5,
          fontWeight: active ? '700' : '600',
          color: dark ? c.text : '#111111',
          textAlign: 'center',
          lineHeight: 13,
          minHeight: 26,
        }}
      >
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
  stepCard: {
    width: 180,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
});
