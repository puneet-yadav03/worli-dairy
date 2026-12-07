import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { getOutboxEvents, refreshOfflineCounts } from '@/offline/outbox';
import { flushOutbox } from '@/offline/syncEngine';
import { getStoredTimeAnchor } from '@/offline/timeAnchor';
import { useOfflineStore } from '@/shared/state/offlineStore';
import { Badge, Button, Card, EmptyState, Screen } from '@/shared/ui/Primitives';
import { colors, spacing } from '@/shared/ui/theme';

export default function RiderSyncScreen() {
  const { isConnected, pendingCount, syncedCount, rejectedCount, isSyncing, lastSyncedAt } =
    useOfflineStore();
  const events = getOutboxEvents().slice().reverse();
  const anchor = getStoredTimeAnchor();

  return (
    <Screen dark>
      <Card dark>
        <View style={styles.between}>
          <Text style={styles.title}>Offline Sync Queue</Text>
          <Badge dark label={isConnected ? 'ONLINE' : 'OFFLINE'} tone={isConnected ? 'success' : 'warning'} />
        </View>

        <View style={styles.kpiRow}>
          <View style={styles.kpiBox}>
            <Text style={styles.kpiNum}>{pendingCount}</Text>
            <Text style={styles.muted}>Pending</Text>
          </View>
          <View style={styles.kpiBox}>
            <Text style={[styles.kpiNum, { color: colors.riderSuccess }]}>{syncedCount}</Text>
            <Text style={styles.muted}>Synced</Text>
          </View>
          <View style={styles.kpiBox}>
            <Text style={[styles.kpiNum, { color: colors.riderDanger }]}>{rejectedCount}</Text>
            <Text style={styles.muted}>Rejected</Text>
          </View>
        </View>

        <Text style={styles.muted}>
          Time Anchor: {anchor ? `${anchor.anchor_id.slice(0, 8)}… (${anchor.is_weak_fallback ? 'web fallback' : 'Android monotonic'})` : 'None yet'}
        </Text>
        {lastSyncedAt ? (
          <Text style={styles.muted}>Last synced: {new Date(lastSyncedAt).toLocaleTimeString('en-IN')}</Text>
        ) : null}

        <Button
          label={isSyncing ? 'Syncing...' : 'Sync Now'}
          size="lg"
          loading={isSyncing}
          onPress={async () => {
            await flushOutbox();
            refreshOfflineCounts();
          }}
        />
      </Card>

      {events.length === 0 ? (
        <EmptyState dark title="Queue empty" message="Delivery actions appear here with sync status." />
      ) : (
        events.map((ev) => (
          <Card dark key={ev.event_id}>
            <View style={styles.between}>
              <Text style={styles.evTitle}>
                {ev.action.toUpperCase()} · Order {ev.order_id.slice(0, 8)}
              </Text>
              <Badge
                dark
                label={ev.status.toUpperCase()}
                tone={
                  ev.status === 'synced' ? 'success' : ev.status === 'rejected' ? 'danger' : 'warning'
                }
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
  title: { color: colors.riderText, fontSize: 18, fontWeight: '800' },
  muted: { color: colors.riderMuted, fontSize: 12 },
  kpiRow: { flexDirection: 'row', gap: spacing.sm, marginVertical: 8 },
  kpiBox: {
    flex: 1,
    backgroundColor: colors.riderSurfaceAlt,
    borderRadius: 10,
    padding: 12,
    alignItems: 'center'
  },
  kpiNum: { color: colors.riderText, fontSize: 22, fontWeight: '800' },
  evTitle: { color: colors.riderText, fontSize: 14, fontWeight: '700' },
  errText: { color: colors.riderDanger, fontSize: 12, fontWeight: '600' }
});
