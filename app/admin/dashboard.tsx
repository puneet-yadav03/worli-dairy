import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAdminTodayStatus, useDemoResetToday } from '@/features/admin/hooks/useAdmin';
import {
  Badge,
  Banner,
  Button,
  Card,
  EmptyState,
  LoadingView,
  PageHeader,
  ProgressBar,
  Screen,
  StatCard
} from '@/shared/ui/Primitives';
import { colors, spacing } from '@/shared/ui/theme';

export default function AdminDashboardScreen() {
  const { data, isLoading } = useAdminTodayStatus();
  const resetDemo = useDemoResetToday();
  const [resetMsg, setResetMsg] = useState<string | null>(null);

  if (isLoading) return <LoadingView label="Loading live operations..." />;

  const pct = Math.round((data?.completion_rate ?? 0) * 100);

  return (
    <Screen maxWidth={1120}>
      <PageHeader
        title="Operations Dashboard"
        subtitle={`${data?.delivery_date ?? ''} · Cutoff ${data?.cutoff_time ?? '20:00'} · Lockout ${data?.lockout_time ?? '07:00'} IST (10s live poll)`}
        right={
          <Button
            label="Reset Today’s Demo"
            leftIcon="refresh-outline"
            variant="outline"
            size="sm"
            loading={resetDemo.isPending}
            onPress={async () => {
              const res = await resetDemo.mutateAsync();
              setResetMsg(`Reset ${res.reset_date}: ${res.orders_created} open stops created.`);
            }}
          />
        }
      />

      {resetMsg ? <Banner tone="success" message={resetMsg} /> : null}

      <View style={styles.kpiGrid}>
        <StatCard
          label="Completion Rate"
          value={`${pct}%`}
          sub={`${data?.delivered ?? 0} of ${data?.total_orders ?? 0} stops`}
          icon="speedometer-outline"
          tone="primary"
        />
        <StatCard
          label="Delivered"
          value={data?.delivered ?? 0}
          sub="Verified & charged"
          icon="checkmark-circle-outline"
          tone="success"
        />
        <StatCard
          label="Pending"
          value={data?.pending ?? 0}
          sub="In rider queue"
          icon="time-outline"
          tone="info"
        />
        <StatCard
          label="Not Delivered"
          value={data?.not_delivered ?? 0}
          sub="Zero wallet debit"
          icon="alert-circle-outline"
          tone="danger"
        />
      </View>

      <Text style={styles.sectionTitle}>Live Route Breakdown</Text>
      {(data?.routes.length ?? 0) === 0 ? (
        <EmptyState
          icon="map-outline"
          title="No routes"
          message="Create routes and assign customers to see live status."
        />
      ) : (
        data?.routes.map((r) => {
          const rPct = Math.round(r.completion_rate * 100);
          return (
            <Card key={r.route_id}>
              <View style={styles.between}>
                <View style={styles.flex1}>
                  <Text style={styles.routeName}>{r.route_name}</Text>
                  <Text style={styles.muted}>Rider: {r.rider_name}</Text>
                </View>
                <Badge label={`${rPct}% Complete`} tone={rPct >= 80 ? 'success' : 'primary'} />
              </View>
              <ProgressBar progress={r.completion_rate} color={colors.accent} />
              <View style={styles.routeCounts}>
                <Badge label={`Total: ${r.total}`} tone="neutral" />
                <Badge label={`Delivered: ${r.delivered}`} tone="success" />
                <Badge label={`Pending: ${r.pending}`} tone="info" />
                <Badge label={`Missed: ${r.not_delivered}`} tone="danger" />
              </View>
            </Card>
          );
        })
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: colors.text, marginTop: 4 },
  muted: { fontSize: 13, color: colors.textMuted },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md, flexWrap: 'wrap' },
  flex1: { flex: 1 },
  routeName: { fontSize: 16, fontWeight: '800', color: colors.text },
  routeCounts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }
});
