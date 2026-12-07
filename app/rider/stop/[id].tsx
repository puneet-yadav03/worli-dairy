import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  useMarkDelivered,
  useMarkNotDelivered,
  useRiderTodayRoute
} from '@/features/rider/hooks/useRider';
import { openGoogleMapsNavigation } from '@/features/rider/services/riderService';
import { getPendingMapByOrder } from '@/offline/outbox';
import { Badge, Banner, Button, Card, LoadingView, Screen } from '@/shared/ui/Primitives';
import { colors, spacing } from '@/shared/ui/theme';

const FAILURE_REASONS = [
  { key: 'customer_unavailable', label: 'Customer Unavailable' },
  { key: 'gate_locked', label: 'Gate Locked' },
  { key: 'address_not_found', label: 'Address Not Found' }
] as const;

export default function RiderStopDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { data: route, isLoading } = useRiderTodayRoute();
  const markDelivered = useMarkDelivered();
  const markNotDelivered = useMarkNotDelivered();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showReasons, setShowReasons] = useState(false);

  if (isLoading) return <LoadingView dark label="Loading stop..." />;

  const stop = route?.stops.find((s) => s.order_id === id);
  if (!stop || !stop.order_id) {
    return (
      <Screen dark>
        <Banner dark tone="danger" message="Stop not found in today's route." />
        <Button label="Back to Route" onPress={() => router.back()} size="lg" />
      </Screen>
    );
  }

  const outboxItem = getPendingMapByOrder()[stop.order_id];
  const displayStatus = outboxItem ? outboxItem.action : stop.status;
  const isLockedOut = route?.is_locked_out ?? false;

  return (
    <Screen dark scroll={false} style={styles.container}>
      <View style={styles.topContent}>
        <Card dark>
          <View style={styles.between}>
            <Text style={styles.title}>
              Stop #{stop.seq} · {stop.customer_name}
            </Text>
            <Badge
              dark
              label={displayStatus}
              tone={displayStatus === 'delivered' ? 'success' : displayStatus === 'not_delivered' ? 'danger' : 'info'}
            />
          </View>
          <Text style={styles.muted}>{stop.customer_phone}</Text>
          <Text style={styles.addr}>{stop.address}</Text>
          {stop.instructions ? (
            <Banner dark tone="warning" title="Instructions" message={stop.instructions} />
          ) : null}
        </Card>

        <Card dark>
          <Text style={styles.sectionTitle}>Items</Text>
          {stop.items.map((it, idx) => (
            <Text key={idx} style={styles.itemLine}>
              • {it.product_name} ({it.unit_label}) × {it.quantity}
            </Text>
          ))}
        </Card>

        {errorMsg ? <Banner dark tone="danger" message={errorMsg} /> : null}

        {showReasons ? (
          <Card dark>
            <Text style={styles.sectionTitle}>Select Reason (No charge to customer)</Text>
            {FAILURE_REASONS.map((r) => (
              <Button
                key={r.key}
                label={r.label}
                variant="danger"
                size="lg"
                loading={markNotDelivered.isPending}
                onPress={async () => {
                  await markNotDelivered.mutateAsync({
                    orderId: stop.order_id!,
                    reason: r.key
                  });
                  router.back();
                }}
              />
            ))}
          </Card>
        ) : null}
      </View>

      <View style={styles.bottomActions}>
        {stop.lat != null && stop.lng != null ? (
          <Button
            label="Navigate (Google Maps)"
            variant="outline"
            size="lg"
            onPress={() => void openGoogleMapsNavigation(stop.lat!, stop.lng!)}
          />
        ) : null}

        {displayStatus === 'scheduled' && !showReasons ? (
          <View style={styles.actionRow}>
            <View style={styles.flex1}>
              <Button
                label="Mark Delivered (GPS)"
                variant="success"
                size="lg"
                disabled={isLockedOut || markDelivered.isPending}
                loading={markDelivered.isPending}
                onPress={async () => {
                  setErrorMsg(null);
                  try {
                    await markDelivered.mutateAsync(stop.order_id!);
                    router.back();
                  } catch (e) {
                    setErrorMsg(e instanceof Error ? e.message : 'GPS fix required');
                  }
                }}
              />
            </View>
            <View style={styles.flex1}>
              <Button
                label="Not Delivered"
                variant="danger"
                size="lg"
                onPress={() => setShowReasons(true)}
              />
            </View>
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { justifyContent: 'space-between' },
  topContent: { gap: spacing.md },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { color: colors.riderText, fontSize: 20, fontWeight: '800', flex: 1 },
  muted: { color: colors.riderMuted, fontSize: 13 },
  addr: { color: colors.riderText, fontSize: 15, marginTop: 4 },
  sectionTitle: { color: colors.riderText, fontSize: 16, fontWeight: '700' },
  itemLine: { color: colors.riderText, fontSize: 16, fontWeight: '700' },
  bottomActions: { gap: spacing.sm, paddingTop: spacing.md },
  actionRow: { flexDirection: 'row', gap: spacing.sm },
  flex1: { flex: 1 }
});
