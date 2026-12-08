import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import {
  useAdminProducts,
  useAdminToggleProduct,
  useAdminUpsertProduct
} from '@/features/admin/hooks/useAdmin';
import { formatPaise, rupeesToPaise } from '@/shared/lib/money';
import {
  Badge,
  Banner,
  Button,
  Card,
  Field,
  LoadingView,
  PageHeader,
  Screen,
  SegmentedControl
} from '@/shared/ui/Primitives';
import { colors, radii, spacing } from '@/shared/ui/theme';

export default function AdminProductsScreen() {
  const { width } = useWindowDimensions();
  const isWide = width >= 900;
  const { data: products, isLoading } = useAdminProducts();
  const upsert = useAdminUpsertProduct();
  const toggle = useAdminToggleProduct();

  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<'milk' | 'dairy'>('milk');
  const [unitLabel, setUnitLabel] = useState('');
  const [priceRupees, setPriceRupees] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; msg: string } | null>(null);

  if (isLoading) return <LoadingView label="Loading products..." />;

  const resetForm = () => {
    setEditId(null);
    setName('');
    setCategory('milk');
    setUnitLabel('');
    setPriceRupees('');
  };

  return (
    <Screen maxWidth={1120}>
      <PageHeader
        title="Products Catalogue"
        subtitle="Manage milk and dairy SKUs, pricing, and active availability"
        right={<Badge label={`${products?.length ?? 0} SKUs`} tone="primary" />}
      />

      <View style={[styles.split, isWide && styles.splitWide]}>
        <Card style={isWide ? styles.editorCol : undefined}>
          <Text style={styles.sectionTitle}>{editId ? 'Edit Product' : 'Add New Product'}</Text>
          <Field label="Name" leftIcon="cube-outline" value={name} onChangeText={setName} placeholder="e.g. A2 Cow Milk" />
          <View style={styles.row}>
            <View style={styles.flex1}>
              <Field label="Unit" value={unitLabel} onChangeText={setUnitLabel} placeholder="500 ml" />
            </View>
            <View style={styles.flex1}>
              <Field
                label="Price (₹)"
                value={priceRupees}
                onChangeText={setPriceRupees}
                keyboardType="decimal-pad"
                placeholder="60"
              />
            </View>
          </View>
          <SegmentedControl
            value={category}
            onChange={setCategory}
            options={[
              { value: 'milk', label: 'Milk' },
              { value: 'dairy', label: 'Dairy' }
            ]}
          />

          {feedback ? <Banner tone={feedback.tone} message={feedback.msg} /> : null}

          <View style={styles.row}>
            {editId ? <Button label="Cancel" variant="secondary" onPress={resetForm} /> : null}
            <View style={styles.flex1}>
              <Button
                label={editId ? 'Save Changes' : 'Create Product'}
                leftIcon="checkmark-circle-outline"
                loading={upsert.isPending}
                onPress={async () => {
                  setFeedback(null);
                  try {
                    await upsert.mutateAsync({
                      id: editId,
                      name,
                      category,
                      unitLabel,
                      pricePaise: rupeesToPaise(Number(priceRupees) || 0),
                      isActive: true
                    });
                    resetForm();
                    setFeedback({ tone: 'success', msg: 'Product saved.' });
                  } catch (e) {
                    setFeedback({ tone: 'danger', msg: e instanceof Error ? e.message : 'Save failed' });
                  }
                }}
              />
            </View>
          </View>
        </Card>

        <View style={[styles.listCol, isWide && styles.flex1]}>
          {(products ?? []).map((p) => (
            <Card key={p.id} accentColor={p.is_active ? colors.accent : colors.borderStrong}>
              <View style={styles.between}>
                <View style={styles.rowCenter}>
                  <View style={styles.iconBox}>
                    <Ionicons
                      name={p.category === 'milk' ? 'water' : 'nutrition'}
                      size={20}
                      color={colors.primary}
                    />
                  </View>
                  <View style={styles.flex1}>
                    <Text style={styles.prodName}>
                      {p.name} ({p.unit_label})
                    </Text>
                    <Text style={styles.muted}>
                      {p.category.toUpperCase()} · {formatPaise(p.price_paise)}
                    </Text>
                  </View>
                </View>
                <View style={styles.actions}>
                  <Badge label={p.is_active ? 'ACTIVE' : 'DISABLED'} tone={p.is_active ? 'success' : 'danger'} />
                  <Button
                    label="Edit"
                    size="sm"
                    variant="secondary"
                    onPress={() => {
                      setEditId(p.id);
                      setName(p.name);
                      setCategory(p.category);
                      setUnitLabel(p.unit_label);
                      setPriceRupees(String(p.price_paise / 100));
                    }}
                  />
                  <Button
                    label={p.is_active ? 'Disable' : 'Enable'}
                    size="sm"
                    variant="outline"
                    onPress={() => void toggle.mutateAsync({ id: p.id, isActive: !p.is_active })}
                  />
                </View>
              </View>
            </Card>
          ))}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  split: { gap: spacing.lg },
  splitWide: { flexDirection: 'row', alignItems: 'flex-start' },
  editorCol: { width: 380 },
  listCol: { gap: spacing.md },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  prodName: { fontSize: 15, fontWeight: '700', color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flex: 1, minWidth: 180 },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center'
  },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  flex1: { flex: 1 }
});
