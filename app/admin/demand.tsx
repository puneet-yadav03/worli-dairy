import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useAdminDemand } from '@/features/admin/hooks/useAdmin';
import { formatPaise } from '@/shared/lib/money';
import { addDaysToDateStr, formatTime12h, todayIstDateStr } from '@/shared/lib/time';
import {
  Badge,
  Banner,
  Card,
  EmptyState,
  Field,
  LoadingView,
  PageHeader,
  Screen,
  StatCard
} from '@/shared/ui/Primitives';
import { colors, radii, spacing } from '@/shared/ui/theme';

export default function AdminDemandScreen() {
  const { width } = useWindowDimensions();
  const isWide = width >= 760;
  const tomorrow = addDaysToDateStr(todayIstDateStr(), 1);
  const [dateStr, setDateStr] = useState(tomorrow);
  const { data, isLoading } = useAdminDemand(dateStr);

  if (isLoading) return <LoadingView label="Loading procurement demand..." />;

  return (
    <Screen maxWidth={1120}>
      <PageHeader
        title="Procurement Demand Sheet"
        subtitle={`Cutoff: ${formatTime12h(data?.cutoff_time ?? '20:00')} IST · Auto-updates every 10s`}
        right={
          <Badge
            label={data?.is_locked ? 'LOCKED (IMMUTABLE)' : 'LIVE PREVIEW'}
            tone={data?.is_locked ? 'danger' : 'success'}
          />
        }
      />

      <Field label="Delivery Date (YYYY-MM-DD)" leftIcon="calendar-outline" value={dateStr} onChangeText={setDateStr} />

      <Banner
        tone={data?.is_locked ? 'info' : 'warning'}
        message={
          data?.is_locked
            ? `Locked after ${formatTime12h(data.cutoff_time)} cut-off. Quantities are frozen in order_items.`
            : `Live before ${formatTime12h(data?.cutoff_time ?? '20:00')} cut-off. Consumer skips & pauses update this immediately.`
        }
      />

      <View style={styles.kpiGrid}>
        <StatCard label="Total Units" value={data?.total_units ?? 0} icon="cube-outline" tone="primary" />
        <StatCard label="Gross Value" value={formatPaise(data?.total_paise ?? 0)} icon="cash-outline" tone="success" />
        <StatCard label="Active SKUs" value={data?.items.length ?? 0} icon="layers-outline" tone="info" />
      </View>

      {(data?.items.length ?? 0) === 0 ? (
        <EmptyState icon="stats-chart-outline" title="No demand" message="No items scheduled for this date." />
      ) : (
        <View style={[styles.grid, isWide && styles.gridWide]}>
          {data?.items.map((item) => (
            <Card key={item.product_id} style={isWide ? styles.gridItem : undefined}>
              <View style={styles.between}>
                <View style={styles.rowCenter}>
                  <View style={styles.iconBox}>
                    <Ionicons
                      name={item.category === 'milk' ? 'water' : 'nutrition'}
                      size={20}
                      color={colors.primary}
                    />
                  </View>
                  <View style={styles.flex1}>
                    <Text style={styles.prodName}>
                      {item.product_name} ({item.unit_label})
                    </Text>
                    <Text style={styles.muted}>
                      {item.category.toUpperCase()} · {item.customer_count} customer(s)
                    </Text>
                  </View>
                </View>
                <View style={styles.right}>
                  <Text style={styles.qty}>{item.total_quantity}</Text>
                  <Text style={styles.muted}>{formatPaise(item.total_paise)}</Text>
                </View>
              </View>
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  grid: { gap: spacing.md },
  gridWide: { flexDirection: 'row', flexWrap: 'wrap' },
  gridItem: { width: '48.8%' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center'
  },
  flex1: { flex: 1 },
  prodName: { fontSize: 15, fontWeight: '700', color: colors.text },
  muted: { fontSize: 12, color: colors.textMuted },
  right: { alignItems: 'flex-end' },
  qty: { fontSize: 24, fontWeight: '900', color: colors.primary, fontVariant: ['tabular-nums'] }
});
