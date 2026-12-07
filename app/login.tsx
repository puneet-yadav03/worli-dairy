import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLoginMutation } from '@/features/auth/hooks/useAuth';
import { useAuthStore } from '@/shared/state/authStore';
import { UserRole } from '@/shared/types/database';
import { Badge, Banner, Button, Card, Field, Screen } from '@/shared/ui/Primitives';
import { colors, spacing } from '@/shared/ui/theme';

const PORTALS: Record<
  UserRole,
  {
    title: string;
    subtitle: string;
    badge: string;
    accounts: { label: string; phone: string }[];
  }
> = {
  consumer: {
    title: 'Consumer App',
    subtitle: 'Manage daily milk plans, skips, calendar & wallet',
    badge: 'Mobile + Web',
    accounts: [
      { label: 'Active Consumer', phone: '+919000000001' },
      { label: 'New Consumer (₹0)', phone: '+919000000099' }
    ]
  },
  rider: {
    title: 'Rider App',
    subtitle: 'Morning delivery route, load summary & offline proof sync',
    badge: 'Android App',
    accounts: [
      { label: 'Rider 1 (Worli)', phone: '+919100000001' },
      { label: 'Rider 2 (Lower Parel)', phone: '+919100000002' }
    ]
  },
  admin: {
    title: 'Admin Console',
    subtitle: 'Live operations, demand sheet, routes, offers & settings',
    badge: 'Web Panel',
    accounts: [{ label: 'Worli Admin', phone: '+919200000001' }]
  }
};

export default function LoginScreen() {
  const router = useRouter();
  const profile = useAuthStore((s) => s.profile);
  const initialPortal: UserRole = Platform.OS === 'web' ? 'admin' : 'consumer';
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
    <Screen style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Worli Dairy</Text>
        <Text style={styles.subtitle}>Fresh milk by 7:00 AM daily</Text>
      </View>

      <View style={styles.portalTabs}>
        {(['consumer', 'rider', 'admin'] as const).map((role) => {
          const active = portal === role;
          return (
            <Pressable
              key={role}
              onPress={() => selectPortal(role)}
              style={[styles.portalTab, active && styles.portalTabActive]}
            >
              <Text style={[styles.portalTabText, active && styles.portalTabTextActive]}>
                {role === 'consumer' ? 'Consumer' : role === 'rider' ? 'Rider' : 'Admin Web'}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Card style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.flex1}>
            <Text style={styles.cardTitle}>{activePortal.title}</Text>
            <Text style={styles.cardSub}>{activePortal.subtitle}</Text>
          </View>
          <Badge label={activePortal.badge} tone="primary" />
        </View>

        {portal === 'rider' && Platform.OS === 'web' ? (
          <Banner
            tone="warning"
            message="Rider offline SQLite queue is built for the Android APK; web preview uses temporary storage."
          />
        ) : null}

        <Field
          label="Phone Number"
          value={phone}
          onChangeText={setPhone}
          placeholder="+919000000001"
          keyboardType="phone-pad"
          autoCapitalize="none"
        />
        <Field
          label="OTP (Assessment test OTP: 123456)"
          value={otp}
          onChangeText={setOtp}
          placeholder="123456"
          keyboardType="number-pad"
          maxLength={6}
        />

        {loginMutation.error ? (
          <Banner tone="danger" message={loginMutation.error.message} />
        ) : null}

        <Button
          label={`Sign in to ${activePortal.title}`}
          onPress={handleLogin}
          loading={loginMutation.isPending}
          size="lg"
        />
      </Card>

      <Card>
        <Text style={styles.quickTitle}>Test Accounts for {activePortal.title} (OTP: 123456)</Text>
        <View style={styles.quickGrid}>
          {activePortal.accounts.map((acc) => (
            <Pressable
              key={acc.phone}
              onPress={() => {
                setPhone(acc.phone);
                setOtp('123456');
              }}
              style={[styles.quickChip, phone === acc.phone && styles.quickChipActive]}
            >
              <Text style={styles.quickLabel}>{acc.label}</Text>
              <Text style={styles.quickPhone}>{acc.phone}</Text>
            </Pressable>
          ))}
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
    justifyContent: 'center',
    paddingTop: 40
  },
  header: { alignItems: 'center', marginBottom: spacing.sm },
  title: { fontSize: 30, fontWeight: '800', color: colors.primary },
  subtitle: { fontSize: 14, color: colors.textMuted, marginTop: 4 },
  portalTabs: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceAlt,
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 4
  },
  portalTab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center'
  },
  portalTabActive: {
    backgroundColor: colors.primary
  },
  portalTabText: { fontSize: 13, fontWeight: '700', color: colors.textMuted },
  portalTabTextActive: { color: '#FFFFFF' },
  card: { gap: spacing.md },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  flex1: { flex: 1 },
  cardTitle: { fontSize: 18, fontWeight: '800', color: colors.text },
  cardSub: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  quickTitle: { fontSize: 13, fontWeight: '700', color: colors.textMuted },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quickChip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: colors.surfaceAlt,
    minWidth: '47%'
  },
  quickChipActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight
  },
  quickLabel: { fontSize: 12, fontWeight: '700', color: colors.text },
  quickPhone: { fontSize: 11, color: colors.textMuted, marginTop: 2 }
});
