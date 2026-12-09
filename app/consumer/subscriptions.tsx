import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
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
import {
  Badge,
  Banner,
  Button,
  Card,
  EmptyState,
  Field,
  LoadingView,
  ModalSheet,
  PageHeader,
  QtyStepper,
  Screen,
  SegmentedControl
} from '@/shared/ui/Primitives';
import { colors, radii, spacing } from '@/shared/ui/theme';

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
  const { width } = useWindowDimensions();
  const isTablet = width >= 640 && width < 1024;
  const isDesktop = width >= 1024;
  const isWide = width >= 640;
  const { data: subsData, isLoading: subsLoading } = useMySubscriptions();
  const { data: products, isLoading: catLoading } = useCatalogue();

  const createSub = useCreateSubscription();
  const updateQty = useUpdateSubscriptionQty();
  const cancelSub = useCancelSubscription();
  const skipDay = useSkipDay();
  const pauseRange = usePauseRange();
  const addAddon = useAddOneTimeAddon();

  const [tab, setTab] = useState<'plans' | 'catalogue' | 'extras'>('plans');
  const [bannerMsg, setBannerMsg] = useState<{ text: string; tone: 'success' | 'warning' | 'danger' } | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [subQty, setSubQty] = useState(1);
  const [freq, setFreq] = useState<'daily' | 'alternate' | 'weekdays'>('daily');
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [startDate, setStartDate] = useState('');

  const tomorrow = addDaysToDateStr(todayIstDateStr(), 1);
  const [pauseFrom, setPauseFrom] = useState(tomorrow);
  const [pauseTo, setPauseTo] = useState(addDaysToDateStr(tomorrow, 2));
  const [addonProductId, setAddonProductId] = useState<string>('');
  const [addonQty, setAddonQty] = useState('1');
  const [addonDate, setAddonDate] = useState(tomorrow);

  const { data: offerPreview } = usePreviewSubscriptionOffer(selectedProduct?.id ?? null, subQty);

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
        quantity: subQty,
        frequency: freq,
        weekdays: freq === 'weekdays' ? weekdays : [],
        startDate: startDate || earliest
      });
      showResultBanner(res);
      setSelectedProduct(null);
      setTab('plans');
    } catch (e) {
      setBannerMsg({ text: e instanceof Error ? e.message : 'Failed to subscribe', tone: 'danger' });
    }
  };

  return (
    <Screen>
      <PageHeader
        title="Plans & Catalogue"
        subtitle={`Earliest editable date: ${earliest} · Cut-off ${subsData?.cutoff_time ?? '20:00'} IST`}
        right={<Badge label={`${subsData?.subscriptions.length ?? 0} Active`} tone="primary" />}
      />

      {bannerMsg ? <Banner tone={bannerMsg.tone} message={bannerMsg.text} /> : null}

      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { value: 'plans', label: `My Plans (${subsData?.subscriptions.length ?? 0})` },
          { value: 'catalogue', label: `Catalogue (${products?.length ?? 0})` },
          { value: 'extras', label: 'Skip & Pause' }
        ]}
      />

      {tab === 'plans' ? (
        <>
          {(subsData?.subscriptions.length ?? 0) === 0 ? (
            <EmptyState
              icon="repeat-outline"
              title="No active subscriptions"
              message="Switch to the Catalogue tab to start your daily milk delivery."
            />
          ) : (
            subsData?.subscriptions.map((sub) => (
              <Card key={sub.id}>
                <View style={styles.planHeader}>
                  <View style={styles.rowCenter}>
                    <View style={styles.prodIcon}>
                      <Ionicons
                        name={sub.category === 'milk' ? 'water' : 'nutrition'}
                        size={20}
                        color={colors.primary}
                      />
                    </View>
                    <View style={styles.flex1}>
                      <Text style={styles.prodName}>
                        {sub.product_name} · {sub.unit_label}
                      </Text>
                      <Text style={styles.hint}>
                        {formatPaise(sub.price_paise)} / unit · {sub.frequency.toUpperCase()} · from {sub.start_date}
                      </Text>
                      {sub.next_quantity && sub.next_quantity_from ? (
                        <Text style={styles.pendingQty}>
                          Changing to {sub.next_quantity} units from {sub.next_quantity_from}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                  <QtyStepper
                    value={sub.quantity}
                    disabled={updateQty.isPending}
                    onDecrement={async () => {
                      const res = await updateQty.mutateAsync({
                        id: sub.id,
                        quantity: Math.max(1, sub.quantity - 1)
                      });
                      showResultBanner(res);
                    }}
                    onIncrement={async () => {
                      const res = await updateQty.mutateAsync({
                        id: sub.id,
                        quantity: sub.quantity + 1
                      });
                      showResultBanner(res);
                    }}
                  />
                </View>

                <View style={styles.between}>
                  <Button
                    label="Skip Tomorrow"
                    leftIcon="pause-circle-outline"
                    variant="outline"
                    size="sm"
                    loading={skipDay.isPending}
                    onPress={async () => {
                      const res = await skipDay.mutateAsync(tomorrow);
                      showResultBanner(res);
                    }}
                  />
                  <Button
                    label="Cancel Plan"
                    variant="ghost"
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
        </>
      ) : null}

      {tab === 'catalogue' ? (
        <View style={[styles.catGrid, isWide && styles.catGridWide]}>
          {(products ?? []).map((prod) => (
            <Card
              key={prod.id}
              style={isDesktop ? styles.catCardDesktop : isTablet ? styles.catCardWide : undefined}
            >
              <View style={styles.between}>
                <View style={styles.rowCenter}>
                  <View style={styles.prodIcon}>
                    <Ionicons
                      name={prod.category === 'milk' ? 'water' : 'nutrition'}
                      size={20}
                      color={colors.primary}
                    />
                  </View>
                  <View>
                    <Text style={styles.prodName}>{prod.name}</Text>
                    <Text style={styles.hint}>{prod.unit_label}</Text>
                  </View>
                </View>
                <Badge label={prod.category.toUpperCase()} tone={prod.category === 'milk' ? 'info' : 'neutral'} />
              </View>
              <View style={[styles.between, styles.catFooter]}>
                <Text style={styles.price}>{formatPaise(prod.price_paise)}</Text>
                <Button
                  label="Subscribe"
                  leftIcon="add"
                  size="sm"
                  onPress={() => {
                    setSelectedProduct(prod);
                    setStartDate(earliest);
                    setSubQty(1);
                  }}
                />
              </View>
            </Card>
          ))}
        </View>
      ) : null}

      {tab === 'extras' ? (
        <View style={styles.extrasCol}>
          <Card>
            <Text style={styles.sectionTitle}>Skip Tomorrow</Text>
            <Text style={styles.hint}>
              Skipping removes subscription milk for that day (one-time add-ons remain).
            </Text>
            <Button
              label={`Skip Tomorrow (${tomorrow})`}
              leftIcon="pause-circle-outline"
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
          </Card>

          <Card>
            <Text style={styles.sectionTitle}>Vacation Pause</Text>
            <Text style={styles.hint}>Pausing a date range preserves your delivery streak.</Text>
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
              leftIcon="airplane-outline"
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
          </Card>

          <Card>
            <Text style={styles.sectionTitle}>One-Time Add-on</Text>
            <View style={styles.chipWrap}>
              {(products ?? []).slice(0, 8).map((p) => (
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
              leftIcon="bag-add-outline"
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
        </View>
      ) : null}

      <ModalSheet
        visible={Boolean(selectedProduct)}
        title={
          selectedProduct
            ? `Subscribe: ${selectedProduct.name} (${selectedProduct.unit_label})`
            : 'New Subscription'
        }
        onClose={() => setSelectedProduct(null)}
      >
        {offerPreview?.eligible ? (
          <Banner
            tone="success"
            title={offerPreview.offer_name ?? 'Intro Offer Eligible!'}
            message={`Save ${formatPaise(offerPreview.estimated_daily_savings_paise ?? 0)}/day for ${offerPreview.days ?? 7} delivered days (up to ${offerPreview.max_units_per_day ?? 2} units/day).`}
          />
        ) : null}

        <View style={styles.between}>
          <Text style={styles.sectionTitle}>Daily Quantity</Text>
          <QtyStepper
            value={subQty}
            onDecrement={() => setSubQty((q) => Math.max(1, q - 1))}
            onIncrement={() => setSubQty((q) => q + 1)}
          />
        </View>

        <SegmentedControl
          value={freq}
          onChange={setFreq}
          options={[
            { value: 'daily', label: 'Daily' },
            { value: 'alternate', label: 'Alternate' },
            { value: 'weekdays', label: 'Weekdays' }
          ]}
        />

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

        <Field label="Start Date (YYYY-MM-DD)" value={startDate} onChangeText={setStartDate} />

        <View style={styles.row}>
          <Button label="Cancel" variant="secondary" onPress={() => setSelectedProduct(null)} />
          <View style={styles.flex1}>
            <Button
              label="Confirm Subscription"
              leftIcon="checkmark"
              loading={createSub.isPending}
              onPress={handleSubscribe}
            />
          </View>
        </View>
      </ModalSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  sectionTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  hint: { fontSize: 13, color: colors.textMuted },
  pendingQty: { fontSize: 12, fontWeight: '700', color: colors.warning, marginTop: 4 },
  prodIcon: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center'
  },
  prodName: { fontSize: 15, fontWeight: '700', color: colors.text },
  price: { fontSize: 19, fontWeight: '900', color: colors.primary, fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flex: 1, minWidth: 180 },
  planHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: spacing.sm },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, flexWrap: 'wrap' },
  flex1: { flex: 1 },
  catGrid: { gap: spacing.md },
  catGridWide: { flexDirection: 'row', flexWrap: 'wrap' },
  catCardWide: { width: '48.6%' },
  catCardDesktop: { width: '32%' },
  catFooter: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.sm, marginTop: 4 },
  extrasCol: { gap: spacing.md },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: colors.surfaceAlt
  },
  chipActive: { borderColor: colors.primary, backgroundColor: colors.primary },
  chipText: { fontSize: 12, fontWeight: '700', color: colors.text },
  chipTextActive: { color: '#FFFFFF' },
  exRow: { flexDirection: 'row', alignItems: 'center', gap: 8 }
});
