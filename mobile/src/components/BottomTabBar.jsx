import React from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './LocalizedText.jsx';
import { useTheme } from '../theme/ThemeContext.js';

/**
 * Floating pill-shaped bottom tab bar.
 * tabs: [{ key, label, icon, badge }]
 */
export default function BottomTabBar({ tabs, activeKey, onPress }) {
  const { c, dark } = useTheme();

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: c.surface,
        borderRadius: 34,
        padding: 6,
        borderWidth: 1,
        borderColor: dark ? c.border : 'rgba(11, 42, 31, 0.06)',
        shadowColor: '#0B1F17',
        shadowOpacity: dark ? 0.45 : 0.12,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 8 },
        elevation: 10,
      }}
    >
      {tabs.map((tab) => {
        const active = tab.key === activeKey;
        const tint = active ? c.text : c.muted;
        return (
          <Pressable
            key={tab.key}
            onPress={() => onPress?.(tab)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={tab.label}
            style={({ pressed }) => ({
              flex: 1,
              alignItems: 'center',
              justifyContent: 'center',
              gap: 3,
              paddingVertical: 9,
              borderRadius: 28,
              backgroundColor: active ? (dark ? c.surface3 : '#E8EDEA') : 'transparent',
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <View>
              <Ionicons name={tab.icon} size={22} color={tint} />
              {tab.badge > 0 ? (
                <View
                  style={{
                    position: 'absolute',
                    top: -5,
                    right: -10,
                    minWidth: 16,
                    height: 16,
                    paddingHorizontal: 4,
                    borderRadius: 8,
                    backgroundColor: c.red,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ color: c.mode === 'dark' ? '#2A0808' : '#FFFFFF', fontSize: 9, fontWeight: '800' }}>
                    {tab.badge > 9 ? '9+' : tab.badge}
                  </Text>
                </View>
              ) : null}
            </View>
            <Text style={{ fontSize: 10.5, fontWeight: active ? '800' : '600', color: tint }}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
