import React, { useEffect } from 'react';
import { ActivityIndicator, BackHandler, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext.js';
import { ToastProvider } from './src/components/UI.jsx';
import { AuthProvider, useAuth } from './src/auth/AuthContext.js';
import { NavProvider, useNav } from './src/navigation/NavContext.js';
import { SCREENS } from './src/navigation/screens.js';
import { LocalizationProvider } from './src/lib/LocalizationContext.js';
import { Text } from './src/components/LocalizedText.jsx';
import VoiceControl from './src/components/VoiceControl.jsx';

function Root() {
  const { c, dark } = useTheme();
  const { booting } = useAuth();
  const { current, canGoBack, goBack } = useNav();

  // Android hardware back: pop the custom navigation stack, or exit at a root screen.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (canGoBack) {
        goBack();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [canGoBack, goBack]);

  if (booting) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg, gap: 10 }}>
        <StatusBar style={dark ? 'light' : 'dark'} />
        <View
          style={{
            width: 72,
            height: 72,
            borderRadius: 24,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: c.primary,
            marginBottom: 4,
          }}
        >
          <Ionicons name="heart" size={34} color={c.onPrimary} />
        </View>
        <Text style={{ fontSize: 22, fontWeight: '800', color: c.text, letterSpacing: -0.3 }}>AarogyaNest</Text>
        <Text style={{ fontSize: 13, color: c.muted }}>Care at home, on your terms</Text>
        <ActivityIndicator color={c.primary} style={{ marginTop: 10 }} />
      </View>
    );
  }

  const ScreenComponent = SCREENS[current?.name] || SCREENS.Landing;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <ScreenComponent key={current?.key || 'root'} params={current?.params || {}} />
      <VoiceControl />
    </View>
  );
}

export default function App() {
  return (
    <LocalizationProvider>
      <SafeAreaProvider>
        <ThemeProvider>
          <ToastProvider>
            <AuthProvider>
              <NavProvider>
                <Root />
              </NavProvider>
            </AuthProvider>
          </ToastProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </LocalizationProvider>
  );
}
