import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import {
  useAdminAssignRoute,
  useAdminCustomers,
  useAdminRidersAndRoutes,
  useAdminUpsertRoute
} from '@/features/admin/hooks/useAdmin';
import { Badge, Banner, Button, Card, Field, LoadingView, PageHeader, Screen } from '@/shared/ui/Primitives';
import { colors, radii, spacing } from '@/shared/ui/theme';

export default function AdminRoutesScreen() {
  const { width } = useWindowDimensions();
  const isWide = width >= 900;
  const { data: rr, isLoading: rrLoading } = useAdminRidersAndRoutes();
  const { data: customers, isLoading: custLoading } = useAdminCustomers();
  const upsertRoute = useAdminUpsertRoute();
  const assignRoute = useAdminAssignRoute();

  const [routeName, setRouteName] = useState('');
  const [selectedRiderId, setSelectedRiderId] = useState<string | null>(null);
  const [assignCustomerId, setAssignCustomerId] = useState<string | null>(null);
  const [assignRouteId, setAssignRouteId] = useState<string | null>(null);
  const [assignSeq, setAssignSeq] = useState('1');
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  if (rrLoading || custLoading) return <LoadingView label="Loading routes..." />;

  return (
    <Screen maxWidth={1120}>
      <PageHeader
        title="Routes & Stop Ordering"
        subtitle="Manage delivery routes and set each customer's stop sequence"
        right={<Badge label={`${rr?.routes.length ?? 0} Routes`} tone="primary" />}
      />

      {msg ? <Banner tone={msg.tone} message={msg.text} /> : null}

      <View style={[styles.split, isWide && styles.splitWide]}>
        <Card style={isWide ? styles.halfCol : undefined}>
          <Text style={styles.sectionTitle}>Create Route</Text>
          <Field label="Route Name" leftIcon="map-outline" value={routeName} onChangeText={setRouteName} placeholder="Prabhadevi Morning" />
          <Text style={styles.muted}>Assign Rider:</Text>
          <View style={styles.chipWrap}>
            {(rr?.riders ?? []).map((r) => (
              <Pressable
                key={r.id}
                onPress={() => setSelectedRiderId(r.id)}
                style={[styles.chip, selectedRiderId === r.id && styles.chipActive]}
              >
                <Text style={[styles.chipText, selectedRiderId === r.id && styles.chipTextActive]}>{r.name}</Text>
              </Pressable>
            ))}
          </View>
          <Button
            label="Save Route"
            leftIcon="checkmark-circle-outline"
            loading={upsertRoute.isPending}
            onPress={async () => {
              setMsg(null);
              try {
                await upsertRoute.mutateAsync({ name: routeName, riderId: selectedRiderId, isActive: true });
                setRouteName('');
                setMsg({ tone: 'success', text: 'Route saved.' });
              } catch (e) {
                setMsg({ tone: 'danger', text: e instanceof Error ? e.message : 'Failed' });
              }
            }}
          />
        </Card>

        <View style={[styles.listCol, isWide && styles.halfCol]}>
          {(rr?.routes ?? []).map((route) => (
            <Card key={route.id}>
              <View style={styles.between}>
                <View style={styles.rowCenter}>
                  <View style={styles.iconBox}>
                    <Ionicons name="navigate" size={18} color={colors.primary} />
                  </View>
                  <View>
                    <Text style={styles.routeName}>{route.name}</Text>
                    <Text style={styles.muted}>
                      Rider: {route.rider_name ?? 'Unassigned'} · {route.customer_count} customers
                    </Text>
                  </View>
                </View>
                <Badge label={route.is_active ? 'ACTIVE' : 'OFF'} tone={route.is_active ? 'success' : 'danger'} />
              </View>
            </Card>
          ))}
        </View>
      </View>

      <Card>
        <Text style={styles.sectionTitle}>Assign Customer to Route & Stop Sequence</Text>
        <Text style={styles.muted}>1. Select Customer:</Text>
        <View style={styles.chipWrap}>
          {(customers ?? []).map((c) => (
            <Pressable
              key={c.id}
              onPress={() => {
                setAssignCustomerId(c.id);
                setAssignRouteId(c.route_id);
                setAssignSeq(String(c.route_seq ?? 1));
              }}
              style={[styles.chip, assignCustomerId === c.id && styles.chipActive]}
            >
              <Text style={[styles.chipText, assignCustomerId === c.id && styles.chipTextActive]}>
                {c.name} ({c.route_name ? `#${c.route_seq}` : 'Unassigned'})
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.muted}>2. Select Route:</Text>
        <View style={styles.chipWrap}>
          {(rr?.routes ?? []).map((r) => (
            <Pressable
              key={r.id}
              onPress={() => setAssignRouteId(r.id)}
              style={[styles.chip, assignRouteId === r.id && styles.chipActive]}
            >
              <Text style={[styles.chipText, assignRouteId === r.id && styles.chipTextActive]}>{r.name}</Text>
            </Pressable>
          ))}
        </View>

        <Field label="Stop Sequence (1, 2, 3...)" leftIcon="list-outline" value={assignSeq} onChangeText={setAssignSeq} keyboardType="number-pad" />
        <Button
          label="Assign Customer Stop"
          leftIcon="pin-outline"
          disabled={!assignCustomerId || !assignRouteId}
          loading={assignRoute.isPending}
          onPress={async () => {
            if (!assignCustomerId || !assignRouteId) return;
            setMsg(null);
            try {
              await assignRoute.mutateAsync({
                customerId: assignCustomerId,
                routeId: assignRouteId,
                routeSeq: Math.max(1, parseInt(assignSeq, 10) || 1)
              });
              setMsg({ tone: 'success', text: 'Customer stop assigned.' });
            } catch (e) {
              setMsg({ tone: 'danger', text: e instanceof Error ? e.message : 'Failed' });
            }
          }}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  split: { gap: spacing.lg },
  splitWide: { flexDirection: 'row', alignItems: 'flex-start' },
  halfCol: { flex: 1 },
  listCol: { gap: spacing.md },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  routeName: { fontSize: 15, fontWeight: '700', color: colors.text },
  muted: { fontSize: 12, color: colors.textMuted },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: radii.md,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center'
  },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: colors.surfaceAlt
  },
  chipActive: { borderColor: colors.primary, backgroundColor: colors.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: colors.text },
  chipTextActive: { color: '#FFFFFF' }
});
