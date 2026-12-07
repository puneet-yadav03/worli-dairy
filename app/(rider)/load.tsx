import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRiderLoadSummary } from '@/features/rider/hooks/useRider';
import { Badge, Card, EmptyState, LoadingView, Screen } from '@/shared/ui/Primitives';
import { colors } from '@/shared/ui/theme';

export default function RiderLoadScreen() {
  const { data, isLoading } = useRiderLoadSummary();

  if (isLoading) return <LoadingView dark label="Loading crate summary..." />;

  const items = data?.items ?? [];

  return (
    <Screen dark>
      <Card dark>
        <View style={styles.between}>
          <Text style={styles.title}>Today’s Load Summary</Text>
          <Badge dark label={data?.delivery_date ?? ''} tone="primary" />
        </View>
        <Text style={styles.muted}>Total crates/units to load on your vehicle</Text>
      </Card>

      {items.length === 0 ? (
        <EmptyState dark title="No load items" message="No items scheduled for your route today." />
      ) : (
        items.map((item) => (
          <Card dark key={item.product_id}>
            <View style={styles.between}>
              <View>
                <Text style={styles.prodName}>{item.product_name}</Text>
                <Text style={styles.muted}>
                  {item.unit_label} · {item.category.toUpperCase()}
                </Text>
              </View>
              <Text style={styles.qty}>{item.total_quantity}</Text>
            </View>
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: colors.riderText, fontSize: 18, fontWeight: '800' },
  muted: { color: colors.riderMuted, fontSize: 13 },
  prodName: { color: colors.riderText, fontSize: 16, fontWeight: '700' },
  qty: { color: colors.riderPrimary, fontSize: 28, fontWeight: '900' }
});
