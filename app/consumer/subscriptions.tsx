import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useCatalogue } from '@/features/catalog/hooks/useCatalog';
import { Product } from '@/features/catalog/schemas/catalogSchemas';
import {
  useAddOneTimeAddon,
  useCancelSubscription,
  useCreateSubscription,
  useMySubscriptions,
  usePauseRange,
  usePreviewSubscriptionOffer,
  useSkipDay,
  useUpdateSubscriptionQty
} from '@/features/subscriptions/hooks/useSubscriptions';
import { formatCutoffBanner } from '@/features/subscriptions/services/subscriptionService';
import { formatPaise } from '@/shared/lib/money';
import { addDaysToDateStr, todayIstDateStr } from '@/shared/lib/time';
import { Badge, Banner, Button, Card, EmptyState, Field, LoadingView, Screen } from '@/shared/ui/Primitives';
import { colors, spacing } from '@/shared/ui/theme';

const WEEKDAY_LABELS = [
  { day: 1, label: 'M' },
  { day: 2, label: 'T' },
  { day: 3, label: 'W' },
  { day: 4, label: 'T' },
  { day: 5, label: 'F' },
  { day: 6, label: 'S' },
  { day: 7, label: 'S' }
];

export default function ConsumerSubscriptionsScreen() {
  const { data: subsData, isLoading: subsLoading } = useMySubscriptions();
  const { data: products, isLoading: catLoading } = useCatalogue();

  const createSub = useCreateSubscription();
  const updateQty = useUpdateSubscriptionQty();
  const cancelSub = useCancelSubscription();
  const skipDay = useSkipDay();
  const pauseRange = usePauseRange();
  const addAddon = useAddOneTimeAddon();

  const [bannerMsg, setBannerMsg] = useState<{ text: string; tone: 'success' | 'warning' | 'danger' } | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [subQty, setSubQty] = useState('1');
  const [freq, setFreq] = useState<'daily' | 'alternate' | 'weekdays'>('daily');
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [startDate, setStartDate] = useState('');

  const tomorrow = addDaysToDateStr(todayIstDateStr(), 1);
  const [pauseFrom, setPauseFrom] = useState(tomorrow);
  const [pauseTo, setPauseTo] = useState(addDaysToDateStr(tomorrow, 2));
  const [addonProductId, setAddonProductId] = useState<string>('');
  const [addonQty, setAddonQty] = useState('1');
  const [addonDate, setAddonDate] = useState(tomorrow);

  const parsedSubQty = Math.max(1, parseInt(subQty, 10) || 1);
  const { data: offerPreview } = usePreviewSubscriptionOffer(selectedProduct?.id ?? null, parsedSubQty);

  if (subsLoading || catLoading) {
    return <LoadingView label="Loading plans & catalogue..." />;
  }

  const earliest = subsData?.earliest_editable_date ?? tomorrow;

  const showResultBanner = (res: Parameters<typeof formatCutoffBanner>[0]) => {
    setBannerMsg({
      text: formatCutoffBanner(res),
      tone: res.was_clamped ? 'warning' : 'success'
    });
  };

  const handleSubscribe = async () => {
    if (!selectedProduct) return;
    try {
      const res = await createSub.mutateAsync({
        productId: selectedProduct.id,
        quantity: parsedSubQty,
        frequency: freq,
        weekdays: freq === 'weekdays' ? weekdays : [],
        startDate: startDate || earliest
      });
      showResultBanner(res);
      setSelectedProduct(null);
    } catch (e) {
      setBannerMsg({ text: e instanceof Error ? e.message : 'Failed to subscribe', tone: 'danger' });
    }
  };

  return (
    <Screen>
      {bannerMsg ? <Banner tone={bannerMsg.tone} message={bannerMsg.text} /> : null}

      <Card>
        <Text style={styles.sectionTitle}>Quick Delivery Controls</Text>
        <Text style={styles.hint}>
          Earliest editable date: {earliest} (Cut-off: {subsData?.cutoff_time ?? '20:00'} IST)
        </Text>
        <Button
          label={`Skip Tomorrow (${tomorrow})`}
          variant="outline"
          loading={skipDay.isPending}
          onPress={async () => {
            try {
              const res = await skipDay.mutateAsync(tomorrow);
              showResultBanner(res);
            } catch (e) {
              setBannerMsg({ text: e instanceof Error ? e.message : 'Skip failed', tone: 'danger' });
            }
          }}
        />

        <View style={styles.divider} />
        <Text style={styles.subTitle}>Vacation Pause</Text>
        <View style={styles.row}>
          <View style={styles.flex1}>
            <Field label="From (YYYY-MM-DD)" value={pauseFrom} onChangeText={setPauseFrom} />
          </View>
          <View style={styles.flex1}>
            <Field label="To (YYYY-MM-DD)" value={pauseTo} onChangeText={setPauseTo} />
          </View>
        </View>
        <Button
          label="Pause Deliveries"
          variant="secondary"
          loading={pauseRange.isPending}
          onPress={async () => {
            try {
              const res = await pauseRange.mutateAsync({ dateFrom: pauseFrom, dateTo: pauseTo });
              showResultBanner(res);
            } catch (e) {
              setBannerMsg({ text: e instanceof Error ? e.message : 'Pause failed', tone: 'danger' });
            }
          }}
        />

        <View style={styles.divider} />
        <Text style={styles.subTitle}>One-Time Add-on</Text>
        <View style={styles.chipWrap}>
          {(products ?? []).slice(0, 6).map((p) => (
            <Pressable
              key={p.id}
              onPress={() => setAddonProductId(p.id)}
              style={[styles.chip, addonProductId === p.id && styles.chipActive]}
            >
              <Text style={[styles.chipText, addonProductId === p.id && styles.chipTextActive]}>
                {p.name} ({p.unit_label})
              </Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.row}>
          <View style={styles.flex1}>
            <Field label="Qty" value={addonQty} onChangeText={setAddonQty} keyboardType="number-pad" />
          </View>
          <View style={styles.flex1}>
            <Field label="Date (YYYY-MM-DD)" value={addonDate} onChangeText={setAddonDate} />
          </View>
        </View>
        <Button
          label="Add One-Time Extra"
          variant="secondary"
          disabled={!addonProductId}
          loading={addAddon.isPending}
          onPress={async () => {
            try {
              const res = await addAddon.mutateAsync({
                productId: addonProductId,
                quantity: Math.max(1, parseInt(addonQty, 10) || 1),
                targetDate: addonDate
              });
              showResultBanner(res);
            } catch (e) {
              setBannerMsg({ text: e instanceof Error ? e.message : 'Add-on failed', tone: 'danger' });
            }
          }}
        />
      </Card>

      <Text style={styles.heading}>Active Subscriptions</Text>
      {(subsData?.subscriptions.length ?? 0) === 0 ? (
        <EmptyState
          title="No active subscriptions"
          message="Choose a milk or dairy product below to start daily delivery."
        />
      ) : (
        subsData?.subscriptions.map((sub) => (
          <Card key={sub.id}>
            <View style={styles.between}>
              <View style={styles.flex1}>
                <Text style={styles.prodName}>
                  {sub.product_name} · {sub.unit_label}
                </Text>
                <Text style={styles.hint}>
                  {formatPaise(sub.price_paise)} / unit · {sub.frequency} · starts {sub.start_date}
                </Text>
                {sub.next_quantity && sub.next_quantity_from ? (
                  <Text style={styles.pendingQty}>
                    Qty changing to {sub.next_quantity} from {sub.next_quantity_from}
                  </Text>
                ) : null}
              </View>
              <Badge label={`Qty ${sub.quantity}`} tone="primary" />
            </View>
            <View style={styles.row}>
              <Button
                label="−"
                variant="secondary"
                size="sm"
                disabled={sub.quantity <= 1 || updateQty.isPending}
                onPress={async () => {
                  const res = await updateQty.mutateAsync({
                    id: sub.id,
                    quantity: Math.max(1, sub.quantity - 1)
                  });
                  showResultBanner(res);
                }}
              />
              <Button
                label="+"
                variant="secondary"
                size="sm"
                disabled={updateQty.isPending}
                onPress={async () => {
                  const res = await updateQty.mutateAsync({
                    id: sub.id,
                    quantity: sub.quantity + 1
                  });
                  showResultBanner(res);
                }}
              />
              <View style={styles.flex1} />
              <Button
                label="Cancel"
                variant="outline"
                size="sm"
                loading={cancelSub.isPending}
                onPress={async () => {
                  const res = await cancelSub.mutateAsync(sub.id);
                  showResultBanner(res);
                }}
              />
            </View>
          </Card>
        ))
      )}

      {(subsData?.exceptions.length ?? 0) > 0 ? (
        <Card>
          <Text style={styles.sectionTitle}>Upcoming Skips, Pauses & Add-ons</Text>
          {subsData?.exceptions.map((ex) => (
            <View key={ex.id} style={styles.exRow}>
              <Badge label={ex.kind.toUpperCase()} tone={ex.kind === 'addon' ? 'info' : 'warning'} />
              <Text style={styles.hint}>
                {ex.date_from === ex.date_to ? ex.date_from : `${ex.date_from} → ${ex.date_to}`}
                {ex.product_name ? ` · ${ex.product_name} × ${ex.quantity}` : ''}
              </Text>
            </View>
          ))}
        </Card>
      ) : null}

      <Text style={styles.heading}>Product Catalogue</Text>
      {(products ?? []).map((prod) => (
        <Card key={prod.id}>
          <View style={styles.between}>
            <View style={styles.flex1}>
              <Text style={styles.prodName}>{prod.name}</Text>
              <Text style={styles.hint}>
                {prod.unit_label} · {prod.category.toUpperCase()}
              </Text>
            </View>
            <Text style={styles.price}>{formatPaise(prod.price_paise)}</Text>
            <Button
              label="Subscribe"
              size="sm"
              onPress={() => {
                setSelectedProduct(prod);
                setStartDate(earliest);
                setSubQty('1');
              }}
            />
          </View>
        </Card>
      ))}

      {selectedProduct ? (
        <Card style={styles.subscribePanel}>
          <Text style={styles.sectionTitle}>
            New Subscription: {selectedProduct.name} ({selectedProduct.unit_label})
          </Text>
          {offerPreview?.eligible ? (
            <Banner
              tone="success"
              title={offerPreview.offer_name ?? 'Intro Offer Eligible!'}
              message={`Save ${formatPaise(offerPreview.estimated_daily_savings_paise ?? 0)}/day for ${offerPreview.days ?? 7} delivered days (up to ${offerPreview.max_units_per_day ?? 2} units/day).`}
            />
          ) : null}
          <View style={styles.row}>
            <View style={styles.flex1}>
              <Field label="Quantity" value={subQty} onChangeText={setSubQty} keyboardType="number-pad" />
            </View>
            <View style={styles.flex1}>
              <Field label="Start Date" value={startDate} onChangeText={setStartDate} />
            </View>
          </View>
          <View style={styles.chipWrap}>
            {(['daily', 'alternate', 'weekdays'] as const).map((f) => (
              <Pressable
                key={f}
                onPress={() => setFreq(f)}
                style={[styles.chip, freq === f && styles.chipActive]}
              >
                <Text style={[styles.chipText, freq === f && styles.chipTextActive]}>{f}</Text>
              </Pressable>
            ))}
          </View>
          {freq === 'weekdays' ? (
            <View style={styles.chipWrap}>
              {WEEKDAY_LABELS.map((w) => {
                const active = weekdays.includes(w.day);
                return (
                  <Pressable
                    key={w.day}
                    onPress={() =>
                      setWeekdays((prev) =>
                        prev.includes(w.day) ? prev.filter((x) => x !== w.day) : [...prev, w.day]
                      )
                    }
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{w.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          <View style={styles.row}>
            <Button label="Cancel" variant="secondary" onPress={() => setSelectedProduct(null)} />
            <View style={styles.flex1}>
              <Button label="Confirm Subscription" loading={createSub.isPending} onPress={handleSubscribe} />
            </View>
          </View>
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 18, fontWeight: '800', color: colors.text, marginTop: 4 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  subTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  hint: { fontSize: 13, color: colors.textMuted },
  pendingQty: { fontSize: 12, fontWeight: '600', color: colors.warning, marginTop: 4 },
  prodName: { fontSize: 15, fontWeight: '700', color: colors.text },
  price: { fontSize: 15, fontWeight: '800', color: colors.primary, marginRight: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  flex1: { flex: 1 },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 4 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: colors.surfaceAlt
  },
  chipActive: { borderColor: colors.primary, backgroundColor: colors.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: colors.text },
  chipTextActive: { color: '#FFFFFF' },
  exRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  subscribePanel: { borderColor: colors.primary, borderWidth: 2 }
});
