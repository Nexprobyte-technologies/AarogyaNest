import React, { useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, View } from 'react-native';
import { Text } from '../components/LocalizedText.jsx';
import { useTheme } from '../theme/ThemeContext.js';
import { useNav } from '../navigation/NavContext.js';

export default function LandingScreen() {
  const { c } = useTheme();
  const nav = useNav();
  const [leaving, setLeaving] = useState(false);
  const transition = useRef(new Animated.Value(0)).current;

  const start = () => {
    if (leaving) return;
    setLeaving(true);
    Animated.timing(transition, {
      toValue: 1,
      duration: 280,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) nav.push('Onboarding');
      else setLeaving(false);
    });
  };

  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 28,
        backgroundColor: c.bg,
      }}
    >
      <Animated.View
        style={{
          alignItems: 'center',
          opacity: transition.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
          transform: [{ translateY: transition.interpolate({ inputRange: [0, 1], outputRange: [0, -18] }) }],
        }}
      >
        <Image
          source={require('../../assets/b.png')}
          resizeMode="contain"
          accessibilityLabel="AarogyaNest logo"
          style={{ width: 156, height: 156, borderRadius: 38 }}
        />
        <Text
          style={{
            color: c.text,
            fontSize: 28,
            fontWeight: '800',
            letterSpacing: -0.8,
            marginTop: 16,
          }}
        >
          AarogyaNest
        </Text>
        <Pressable
          onPress={start}
          disabled={leaving}
          accessibilityRole="button"
          accessibilityLabel="Get started"
          style={({ pressed }) => ({
            marginTop: 38,
            minWidth: 196,
            minHeight: 56,
            paddingHorizontal: 28,
            borderRadius: 18,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: c.primary,
            opacity: leaving ? 0.8 : pressed ? 0.86 : 1,
            transform: [{ scale: pressed ? 0.97 : 1 }],
            shadowColor: c.shadow,
            shadowOpacity: 0.18,
            shadowRadius: 14,
            shadowOffset: { width: 0, height: 7 },
            elevation: 5,
          })}
        >
          <Text style={{ color: c.onPrimary, fontSize: 15, fontWeight: '800', letterSpacing: 1.5 }}>
            GET START
          </Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}
