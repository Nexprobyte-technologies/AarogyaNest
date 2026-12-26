
import React, { useState } from 'react';

import {
  Image,
  ImageBackground,
  Pressable,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';

import { LinearGradient } from 'expo-linear-gradient';

import { Text } from '../components/LocalizedText.jsx';
import { useTheme } from '../theme/ThemeContext.js';
import { useNav } from '../navigation/NavContext.js';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const BACKGROUND_IMAGE =
  'https://plus.unsplash.com/premium_photo-1671199850163-3558258bdb74?q=80&w=627&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=NHwxMjA3fDA%3D';

export default function LandingScreen() {
  const { c } = useTheme();
  const nav = useNav();
  const insets = useSafeAreaInsets();

  const [leaving, setLeaving] = useState(false);

  const start = () => {
    if (leaving) return;

    setLeaving(true);
    nav.push('Onboarding');
  };

  return (
    <View style={styles.container}>
      <StatusBar
        barStyle="light-content"
        backgroundColor="#071D2B"
      />

      {/* Full Screen Online Background */}
      <ImageBackground
        source={{ uri: BACKGROUND_IMAGE }}
        style={styles.background}
        resizeMode="cover"
      >
        {/* Premium Dark Overlay */}
        <LinearGradient
          colors={[
            'rgba(4,22,35,0.30)',
            'rgba(4,22,35,0.55)',
            'rgba(4,22,35,0.96)',
          ]}
          locations={[0, 0.45, 1]}
          style={StyleSheet.absoluteFillObject}
          pointerEvents="none"
        />

        {/* Main Content */}
        <View
          style={[
            styles.content,
            {
              paddingTop: insets.top + 20,
              paddingBottom: insets.bottom + 20,
            },
          ]}
        >

          {/* HEADER */}
          <View style={styles.header}>
            <View style={styles.brandContainer}>
              <Image
                source={require('../../assets/b.png')}
                resizeMode="contain"
                accessibilityLabel="Trunestt logo"
                style={styles.logo}
              />

              <View style={styles.brandDetails}>
                <Text style={styles.brandName}>
                  Trunestt
                </Text>

                <Text style={styles.brandSubtitle}>
                  HEALTHCARE & WELLNESS
                </Text>
              </View>
            </View>

            <View style={styles.badge}>
              <View style={styles.badgeDot} />

              <Text style={styles.badgeText}>
                WELLNESS
              </Text>
            </View>
          </View>

          {/* HERO SECTION */}
          <View style={styles.hero}>

            <View style={styles.label}>
              <Text style={styles.labelText}>
                ✦  YOUR HEALTH MATTERS
              </Text>
            </View>

            <Text style={styles.title}>
              Your Health,
            </Text>

            <Text style={styles.titleAccent}>
              Our Priority.
            </Text>

            <Text style={styles.description}>
              Discover a smarter healthcare experience.
              Take control of your health and make every
              step towards a healthier life.
            </Text>

            {/* FEATURES */}
            <View style={styles.featureContainer}>
              <View style={styles.featureItem}>
                <Text style={styles.featureIcon}>
                  ✚
                </Text>

                <Text style={styles.featureText}>
                  Quality Care
                </Text>
              </View>

              <View style={styles.featureDivider} />

              <View style={styles.featureItem}>
                <Text style={styles.featureIcon}>
                  ♥
                </Text>

                <Text style={styles.featureText}>
                  Healthy Living
                </Text>
              </View>
            </View>

          </View>

          {/* BOTTOM SECTION */}
          <View style={styles.bottom}>

            <Pressable
              onPress={start}
              disabled={leaving}
              accessibilityRole="button"
              accessibilityLabel="Get started"
              style={({ pressed }) => [
                styles.button,
                {
                  opacity: leaving ? 0.7 : pressed ? 0.85 : 1,
                },
              ]}
            >
              <LinearGradient
                colors={['#047163', '#2da595']}
                border={{ borderWidth: 2, borderColor: 'rgba(255, 255, 255, 0.92)' }}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.buttonGradient}
              >
                <Text style={[styles.buttonText, { color: '#FFFFFF' }]}>
                  GET STARTED
                </Text>

                <Text style={[styles.buttonArrow, { color: '#FFFFFF' }]}>
                  →
                </Text>
              </LinearGradient>
            </Pressable>

            <Text style={styles.footerText}>
              YOUR JOURNEY TO BETTER HEALTH STARTS HERE
            </Text>

          </View>

        </View>
      </ImageBackground>
    </View>
  );
}

const styles = StyleSheet.create({

  container: {
    flex: 1,
    backgroundColor: '#071D2B',
  },

  background: {
    flex: 1,
    width: '100%',
    height: '100%',
  },

  content: {
    flex: 1,
    paddingHorizontal: 25,
    justifyContent: 'space-between',
  },

  // HEADER

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  brandContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  logo: {
    width: 48,
    height: 48,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
  },

  brandDetails: {
    marginLeft: 11,
  },

  brandName: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.5,
  },

  brandSubtitle: {
    color: '#C0D9DF',
    fontSize: 8,
    fontWeight: '700',
    letterSpacing: 1.2,
    marginTop: 4,
  },

  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },

  badgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#42E4C9',
    marginRight: 6,
  },

  badgeText: {
    color: '#FFFFFF',
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 1,
  },

  // HERO

  hero: {
    width: '100%',
    marginTop: 'auto',
    marginBottom: 32,
  },

  label: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(34,211,190,0.16)',
    borderLeftWidth: 3,
    borderLeftColor: '#39DCC5',
    paddingHorizontal: 13,
    paddingVertical: 9,
    marginBottom: 22,
  },

  labelText: {
    color: '#6CE8D5',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
  },

  title: {
    color: '#FFFFFF',
    fontSize: 43,
    lineHeight: 51,
    fontWeight: '900',
    letterSpacing: -1.5,
  },

  titleAccent: {
    color: '#43DEC8',
    fontSize: 43,
    lineHeight: 52,
    fontWeight: '900',
    letterSpacing: -1.5,
  },

  description: {
    color: '#D2E0E6',
    fontSize: 14,
    lineHeight: 24,
    marginTop: 17,
    maxWidth: 320,
  },

  // FEATURES

  featureContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 25,
  },

  featureItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  featureIcon: {
    color: '#45E1C9',
    fontSize: 19,
    fontWeight: '800',
    marginRight: 8,
  },

  featureText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },

  featureDivider: {
    height: 19,
    width: 1,
    backgroundColor: 'rgba(255,255,255,0.4)',
    marginHorizontal: 18,
  },

  // BOTTOM

  bottom: {
    width: '100%',
    alignItems: 'center',
  },

  button: {
    width: '100%',
    height: 58,
    borderRadius: 15,
    overflow: 'hidden',
    elevation: 6,
    shadowColor: '#20CDB9',
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: {
      width: 0,
      height: 5,
    },
  },

  buttonGradient: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },

  buttonText: {
    color: '#062E35',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 2,
  },

  buttonArrow: {
    position: 'absolute',
    right: 21,
    color: '#062E35',
    fontSize: 24,
    fontWeight: '800',
  },

  footerText: {
    color: '#AFC7D0',
    fontSize: 8,
    fontWeight: '700',
    letterSpacing: 1.2,
    textAlign: 'center',
    marginTop: 20,
  },

});
