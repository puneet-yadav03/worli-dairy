import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAdminTodayStatus, useDemoResetToday } from '@/features/admin/hooks/useAdmin';
import { Badge, Banner, Button, Card, EmptyState, LoadingView, Screen } from '@/shared/ui/Primitives';
import { colors, spacing } from '@/shared/ui/theme';

export default function AdminDashboardScreen() {
  const { data, isLoading } = useAdminTodayStatus();
  const resetDemo = useDemoResetToday();
  const [resetMsg, setResetMsg] = useState<string | null>(null);

  if (isLoading) return <LoadingView label="Loading live operations..." />;

  const pct = Math.round((data?.completion_rate ?? 0) * 100);

  return (
    <Screen>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.title}>Operations Dashboard</Text>
          <Text style={styles.muted}>
            {data?.delivery_date} · Cutoff {data?.cutoff_time} · Lockout {data?.lockout_time} IST (10s live poll)
          </Text>
        </View>
        <Button
          label="Reset Today’s Demo"
          variant="outline"
          size="sm"
          loading={resetDemo.isPending}
          onPress={async () => {
            const res = await resetDemo.mutateAsync();
            setResetMsg(`Reset ${res.reset_date}: ${res.orders_created} open stops created.`);
          }}
        />
      </View>

      {resetMsg ? <Banner tone="success" message={resetMsg} /> : null}

      <Card style={styles.kpiHero}>
        <View style={styles.between}>
          <View>
            <Text style={styles.kpiLabel}>Today’s Delivery Completion Rate</Text>
            <Text style={styles.kpiBig}>{pct}%</Text>
            <Text style={styles.muted}>
              {data?.delivered ?? 0} delivered of {data?.total_orders ?? 0} scheduled stops
            </Text>
          </View>
          <View style={styles.statPills}>
            <Badge label={`Delivered: ${data?.delivered ?? 0}`} tone="success" />
            <Badge label={`Pending: ${data?.pending ?? 0}`} tone="info" />
            <Badge label={`Not Delivered: ${data?.not_delivered ?? 0}`} tone="danger" />
          </View>
        </View>
      </Card>

      <Text style={styles.sectionTitle}>Route Breakdown</Text>
      {(data?.routes.length ?? 0) === 0 ? (
        <EmptyState title="No routes" message="Create routes and assign customers to see live status." />
      ) : (
        data?.routes.map((r) => (
          <Card key={r.route_id}>
            <View style={styles.between}>
              <View style={styles.flex1}>
                <Text style={styles.routeName}>{r.route_name}</Text>
                <Text style={styles.muted}>Rider: {r.rider_name}</Text>
              </View>
              <Badge label={`${Math.round(r.completion_rate * 100)}%`} tone="primary" />
            </View>
            <View style={styles.routeCounts}>
              <Text style={styles.countCell}>Total: {r.total}</Text>
              <Text style={[styles.countCell, { color: colors.success }]}>Delivered: {r.delivered}</Text>
              <Text style={[styles.countCell, { color: colors.info }]}>Pending: {r.pending}</Text>
              <Text style={[styles.countCell, { color: colors.danger }]}>Missed: {r.not_delivered}</Text>
            </View>
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  title: { fontSize: 22, fontWeight: '800', color: colors.text },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
  kpiHero: { borderColor: colors.primary, borderWidth: 1.5 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md, flexWrap: 'wrap' },
  kpiLabel: { fontSize: 14, fontWeight: '700', color: colors.textMuted },
  kpiBig: { fontSize: 40, fontWeight: '900', color: colors.primary, marginVertical: 2 },
  statPills: { gap: 6, alignItems: 'flex-end' },
  flex1: { flex: 1 },
  routeName: { fontSize: 16, fontWeight: '700', color: colors.text },
  routeCounts: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 4 },
  countCell: { fontSize: 13, fontWeight: '700', color: colors.text }
});
