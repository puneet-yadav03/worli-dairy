import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  useAdminProducts,
  useAdminToggleProduct,
  useAdminUpsertProduct
} from '@/features/admin/hooks/useAdmin';
import { formatPaise, rupeesToPaise } from '@/shared/lib/money';
import { Badge, Banner, Button, Card, Field, LoadingView, Screen } from '@/shared/ui/Primitives';
import { colors, spacing } from '@/shared/ui/theme';

export default function AdminProductsScreen() {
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
    <Screen>
      <Text style={styles.title}>Products Catalogue</Text>

      <Card>
        <Text style={styles.sectionTitle}>{editId ? 'Edit Product' : 'Add Product'}</Text>
        <View style={styles.row}>
          <View style={styles.flex1}>
            <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. A2 Cow Milk" />
          </View>
          <View style={styles.flex1}>
            <Field label="Unit" value={unitLabel} onChangeText={setUnitLabel} placeholder="500 ml" />
          </View>
        </View>
        <View style={styles.row}>
          <View style={styles.flex1}>
            <Field
              label="Price (₹)"
              value={priceRupees}
              onChangeText={setPriceRupees}
              keyboardType="decimal-pad"
              placeholder="60"
            />
          </View>
          <View style={styles.catGroup}>
            {(['milk', 'dairy'] as const).map((cat) => (
              <Pressable
                key={cat}
                onPress={() => setCategory(cat)}
                style={[styles.chip, category === cat && styles.chipActive]}
              >
                <Text style={[styles.chipText, category === cat && styles.chipTextActive]}>{cat}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {feedback ? <Banner tone={feedback.tone} message={feedback.msg} /> : null}

        <View style={styles.row}>
          {editId ? <Button label="Cancel" variant="secondary" onPress={resetForm} /> : null}
          <View style={styles.flex1}>
            <Button
              label={editId ? 'Save Changes' : 'Create Product'}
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

      {(products ?? []).map((p) => (
        <Card key={p.id}>
          <View style={styles.between}>
            <View style={styles.flex1}>
              <Text style={styles.prodName}>
                {p.name} ({p.unit_label})
              </Text>
              <Text style={styles.muted}>
                {p.category.toUpperCase()} · {formatPaise(p.price_paise)}
              </Text>
            </View>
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
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 22, fontWeight: '800', color: colors.text },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  prodName: { fontSize: 15, fontWeight: '700', color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-end' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  flex1: { flex: 1 },
  catGroup: { flexDirection: 'row', gap: 6, paddingBottom: 4 },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: colors.surfaceAlt
  },
  chipActive: { borderColor: colors.primary, backgroundColor: colors.primary },
  chipText: { fontSize: 13, fontWeight: '700', color: colors.text },
  chipTextActive: { color: '#FFFFFF' }
});
