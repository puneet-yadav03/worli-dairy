import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useLoginMutation } from '@/features/auth/hooks/useAuth';
import { useAuthStore } from '@/shared/state/authStore';
import { UserRole } from '@/shared/types/database';
import {
  Badge,
  Banner,
  Button,
  Card,
  Field,
  Screen,
  SegmentedControl
} from '@/shared/ui/Primitives';
import { colors, heroShadow, radii, spacing } from '@/shared/ui/theme';

const PORTALS: Record<
  UserRole,
  {
    title: string;
    subtitle: string;
    badge: string;
    icon: keyof typeof Ionicons.glyphMap;
    accounts: { label: string; phone: string }[];
  }
> = {
  consumer: {
    title: 'Consumer App',
    subtitle: 'Daily milk plans, skips, calendar & wallet',
    badge: 'Mobile App',
    icon: 'home',
    accounts: [
      { label: 'Active Consumer', phone: '+919000000001' },
      { label: 'New Consumer (₹0)', phone: '+919000000099' }
    ]
  },
  rider: {
    title: 'Rider App',
    subtitle: 'Morning delivery route, crates & offline proof',
    badge: 'Android App',
    icon: 'bicycle',
    accounts: [
      { label: 'Rider 1 (Worli)', phone: '+919100000001' },
      { label: 'Rider 2 (Lower Parel)', phone: '+919100000002' }
    ]
  },
  admin: {
    title: 'Admin Console',
    subtitle: 'Live operations, demand sheet, routes & offers',
    badge: 'Web Panel',
    icon: 'speedometer',
    accounts: [{ label: 'Worli Admin', phone: '+919200000001' }]
  }
};

export default function LoginScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isCompact = width < 380;
  const isWeb = Platform.OS === 'web';
  const profile = useAuthStore((s) => s.profile);
  const initialPortal: UserRole = isWeb ? 'admin' : 'consumer';
  const [portal, setPortal] = useState<UserRole>(initialPortal);
  const [phone, setPhone] = useState(PORTALS[initialPortal].accounts[0]!.phone);
  const [otp, setOtp] = useState('123456');
  const loginMutation = useLoginMutation();

  React.useEffect(() => {
    if (!profile) return;
    if (profile.role === 'rider') router.replace('/rider');
    else if (profile.role === 'admin') router.replace('/admin/dashboard');
    else router.replace('/consumer');
  }, [profile, router]);

  const selectPortal = (next: UserRole) => {
    setPortal(next);
    setPhone(PORTALS[next].accounts[0]!.phone);
    setOtp('123456');
  };

  const handleLogin = async () => {
    try {
      const loggedIn = await loginMutation.mutateAsync({ phone, otp });
      if (loggedIn.role === 'rider') router.replace('/rider');
      else if (loggedIn.role === 'admin') router.replace('/admin/dashboard');
      else router.replace('/consumer');
    } catch {
      // handled via loginMutation.error
    }
  };

  const activePortal = PORTALS[portal];

  return (
    <Screen maxWidth={460} style={[styles.container, isCompact && styles.containerCompact]}>
      <View style={styles.brandHero}>
        <View style={[styles.logoBadge, heroShadow]}>
          <Ionicons name="water" size={28} color="#FFFFFF" />
        </View>
        <Text style={styles.title}>Worli Dairy</Text>
        <Text style={styles.subtitle}>
          {isWeb ? 'Operations Admin Web Console' : 'Farm-fresh milk delivered before 7:00 AM IST'}
        </Text>
      </View>

      {!isWeb ? (
        <SegmentedControl
          value={portal === 'rider' ? 'rider' : 'consumer'}
          onChange={selectPortal}
          options={[
            { value: 'consumer', label: 'Consumer' },
            { value: 'rider', label: 'Rider' }
          ]}
        />
      ) : null}

      <Card style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.portalIconWrap}>
            <Ionicons name={activePortal.icon} size={20} color={colors.primary} />
          </View>
          <View style={styles.flex1}>
            <Text style={styles.cardTitle}>{activePortal.title}</Text>
            <Text style={styles.cardSub}>{activePortal.subtitle}</Text>
          </View>
          <Badge label={activePortal.badge} tone="primary" />
        </View>

        <Field
          label="Phone Number"
          leftIcon="call-outline"
          value={phone}
          onChangeText={setPhone}
          placeholder="+919000000001"
          keyboardType="phone-pad"
          autoCapitalize="none"
        />
        <Field
          label="One-Time Password (Demo: 123456)"
          leftIcon="key-outline"
          value={otp}
          onChangeText={setOtp}
          placeholder="123456"
          keyboardType="number-pad"
          maxLength={6}
        />

        {loginMutation.error ? <Banner tone="danger" message={loginMutation.error.message} /> : null}

        <Button
          label={`Sign in to ${activePortal.title}`}
          leftIcon="arrow-forward"
          onPress={handleLogin}
          loading={loginMutation.isPending}
          size="lg"
        />
      </Card>

      <Card style={styles.quickCard}>
        <View style={styles.quickHeader}>
          <Ionicons name="flash-outline" size={16} color={colors.primary} />
          <Text style={styles.quickTitle}>Test Accounts · OTP 123456</Text>
        </View>
        <View style={styles.quickGrid}>
          {activePortal.accounts.map((acc) => {
            const selected = phone === acc.phone;
            return (
              <Pressable
                key={acc.phone}
                onPress={() => {
                  setPhone(acc.phone);
                  setOtp('123456');
                }}
                style={[styles.quickChip, selected && styles.quickChipActive]}
              >
                <Text style={[styles.quickLabel, selected && styles.quickLabelActive]}>{acc.label}</Text>
                <Text style={styles.quickPhone}>{acc.phone}</Text>
              </Pressable>
            );
          })}
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingTop: 32
  },
  containerCompact: {
    paddingTop: 16
  },
  brandHero: { alignItems: 'center', marginBottom: spacing.sm },
  logoBadge: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm
  },
  title: { fontSize: 28, fontWeight: '900', color: colors.text, letterSpacing: -0.5 },
  subtitle: { fontSize: 13, color: colors.textMuted, marginTop: 2, textAlign: 'center' },
  card: { gap: spacing.md },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  portalIconWrap: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center'
  },
  flex1: { flex: 1 },
  cardTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
  cardSub: { fontSize: 12, color: colors.textMuted, marginTop: 1 },
  quickCard: { backgroundColor: colors.surfaceAlt },
  quickHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  quickTitle: { fontSize: 12, fontWeight: '700', color: colors.textMuted, textTransform: 'uppercase' },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quickChip: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: colors.surface,
    minWidth: 140,
    flex: 1
  },
  quickChipActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight
  },
  quickLabel: { fontSize: 13, fontWeight: '700', color: colors.text },
  quickLabelActive: { color: colors.primary },
  quickPhone: { fontSize: 12, color: colors.textMuted, marginTop: 2, fontVariant: ['tabular-nums'] }
});
