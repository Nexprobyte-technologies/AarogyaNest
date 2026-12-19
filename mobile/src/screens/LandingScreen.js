import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Text } from '../components/LocalizedText.jsx';
import { useTheme } from '../theme/ThemeContext.js';
import { useNav } from '../navigation/NavContext.js';

export default function LandingScreen() {
  const { c } = useTheme();
  const nav = useNav();
  const [leaving, setLeaving] = useState(false);
  const transition = useRef(new Animated.Value(0)).current;
  const backgroundMotion = useRef(new Animated.Value(0)).current;
  const backgroundGlow = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const motionLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(backgroundMotion, {
          toValue: 1,
          duration: 7200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(backgroundMotion, {
          toValue: 0,
          duration: 7200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    const glowLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(backgroundGlow, {
          toValue: 1,
          duration: 4800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(backgroundGlow, {
          toValue: 0,
          duration: 4800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );

    motionLoop.start();
    glowLoop.start();
    return () => {
      motionLoop.stop();
      glowLoop.stop();
    };
  }, [backgroundGlow, backgroundMotion]);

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
        overflow: 'hidden',
      }}
    >
      <LinearGradient
        colors={[c.bg, c.surface, c.bg]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        pointerEvents="none"
        style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}
      />
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: '9%',
          right: -100,
          width: 280,
          height: 280,
          borderRadius: 140,
          backgroundColor: c.blueSoft,
          opacity: backgroundGlow.interpolate({ inputRange: [0, 1], outputRange: [0.24, 0.48] }),
          transform: [
            { translateY: backgroundMotion.interpolate({ inputRange: [0, 1], outputRange: [18, -20] }) },
            { scale: backgroundGlow.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.08] }) },
          ],
        }}
      />
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          bottom: '14%',
          left: -145,
          width: 340,
          height: 340,
          borderRadius: 170,
          backgroundColor: c.primarySoft,
          opacity: backgroundGlow.interpolate({ inputRange: [0, 1], outputRange: [0.42, 0.2] }),
          transform: [
            { translateY: backgroundMotion.interpolate({ inputRange: [0, 1], outputRange: [-18, 22] }) },
            { scale: backgroundGlow.interpolate({ inputRange: [0, 1], outputRange: [1.04, 0.94] }) },
          ],
        }}
      />
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: '43%',
          right: -34,
          width: 118,
          height: 118,
          borderRadius: 59,
          backgroundColor: c.tealSoft,
          opacity: backgroundGlow.interpolate({ inputRange: [0, 1], outputRange: [0.14, 0.34] }),
          transform: [
            { translateX: backgroundMotion.interpolate({ inputRange: [0, 1], outputRange: [0, -20] }) },
            { scale: backgroundGlow.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.1] }) },
          ],
        }}
      />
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
