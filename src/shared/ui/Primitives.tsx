import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing } from './theme';

export function Screen({
  children,
  dark = false,
  scroll = true,
  style
}: {
  children: React.ReactNode;
  dark?: boolean;
  scroll?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const bg = dark ? colors.riderBg : colors.bg;
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: bg }]} edges={['bottom']}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={[styles.scrollContent, style]}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.flexContent, style]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function Card({
  children,
  dark = false,
  style
}: {
  children: React.ReactNode;
  dark?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: dark ? colors.riderSurface : colors.surface,
          borderColor: dark ? colors.riderBorder : colors.border
        },
        style
      ]}
    >
      {children}
    </View>
  );
}

export type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info';

function toneColors(tone: Tone, dark: boolean) {
  switch (tone) {
    case 'primary':
      return { bg: dark ? '#1E3A5F' : colors.primaryLight, fg: dark ? '#BAE6FD' : colors.primary };
    case 'success':
      return { bg: dark ? '#14532D' : colors.successBg, fg: dark ? '#86EFAC' : colors.success };
    case 'warning':
      return { bg: dark ? '#451A03' : colors.warningBg, fg: dark ? '#FCD34D' : colors.warning };
    case 'danger':
      return { bg: dark ? '#450A0A' : colors.dangerBg, fg: dark ? '#FCA5A5' : colors.danger };
    case 'info':
      return { bg: dark ? '#082F49' : colors.infoBg, fg: dark ? '#7DD3FC' : colors.info };
    default:
      return {
        bg: dark ? colors.riderSurfaceAlt : colors.surfaceAlt,
        fg: dark ? colors.riderMuted : colors.textMuted
      };
  }
}

export function Badge({
  label,
  tone = 'neutral',
  dark = false
}: {
  label: string;
  tone?: Tone;
  dark?: boolean;
}) {
  const c = toneColors(tone, dark);
  return (
    <View style={[styles.badge, { backgroundColor: c.bg }]}>
      <Text style={[styles.badgeText, { color: c.fg }]}>{label}</Text>
    </View>
  );
}

export function Banner({
  title,
  message,
  tone = 'warning',
  dark = false,
  actionLabel,
  onAction
}: {
  title?: string;
  message: string;
  tone?: Tone;
  dark?: boolean;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const c = toneColors(tone, dark);
  return (
    <View style={[styles.banner, { backgroundColor: c.bg, borderColor: c.fg + '44' }]}>
      <View style={styles.bannerBody}>
        {title ? <Text style={[styles.bannerTitle, { color: c.fg }]}>{title}</Text> : null}
        <Text style={[styles.bannerText, { color: c.fg }]}>{message}</Text>
      </View>
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          style={[styles.bannerAction, { borderColor: c.fg }]}
        >
          <Text style={[styles.bannerActionText, { color: c.fg }]}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  style
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'success' | 'outline';
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const bgMap = {
    primary: colors.primary,
    secondary: colors.surfaceAlt,
    danger: colors.danger,
    success: colors.success,
    outline: 'transparent'
  };
  const fgMap = {
    primary: '#FFFFFF',
    secondary: colors.text,
    danger: '#FFFFFF',
    success: '#FFFFFF',
    outline: colors.primary
  };
  const minHeight = size === 'lg' ? 56 : size === 'sm' ? 36 : 44;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        {
          minHeight,
          backgroundColor: bgMap[variant],
          borderColor: variant === 'outline' ? colors.primary : 'transparent',
          borderWidth: variant === 'outline' ? 1 : 0,
          opacity: disabled || loading ? 0.5 : pressed ? 0.85 : 1
        },
        style
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fgMap[variant]} size="small" />
      ) : (
        <Text style={[styles.buttonText, { color: fgMap[variant], fontSize: size === 'lg' ? 16 : 14 }]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

export function Field({
  label,
  dark = false,
  error,
  ...props
}: TextInputProps & {
  label: string;
  dark?: boolean;
  error?: string;
}) {
  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: dark ? colors.riderMuted : colors.textMuted }]}>
        {label}
      </Text>
      <TextInput
        placeholderTextColor={dark ? '#64748B' : '#94A3B8'}
        {...props}
        style={[
          styles.input,
          {
            backgroundColor: dark ? colors.riderSurfaceAlt : '#FFFFFF',
            borderColor: error ? colors.danger : dark ? colors.riderBorder : colors.border,
            color: dark ? colors.riderText : colors.text
          },
          props.style
        ]}
      />
      {error ? <Text style={styles.fieldError}>{error}</Text> : null}
    </View>
  );
}

export function LoadingView({ label = 'Loading...', dark = false }: { label?: string; dark?: boolean }) {
  return (
    <View style={[styles.center, { backgroundColor: dark ? colors.riderBg : colors.bg }]}>
      <ActivityIndicator size="large" color={dark ? colors.riderPrimary : colors.primary} />
      <Text style={[styles.muted, { color: dark ? colors.riderMuted : colors.textMuted }]}>{label}</Text>
    </View>
  );
}

export function EmptyState({
  title,
  message,
  dark = false
}: {
  title: string;
  message: string;
  dark?: boolean;
}) {
  return (
    <Card dark={dark} style={styles.emptyCard}>
      <Text style={[styles.emptyTitle, { color: dark ? colors.riderText : colors.text }]}>{title}</Text>
      <Text style={[styles.emptyMsg, { color: dark ? colors.riderMuted : colors.textMuted }]}>{message}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scrollContent: { padding: spacing.lg, gap: spacing.md, paddingBottom: 32 },
  flexContent: { flex: 1, padding: spacing.lg },
  card: {
    borderRadius: 12,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.sm
  },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999
  },
  badgeText: { fontSize: 12, fontWeight: '700' },
  banner: {
    borderRadius: 10,
    borderWidth: 1,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md
  },
  bannerBody: { flex: 1, gap: 2 },
  bannerTitle: { fontSize: 13, fontWeight: '700' },
  bannerText: { fontSize: 13, lineHeight: 18 },
  bannerAction: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6
  },
  bannerActionText: { fontSize: 12, fontWeight: '700' },
  button: {
    borderRadius: 10,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center'
  },
  buttonText: { fontWeight: '700' },
  field: { gap: 6 },
  fieldLabel: { fontSize: 13, fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15
  },
  fieldError: { color: colors.danger, fontSize: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  muted: { fontSize: 14 },
  emptyCard: { alignItems: 'center', paddingVertical: 28 },
  emptyTitle: { fontSize: 16, fontWeight: '700' },
  emptyMsg: { fontSize: 13, textAlign: 'center' }
});
