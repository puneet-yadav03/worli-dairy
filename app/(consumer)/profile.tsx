import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useLogoutMutation } from '@/features/auth/hooks/useAuth';
import { useUpdateDeliveryInstructions } from '@/features/deliveries/hooks/useCalendar';
import { useAuthStore } from '@/shared/state/authStore';
import { Banner, Button, Card, Field, Screen } from '@/shared/ui/Primitives';
import { colors } from '@/shared/ui/theme';

export default function ConsumerProfileScreen() {
  const router = useRouter();
  const profile = useAuthStore((s) => s.profile);
  const updateProfile = useUpdateDeliveryInstructions();
  const logout = useLogoutMutation();

  const [name, setName] = useState(profile?.name ?? '');
  const [addressLine, setAddressLine] = useState(profile?.address_line ?? '');
  const [instructions, setInstructions] = useState(profile?.delivery_instructions ?? '');
  const [savedBanner, setSavedBanner] = useState(false);

  return (
    <Screen>
      <Card>
        <Text style={styles.title}>Account & Delivery Instructions</Text>
        <Text style={styles.phone}>Phone: {profile?.phone ?? '—'}</Text>
        <Field label="Full Name" value={name} onChangeText={setName} />
        <Field
          label="Delivery Address"
          value={addressLine}
          onChangeText={setAddressLine}
          multiline
        />
        <Field
          label="Delivery Instructions (used on next locked day)"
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
        variant="danger"
        loading={logout.isPending}
        onPress={async () => {
          await logout.mutateAsync();
          router.replace('/(auth)/login');
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 17, fontWeight: '800', color: colors.text },
  phone: { fontSize: 13, color: colors.textMuted }
});
