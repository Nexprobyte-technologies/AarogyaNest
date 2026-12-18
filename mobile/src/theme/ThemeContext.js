import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = 'aarogyanest_theme';

export const PALETTES = {
  light: {
    mode: 'light',
    bg: '#F2F7F4',
    surface: '#FFFFFF',
    surface2: '#F5FAF7',
    surface3: '#E7F1EB',
    text: '#0B2A1F',
    muted: '#5B7468',
    faint: '#8AA096',
    border: '#DCE8E1',
    borderStrong: '#BFD3C8',
    primary: '#0E7A5B',
    primaryDark: '#0A5E46',
    primarySoft: '#DEF3EA',
    onPrimary: '#FFFFFF',
    brand: '#0B3D2E',
    accent: '#16A36A',
    accentSoft: '#DDF5E7',
    accentText: '#0B6B46',
    blue: '#2563EB',
    blueSoft: '#E4EDFF',
    violet: '#7C3AED',
    violetSoft: '#EFE8FF',
    amber: '#B45309',
    amberSoft: '#FDF0D5',
    red: '#DC2626',
    redSoft: '#FDE7E7',
    teal: '#0D9488',
    tealSoft: '#D8F3EF',
    green: '#15803D',
    greenSoft: '#DCF5E3',
    gray: '#64748B',
    graySoft: '#EDF1F4',
    danger: '#DC2626',
    dangerSoft: '#FDE7E7',
    inputBg: '#FFFFFF',
    overlay: 'rgba(6,30,22,0.45)',
    shadow: '#0B3D2E',
  },
  dark: {
    mode: 'dark',
    bg: '#05130D',
    surface: '#0B2018',
    surface2: '#0F2A1F',
    surface3: '#16382A',
    text: '#E8F5EE',
    muted: '#93B3A4',
    faint: '#6B8D7C',
    border: '#1B4233',
    borderStrong: '#2A5847',
    primary: '#34D399',
    primaryDark: '#10B981',
    primarySoft: '#0F3A2B',
    onPrimary: '#04241A',
    brand: '#041F15',
    accent: '#34D399',
    accentSoft: '#0F3A2B',
    accentText: '#6EE7B7',
    blue: '#60A5FA',
    blueSoft: '#142A47',
    violet: '#A78BFA',
    violetSoft: '#241B44',
    amber: '#FBBF24',
    amberSoft: '#382B0D',
    red: '#F87171',
    redSoft: '#3E1819',
    teal: '#2DD4BF',
    tealSoft: '#0E3431',
    green: '#4ADE80',
    greenSoft: '#113623',
    gray: '#94A3B8',
    graySoft: '#182925',
    danger: '#F87171',
    dangerSoft: '#3E1819',
    inputBg: '#0D251B',
    overlay: 'rgba(0,0,0,0.68)',
    shadow: '#000000',
  },
};

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [mode, setModeState] = useState('light');

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => {
        if (alive && (saved === 'light' || saved === 'dark')) setModeState(saved);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const setMode = useCallback((next) => {
    setModeState(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {});
  }, []);

  const toggle = useCallback(() => {
    setModeState((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {});
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({ mode, dark: mode === 'dark', c: PALETTES[mode], toggle, setMode }),
    [mode, toggle, setMode],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
