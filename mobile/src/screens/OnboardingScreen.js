import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext.js';
import { useNav } from '../navigation/NavContext.js';
import { Text } from '../components/LocalizedText.jsx';
import { LANGUAGE_STORAGE_KEY, useLocalization } from '../lib/LocalizationContext.js';
import { VOICE_LANGUAGES } from '../lib/format.js';
import { Button, IconButton, Screen, useToast } from '../components/UI.jsx';

const VOICE_ACCESS_KEY = 'aarogyanest_voice_enabled';

const STEPS = [
  { title: 'Choose your language', subtitle: 'Pick the language you feel most comfortable with.' },
  { title: 'Voice assistance', subtitle: 'Listen to service information in your selected language.' },
  { title: 'Ready to begin', subtitle: 'Review your choices and continue to AarogyaNest.' },
];

export default function OnboardingScreen() {
  const { c } = useTheme();
  const nav = useNav();
  const { show } = useToast();
  const { language: appLanguage, setLanguage: setAppLanguage } = useLocalization();
  const [step, setStep] = useState(0);
  const [language, setLanguage] = useState(appLanguage);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [saving, setSaving] = useState(false);
  const slide = useRef(new Animated.Value(0)).current;

  useEffect(() => setLanguage(appLanguage), [appLanguage]);

  const selectLanguage = async (code) => {
    setLanguage(code);
    setAppLanguage(code);
    try {
      await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, code);
    } catch (error) {
      show(error?.message || 'Could not save your language preference.', 'error');
    }
  };

  const moveToStep = (nextStep) => {
    Animated.timing(slide, {
      toValue: 1,
      duration: 130,
      easing: Easing.in(Easing.quad),
      useNativeDriver: true,
    }).start(() => {
      setStep(nextStep);
      slide.setValue(-1);
      Animated.timing(slide, {
        toValue: 0,
        duration: 200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    });
  };

  const continueSetup = async () => {
    if (step < STEPS.length - 1) {
      moveToStep(step + 1);
      return;
    }

    setSaving(true);
    try {
      await AsyncStorage.multiSet([
        [LANGUAGE_STORAGE_KEY, language],
        [VOICE_ACCESS_KEY, voiceEnabled ? 'true' : 'false'],
      ]);
      nav.replace('RoleSelect', { mode: 'register' });
    } catch (error) {
      show(error?.message || 'Could not save your setup. Please try again.', 'error');
      setSaving(false);
    }
  };

  const selectedLanguage = VOICE_LANGUAGES.find((item) => item.code === language) || VOICE_LANGUAGES[0];
  const stepContentStyle = {
    opacity: slide.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0] }),
    transform: [{ translateX: slide.interpolate({ inputRange: [-1, 0, 1], outputRange: [24, 0, -24] }) }],
  };

  return (
    <Screen
      scroll={false}
      contentStyle={{ flex: 1, paddingTop: 10, paddingBottom: 22, gap: 0 }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 34 }}>
        <IconButton
          name="arrow-back"
          onPress={() => (step > 0 ? moveToStep(step - 1) : nav.goBack())}
          accessibilityLabel="Go back"
        />
        <View style={{ flex: 1, alignItems: 'center', marginRight: 42 }}>
          <Text style={{ color: c.text, fontSize: 15, fontWeight: '800' }}>Getting started</Text>
        </View>
      </View>

      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 30 }}>
        {STEPS.map((item, index) => (
          <View
            key={item.title}
            style={{
              flex: 1,
              height: 4,
              borderRadius: 4,
              backgroundColor: index <= step ? c.primary : c.border,
            }}
          />
        ))}
      </View>

      <Animated.View style={[{ flex: 1 }, stepContentStyle]}>
        <View style={{ alignItems: 'center', marginBottom: 28 }}>
          <View
            style={{
              width: 68,
              height: 68,
              borderRadius: 22,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: c.primarySoft,
              marginBottom: 20,
            }}
          >
            <Ionicons
              name={step === 0 ? 'language-outline' : step === 1 ? 'volume-high-outline' : 'checkmark-done-outline'}
              size={30}
              color={c.primary}
            />
          </View>
          <Text style={{ color: c.text, fontSize: 25, fontWeight: '800', letterSpacing: -0.5, textAlign: 'center' }}>
            {STEPS[step].title}
          </Text>
          <Text style={{ color: c.muted, fontSize: 14, lineHeight: 21, textAlign: 'center', marginTop: 8 }}>
            {STEPS[step].subtitle}
          </Text>
        </View>

        {step === 0 ? (
          <View style={{ gap: 10 }}>
            {VOICE_LANGUAGES.map((item) => {
              const selected = language === item.code;
              return (
                <Pressable
                  key={item.code}
                  onPress={() => selectLanguage(item.code)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  style={{
                    minHeight: 58,
                    paddingHorizontal: 16,
                    flexDirection: 'row',
                    alignItems: 'center',
                    borderRadius: 16,
                    borderWidth: 1,
                    borderColor: selected ? c.primary : c.border,
                    backgroundColor: selected ? c.primarySoft : c.surface,
                  }}
                >
                  <Text style={{ flex: 1, color: c.text, fontSize: 15, fontWeight: '700' }}>
                    {item.native}
                  </Text>
                  <Text style={{ color: c.muted, fontSize: 12, marginRight: 10 }}>{item.label}</Text>
                  <Ionicons
                    name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                    size={21}
                    color={selected ? c.primary : c.faint}
                  />
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {step === 1 ? (
          <Pressable
            onPress={() => setVoiceEnabled((enabled) => !enabled)}
            accessibilityRole="switch"
            accessibilityState={{ checked: voiceEnabled }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 14,
              padding: 18,
              borderRadius: 20,
              borderWidth: 1,
              borderColor: voiceEnabled ? c.primary : c.border,
              backgroundColor: voiceEnabled ? c.primarySoft : c.surface,
            }}
          >
            <View
              style={{
                width: 48,
                height: 48,
                borderRadius: 16,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: c.surface,
              }}
            >
              <Ionicons name="volume-high-outline" size={23} color={c.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.text, fontSize: 15, fontWeight: '800' }}>Enable voice assistance</Text>
              <Text style={{ color: c.muted, fontSize: 12.5, lineHeight: 18, marginTop: 4 }}>
                Hear service descriptions read aloud. You can change this anytime.
              </Text>
            </View>
            <Ionicons
              name={voiceEnabled ? 'checkmark-circle' : 'ellipse-outline'}
              size={23}
              color={voiceEnabled ? c.primary : c.faint}
            />
          </Pressable>
        ) : null}

        {step === 2 ? (
          <View style={{ gap: 12 }}>
            <SummaryRow icon="language-outline" label="Language" value={`${selectedLanguage.label} · ${selectedLanguage.native}`} c={c} />
            <SummaryRow
              icon="volume-high-outline"
              label="Voice assistance"
              value={voiceEnabled ? 'Enabled' : 'Not enabled'}
              c={c}
            />
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'flex-start',
                gap: 10,
                padding: 14,
                borderRadius: 16,
                backgroundColor: c.surface2,
                marginTop: 6,
              }}
            >
              <Ionicons name="information-circle-outline" size={18} color={c.muted} />
              <Text style={{ flex: 1, color: c.muted, fontSize: 12.5, lineHeight: 18 }}>
                Voice assistance reads information aloud using your phone’s speech engine. It does not need microphone access.
              </Text>
            </View>
          </View>
        ) : null}
      </Animated.View>

      <View style={{ paddingTop: 18, gap: 12 }}>
        <Button
          title={step === STEPS.length - 1 ? 'Accept & continue' : 'Continue'}
          icon={step === STEPS.length - 1 ? 'arrow-forward' : 'chevron-forward'}
          onPress={continueSetup}
          loading={saving}
          style={{ minHeight: 54, borderRadius: 16 }}
        />
        {step === 1 ? (
          <Pressable onPress={() => moveToStep(2)} style={{ alignSelf: 'center', padding: 8 }}>
            <Text style={{ color: c.muted, fontSize: 13, fontWeight: '600' }}>Skip voice assistance</Text>
          </Pressable>
        ) : null}
        <Text style={{ color: c.faint, fontSize: 11.5, textAlign: 'center' }}>
          STEP {step + 1} OF {STEPS.length}
        </Text>
      </View>
    </Screen>
  );
}

function SummaryRow({ icon, label, value, c }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 15,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: c.border,
        backgroundColor: c.surface,
      }}
    >
      <Ionicons name={icon} size={19} color={c.primary} />
      <Text style={{ flex: 1, color: c.muted, fontSize: 13 }}>{label}</Text>
      <Text style={{ color: c.text, fontSize: 13, fontWeight: '700' }}>{value}</Text>
    </View>
  );
}
