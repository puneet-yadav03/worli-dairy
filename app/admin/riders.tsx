import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useAdminCreateRider, useAdminRidersAndRoutes } from '@/features/admin/hooks/useAdmin';
import { Badge, Banner, Button, Card, Field, LoadingView, PageHeader, Screen } from '@/shared/ui/Primitives';
import { colors, radii, spacing } from '@/shared/ui/theme';

export default function AdminRidersScreen() {
  const { width } = useWindowDimensions();
  const isWide = width >= 900;
  const { data, isLoading } = useAdminRidersAndRoutes();
  const createRider = useAdminCreateRider();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('+9191000000');
  const [routeName, setRouteName] = useState('');
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  if (isLoading) return <LoadingView label="Loading riders..." />;

  return (
    <Screen maxWidth={1120}>
      <PageHeader
        title="Riders Management"
        subtitle="Create delivery riders (OTP 123456) and optionally bind a route"
        right={<Badge label={`${data?.riders.length ?? 0} Riders`} tone="primary" />}
      />

      <View style={[styles.split, isWide && styles.splitWide]}>
        <Card style={isWide ? styles.editorCol : undefined}>
          <Text style={styles.sectionTitle}>Create New Rider</Text>
          <Field label="Rider Name" leftIcon="person-outline" value={name} onChangeText={setName} placeholder="Vikram More" />
          <Field label="Phone (+91...)" leftIcon="call-outline" value={phone} onChangeText={setPhone} placeholder="+919100000003" />
          <Field label="Optional Route Name" leftIcon="map-outline" value={routeName} onChangeText={setRouteName} placeholder="Bandra West Route" />
          {msg ? <Banner tone={msg.tone} message={msg.text} /> : null}
          <Button
            label="Create Rider"
            leftIcon="person-add-outline"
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

        <View style={[styles.listCol, isWide && styles.flex1]}>
          {(data?.riders ?? []).map((r) => (
            <Card key={r.id}>
              <View style={styles.between}>
                <View style={styles.rowCenter}>
                  <View style={styles.iconBox}>
                    <Ionicons name="bicycle" size={20} color={colors.primary} />
                  </View>
                  <View>
                    <Text style={styles.riderName}>{r.name}</Text>
                    <Text style={styles.muted}>{r.phone}</Text>
                  </View>
                </View>
                <Badge label="RIDER" tone="primary" />
              </View>
            </Card>
          ))}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  split: { gap: spacing.lg },
  splitWide: { flexDirection: 'row', alignItems: 'flex-start' },
  editorCol: { width: 380 },
  listCol: { gap: spacing.md },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  riderName: { fontSize: 15, fontWeight: '700', color: colors.text },
  muted: { fontSize: 12, color: colors.textMuted },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center'
  },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  flex1: { flex: 1 }
});
