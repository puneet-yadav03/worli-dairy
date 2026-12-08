import { Ionicons } from '@expo/vector-icons';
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
import { Badge, Banner, Button, Card, LoadingView, ModalSheet, Screen } from '@/shared/ui/Primitives';
import { colors, radii, spacing } from '@/shared/ui/theme';

const FAILURE_REASONS = [
  { key: 'customer_unavailable', label: 'Customer Unavailable', icon: 'person-remove-outline' },
  { key: 'gate_locked', label: 'Gate Locked', icon: 'lock-closed-outline' },
  { key: 'address_not_found', label: 'Address Not Found', icon: 'location-outline' }
] as const;

export default function RiderStopDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { data: route, isLoading } = useRiderTodayRoute();
  const markDelivered = useMarkDelivered();
  const markNotDelivered = useMarkNotDelivered();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reasonModalOpen, setReasonModalOpen] = useState(false);

  if (isLoading) return <LoadingView dark label="Loading stop..." />;

  const stop = route?.stops.find((s) => s.order_id === id);
  if (!stop || !stop.order_id) {
    return (
      <Screen dark maxWidth={680}>
        <Banner dark tone="danger" message="Stop not found in today's route." />
        <Button label="Back to Route" leftIcon="arrow-back" onPress={() => router.back()} size="lg" />
      </Screen>
    );
  }

  const outboxItem = getPendingMapByOrder()[stop.order_id];
  const displayStatus = outboxItem ? outboxItem.action : stop.status;
  const isLockedOut = route?.is_locked_out ?? false;

  return (
    <Screen dark scroll={false} maxWidth={680} style={styles.container}>
      <View style={styles.topContent}>
        <Card dark>
          <View style={styles.between}>
            <Text style={styles.title}>
              Stop #{stop.seq} · {stop.customer_name}
            </Text>
            <Badge
              dark
              label={displayStatus.toUpperCase()}
              tone={displayStatus === 'delivered' ? 'success' : displayStatus === 'not_delivered' ? 'danger' : 'info'}
            />
          </View>
          <View style={styles.metaRow}>
            <Ionicons name="call-outline" size={14} color={colors.riderMuted} />
            <Text style={styles.muted}>{stop.customer_phone}</Text>
          </View>
          <Text style={styles.addr}>{stop.address}</Text>
          {stop.instructions ? (
            <Banner dark tone="warning" title="Delivery Instructions" message={stop.instructions} />
          ) : null}
        </Card>

        <Card dark>
          <Text style={styles.sectionTitle}>Scheduled Items</Text>
          {stop.items.map((it, idx) => (
            <View key={idx} style={styles.itemRow}>
              <Ionicons name="water-outline" size={16} color={colors.riderPrimary} />
              <Text style={styles.itemLine}>
                {it.product_name} ({it.unit_label})
              </Text>
              <Badge dark label={`× ${it.quantity}`} tone="primary" />
            </View>
          ))}
        </Card>

        {errorMsg ? <Banner dark tone="danger" message={errorMsg} /> : null}
      </View>

      <View style={styles.bottomActions}>
        {stop.lat != null && stop.lng != null ? (
          <Button
            label="Navigate (Google Maps)"
            leftIcon="navigate-outline"
            variant="outline"
            size="lg"
            onPress={() => void openGoogleMapsNavigation(stop.lat!, stop.lng!)}
          />
        ) : null}

        {displayStatus === 'scheduled' ? (
          <View style={styles.actionRow}>
            <View style={styles.flex1}>
              <Button
                label="Delivered (GPS)"
                leftIcon="checkmark-circle-outline"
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
                leftIcon="close-circle-outline"
                variant="danger"
                size="lg"
                onPress={() => setReasonModalOpen(true)}
              />
            </View>
          </View>
        ) : null}
      </View>

      <ModalSheet
        dark
        visible={reasonModalOpen}
        title="Select Failure Reason"
        onClose={() => setReasonModalOpen(false)}
      >
        <Text style={styles.muted}>Customer will not be charged and receives an in-app update.</Text>
        {FAILURE_REASONS.map((r) => (
          <Button
            key={r.key}
            label={r.label}
            leftIcon={r.icon}
            variant="danger"
            size="lg"
            loading={markNotDelivered.isPending}
            onPress={async () => {
              await markNotDelivered.mutateAsync({
                orderId: stop.order_id!,
                reason: r.key
              });
              setReasonModalOpen(false);
              router.back();
            }}
          />
        ))}
      </ModalSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { justifyContent: 'space-between' },
  topContent: { gap: spacing.md },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { color: colors.riderText, fontSize: 20, fontWeight: '800', flex: 1 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  muted: { color: colors.riderMuted, fontSize: 13 },
  addr: { color: colors.riderText, fontSize: 15, marginTop: 4, lineHeight: 22 },
  sectionTitle: { color: colors.riderText, fontSize: 15, fontWeight: '700' },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.riderSurfaceAlt,
    borderRadius: radii.sm,
    paddingHorizontal: 10,
    paddingVertical: 8
  },
  itemLine: { color: colors.riderText, fontSize: 15, fontWeight: '700', flex: 1 },
  bottomActions: { gap: spacing.sm, paddingTop: spacing.md },
  actionRow: { flexDirection: 'row', gap: spacing.sm },
  flex1: { flex: 1 }
});
