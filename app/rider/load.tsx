import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRiderLoadSummary } from '@/features/rider/hooks/useRider';
import { Badge, Card, EmptyState, LoadingView, PageHeader, Screen } from '@/shared/ui/Primitives';
import { colors, radii } from '@/shared/ui/theme';

export default function RiderLoadScreen() {
  const { data, isLoading } = useRiderLoadSummary();

  if (isLoading) return <LoadingView dark label="Loading crate summary..." />;

  const items = data?.items ?? [];
  const totalUnits = items.reduce((sum, i) => sum + i.total_quantity, 0);

  return (
    <Screen dark maxWidth={680}>
      <PageHeader
        dark
        title="Vehicle Load Summary"
        subtitle={`${data?.delivery_date ?? ''} · ${totalUnits} total crates/units`}
        right={<Badge dark label={data?.is_locked ? 'LOCKED' : 'LIVE'} tone="primary" />}
      />

      {items.length === 0 ? (
        <EmptyState dark icon="cube-outline" title="No load items" message="No items scheduled for your route today." />
      ) : (
        items.map((item) => (
          <Card dark key={item.product_id}>
            <View style={styles.between}>
              <View style={styles.rowCenter}>
                <View style={styles.iconBox}>
                  <Ionicons
                    name={item.category === 'milk' ? 'water' : 'nutrition'}
                    size={20}
                    color={colors.riderPrimary}
                  />
                </View>
                <View>
                  <Text style={styles.prodName}>{item.product_name}</Text>
                  <Text style={styles.muted}>
                    {item.unit_label} · {item.category.toUpperCase()}
                  </Text>
                </View>
              </View>
              <View style={styles.qtyPill}>
                <Text style={styles.qty}>{item.total_quantity}</Text>
              </View>
            </View>
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: radii.md,
    backgroundColor: colors.riderSurfaceAlt,
    alignItems: 'center',
    justifyContent: 'center'
  },
  muted: { color: colors.riderMuted, fontSize: 13 },
  prodName: { color: colors.riderText, fontSize: 16, fontWeight: '700' },
  qtyPill: {
    minWidth: 54,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.md,
    backgroundColor: '#0C2D48',
    alignItems: 'center'
  },
  qty: { color: colors.riderPrimary, fontSize: 24, fontWeight: '900', fontVariant: ['tabular-nums'] }
});
