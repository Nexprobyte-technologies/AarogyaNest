import React, { useEffect, useRef, useState } from 'react';
import { Modal, RefreshControl, ScrollView, View, useWindowDimensions } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { Text } from '../../components/LocalizedText.jsx';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.js';
import { useNav } from '../../navigation/NavContext.js';
import { useTheme } from '../../theme/ThemeContext.js';
import { categoryIcon, firstName, withAlpha } from '../../lib/format.js';
import { useLoad } from '../../lib/useLoad.js';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBox,
  IconButton,
  Loader,
  Notice,
  Screen,
  SectionLabel,
  ThemeButton,
  useLocalizedAlert,
} from '../../components/UI.jsx';
import { CustomerTabs } from '../../components/BookingBits.jsx';

const STEPS = [
  { icon: 'search-outline', title: 'Choose a service', text: 'MedAlpha, Clean Care or Physio Care' },
  { icon: 'calendar-outline', title: 'Pick date & pay', text: 'UPI, Card, Wallet or cash after service' },
  { icon: 'navigate-outline', title: 'Track live', text: 'Follow every step until it is completed' },
];

export default function CustomerHomeScreen() {
  const { c } = useTheme();
  const nav = useNav();
  const { user, logout } = useAuth();
  const localizedAlert = useLocalizedAlert();
  const carouselRef = useRef(null);
  const [activeCategoryIndex, setActiveCategoryIndex] = useState(0);
  const [expandedCategory, setExpandedCategory] = useState(null);
  const [expandedGroups, setExpandedGroups] = useState([]);
  const [expandedGroupsLoading, setExpandedGroupsLoading] = useState(false);
  const [expandedGroupsError, setExpandedGroupsError] = useState(null);
  const [expandedGroupsRetry, setExpandedGroupsRetry] = useState(0);
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const expansionProgress = useSharedValue(0);
  const expandedScrollY = useSharedValue(0);

  const { data, loading, refreshing, error, reload, refresh } = useLoad(async () => {
    const [categories, notif] = await Promise.all([
      api('/catalog/categories'),
      api('/notifications?limit=1').catch(() => ({ unread: 0 })),
    ]);
    return { categories: Array.isArray(categories) ? categories : [], unread: notif?.unread || 0 };
  });

  const confirmLogout = () => {
    localizedAlert('Sign out?', 'You can sign back in with your phone or email anytime.', [
      { text: 'Stay signed in', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => logout() },
    ]);
  };

  const categories = data?.categories || [];
  const unread = data?.unread || 0;
  const addressLine = user?.address || user?.city;
  const categoryCardWidth = Math.max(260, Math.min(screenWidth - 72, 360));
  const categorySnapInterval = categoryCardWidth + 12;

  useEffect(() => {
    if (!expandedCategory) {
      setExpandedGroups([]);
      setExpandedGroupsError(null);
      return undefined;
    }

    let active = true;
    setExpandedGroups([]);
    setExpandedGroupsLoading(true);
    setExpandedGroupsError(null);

    api(`/catalog/categories/${encodeURIComponent(expandedCategory.slug)}/groups`)
      .then((result) => {
        if (active) setExpandedGroups(Array.isArray(result) ? result : []);
      })
      .catch((loadError) => {
        if (active) setExpandedGroupsError(loadError?.message || 'Could not load service groups.');
      })
      .finally(() => {
        if (active) setExpandedGroupsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [expandedCategory, expandedGroupsRetry]);

  const openExpandedCategory = (category) => {
    expansionProgress.value = 0;
    expandedScrollY.value = 0;
    setExpandedCategory(category);
    requestAnimationFrame(() => {
      expansionProgress.value = withSpring(1, { damping: 22, stiffness: 180, mass: 0.9 });
    });
  };

  const closeExpandedCategory = () => {
    expansionProgress.value = withSpring(0, { damping: 22, stiffness: 180, mass: 0.9 }, (finished) => {
      if (finished) runOnJS(setExpandedCategory)(null);
    });
  };

  const expandedScrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      expandedScrollY.value = event.contentOffset.y;
    },
  });

  const expandedContainerStyle = useAnimatedStyle(() => ({
    opacity: interpolate(expansionProgress.value, [0, 1], [0.7, 1], Extrapolation.CLAMP),
    transform: [
      { translateY: interpolate(expansionProgress.value, [0, 1], [36, 0], Extrapolation.CLAMP) },
      { scale: interpolate(expansionProgress.value, [0, 1], [0.96, 1], Extrapolation.CLAMP) },
    ],
  }));

  const expandedHeroStyle = useAnimatedStyle(() => ({
    opacity: interpolate(expandedScrollY.value, [0, 100, 220], [1, 0.65, 0], Extrapolation.CLAMP),
    transform: [
      { translateY: interpolate(expandedScrollY.value, [0, 220], [0, -36], Extrapolation.CLAMP) },
    ],
  }));

  const expandedHeaderStyle = useAnimatedStyle(() => ({
    opacity: interpolate(expandedScrollY.value, [0, 60, 140], [0, 0.75, 1], Extrapolation.CLAMP),
  }));

  const updateActiveCategory = (event) => {
    const index = Math.round(event.nativeEvent.contentOffset.x / categorySnapInterval);
    setActiveCategoryIndex(Math.max(0, Math.min(index, categories.length - 1)));
  };

  return (
    <>
      <Screen
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.primary} colors={[c.primary]} />}
        footer={<CustomerTabs active="home" />}
      >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 4 }}>
        <Avatar name={user?.name || 'Customer'} size={42} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontSize: 12.5, color: c.muted, fontWeight: '600' }}>Welcome back</Text>
          <Text numberOfLines={1} style={{ fontSize: 18, fontWeight: '800', color: c.text, letterSpacing: -0.2 }}>
            {user?.name || 'Customer'}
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

      <View style={{ backgroundColor: c.brand, borderRadius: 22, padding: 18, overflow: 'hidden', gap: 10 }}>
        <View
          style={{
            position: 'absolute',
            width: 130,
            height: 130,
            borderRadius: 65,
            backgroundColor: 'rgba(255,255,255,0.06)',
            right: -36,
            top: -46,
          }}
        />
        <View
          style={{
            position: 'absolute',
            width: 74,
            height: 74,
            borderRadius: 37,
            backgroundColor: 'rgba(255,255,255,0.05)',
            right: 48,
            bottom: -34,
          }}
        />
        <Text style={{ fontSize: 21, fontWeight: '800', color: '#FFFFFF', lineHeight: 27 }}>
          Hello {firstName(user?.name)}, what care do you need today?
        </Text>
        <Text style={{ fontSize: 13, color: 'rgba(255,255,255,0.8)', lineHeight: 19 }}>
          Trusted home healthcare, cleaning and physiotherapy — booked in a few taps.
        </Text>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            backgroundColor: 'rgba(255,255,255,0.1)',
            borderRadius: 12,
            paddingHorizontal: 10,
            paddingVertical: 8,
            marginTop: 2,
          }}
        >
          <Ionicons name="location-outline" size={14} color="#A7F3D0" />
          <Text numberOfLines={1} style={{ fontSize: 12.3, color: '#FFFFFF', flex: 1, fontWeight: '600' }}>
            {addressLine || 'Add your address while booking your first service'}
          </Text>
        </View>
      </View>

      {error ? <ErrorBox message={error} onRetry={reload} /> : null}

      <SectionLabel>Choose a service</SectionLabel>

      {loading && !data ? (
        <Loader label="Loading services…" />
      ) : categories.length === 0 ? (
        <EmptyState
          icon="medical-outline"
          title="No services available"
          text="The AarogyaNest team is updating the catalogue. Please check back soon."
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
      ) : (
        <ScrollView
          ref={carouselRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={categorySnapInterval}
          decelerationRate="fast"
          disableIntervalMomentum
          onMomentumScrollEnd={updateActiveCategory}
          contentContainerStyle={{ paddingRight: 16 }}
        >
          {categories.map((cat) => {
            const tint = withAlpha(cat.color, 0.16);
            return (
              <Card
                key={cat.id}
                onPress={() => openExpandedCategory(cat)}
                style={{
                  width: categoryCardWidth,
                  minHeight: 190,
                  justifyContent: 'space-between',
                  gap: 14,
                  padding: 16,
                  marginRight: 12,
                  borderRadius: 22,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <View
                    style={{
                      width: 56,
                      height: 56,
                      borderRadius: 18,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: tint || c.primarySoft,
                    }}
                  >
                    <Ionicons name={categoryIcon(cat.slug)} size={27} color={cat.color || c.primary} />
                  </View>
                  <View
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 18,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: c.surface3,
                    }}
                  >
                    <Ionicons name="arrow-forward" size={18} color={c.text} />
                  </View>
                </View>

                <View style={{ gap: 5 }}>
                  <Text style={{ fontSize: 17, fontWeight: '800', color: c.text, letterSpacing: -0.2 }}>
                    {cat.label}
                  </Text>
                  <Text numberOfLines={2} style={{ fontSize: 12.8, color: c.muted, lineHeight: 18 }}>
                    {cat.blurb}
                  </Text>
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Badge tone="green">{cat.serviceCount} services</Badge>
                  <Badge tone="gray">{cat.groupCount} groups</Badge>
                </View>
              </Card>
            );
          })}
        </ScrollView>
      )}
      {!loading && categories.length > 1 ? (
        <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginTop: -8 }}>
          {categories.map((cat, index) => (
            <View
              key={cat.id}
              style={{
                width: index === activeCategoryIndex ? 20 : 6,
                height: 6,
                borderRadius: 3,
                backgroundColor: index === activeCategoryIndex ? c.primary : c.borderStrong,
              }}
            />
          ))}
        </View>
      ) : null}

      <Notice
        tone="blue"
        icon="volume-high-outline"
        title="Voice assistance in 6 languages"
        text="Open any service and tap the language chips to hear the details in Tamil, English, Malayalam, Kannada, Telugu or Hindi."
      />

      <SectionLabel>How it works</SectionLabel>
      <View style={{ gap: 10 }}>
        {STEPS.map((step, index) => (
          <Card key={step.title} style={{ padding: 12, flexDirection: 'row', alignItems: 'center', gap: 11 }}>
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: 13,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: c.primarySoft,
              }}
            >
              <Ionicons name={step.icon} size={18} color={c.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 13.5, fontWeight: '800', color: c.text }}>
                {index + 1}. {step.title}
              </Text>
              <Text style={{ fontSize: 12.3, color: c.muted, marginTop: 1 }}>{step.text}</Text>
            </View>
          </Card>
        ))}
      </View>
      </Screen>
      <Modal
        visible={Boolean(expandedCategory)}
        animationType="none"
        statusBarTranslucent
        onRequestClose={closeExpandedCategory}
      >
        {expandedCategory ? (
          <Animated.View style={[{ flex: 1, backgroundColor: c.bg }, expandedContainerStyle]}>
            <Animated.ScrollView
              onScroll={expandedScrollHandler}
              scrollEventThrottle={16}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 20) + 24 }}
            >
              <LinearGradient
                colors={[c.primarySoft, c.bg]}
                locations={[0, 1]}
                style={{
                  minHeight: Math.max(410, screenHeight * 0.78),
                  justifyContent: 'flex-end',
                  paddingTop: insets.top + 20,
                  paddingHorizontal: 22,
                  paddingBottom: 28,
                }}
              >
                <Animated.View style={expandedHeroStyle}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: 24,
                    }}
                  >
                    <View
                      style={{
                        width: 76,
                        height: 76,
                        borderRadius: 24,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: withAlpha(expandedCategory.color, 0.16) || c.surface,
                      }}
                    >
                      <Ionicons
                        name={categoryIcon(expandedCategory.slug)}
                        size={36}
                        color={expandedCategory.color || c.primary}
                      />
                    </View>
                    <IconButton name="close" onPress={closeExpandedCategory} accessibilityLabel="Close" />
                  </View>
                  <Text style={{ color: c.text, fontSize: 30, lineHeight: 36, fontWeight: '900', letterSpacing: -0.6 }}>
                    {expandedCategory.label}
                  </Text>
                  <Text style={{ color: c.muted, fontSize: 15, lineHeight: 22, marginTop: 10 }}>
                    {expandedCategory.blurb}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 18 }}>
                    <Badge tone="green">{expandedCategory.serviceCount} services</Badge>
                    <Badge tone="gray">{expandedCategory.groupCount} groups</Badge>
                  </View>
                </Animated.View>
              </LinearGradient>

              <View style={{ paddingHorizontal: 20, paddingTop: 8, gap: 12 }}>
                <SectionLabel>Choose a service</SectionLabel>
                {expandedGroupsLoading ? (
                  <Loader label="Loading groups…" />
                ) : expandedGroupsError ? (
                  <ErrorBox
                    message={expandedGroupsError}
                    onRetry={() => setExpandedGroupsRetry((retry) => retry + 1)}
                  />
                ) : expandedGroups.length === 0 ? (
                  <EmptyState
                    icon="albums-outline"
                    title="No groups yet"
                    text="Service groups for this category will appear here once added by the admin."
                  />
                ) : (
                  expandedGroups.map((group, index) => (
                    <Card
                      key={group.id}
                      onPress={() => {
                        setExpandedCategory(null);
                        nav.push('GroupServices', { group, category: expandedCategory });
                      }}
                      style={{ padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}
                    >
                      <View
                        style={{
                          width: 42,
                          height: 42,
                          borderRadius: 14,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: c.primarySoft,
                        }}
                      >
                        <Text style={{ color: c.primary, fontSize: 14, fontWeight: '800' }}>
                          {String(index + 1).padStart(2, '0')}
                        </Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: c.text, fontSize: 15, fontWeight: '800' }}>{group.name}</Text>
                        <Text style={{ color: c.muted, fontSize: 12.5, marginTop: 3 }}>
                          {group.serviceCount} services available
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color={c.muted} />
                    </Card>
                  ))
                )}
              </View>
            </Animated.ScrollView>

            <Animated.View
              pointerEvents="box-none"
              style={[
              {
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: insets.top + 62,
                zIndex: 2,
              },
                expandedHeaderStyle,
              ]}
            >
              <BlurView intensity={75} tint={c.mode === 'dark' ? 'dark' : 'light'} style={{ flex: 1 }}>
                <LinearGradient
                  colors={[c.bg, `${c.bg}00`]}
                  style={{
                    flex: 1,
                    paddingTop: insets.top + 6,
                    paddingHorizontal: 16,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                  }}
                >
                  <IconButton name="close" onPress={closeExpandedCategory} accessibilityLabel="Close" />
                  <Text numberOfLines={1} style={{ flex: 1, color: c.text, fontSize: 15, fontWeight: '800' }}>
                    {expandedCategory.label}
                  </Text>
                </LinearGradient>
              </BlurView>
            </Animated.View>
          </Animated.View>
        ) : null}
      </Modal>
    </>
  );
}
