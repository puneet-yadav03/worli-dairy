import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { getOutboxEvents, refreshOfflineCounts } from '@/offline/outbox';
import { flushOutbox } from '@/offline/syncEngine';
import { getStoredTimeAnchor } from '@/offline/timeAnchor';
import { useOfflineStore } from '@/shared/state/offlineStore';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  Screen,
  StatCard
} from '@/shared/ui/Primitives';
import { colors, spacing } from '@/shared/ui/theme';

export default function RiderSyncScreen() {
  const { isConnected, pendingCount, syncedCount, rejectedCount, isSyncing, lastSyncedAt } =
    useOfflineStore();
  const events = getOutboxEvents().slice().reverse();
  const anchor = getStoredTimeAnchor();

  return (
    <Screen dark maxWidth={680}>
      <PageHeader
        dark
        title="Offline Sync Queue"
        subtitle={
          anchor
            ? `Anchor ${anchor.anchor_id.slice(0, 8)}… (${anchor.is_weak_fallback ? 'web fallback' : 'Android monotonic'})`
            : 'No time anchor issued yet'
        }
        right={
          <Badge dark label={isConnected ? 'ONLINE' : 'OFFLINE'} tone={isConnected ? 'success' : 'warning'} />
        }
      />

      <View style={styles.kpiRow}>
        <StatCard dark label="Pending" value={pendingCount} icon="time-outline" tone="warning" />
        <StatCard dark label="Synced" value={syncedCount} icon="checkmark-circle-outline" tone="success" />
        <StatCard dark label="Rejected" value={rejectedCount} icon="alert-circle-outline" tone="danger" />
      </View>

      {lastSyncedAt ? (
        <Text style={styles.muted}>Last synced: {new Date(lastSyncedAt).toLocaleTimeString('en-IN')}</Text>
      ) : null}

      <Button
        label={isSyncing ? 'Syncing...' : 'Sync Outbox Now'}
        leftIcon="sync-outline"
        size="lg"
        loading={isSyncing}
        onPress={async () => {
          await flushOutbox();
          refreshOfflineCounts();
        }}
      />

      {events.length === 0 ? (
        <EmptyState dark icon="cloud-done-outline" title="Queue empty" message="Delivery actions appear here with sync status." />
      ) : (
        events.map((ev) => (
          <Card
            dark
            key={ev.event_id}
            accentColor={
              ev.status === 'synced'
                ? colors.riderSuccess
                : ev.status === 'rejected'
                  ? colors.riderDanger
                  : colors.riderWarning
            }
          >
            <View style={styles.between}>
              <Text style={styles.evTitle}>
                {ev.action.replace('_', ' ').toUpperCase()} · Order {ev.order_id.slice(0, 8)}
              </Text>
              <Badge
                dark
                label={ev.status.toUpperCase()}
                tone={ev.status === 'synced' ? 'success' : ev.status === 'rejected' ? 'danger' : 'warning'}
              />
            </View>
            <Text style={styles.muted}>
              Event {ev.event_id.slice(0, 8)} · Attempts: {ev.attempts}
              {ev.result_code ? ` · Code: ${ev.result_code}` : ''}
            </Text>
            {ev.error_message ? <Text style={styles.errText}>{ev.error_message}</Text> : null}
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  muted: { color: colors.riderMuted, fontSize: 12 },
  kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  evTitle: { color: colors.riderText, fontSize: 14, fontWeight: '700' },
  errText: { color: colors.riderDanger, fontSize: 12, fontWeight: '600' }
});
