import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  useAdminAssignRoute,
  useAdminCustomers,
  useAdminRidersAndRoutes,
  useAdminUpsertRoute
} from '@/features/admin/hooks/useAdmin';
import { Badge, Banner, Button, Card, Field, LoadingView, Screen } from '@/shared/ui/Primitives';
import { colors, spacing } from '@/shared/ui/theme';

export default function AdminRoutesScreen() {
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
    <Screen>
      <Text style={styles.title}>Routes & Stop Ordering</Text>
      {msg ? <Banner tone={msg.tone} message={msg.text} /> : null}

      <Card>
        <Text style={styles.sectionTitle}>Create Route</Text>
        <Field label="Route Name" value={routeName} onChangeText={setRouteName} placeholder="Prabhadevi Morning" />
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

      {(rr?.routes ?? []).map((route) => (
        <Card key={route.id}>
          <View style={styles.between}>
            <View>
              <Text style={styles.routeName}>{route.name}</Text>
              <Text style={styles.muted}>
                Rider: {route.rider_name ?? 'Unassigned'} · {route.customer_count} customers
              </Text>
            </View>
            <Badge label={route.is_active ? 'ACTIVE' : 'OFF'} tone={route.is_active ? 'success' : 'danger'} />
          </View>
        </Card>
      ))}

      <Card>
        <Text style={styles.sectionTitle}>Assign Customer to Route & Sequence</Text>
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

        <Field label="Stop Sequence (1, 2, 3...)" value={assignSeq} onChangeText={setAssignSeq} keyboardType="number-pad" />
        <Button
          label="Assign Customer Stop"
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
  title: { fontSize: 22, fontWeight: '800', color: colors.text },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  routeName: { fontSize: 15, fontWeight: '700', color: colors.text },
  muted: { fontSize: 12, color: colors.textMuted },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: colors.surfaceAlt
  },
  chipActive: { borderColor: colors.primary, backgroundColor: colors.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: colors.text },
  chipTextActive: { color: '#FFFFFF' }
});
