import React, { useEffect, useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '../../components/LocalizedText.jsx';
import { CustomerTabs } from '../../components/BookingBits.jsx';
import { LANGUAGE_STORAGE_KEY, useLocalization } from '../../lib/LocalizationContext.js';
import { VOICE_LANGUAGES } from '../../lib/format.js';
import { Screen, SectionLabel, Header, ThemeButton, Card, Notice, useToast } from '../../components/UI.jsx';
import { useTheme } from '../../theme/ThemeContext.js';

const VOICE_ACCESS_KEY = 'aarogyanest_voice_enabled';

export default function CustomerSettingsScreen() {
  const { c, mode, setMode } = useTheme();
  const { language, setLanguage } = useLocalization();
  const { show } = useToast();
  const [voiceEnabled, setVoiceEnabled] = useState(true);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(VOICE_ACCESS_KEY)
      .then((saved) => {
        if (active && saved !== null) setVoiceEnabled(saved === 'true');
      })
      .catch((error) => {
        if (active) show(error?.message || 'Could not load voice assistance settings.', 'error');
      });
    return () => {
      active = false;
    };
  }, [show]);

  const chooseLanguage = async (code) => {
    try {
      await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, code);
      setLanguage(code);
    } catch (error) {
      show(error?.message || 'Could not save your language preference.', 'error');
    }
  };

  const toggleVoice = async (enabled) => {
    setVoiceEnabled(enabled);
    try {
      await AsyncStorage.setItem(VOICE_ACCESS_KEY, enabled ? 'true' : 'false');
    } catch (error) {
      setVoiceEnabled(!enabled);
      show(error?.message || 'Could not save voice assistance settings.', 'error');
    }
  };

  return (
    <Screen floatingFooter footer={<CustomerTabs active="settings" />}>
      <Header title="Settings" subtitle="Personalize how Trunestt works for you" right={<ThemeButton />} />

      <SectionLabel>App language</SectionLabel>
      <Card style={{ gap: 8, padding: 10 }}>
        {VOICE_LANGUAGES.map((item) => {
          const selected = language === item.code;
          return (
            <Pressable
              key={item.code}
              onPress={() => chooseLanguage(item.code)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              style={{
                minHeight: 52,
                paddingHorizontal: 12,
                flexDirection: 'row',
                alignItems: 'center',
                borderRadius: 13,
                borderWidth: 1,
                borderColor: selected ? c.primary : c.border,
                backgroundColor: selected ? c.primarySoft : c.surface,
              }}
            >
              <Text style={{ flex: 1, color: c.text, fontSize: 14, fontWeight: '700' }}>{item.native}</Text>
              <Text style={{ color: c.muted, fontSize: 12, marginRight: 10 }}>{item.label}</Text>
              <Ionicons
                name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                size={20}
                color={selected ? c.primary : c.faint}
              />
            </Pressable>
          );
        })}
      </Card>

      <SectionLabel>Appearance</SectionLabel>
      <Card style={{ flexDirection: 'row', gap: 10, padding: 10 }}>
        {['light', 'dark'].map((option) => {
          const selected = mode === option;
          return (
            <Pressable
              key={option}
              onPress={() => setMode(option)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              style={{
                flex: 1,
                minHeight: 54,
                borderRadius: 13,
                borderWidth: 1,
                borderColor: selected ? c.primary : c.border,
                backgroundColor: selected ? c.primarySoft : c.surface,
                alignItems: 'center',
                justifyContent: 'center',
                flexDirection: 'row',
                gap: 8,
              }}
            >
              <Ionicons name={option === 'dark' ? 'moon-outline' : 'sunny-outline'} size={18} color={selected ? c.primary : c.muted} />
              <Text style={{ color: selected ? c.primary : c.text, fontWeight: '700' }}>
                {option === 'dark' ? 'Dark' : 'Light'}
              </Text>
            </Pressable>
          );
        })}
      </Card>

      <SectionLabel>Voice assistance</SectionLabel>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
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
          <Text style={{ color: c.text, fontSize: 14, fontWeight: '800' }}>Enable voice assistance</Text>
          <Text style={{ color: c.muted, fontSize: 12, lineHeight: 17, marginTop: 2 }}>
            Hear service descriptions in your selected language.
          </Text>
        </View>
        <Switch
          value={voiceEnabled}
          onValueChange={toggleVoice}
          trackColor={{ false: c.border, true: c.primary }}
          thumbColor={c.surface}
        />
      </Card>

      <SectionLabel>Voice control</SectionLabel>
      <Card style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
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
          <Ionicons name="mic-outline" size={20} color={c.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.text, fontSize: 14, fontWeight: '800' }}>Navigate the app by voice</Text>
          <Text style={{ color: c.muted, fontSize: 12, lineHeight: 17, marginTop: 3 }}>
            Tap the microphone button on any screen. Microphone permission is requested only when you start listening.
          </Text>
        </View>
      </Card>

      <Notice
        tone="blue"
        icon="shield-checkmark-outline"
        text="Your language, appearance and voice preferences are stored on this device."
      />
    </Screen>
  );
}
