import { Ionicons } from '@expo/vector-icons';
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
import {
  Badge,
  Banner,
  Button,
  Card,
  EmptyState,
  LoadingView,
  ProgressBar,
  Screen,
  SegmentedControl
} from '@/shared/ui/Primitives';
import { colors, radii, spacing } from '@/shared/ui/theme';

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
  const todayStops = todayRoute?.stops ?? [];
  const doneCount = todayStops.filter((s) => {
    const outbox = s.order_id ? pendingMap[s.order_id] : undefined;
    const st = outbox ? outbox.action : s.status;
    return st !== 'scheduled';
  }).length;

  return (
    <Screen dark maxWidth={680}>
      <Card dark>
        <View style={styles.between}>
          <View>
            <Text style={styles.shiftTitle}>Morning Shift · {todayRoute?.delivery_date ?? ''}</Text>
            <Text style={styles.muted}>
              {doneCount} / {todayStops.length} stops completed · Lockout {formatTime12h(todayRoute?.lockout_time ?? '07:00')}
            </Text>
          </View>
          <View style={styles.topBadges}>
            <Badge dark label={isConnected ? 'ONLINE' : 'OFFLINE'} tone={isConnected ? 'success' : 'warning'} />
            <Button
              label="Exit"
              size="sm"
              variant="secondary"
              onPress={async () => {
                await logout.mutateAsync();
                router.replace('/login');
              }}
            />
          </View>
        </View>
        <ProgressBar
          progress={todayStops.length > 0 ? doneCount / todayStops.length : 0}
          color={colors.riderSuccess}
          trackColor={colors.riderSurfaceAlt}
        />
      </Card>

      <SegmentedControl
        dark
        value={tab}
        onChange={(next) => {
          setTab(next);
          if (next === 'tomorrow') void refetchPreview();
        }}
        options={[
          { value: 'today', label: `Today (${todayStops.length})` },
          { value: 'tomorrow', label: 'Tomorrow Preview' }
        ]}
      />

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
          onAction={() => router.push('/rider/sync')}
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
          icon="navigate-outline"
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

          const accent =
            displayStatus === 'delivered'
              ? colors.riderSuccess
              : displayStatus === 'not_delivered' || displayStatus === 'rejected'
                ? colors.riderDanger
                : colors.riderPrimary;

          return (
            <Card dark accentColor={accent} key={stop.order_id ?? stop.customer_id}>
              <Pressable
                onPress={() => {
                  if (tab === 'today' && stop.order_id) {
                    router.push(`/rider/stop/${stop.order_id}` as never);
                  }
                }}
              >
                <View style={styles.between}>
                  <View style={styles.seqRow}>
                    <View style={styles.seqBadge}>
                      <Text style={styles.seqNum}>{stop.seq}</Text>
                    </View>
                    <Text style={styles.custName}>{stop.customer_name}</Text>
                  </View>
                  <Badge
                    dark
                    tone={statusTone}
                    label={outboxItem?.status === 'pending' ? `${displayStatus} (queued)` : displayStatus}
                  />
                </View>

                <Text style={styles.addr}>{stop.address || 'Address pending'}</Text>

                {stop.instructions ? (
                  <View style={styles.instrBox}>
                    <Ionicons name="information-circle" size={15} color={colors.riderWarning} />
                    <Text style={styles.instr}>{stop.instructions}</Text>
                  </View>
                ) : null}

                <View style={styles.itemsWrap}>
                  {stop.items.map((it, idx) => (
                    <View key={idx} style={styles.itemPill}>
                      <Text style={styles.itemText}>
                        {it.product_name} {it.unit_label} × {it.quantity}
                      </Text>
                    </View>
                  ))}
                </View>
              </Pressable>

              {outboxItem?.status === 'rejected' ? (
                <Text style={styles.rejectMsg}>Rejected: {outboxItem.result_code}</Text>
              ) : null}

              {tab === 'today' && stop.order_id ? (
                <View style={styles.actionsWrap}>
                  {stop.lat != null && stop.lng != null ? (
                    <Button
                      label="Navigate (Google Maps)"
                      leftIcon="navigate-outline"
                      variant="outline"
                      size="md"
                      onPress={() => void openGoogleMapsNavigation(stop.lat!, stop.lng!)}
                    />
                  ) : null}

                  {displayStatus === 'scheduled' ? (
                    <View style={styles.btnRow}>
                      <View style={styles.flex2}>
                        <Button
                          label="Delivered"
                          leftIcon="checkmark-circle-outline"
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
                      <View style={styles.flex1}>
                        <Button
                          label="Failed"
                          leftIcon="close-circle-outline"
                          variant="danger"
                          size="lg"
                          disabled={markNotDelivered.isPending}
                          onPress={() => router.push(`/rider/stop/${stop.order_id}` as never)}
                        />
                      </View>
                    </View>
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
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  shiftTitle: { color: colors.riderText, fontSize: 16, fontWeight: '800' },
  topBadges: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  muted: { color: colors.riderMuted, fontSize: 12, marginTop: 2 },
  seqRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  seqBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.riderSurfaceAlt,
    borderWidth: 1,
    borderColor: colors.riderBorder,
    alignItems: 'center',
    justifyContent: 'center'
  },
  seqNum: { color: colors.riderPrimary, fontSize: 13, fontWeight: '900' },
  custName: { color: colors.riderText, fontSize: 17, fontWeight: '800', flex: 1 },
  addr: { color: colors.riderMuted, fontSize: 13, marginTop: 8, lineHeight: 18 },
  instrBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#2B1F09',
    borderRadius: radii.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 8
  },
  instr: { color: '#FCD34D', fontSize: 13, fontWeight: '600', flex: 1 },
  itemsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  itemPill: {
    backgroundColor: colors.riderSurfaceAlt,
    borderRadius: radii.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: colors.riderBorder
  },
  itemText: { color: colors.riderText, fontSize: 14, fontWeight: '700' },
  rejectMsg: { color: colors.riderDanger, fontSize: 12, fontWeight: '700', marginTop: 4 },
  actionsWrap: { gap: spacing.sm, marginTop: spacing.md },
  btnRow: { flexDirection: 'row', gap: spacing.sm },
  flex1: { flex: 1 },
  flex2: { flex: 1.5 }
});
