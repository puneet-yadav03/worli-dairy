import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAdminDemand } from '@/features/admin/hooks/useAdmin';
import { formatPaise } from '@/shared/lib/money';
import { addDaysToDateStr, formatTime12h, todayIstDateStr } from '@/shared/lib/time';
import { Badge, Banner, Card, EmptyState, Field, LoadingView, Screen } from '@/shared/ui/Primitives';
import { colors } from '@/shared/ui/theme';

export default function AdminDemandScreen() {
  const tomorrow = addDaysToDateStr(todayIstDateStr(), 1);
  const [dateStr, setDateStr] = useState(tomorrow);
  const { data, isLoading } = useAdminDemand(dateStr);

  if (isLoading) return <LoadingView label="Loading procurement demand..." />;

  return (
    <Screen>
      <View style={styles.between}>
        <Text style={styles.title}>Procurement Demand Sheet</Text>
        <Badge
          label={data?.is_locked ? 'LOCKED (IMMUTABLE)' : 'LIVE PREVIEW'}
          tone={data?.is_locked ? 'danger' : 'success'}
        />
      </View>

      <Field label="Delivery Date (YYYY-MM-DD)" value={dateStr} onChangeText={setDateStr} />

      <Banner
        tone={data?.is_locked ? 'info' : 'warning'}
        message={
          data?.is_locked
            ? `Locked after ${formatTime12h(data.cutoff_time)} cut-off. Quantities are frozen in order_items.`
            : `Live before ${formatTime12h(data?.cutoff_time ?? '20:00')} cut-off. Skips & pauses update this immediately.`
        }
      />

      <Card>
        <View style={styles.between}>
          <Text style={styles.kpi}>Total Units: {data?.total_units ?? 0}</Text>
          <Text style={styles.kpi}>Gross Value: {formatPaise(data?.total_paise ?? 0)}</Text>
        </View>
      </Card>

      {(data?.items.length ?? 0) === 0 ? (
        <EmptyState title="No demand" message="No items scheduled for this date." />
      ) : (
        data?.items.map((item) => (
          <Card key={item.product_id}>
            <View style={styles.between}>
              <View>
                <Text style={styles.prodName}>
                  {item.product_name} ({item.unit_label})
                </Text>
                <Text style={styles.muted}>
                  {item.category.toUpperCase()} · {item.customer_count} customer(s)
                </Text>
              </View>
              <View style={styles.right}>
                <Text style={styles.qty}>{item.total_quantity} units</Text>
                <Text style={styles.muted}>{formatPaise(item.total_paise)}</Text>
              </View>
            </View>
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 22, fontWeight: '800', color: colors.text },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  kpi: { fontSize: 16, fontWeight: '800', color: colors.primary },
  prodName: { fontSize: 16, fontWeight: '700', color: colors.text },
  muted: { fontSize: 12, color: colors.textMuted },
  right: { alignItems: 'flex-end' },
  qty: { fontSize: 20, fontWeight: '800', color: colors.text }
});
