import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLogoutMutation } from '@/features/auth/hooks/useAuth';
import {
  useMarkDelivered,
  useMarkNotDelivered,
  useRiderTodayRoute,
  useRiderTomorrowPreview
} from '@/features/rider/hooks/useRider';
import { openGoogleMapsNavigation } from '@/features/rider/services/riderService';
import { getPendingMapByOrder } from '@/offline/outbox';
import { formatTime12h } from '@/shared/lib/time';
import { useOfflineStore } from '@/shared/state/offlineStore';
import { Badge, Banner, Button, Card, EmptyState, LoadingView, Screen } from '@/shared/ui/Primitives';
import { colors, spacing } from '@/shared/ui/theme';

export default function RiderRouteScreen() {
  const router = useRouter();
  const [tab, setTab] = useState<'today' | 'tomorrow'>('today');
  const { data: todayRoute, isLoading: todayLoading } = useRiderTodayRoute();
  const { data: previewRoute, isLoading: previewLoading, refetch: refetchPreview } = useRiderTomorrowPreview();
  const { isConnected, pendingCount, rejectedCount } = useOfflineStore();
  const markDelivered = useMarkDelivered();
  const markNotDelivered = useMarkNotDelivered();
  const logout = useLogoutMutation();
  const [actionError, setActionError] = useState<string | null>(null);

  const pendingMap = getPendingMapByOrder();

  if (tab === 'today' && todayLoading) return <LoadingView dark label="Loading today's route..." />;
  if (tab === 'tomorrow' && previewLoading) return <LoadingView dark label="Loading tomorrow's preview..." />;

  const isLockedOut = todayRoute?.is_locked_out ?? false;
  const stops = tab === 'today' ? todayRoute?.stops ?? [] : previewRoute?.stops ?? [];

  return (
    <Screen dark>
      <View style={styles.topRow}>
        <Pressable
          onPress={() => setTab('today')}
          style={[styles.modeBtn, tab === 'today' && styles.modeBtnActive]}
        >
          <Text style={styles.modeText}>Today ({todayRoute?.stops.length ?? 0})</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            setTab('tomorrow');
            void refetchPreview();
          }}
          style={[styles.modeBtn, tab === 'tomorrow' && styles.modeBtnActive]}
        >
          <Text style={styles.modeText}>Tomorrow Preview</Text>
        </Pressable>
        <Button
          label="Exit"
          size="sm"
          variant="secondary"
          onPress={async () => {
            await logout.mutateAsync();
            router.replace('/(auth)/login');
          }}
        />
      </View>

      {!isConnected ? (
        <Banner
          dark
          tone="warning"
          title="Offline Mode"
          message={`Using cached route. ${pendingCount} event(s) queued for sync.`}
        />
      ) : null}

      {rejectedCount > 0 ? (
        <Banner
          dark
          tone="danger"
          title="Sync Rejections"
          message={`${rejectedCount} event(s) rejected by server. Check Sync tab.`}
          actionLabel="View"
          onAction={() => router.push('/(rider)/sync')}
        />
      ) : null}

      {tab === 'today' && isLockedOut ? (
        <Banner
          dark
          tone="danger"
          title={`Delivery Lockout (${formatTime12h(todayRoute?.lockout_time ?? '07:00')} IST)`}
          message="Delivery window has closed. Delivered actions are blocked."
        />
      ) : null}

      {tab === 'tomorrow' ? (
        <Banner
          dark
          tone={previewRoute?.is_locked ? 'info' : 'warning'}
          message={
            previewRoute?.is_locked
              ? `Tomorrow (${previewRoute.delivery_date}) is locked after cut-off.`
              : `Live preview for ${previewRoute?.delivery_date ?? ''}. Skips before ${formatTime12h(previewRoute?.cutoff_time ?? '20:00')} update stops live.`
          }
        />
      ) : null}

      {actionError ? <Banner dark tone="danger" message={actionError} /> : null}

      {stops.length === 0 ? (
        <EmptyState
          dark
          title="No stops"
          message={tab === 'today' ? 'No deliveries scheduled for your route today.' : 'No scheduled stops for tomorrow.'}
        />
      ) : (
        stops.map((stop) => {
          const outboxItem = stop.order_id ? pendingMap[stop.order_id] : undefined;
          const displayStatus = outboxItem
            ? outboxItem.status === 'rejected'
              ? 'rejected'
              : outboxItem.action
            : stop.status;

          const statusTone =
            displayStatus === 'delivered'
              ? 'success'
              : displayStatus === 'not_delivered' || displayStatus === 'rejected'
                ? 'danger'
                : 'info';

          return (
            <Card dark key={stop.order_id ?? stop.customer_id}>
              <Pressable
                onPress={() => {
                  if (tab === 'today' && stop.order_id) {
                    router.push(`/(rider)/stop/${stop.order_id}` as never);
                  }
                }}
              >
                <View style={styles.between}>
                  <Text style={styles.seq}>
                    #{stop.seq} · {stop.customer_name}
                  </Text>
                  <Badge
                    dark
                    tone={statusTone}
                    label={outboxItem?.status === 'pending' ? `${displayStatus} (queued)` : displayStatus}
                  />
                </View>

                <Text style={styles.addr}>{stop.address || 'Address pending'}</Text>
                {stop.instructions ? (
                  <Text style={styles.instr}>Note: {stop.instructions}</Text>
                ) : null}

                <View style={styles.itemsBox}>
                  {stop.items.map((it, idx) => (
                    <Text key={idx} style={styles.itemText}>
                      • {it.product_name} ({it.unit_label}) × {it.quantity}
                    </Text>
                  ))}
                </View>
              </Pressable>

              {outboxItem?.status === 'rejected' ? (
                <Text style={styles.rejectMsg}>Rejected: {outboxItem.result_code}</Text>
              ) : null}

              {tab === 'today' && stop.order_id ? (
                <View style={styles.btnRow}>
                  {stop.lat != null && stop.lng != null ? (
                    <Button
                      label="Navigate"
                      variant="outline"
                      size="lg"
                      onPress={() => void openGoogleMapsNavigation(stop.lat!, stop.lng!)}
                    />
                  ) : null}

                  {displayStatus === 'scheduled' ? (
                    <>
                      <View style={styles.flex1}>
                        <Button
                          label="Delivered"
                          variant="success"
                          size="lg"
                          disabled={isLockedOut || markDelivered.isPending}
                          onPress={async () => {
                            setActionError(null);
                            try {
                              await markDelivered.mutateAsync(stop.order_id!);
                            } catch (e) {
                              setActionError(e instanceof Error ? e.message : 'GPS required');
                            }
                          }}
                        />
                      </View>
                      <Button
                        label="Failed"
                        variant="danger"
                        size="lg"
                        disabled={markNotDelivered.isPending}
                        onPress={() => router.push(`/(rider)/stop/${stop.order_id}` as never)}
                      />
                    </>
                  ) : null}
                </View>
              ) : null}
            </Card>
          );
        })
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  modeBtn: {
    flex: 1,
    backgroundColor: colors.riderSurface,
    borderWidth: 1,
    borderColor: colors.riderBorder,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center'
  },
  modeBtnActive: {
    borderColor: colors.riderPrimary,
    backgroundColor: '#1E3A5F'
  },
  modeText: { color: colors.riderText, fontSize: 13, fontWeight: '700' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  seq: { color: colors.riderText, fontSize: 17, fontWeight: '800', flex: 1 },
  addr: { color: colors.riderMuted, fontSize: 13, marginTop: 4 },
  instr: { color: colors.riderWarning, fontSize: 13, fontWeight: '600', marginTop: 4 },
  itemsBox: { marginTop: 8, gap: 2 },
  itemText: { color: colors.riderText, fontSize: 15, fontWeight: '700' },
  rejectMsg: { color: colors.riderDanger, fontSize: 12, fontWeight: '700', marginTop: 4 },
  btnRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  flex1: { flex: 1 }
});
