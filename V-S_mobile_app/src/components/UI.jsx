import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalization } from '../lib/LocalizationContext.js';
import { useTheme } from '../theme/ThemeContext.js';
import { initials, toneColors, toneFor } from '../lib/format.js';
import { useNav } from '../navigation/NavContext.js';
import { Text } from './LocalizedText.jsx';

/* ------------------------------------------------------------------ toast */

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const { c } = useTheme();
  const { translate } = useLocalization();
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState(null);
  const timer = useRef(null);

  const show = useCallback((message, tone = 'success') => {
    if (!message) return;
    setToast({ message: String(message), tone });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 3600);
  }, []);

  const hide = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    setToast(null);
  }, []);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const value = useMemo(() => ({ show, hide }), [show, hide]);

  const tones = {
    success: { bg: c.green, fg: c.mode === 'dark' ? '#04210F' : '#FFFFFF', icon: 'checkmark-circle' },
    error: { bg: c.red, fg: c.mode === 'dark' ? '#2A0A0A' : '#FFFFFF', icon: 'alert-circle' },
    info: { bg: c.blue, fg: c.mode === 'dark' ? '#071A33' : '#FFFFFF', icon: 'information-circle' },
  };
  const tint = toast ? tones[toast.tone] || tones.success : null;

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast ? (
        <View pointerEvents="none" style={[styles.toastWrap, { bottom: Math.max(insets.bottom, 20) }]}>
          <View style={[styles.toast, { backgroundColor: tint.bg }]}>
            <Ionicons name={tint.icon} size={18} color={tint.fg} />
            <Text style={{ color: tint.fg, fontWeight: '700', fontSize: 13.5, flex: 1, lineHeight: 18 }}>
              {translate(toast.message)}
            </Text>
          </View>
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}

export function useLocalizedAlert() {
  const { translate } = useLocalization();
  return useCallback((title, message, buttons, options) => {
    Alert.alert(
      translate(title),
      translate(message),
      buttons?.map((button) => ({ ...button, text: translate(button.text) })),
      options,
    );
  }, [translate]);
}

/* ------------------------------------------------------------- primitives */

export function Screen({ children, scroll = true, refreshControl, contentStyle, footer, floatingFooter = false, style, scrollRef }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const inner = (
    <View
      style={[
        {
          paddingHorizontal: 16,
          paddingTop: 8,
          paddingBottom: Math.max(insets.bottom, 14) + 24,
          gap: 14,
        },
        contentStyle,
      ]}
    >
      {children}
    </View>
  );

  return (
    <View
      style={[
        {
          flex: 1,
          backgroundColor: c.bg,
          paddingTop: insets.top,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
        style,
      ]}
    >
      {scroll ? (
        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          contentContainerStyle={{ flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={refreshControl}
        >
          {inner}
        </ScrollView>
      ) : (
        inner
      )}
      {footer ? (
        <View
          style={
            floatingFooter
              ? {
                  paddingHorizontal: 14,
                  paddingTop: 6,
                  paddingBottom: Math.max(insets.bottom, 12),
                  backgroundColor: 'transparent',
                }
              : {
                  paddingHorizontal: 16,
                  paddingTop: 10,
                  paddingBottom: Math.max(insets.bottom, 10),
                  borderTopWidth: 1,
                  borderTopColor: c.border,
                  backgroundColor: c.surface,
                }
          }
        >
          {footer}
        </View>
      ) : null}
    </View>
  );
}

export function IconButton({ name, onPress, badge = 0, color, size = 19, disabled, style, accessibilityLabel }) {
  const { c } = useTheme();
  const { translate } = useLocalization();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={translate(accessibilityLabel || name)}
      style={({ pressed }) => [
        {
          width: 40,
          height: 40,
          borderRadius: 13,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: c.surface,
          borderWidth: 1,
          borderColor: c.border,
          opacity: disabled ? 0.5 : pressed ? 0.7 : 1,
        },
        style,
      ]}
    >
      <Ionicons name={name} size={size} color={color || c.text} />
      {badge > 0 ? (
        <View
          style={{
            position: 'absolute',
            top: -4,
            right: -4,
            minWidth: 18,
            height: 18,
            paddingHorizontal: 4,
            borderRadius: 9,
            backgroundColor: c.red,
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: 2,
            borderColor: c.bg,
          }}
        >
          <Text style={{ color: c.mode === 'dark' ? '#2A0808' : '#FFFFFF', fontSize: 9.5, fontWeight: '800' }}>
            {badge > 9 ? '9+' : badge}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export function ThemeButton() {
  const { dark, toggle } = useTheme();
  return (
    <IconButton
      name={dark ? 'sunny-outline' : 'moon-outline'}
      onPress={toggle}
      accessibilityLabel="Toggle light and dark theme"
    />
  );
}

export function Header({ title, subtitle, right, onBack, back = true, large = false }) {
  const { c } = useTheme();
  const nav = useNav();
  const showBack = back && (onBack || nav.canGoBack);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 4, paddingBottom: 2, minHeight: 50 }}>
      {showBack ? <IconButton name="chevron-back" onPress={onBack || nav.goBack} accessibilityLabel="Go back" /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          numberOfLines={2}
          style={{ fontSize: large ? 22 : 19, fontWeight: '800', color: c.text, letterSpacing: -0.3 }}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text numberOfLines={2} style={{ fontSize: 12.5, color: c.muted, marginTop: 2, lineHeight: 17 }}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>{right}</View> : null}
    </View>
  );
}

export function Card({ children, onPress, style, tint, ...rest }) {
  const { c } = useTheme();
  const base = {
    backgroundColor: tint || c.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: c.border,
    padding: 16,
  };
  if (!onPress) {
    return (
      <View style={[base, style]} {...rest}>
        {children}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      android_ripple={{ color: c.surface3 }}
      style={({ pressed }) => [base, style, pressed && { opacity: 0.88 }]}
      {...rest}
    >
      {children}
    </Pressable>
  );
}

const BUTTON_PALETTES = {
  primary: (c) => ({ bg: c.primary, fg: c.onPrimary, border: c.primary }),
  dark: (c) => ({ bg: c.brand, fg: '#FFFFFF', border: c.brand }),
  outline: (c) => ({ bg: 'transparent', fg: c.text, border: c.borderStrong }),
  soft: (c) => ({ bg: c.primarySoft, fg: c.primary, border: c.primarySoft }),
  danger: (c) => ({ bg: c.redSoft, fg: c.red, border: c.redSoft }),
  dangerSolid: (c) => ({ bg: c.danger, fg: c.mode === 'dark' ? '#2A0808' : '#FFFFFF', border: c.danger }),
  ghost: (c) => ({ bg: 'transparent', fg: c.muted, border: 'transparent' }),
};

const BUTTON_SIZES = {
  sm: { padV: 8, padH: 11, font: 12.8, radius: 10, icon: 14, minH: 34 },
  md: { padV: 12, padH: 15, font: 14.5, radius: 13, icon: 17, minH: 44 },
  lg: { padV: 14, padH: 18, font: 15.5, radius: 15, icon: 18, minH: 50 },
};

export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  loading = false,
  disabled = false,
  style,
  full = true,
  textStyle,
}) {
  const { c } = useTheme();
  const { translate } = useLocalization();
  const p = (BUTTON_PALETTES[variant] || BUTTON_PALETTES.primary)(c);
  const s = BUTTON_SIZES[size] || BUTTON_SIZES.md;
  const off = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={translate(title)}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 7,
          paddingVertical: s.padV,
          paddingHorizontal: s.padH,
          borderRadius: s.radius,
          borderWidth: 1,
          borderColor: p.border,
          backgroundColor: p.bg,
          minHeight: s.minH,
          opacity: off ? 0.55 : pressed ? 0.82 : 1,
          alignSelf: full ? 'stretch' : 'flex-start',
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={p.fg} />
      ) : icon ? (
        <Ionicons name={icon} size={s.icon} color={p.fg} />
      ) : null}
      <Text style={[{ color: p.fg, fontWeight: '700', fontSize: s.font, letterSpacing: 0.1 }, textStyle]} numberOfLines={1}>
        {title}
      </Text>
    </Pressable>
  );
}

export function Badge({ tone = 'gray', children, dot = false, style, textStyle }) {
  const { c } = useTheme();
  const t = toneColors(c, tone);
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: 5,
          alignSelf: 'flex-start',
          paddingHorizontal: 9,
          paddingVertical: 4,
          borderRadius: 99,
          backgroundColor: t.bg,
        },
        style,
      ]}
    >
      {dot ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: t.fg }} /> : null}
      <Text style={[{ color: t.fg, fontSize: 11.5, fontWeight: '700' }, textStyle]}>{children}</Text>
    </View>
  );
}

export function StatusPill({ status, style }) {
  return (
    <Badge tone={toneFor(status)} dot style={style}>
      {status}
    </Badge>
  );
}

export function Avatar({ name, size = 40, style }) {
  const { c } = useTheme();
  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: c.primarySoft,
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}
    >
      <Text style={{ color: c.primary, fontWeight: '800', fontSize: Math.round(size * 0.38) }}>
        {initials(name || '?')}
      </Text>
    </View>
  );
}

export function Loader({ label = 'Loading…' }) {
  const { c } = useTheme();
  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: 40, gap: 10 }}>
      <ActivityIndicator color={c.primary} size="large" />
      <Text style={{ color: c.muted, fontSize: 13.5 }}>{label}</Text>
    </View>
  );
}

export function ErrorBox({ message, onRetry }) {
  const { c } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 9,
        backgroundColor: c.redSoft,
        borderRadius: 14,
        paddingHorizontal: 12,
        paddingVertical: 11,
      }}
    >
      <Ionicons name="alert-circle" size={18} color={c.red} />
      <Text style={{ flex: 1, color: c.red, fontSize: 13, lineHeight: 18, fontWeight: '600' }}>
        {message || 'Something went wrong.'}
      </Text>
      {onRetry ? (
        <Pressable
          onPress={onRetry}
          hitSlop={6}
          style={({ pressed }) => ({
            paddingHorizontal: 10,
            paddingVertical: 6,
            borderRadius: 9,
            borderWidth: 1,
            borderColor: c.red,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <Text style={{ color: c.red, fontSize: 12, fontWeight: '700' }}>Retry</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function EmptyState({ icon = 'file-tray-outline', title, text, action, style }) {
  const { c } = useTheme();
  return (
    <View
      style={[
        {
          alignItems: 'center',
          paddingVertical: 30,
          paddingHorizontal: 20,
          backgroundColor: c.surface,
          borderRadius: 18,
          borderWidth: 1,
          borderColor: c.border,
          gap: 6,
        },
        style,
      ]}
    >
      <View
        style={{
          width: 52,
          height: 52,
          borderRadius: 26,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: c.surface3,
          marginBottom: 4,
        }}
      >
        <Ionicons name={icon} size={24} color={c.muted} />
      </View>
      <Text style={{ fontSize: 15.5, fontWeight: '800', color: c.text, textAlign: 'center' }}>{title || 'Nothing here yet'}</Text>
      {text ? (
        <Text style={{ fontSize: 13, color: c.muted, textAlign: 'center', lineHeight: 19, maxWidth: 300 }}>{text}</Text>
      ) : null}
      {action ? <View style={{ marginTop: 10 }}>{action}</View> : null}
    </View>
  );
}

export function Notice({ tone = 'amber', icon = 'information-circle', title, text, children, style }) {
  const { c } = useTheme();
  const t = toneColors(c, tone);
  return (
    <View style={[{ flexDirection: 'row', gap: 10, backgroundColor: t.bg, borderRadius: 14, padding: 12 }, style]}>
      <Ionicons name={icon} size={19} color={t.fg} style={{ marginTop: 1 }} />
      <View style={{ flex: 1, gap: 2 }}>
        {title ? <Text style={{ color: t.fg, fontWeight: '800', fontSize: 13.5 }}>{title}</Text> : null}
        {text ? <Text style={{ color: c.text, fontSize: 12.8, lineHeight: 18, opacity: 0.92 }}>{text}</Text> : null}
        {children}
      </View>
    </View>
  );
}

export function Field({ label, hint, error, required = false, children, style }) {
  const { c } = useTheme();
  return (
    <View style={[{ gap: 6 }, style]}>
      {label ? (
        <Text style={{ fontSize: 12.5, fontWeight: '700', color: c.muted }}>
          {label}
          {required ? <Text style={{ color: c.red }}> *</Text> : null}
        </Text>
      ) : null}
      {children}
      {error ? (
        <Text style={{ fontSize: 11.8, color: c.red, lineHeight: 16 }}>{error}</Text>
      ) : hint ? (
        <Text style={{ fontSize: 11.8, color: c.faint, lineHeight: 16 }}>{hint}</Text>
      ) : null}
    </View>
  );
}

export const Input = React.forwardRef(function Input({ style, error, multiline, ...props }, ref) {
  const { c } = useTheme();
  const { translate } = useLocalization();
  return (
    <TextInput
      ref={ref}
      placeholderTextColor={c.faint}
      selectionColor={c.primary}
      multiline={multiline}
      {...props}
      placeholder={translate(props.placeholder)}
      style={[
        {
          backgroundColor: c.inputBg,
          borderWidth: 1,
          borderColor: error ? c.red : c.border,
          borderRadius: 12,
          paddingHorizontal: 13,
          paddingVertical: 11,
          fontSize: 15,
          color: c.text,
          minHeight: 46,
        },
        multiline && { minHeight: 92, textAlignVertical: 'top', paddingTop: 11 },
        style,
      ]}
    />
  );
});

export function normalizeOptions(options = []) {
  return options.map((opt) =>
    typeof opt === 'string' || typeof opt === 'number'
      ? { value: String(opt), label: String(opt) }
      : { ...opt, value: String(opt.value), label: String(opt.label ?? opt.value) },
  );
}

export function Chips({ options = [], value, onChange, scroll = false, style, chipStyle, disabled = false }) {
  const { c } = useTheme();
  const opts = normalizeOptions(options);
  const items = opts.map((opt) => {
    const active = Array.isArray(value) ? value.includes(opt.value) : value === opt.value;
    const onPress = () => {
      if (disabled) return;
      if (opt.disabled) return;
      onChange?.(opt.value);
    };
    return (
      <Pressable
        key={opt.value}
        onPress={onPress}
        disabled={disabled || opt.disabled}
        accessibilityRole="button"
        accessibilityState={{ selected: active, disabled: disabled || opt.disabled }}
        style={({ pressed }) => [
          {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            paddingHorizontal: 13,
            paddingVertical: 9,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: active ? c.primary : c.border,
            backgroundColor: active ? c.primary : c.surface,
            opacity: (disabled || opt.disabled) ? 0.45 : pressed ? 0.8 : 1,
          },
          chipStyle,
        ]}
      >
        {opt.icon ? <Ionicons name={opt.icon} size={14} color={active ? c.onPrimary : c.muted} /> : null}
        <Text
          style={{
            fontSize: 13,
            fontWeight: active ? '800' : '600',
            color: active ? c.onPrimary : c.text,
          }}
        >
          {opt.label}
        </Text>
      </Pressable>
    );
  });

  if (scroll) {
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={style}
        contentContainerStyle={{ gap: 8, paddingRight: 8, paddingVertical: 2 }}
      >
        {items}
      </ScrollView>
    );
  }
  return <View style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, style]}>{items}</View>;
}

export function Segmented({ options = [], value, onChange, style }) {
  const { c } = useTheme();
  const opts = normalizeOptions(options);
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          backgroundColor: c.surface3,
          borderRadius: 13,
          padding: 3,
          gap: 2,
        },
        style,
      ]}
    >
      {opts.map((opt) => {
        const active = opt.value === String(value);
        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange?.(opt.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={({ pressed }) => [
              {
                flex: 1,
                alignItems: 'center',
                justifyContent: 'center',
                paddingVertical: 8,
                paddingHorizontal: 4,
                borderRadius: 10,
                backgroundColor: active ? c.surface : 'transparent',
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <Text
              numberOfLines={1}
              style={{ fontSize: 12.5, fontWeight: active ? '800' : '600', color: active ? c.text : c.muted }}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Toggle({ value, onValueChange, disabled = false }) {
  const { c } = useTheme();
  return (
    <Switch
      value={Boolean(value)}
      onValueChange={onValueChange}
      disabled={disabled}
      trackColor={{ false: c.borderStrong, true: c.primary }}
      thumbColor={c.mode === 'dark' ? '#E8F5EE' : '#FFFFFF'}
      ios_backgroundColor={c.borderStrong}
    />
  );
}

export function ProgressBar({ value = 0, color, style, height = 8 }) {
  const { c } = useTheme();
  const pct = Math.min(100, Math.max(0, Number(value) || 0));
  return (
    <View style={[{ height, borderRadius: height / 2, backgroundColor: c.surface3, overflow: 'hidden' }, style]}>
      <View style={{ height, width: `${pct}%`, borderRadius: height / 2, backgroundColor: color || c.primary }} />
    </View>
  );
}

export function KV({ k, v, strong = false, valueColor, style }) {
  const { c } = useTheme();
  return (
    <View style={[{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }, style]}>
      <Text style={{ color: c.muted, fontSize: 13, flexShrink: 0 }}>{k}</Text>
      <Text
        style={{
          color: valueColor || c.text,
          fontSize: 13.5,
          fontWeight: strong ? '800' : '600',
          textAlign: 'right',
          flex: 1,
        }}
      >
        {v}
      </Text>
    </View>
  );
}

export function SectionLabel({ children, right, style }) {
  const { c } = useTheme();
  return (
    <View
      style={[
        { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 4 },
        style,
      ]}
    >
      <Text style={{ fontSize: 12.5, fontWeight: '800', color: c.muted, letterSpacing: 0.7, textTransform: 'uppercase' }}>
        {children}
      </Text>
      {right || null}
    </View>
  );
}

export function LinkText({ children, onPress, style }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button">
      <Text style={[{ color: c.primary, fontWeight: '700', fontSize: 13 }, style]}>{children}</Text>
    </Pressable>
  );
}

export function Divider({ style }) {
  const { c } = useTheme();
  return <View style={[{ height: 1, backgroundColor: c.border }, style]} />;
}

export function ModalSheet({ visible, onClose, title, subtitle, children, footer, maxHeight = '90%' }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <View style={{ flex: 1, backgroundColor: c.overlay, justifyContent: 'flex-end' }}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close sheet" />
          <View
            style={{
              backgroundColor: c.surface,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              maxHeight,
              borderWidth: 1,
              borderColor: c.border,
              paddingBottom: Math.max(insets.bottom, 12),
            }}
          >
            <View style={{ alignItems: 'center', paddingTop: 8 }}>
              <View style={{ width: 38, height: 4, borderRadius: 2, backgroundColor: c.borderStrong }} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 18, fontWeight: '800', color: c.text }}>{title}</Text>
                {subtitle ? <Text style={{ fontSize: 12.5, color: c.muted, marginTop: 2 }}>{subtitle}</Text> : null}
              </View>
              <IconButton name="close" onPress={onClose} size={18} accessibilityLabel="Close" />
            </View>
            <ScrollView
              style={{ flexGrow: 0 }}
              contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 14, gap: 12 }}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {children}
            </ScrollView>
            {footer ? (
              <View style={{ paddingHorizontal: 18, paddingTop: 12, borderTopWidth: 1, borderTopColor: c.border, gap: 8 }}>
                {footer}
              </View>
            ) : null}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  toastWrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 999,
    elevation: 12,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    width: '100%',
    maxWidth: 520,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
});
