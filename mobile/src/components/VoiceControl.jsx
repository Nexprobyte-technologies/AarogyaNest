import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { requireOptionalNativeModule } from 'expo';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './LocalizedText.jsx';
import { useAuth } from '../auth/AuthContext.js';
import { useLocalization } from '../lib/LocalizationContext.js';
import { getVoiceCommandHints, getVoiceCommandTarget, getVoiceCommandTitle, getVoiceRole, matchVoiceCommand } from '../lib/voiceCommands.js';
import { VOICE_LANGUAGES } from '../lib/format.js';
import { speakText, stopSpeaking } from '../lib/speech.js';
import { useNav, homeFor } from '../navigation/NavContext.js';
import { useTheme } from '../theme/ThemeContext.js';

const SCREEN_TITLES = {
  Landing: 'AarogyaNest',
  Onboarding: 'Getting started',
  RoleSelect: 'Choose your account type',
  Login: 'Sign in',
  Register: 'Create your account',
  Notifications: 'Notifications',
  CustomerHome: 'Home',
  CustomerProfile: 'Profile',
  CustomerSettings: 'Settings',
  CategoryGroups: 'Services',
  GroupServices: 'Services',
  ServiceDetail: 'Service details',
  Booking: 'Book service',
  BookingSuccess: 'Booking confirmed!',
  Bookings: 'My Bookings',
  BookingDetail: 'Booking details',
  VendorHome: 'Home',
  VendorSubscription: 'Subscription',
  VendorBookings: 'My Bookings',
  VendorStaff: 'Staff members',
  VendorEarnings: 'Earnings',
  VendorExtraHours: 'Extra hours',
  VendorReports: 'Reports',
  StaffHome: 'Home',
  StaffWorks: 'Available Work',
  StaffDuties: 'My Duties',
  StaffExtraHours: 'Extra hours',
  StaffReports: 'My Reports',
};

const ERROR_MESSAGES = {
  'not-allowed': 'Microphone and speech recognition permission is required.',
  'language-not-supported': 'Speech recognition is not available in this language on this device.',
  'service-not-allowed': 'Speech recognition is not available on this device.',
  network: 'Speech recognition failed. Check your connection and try again.',
  'no-speech': 'No speech was detected. Please try again.',
  'audio-capture': 'The microphone could not be opened.',
};

function loadRecognitionModule() {
  if (!requireOptionalNativeModule('ExpoSpeechRecognition')) return null;
  return require('expo-speech-recognition').ExpoSpeechRecognitionModule;
}

export default function VoiceControl() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { profile } = useAuth();
  const { language, translate } = useLocalization();
  const nav = useNav();
  const role = getVoiceRole(profile);
  const hints = getVoiceCommandHints(role, language);
  const locale = VOICE_LANGUAGES.find((item) => item.code === language)?.lang || 'en-IN';
  const [open, setOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [status, setStatus] = useState('');
  const [moduleUnavailable, setModuleUnavailable] = useState(false);
  const moduleRef = useRef(null);
  const runCommandRef = useRef(null);

  useEffect(() => {
    let recognition;
    try {
      recognition = loadRecognitionModule();
    } catch {
      setModuleUnavailable(true);
      return undefined;
    }

    if (!recognition) {
      setModuleUnavailable(true);
      return undefined;
    }

    moduleRef.current = recognition;

    const subscriptions = [
      recognition.addListener('start', () => {
        setListening(true);
        setStatus('Listening…');
      }),
      recognition.addListener('result', (event) => {
        const result = event.results?.[0]?.transcript?.trim();
        if (!result) return;
        setTranscript(result);
        if (event.isFinal) {
          setListening(false);
          runCommandRef.current?.(result);
        }
      }),
      recognition.addListener('error', (event) => {
        setListening(false);
        setStatus(ERROR_MESSAGES[event.error] || 'Could not recognize speech. Please try again.');
      }),
      recognition.addListener('end', () => setListening(false)),
    ];

    return () => {
      subscriptions.forEach((subscription) => subscription.remove());
      moduleRef.current = null;
    };
  }, []);

  const speakFeedback = useCallback(
    (message) => {
      const spoken = translate(message);
      setStatus(spoken);
      speakText(spoken, locale);
    },
    [locale, translate],
  );

  const runCommand = useCallback(
    (spoken) => {
      const command = matchVoiceCommand(spoken, role, language);
      if (!command) {
        speakFeedback('I could not match that command. Say help to hear available commands.');
        return;
      }

      if (command === 'help') {
        const available = getVoiceCommandHints(role, language).map((hint) => hint.phrase).join(', ');
        const message = `${translate('You can say:')} ${available}.`;
        setStatus(message);
        speakText(message, locale);
        return;
      }

      if (command === 'readScreen') {
        speakFeedback(SCREEN_TITLES[nav.current?.name] || 'AarogyaNest');
        return;
      }

      if (command === 'back') {
        if (!nav.canGoBack) {
          speakFeedback('There is no previous screen.');
          return;
        }
        nav.goBack();
        setOpen(false);
        speakFeedback('Going back.');
        return;
      }

      if (command === 'home') {
        nav.reset(homeFor(profile));
        setOpen(false);
        const message = `${translate('Opening')} ${translate('Home')}.`;
        setStatus(message);
        speakText(message, locale);
        return;
      }

      const target = getVoiceCommandTarget(command, role);
      if (!target) {
        speakFeedback('That screen is not available for this account.');
        return;
      }

      if (target.name === nav.current?.name) {
        const message = `${translate(getVoiceCommandTitle(command))} ${translate('is already open.')}`;
        setStatus(message);
        speakText(message, locale);
        return;
      }

      nav.push(target.name, target.params || {});
      setOpen(false);
      const message = `${translate('Opening')} ${translate(getVoiceCommandTitle(command))}.`;
      setStatus(message);
      speakText(message, locale);
    },
    [language, locale, nav, profile, role, speakFeedback, translate],
  );

  runCommandRef.current = runCommand;

  const startListening = useCallback(async () => {
    setOpen(true);
    setTranscript('');
    setStatus('');
    stopSpeaking();
    const recognition = moduleRef.current;
    if (!recognition) {
      setStatus(
        moduleUnavailable
          ? 'Voice recognition is not included in Expo Go. Install the AarogyaNest development build to use microphone commands.'
          : 'Voice recognition is not ready yet. Please try again.',
      );
      return;
    }

    try {
      const permission = await recognition.requestPermissionsAsync();
      if (!permission.granted) {
        setStatus('Microphone and speech recognition permission is required.');
        return;
      }
      recognition.start({
        lang: locale,
        interimResults: true,
        continuous: false,
        contextualStrings: hints.map((hint) => hint.phrase),
      });
    } catch (error) {
      setStatus('Could not start voice recognition. Please try again.');
      console.error('Unable to start voice recognition.', error);
    }
  }, [hints, locale, moduleUnavailable]);

  const close = useCallback(() => {
    if (listening) moduleRef.current?.stop();
    setListening(false);
    setOpen(false);
  }, [listening]);

  const screenName = SCREEN_TITLES[nav.current?.name] || 'AarogyaNest';

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={translate('Open voice control')}
        onPress={() => setOpen(true)}
        style={({ pressed }) => ({
          position: 'absolute',
          right: 18,
          bottom: Math.max(insets.bottom, 12) + 148,
          width: 56,
          height: 56,
          borderRadius: 28,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: c.primary,
          borderWidth: 2,
          borderColor: c.surface,
          elevation: 8,
          opacity: pressed ? 0.82 : 1,
          zIndex: 20,
        })}
      >
        <Ionicons name="mic" size={24} color={c.onPrimary} />
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={close}
      >
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: c.overlay }}>
          <Pressable
            accessibilityLabel={translate('Close')}
            onPress={close}
            style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}
          />
          <View
            style={{
              maxHeight: '82%',
              paddingHorizontal: 22,
              paddingTop: 22,
              paddingBottom: Math.max(insets.bottom, 18),
              borderTopLeftRadius: 26,
              borderTopRightRadius: 26,
              backgroundColor: c.surface,
              borderColor: c.border,
              borderWidth: 1,
            }}
          >
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 }}>
                <View
                  style={{
                    width: 46,
                    height: 46,
                    borderRadius: 15,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: c.primarySoft,
                  }}
                >
                  <Ionicons name="mic-outline" size={23} color={c.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: c.text, fontSize: 19, fontWeight: '800' }}>Voice control</Text>
                  <Text style={{ color: c.muted, fontSize: 12.5, marginTop: 3 }}>{translate(screenName)}</Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={translate('Close')}
                  onPress={close}
                  hitSlop={8}
                >
                  <Ionicons name="close-circle" size={26} color={c.muted} />
                </Pressable>
              </View>

              <Text style={{ color: c.muted, fontSize: 13.5, lineHeight: 20, marginBottom: 12 }}>
                Tap the microphone and say a command. AarogyaNest listens only after you start it.
              </Text>

              {moduleUnavailable ? (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'flex-start',
                    gap: 8,
                    padding: 12,
                    borderRadius: 13,
                    backgroundColor: c.surface2,
                    borderWidth: 1,
                    borderColor: c.border,
                    marginBottom: 12,
                  }}
                >
                  <Ionicons name="information-circle-outline" size={18} color={c.primary} />
                  <Text style={{ flex: 1, color: c.muted, fontSize: 12.5, lineHeight: 18 }}>
                    Voice recognition is not included in Expo Go. Install the AarogyaNest development build to use microphone commands.
                  </Text>
                </View>
              ) : null}

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={translate(listening ? 'Stop listening' : 'Start listening')}
                accessibilityState={{ busy: listening }}
                onPress={() => (listening ? moduleRef.current?.stop() : startListening())}
                style={({ pressed }) => ({
                  minHeight: 58,
                  borderRadius: 16,
                  backgroundColor: listening ? c.red : c.primary,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 10,
                  marginBottom: 14,
                  opacity: pressed ? 0.85 : 1,
                })}
              >
                <Ionicons name={listening ? 'stop-circle-outline' : 'mic-outline'} size={22} color="#FFFFFF" />
                <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '800' }}>
                  {listening ? 'Stop listening' : 'Start listening'}
                </Text>
              </Pressable>

              {transcript ? (
                <View
                  style={{
                    padding: 12,
                    borderRadius: 13,
                    backgroundColor: c.surface2,
                    borderWidth: 1,
                    borderColor: c.border,
                    marginBottom: 10,
                  }}
                >
                  <Text style={{ color: c.faint, fontSize: 11, fontWeight: '800', marginBottom: 4 }}>
                    {translate('Heard')}
                  </Text>
                  <Text style={{ color: c.text, fontSize: 14, lineHeight: 20 }}>{transcript}</Text>
                </View>
              ) : null}

              {status ? (
                <Text accessibilityLiveRegion="polite" style={{ color: c.primary, fontSize: 13, lineHeight: 19, marginBottom: 12 }}>
                  {translate(status)}
                </Text>
              ) : null}

              <Text style={{ color: c.text, fontSize: 13, fontWeight: '800', marginBottom: 8 }}>
                {translate('Try saying')}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
                {hints.map((hint) => (
                  <View
                    key={hint.id}
                    style={{
                      paddingHorizontal: 11,
                      paddingVertical: 7,
                      borderRadius: 12,
                      backgroundColor: c.surface2,
                      borderWidth: 1,
                      borderColor: c.border,
                    }}
                  >
                    <Text style={{ color: c.text, fontSize: 12, fontWeight: '700' }}>{hint.phrase}</Text>
                  </View>
                ))}
              </View>

              <Text style={{ color: c.faint, fontSize: 11.5, lineHeight: 17 }}>
                Your device speech service may use the network. AarogyaNest does not store voice recordings. Confirm bookings, payments and account changes on screen.
              </Text>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}
