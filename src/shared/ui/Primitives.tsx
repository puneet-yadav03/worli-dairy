import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
  useWindowDimensions
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { cardShadow, colors, radii, spacing } from './theme';

export function Screen({
  children,
  dark = false,
  scroll = true,
  maxWidth = 960,
  style
}: {
  children: React.ReactNode;
  dark?: boolean;
  scroll?: boolean;
  maxWidth?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { width } = useWindowDimensions();
  const outerPad = width < 380 ? spacing.md : spacing.lg;
  const bg = dark ? colors.riderBg : colors.bg;
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: bg }]} edges={['bottom']}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={[styles.scrollOuter, { padding: outerPad }]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={[styles.innerWrap, { maxWidth }, style]}>{children}</View>
        </ScrollView>
      ) : (
        <View style={[styles.flexContent, { maxWidth, padding: outerPad }, style]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function Card({
  children,
  dark = false,
  accentColor,
  style
}: {
  children: React.ReactNode;
  dark?: boolean;
  accentColor?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      style={[
        styles.card,
        !dark && cardShadow,
        {
          backgroundColor: dark ? colors.riderSurface : colors.surface,
          borderColor: dark ? colors.riderBorder : colors.border
        },
        accentColor ? { borderLeftWidth: 4, borderLeftColor: accentColor } : null,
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
      return {
        bg: dark ? '#1E3A5F' : colors.primaryLight,
        fg: dark ? '#BAE6FD' : colors.primary,
        icon: 'sparkles' as const
      };
    case 'success':
      return {
        bg: dark ? '#14532D' : colors.successBg,
        fg: dark ? '#86EFAC' : colors.success,
        icon: 'checkmark-circle' as const
      };
    case 'warning':
      return {
        bg: dark ? '#451A03' : colors.warningBg,
        fg: dark ? '#FCD34D' : colors.warning,
        icon: 'warning' as const
      };
    case 'danger':
      return {
        bg: dark ? '#450A0A' : colors.dangerBg,
        fg: dark ? '#FCA5A5' : colors.danger,
        icon: 'alert-circle' as const
      };
    case 'info':
      return {
        bg: dark ? '#082F49' : colors.infoBg,
        fg: dark ? '#7DD3FC' : colors.info,
        icon: 'information-circle' as const
      };
    default:
      return {
        bg: dark ? colors.riderSurfaceAlt : colors.surfaceMuted,
        fg: dark ? colors.riderMuted : colors.textMuted,
        icon: 'ellipse' as const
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
      <Ionicons name={c.icon} size={20} color={c.fg} style={styles.bannerIcon} />
      <View style={styles.bannerBody}>
        {title ? <Text style={[styles.bannerTitle, { color: c.fg }]}>{title}</Text> : null}
        <Text style={[styles.bannerText, { color: c.fg }]}>{message}</Text>
      </View>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} style={[styles.bannerAction, { borderColor: c.fg }]}>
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
  leftIcon,
  disabled = false,
  loading = false,
  style
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'success' | 'outline' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  leftIcon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const bgMap = {
    primary: colors.primary,
    secondary: colors.surfaceMuted,
    danger: colors.danger,
    success: colors.success,
    outline: 'transparent',
    ghost: 'transparent'
  };
  const fgMap = {
    primary: '#FFFFFF',
    secondary: colors.text,
    danger: '#FFFFFF',
    success: '#FFFFFF',
    outline: colors.primary,
    ghost: colors.textMuted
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
          borderWidth: variant === 'outline' ? 1.5 : 0,
          opacity: disabled || loading ? 0.5 : pressed ? 0.85 : 1
        },
        Platform.OS === 'web' ? ({ cursor: disabled ? 'not-allowed' : 'pointer' } as ViewStyle) : null,
        style
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fgMap[variant]} size="small" />
      ) : (
        <View style={styles.buttonInner}>
          {leftIcon ? (
            <Ionicons name={leftIcon} size={size === 'lg' ? 20 : 16} color={fgMap[variant]} />
          ) : null}
          <Text style={[styles.buttonText, { color: fgMap[variant], fontSize: size === 'lg' ? 16 : 14 }]}>
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

export function Field({
  label,
  dark = false,
  error,
  leftIcon,
  ...props
}: TextInputProps & {
  label: string;
  dark?: boolean;
  error?: string;
  leftIcon?: keyof typeof Ionicons.glyphMap;
}) {
  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: dark ? colors.riderMuted : colors.textMuted }]}>
        {label}
      </Text>
      <View
        style={[
          styles.inputWrap,
          {
            backgroundColor: dark ? colors.riderSurfaceAlt : colors.surface,
            borderColor: error ? colors.danger : dark ? colors.riderBorder : colors.borderStrong
          }
        ]}
      >
        {leftIcon ? (
          <Ionicons
            name={leftIcon}
            size={18}
            color={dark ? colors.riderMuted : colors.textMuted}
            style={styles.inputIcon}
          />
        ) : null}
        <TextInput
          placeholderTextColor={dark ? '#64748B' : '#94A3B8'}
          {...props}
          style={[
            styles.inputInner,
            { color: dark ? colors.riderText : colors.text },
            props.style
          ]}
        />
      </View>
      {error ? <Text style={styles.fieldError}>{error}</Text> : null}
    </View>
  );
}

export function PageHeader({
  title,
  subtitle,
  right,
  dark = false
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  dark?: boolean;
}) {
  const { width } = useWindowDimensions();
  return (
    <View style={styles.pageHeader}>
      <View style={styles.pageHeaderText}>
        <Text
          style={[
            styles.pageTitle,
            { color: dark ? colors.riderText : colors.text, fontSize: width < 380 ? 20 : 24 }
          ]}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.pageSub, { color: dark ? colors.riderMuted : colors.textMuted }]}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right ? <View>{right}</View> : null}
    </View>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  dark = false
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
  dark?: boolean;
}) {
  return (
    <View
      style={[
        styles.segTrack,
        {
          backgroundColor: dark ? colors.riderSurface : colors.surfaceMuted,
          borderColor: dark ? colors.riderBorder : colors.border
        }
      ]}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange(opt.value)}
            style={[
              styles.segItem,
              active && {
                backgroundColor: dark ? colors.riderPrimary : colors.primary
              },
              Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null
            ]}
          >
            <Text
              style={[
                styles.segLabel,
                {
                  color: active
                    ? dark
                      ? '#0F172A'
                      : '#FFFFFF'
                    : dark
                      ? colors.riderMuted
                      : colors.textMuted
                }
              ]}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function StatCard({
  label,
  value,
  sub,
  icon,
  tone = 'primary',
  dark = false,
  style
}: {
  label: string;
  value: string | number;
  sub?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  tone?: Tone;
  dark?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { width } = useWindowDimensions();
  const c = toneColors(tone, dark);
  return (
    <Card dark={dark} style={[styles.statCard, { minWidth: width < 380 ? 132 : 150 }, style]}>
      <View style={styles.statTop}>
        <Text style={[styles.statLabel, { color: dark ? colors.riderMuted : colors.textMuted }]}>
          {label}
        </Text>
        {icon ? (
          <View style={[styles.statIconWrap, { backgroundColor: c.bg }]}>
            <Ionicons name={icon} size={16} color={c.fg} />
          </View>
        ) : null}
      </View>
      <Text
        style={[
          styles.statValue,
          { color: dark ? colors.riderText : colors.text, fontSize: width < 380 ? 22 : 26 }
        ]}
      >
        {value}
      </Text>
      {sub ? (
        <Text style={[styles.statSub, { color: dark ? colors.riderMuted : colors.textMuted }]}>{sub}</Text>
      ) : null}
    </Card>
  );
}

export function ProgressBar({
  progress,
  color = colors.accent,
  trackColor = colors.surfaceMuted
}: {
  progress: number; // 0..1
  color?: string;
  trackColor?: string;
}) {
  const pct = Math.max(0, Math.min(100, Math.round(progress * 100)));
  return (
    <View style={[styles.progressTrack, { backgroundColor: trackColor }]}>
      <View style={[styles.progressFill, { width: `${pct}%`, backgroundColor: color }]} />
    </View>
  );
}

export function QtyStepper({
  value,
  onDecrement,
  onIncrement,
  disabled = false
}: {
  value: number;
  onDecrement: () => void;
  onIncrement: () => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.stepper}>
      <Pressable
        onPress={onDecrement}
        disabled={disabled || value <= 1}
        style={[styles.stepBtn, (disabled || value <= 1) && styles.stepBtnDisabled]}
      >
        <Ionicons name="remove" size={16} color={colors.text} />
      </Pressable>
      <Text style={styles.stepValue}>{value}</Text>
      <Pressable
        onPress={onIncrement}
        disabled={disabled}
        style={[styles.stepBtn, disabled && styles.stepBtnDisabled]}
      >
        <Ionicons name="add" size={16} color={colors.text} />
      </Pressable>
    </View>
  );
}

export function ModalSheet({
  visible,
  title,
  onClose,
  dark = false,
  children
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  dark?: boolean;
  children: React.ReactNode;
}) {
  const { width } = useWindowDimensions();
  const isWide = width >= 640;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.modalOverlay, isWide ? styles.modalCenter : styles.modalBottom]}>
        <Pressable style={styles.modalBackdrop} onPress={onClose} />
        <View
          style={[
            styles.modalCard,
            isWide ? styles.modalCardWide : styles.modalCardSheet,
            {
              backgroundColor: dark ? colors.riderSurface : colors.surface,
              borderColor: dark ? colors.riderBorder : colors.border
            }
          ]}
        >
          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: dark ? colors.riderText : colors.text }]}>
              {title}
            </Text>
            <Pressable onPress={onClose} style={styles.modalClose}>
              <Ionicons name="close" size={20} color={dark ? colors.riderMuted : colors.textMuted} />
            </Pressable>
          </View>
          <ScrollView style={styles.modalBody} keyboardShouldPersistTaps="handled">
            <View style={styles.modalContent}>{children}</View>
          </ScrollView>
        </View>
      </View>
    </Modal>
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
  icon = 'cube-outline',
  dark = false
}: {
  title: string;
  message: string;
  icon?: keyof typeof Ionicons.glyphMap;
  dark?: boolean;
}) {
  return (
    <Card dark={dark} style={styles.emptyCard}>
      <View style={[styles.emptyIconWrap, { backgroundColor: dark ? colors.riderSurfaceAlt : colors.primaryLight }]}>
        <Ionicons name={icon} size={24} color={dark ? colors.riderPrimary : colors.primary} />
      </View>
      <Text style={[styles.emptyTitle, { color: dark ? colors.riderText : colors.text }]}>{title}</Text>
      <Text style={[styles.emptyMsg, { color: dark ? colors.riderMuted : colors.textMuted }]}>{message}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scrollOuter: { padding: spacing.lg, paddingBottom: 40 },
  innerWrap: { width: '100%', alignSelf: 'center', gap: spacing.md },
  flexContent: { flex: 1, width: '100%', alignSelf: 'center', padding: spacing.lg },
  card: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.sm
  },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill
  },
  badgeText: { fontSize: 12, fontWeight: '700', letterSpacing: 0.2 },
  banner: {
    borderRadius: radii.md,
    borderWidth: 1,
    padding: spacing.md,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm
  },
  bannerIcon: { alignSelf: 'flex-start', marginTop: 1 },
  bannerBody: { flex: 1, minWidth: 180, gap: 2 },
  bannerTitle: { fontSize: 13, fontWeight: '700' },
  bannerText: { fontSize: 13, lineHeight: 18 },
  bannerAction: {
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: 10,
    paddingVertical: 6
  },
  bannerActionText: { fontSize: 12, fontWeight: '700' },
  button: {
    borderRadius: radii.md,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center'
  },
  buttonInner: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  buttonText: { fontWeight: '700' },
  field: { gap: 6 },
  fieldLabel: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4 },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    minHeight: 46
  },
  inputIcon: { marginRight: 8 },
  inputInner: { flex: 1, paddingVertical: 10, fontSize: 15 },
  fieldError: { color: colors.danger, fontSize: 12 },
  pageHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm
  },
  pageHeaderText: { flex: 1, minWidth: 0 },
  pageTitle: { fontSize: 24, fontWeight: '800', letterSpacing: -0.3 },
  pageSub: { fontSize: 13, marginTop: 2 },
  segTrack: {
    flexDirection: 'row',
    borderRadius: radii.md,
    borderWidth: 1,
    padding: 4,
    gap: 4
  },
  segItem: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center'
  },
  segLabel: { fontSize: 13, fontWeight: '700' },
  statCard: { flex: 1, minWidth: 150, gap: 6 },
  statTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  statLabel: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4 },
  statIconWrap: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  statValue: { fontSize: 26, fontWeight: '900', fontVariant: ['tabular-nums'] },
  statSub: { fontSize: 12 },
  progressTrack: { height: 8, borderRadius: radii.pill, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: radii.pill },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.pill,
    padding: 3,
    gap: 10
  },
  stepBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border
  },
  stepBtnDisabled: { opacity: 0.4 },
  stepValue: { fontSize: 15, fontWeight: '800', color: colors.text, minWidth: 18, textAlign: 'center' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)' },
  modalCenter: { justifyContent: 'center', alignItems: 'center', padding: spacing.lg },
  modalBottom: { justifyContent: 'flex-end' },
  modalBackdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  modalCard: {
    borderWidth: 1,
    maxHeight: '88%',
    width: '100%'
  },
  modalCardWide: { maxWidth: 520, borderRadius: radii.xl },
  modalCardSheet: { borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border
  },
  modalTitle: { fontSize: 17, fontWeight: '800', flex: 1 },
  modalClose: { padding: 4 },
  modalBody: { maxHeight: 540 },
  modalContent: { padding: spacing.lg, gap: spacing.md },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  muted: { fontSize: 14 },
  emptyCard: { alignItems: 'center', paddingVertical: 32 },
  emptyIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4
  },
  emptyTitle: { fontSize: 16, fontWeight: '700' },
  emptyMsg: { fontSize: 13, textAlign: 'center', maxWidth: 300 }
});
