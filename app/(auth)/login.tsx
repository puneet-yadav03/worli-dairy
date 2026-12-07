import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLoginMutation } from '@/features/auth/hooks/useAuth';
import { useAuthStore } from '@/shared/state/authStore';
import { Banner, Button, Card, Field, Screen } from '@/shared/ui/Primitives';
import { colors, spacing } from '@/shared/ui/theme';

const QUICK_ACCOUNTS = [
  { label: 'Consumer (Active)', phone: '+919000000001' },
  { label: 'Consumer (New)', phone: '+919000000099' },
  { label: 'Rider 1', phone: '+919100000001' },
  { label: 'Admin', phone: '+919200000001' }
] as const;

export default function LoginScreen() {
  const router = useRouter();
  const profile = useAuthStore((s) => s.profile);
  const [phone, setPhone] = useState('+919000000001');
  const [otp, setOtp] = useState('123456');
  const loginMutation = useLoginMutation();

  React.useEffect(() => {
    if (!profile) return;
    if (profile.role === 'rider') router.replace('/(rider)');
    else if (profile.role === 'admin') router.replace('/(admin)/dashboard');
    else router.replace('/(consumer)');
  }, [profile, router]);

  const handleLogin = async () => {
    try {
      const loggedIn = await loginMutation.mutateAsync({ phone, otp });
      if (loggedIn.role === 'rider') router.replace('/(rider)');
      else if (loggedIn.role === 'admin') router.replace('/(admin)/dashboard');
      else router.replace('/(consumer)');
    } catch {
      // handled via loginMutation.error
    }
  };

  return (
    <Screen style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Worli Dairy</Text>
        <Text style={styles.subtitle}>Fresh milk by 7:00 AM daily</Text>
      </View>

      <Card style={styles.card}>
        <Text style={styles.cardTitle}>Sign in with Phone & OTP</Text>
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
          label="Continue"
          onPress={handleLogin}
          loading={loginMutation.isPending}
          size="lg"
        />
      </Card>

      <Card>
        <Text style={styles.quickTitle}>Quick Test Logins (OTP: 123456)</Text>
        <View style={styles.quickGrid}>
          {QUICK_ACCOUNTS.map((acc) => (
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
    paddingTop: 48
  },
  header: { alignItems: 'center', marginBottom: spacing.md },
  title: { fontSize: 30, fontWeight: '800', color: colors.primary },
  subtitle: { fontSize: 14, color: colors.textMuted, marginTop: 4 },
  card: { gap: spacing.md },
  cardTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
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
