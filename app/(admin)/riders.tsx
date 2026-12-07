import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAdminCreateRider, useAdminRidersAndRoutes } from '@/features/admin/hooks/useAdmin';
import { Badge, Banner, Button, Card, Field, LoadingView, Screen } from '@/shared/ui/Primitives';
import { colors, spacing } from '@/shared/ui/theme';

export default function AdminRidersScreen() {
  const { data, isLoading } = useAdminRidersAndRoutes();
  const createRider = useAdminCreateRider();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('+9191000000');
  const [routeName, setRouteName] = useState('');
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  if (isLoading) return <LoadingView label="Loading riders..." />;

  return (
    <Screen>
      <Text style={styles.title}>Riders Management</Text>
      <Card>
        <Text style={styles.sectionTitle}>Create New Rider (OTP: 123456)</Text>
        <View style={styles.row}>
          <View style={styles.flex1}>
            <Field label="Rider Name" value={name} onChangeText={setName} placeholder="Vikram More" />
          </View>
          <View style={styles.flex1}>
            <Field label="Phone (+91...)" value={phone} onChangeText={setPhone} placeholder="+919100000003" />
          </View>
        </View>
        <Field label="Optional Route Name" value={routeName} onChangeText={setRouteName} placeholder="Bandra West Route" />
        {msg ? <Banner tone={msg.tone} message={msg.text} /> : null}
        <Button
          label="Create Rider"
          loading={createRider.isPending}
          onPress={async () => {
            setMsg(null);
            try {
              await createRider.mutateAsync({ phone, name, routeName });
              setMsg({ tone: 'success', text: `Created rider ${name} (${phone}).` });
              setName('');
              setRouteName('');
            } catch (e) {
              setMsg({ tone: 'danger', text: e instanceof Error ? e.message : 'Failed to create rider' });
            }
          }}
        />
      </Card>

      {(data?.riders ?? []).map((r) => (
        <Card key={r.id}>
          <View style={styles.between}>
            <View>
              <Text style={styles.riderName}>{r.name}</Text>
              <Text style={styles.muted}>{r.phone}</Text>
            </View>
            <Badge label="RIDER" tone="primary" />
          </View>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 22, fontWeight: '800', color: colors.text },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  riderName: { fontSize: 15, fontWeight: '700', color: colors.text },
  muted: { fontSize: 12, color: colors.textMuted },
  row: { flexDirection: 'row', gap: spacing.sm },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  flex1: { flex: 1 }
});
