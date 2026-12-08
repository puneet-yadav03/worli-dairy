import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLogoutMutation } from '@/features/auth/hooks/useAuth';
import { useUpdateDeliveryInstructions } from '@/features/deliveries/hooks/useCalendar';
import { useAuthStore } from '@/shared/state/authStore';
import { Badge, Banner, Button, Card, Field, PageHeader, Screen } from '@/shared/ui/Primitives';
import { colors, radii, spacing } from '@/shared/ui/theme';

export default function ConsumerProfileScreen() {
  const router = useRouter();
  const profile = useAuthStore((s) => s.profile);
  const updateProfile = useUpdateDeliveryInstructions();
  const logout = useLogoutMutation();

  const [name, setName] = useState(profile?.name ?? '');
  const [addressLine, setAddressLine] = useState(profile?.address_line ?? '');
  const [instructions, setInstructions] = useState(profile?.delivery_instructions ?? '');
  const [savedBanner, setSavedBanner] = useState(false);

  const initials = (profile?.name ?? 'WC')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <Screen maxWidth={680}>
      <PageHeader title="Account & Delivery" subtitle="Manage your address and doorstep instructions" />

      <Card>
        <View style={styles.avatarRow}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
          <View style={styles.flex1}>
            <Text style={styles.name}>{profile?.name ?? 'Customer'}</Text>
            <Text style={styles.phone}>{profile?.phone ?? '—'}</Text>
          </View>
          <Badge label="CONSUMER" tone="primary" />
        </View>
      </Card>

      <Card>
        <Text style={styles.title}>Delivery Preferences</Text>
        <Field label="Full Name" leftIcon="person-outline" value={name} onChangeText={setName} />
        <Field
          label="Delivery Address"
          leftIcon="location-outline"
          value={addressLine}
          onChangeText={setAddressLine}
          multiline
        />
        <Field
          label="Delivery Instructions (used on next locked day)"
          leftIcon="chatbox-ellipses-outline"
          value={instructions}
          onChangeText={setInstructions}
          placeholder="e.g. Leave in milk bag outside door, ring bell once"
          multiline
        />
        {savedBanner ? (
          <Banner tone="success" message="Saved! Future locked deliveries will use these instructions." />
        ) : null}
        <Button
          label="Save Delivery Instructions"
          leftIcon="checkmark-circle-outline"
          loading={updateProfile.isPending}
          onPress={async () => {
            setSavedBanner(false);
            await updateProfile.mutateAsync({
              name,
              addressLine,
              deliveryInstructions: instructions
            });
            setSavedBanner(true);
          }}
        />
      </Card>

      <Button
        label="Sign Out"
        leftIcon="log-out-outline"
        variant="danger"
        loading={logout.isPending}
        onPress={async () => {
          await logout.mutateAsync();
          router.replace('/login');
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  avatarRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: radii.pill,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center'
  },
  avatarText: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  flex1: { flex: 1 },
  name: { fontSize: 17, fontWeight: '800', color: colors.text },
  phone: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  title: { fontSize: 16, fontWeight: '800', color: colors.text }
});
