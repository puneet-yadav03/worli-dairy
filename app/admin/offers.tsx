import React, { useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import {
  useAdminOfferStats,
  useAdminToggleOffer,
  useAdminUpsertOffer
} from '@/features/offers/hooks/useOffers';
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
  SegmentedControl,
  StatCard
} from '@/shared/ui/Primitives';
import { colors, spacing } from '@/shared/ui/theme';

export default function AdminOffersScreen() {
  const { width } = useWindowDimensions();
  const isWide = width >= 900;
  const { data: offers, isLoading } = useAdminOfferStats();
  const upsert = useAdminUpsertOffer();
  const toggle = useAdminToggleOffer();

  const [name, setName] = useState('');
  const [type, setType] = useState<'recharge_bonus' | 'intro_price'>('recharge_bonus');
  const [minRechargeRupees, setMinRechargeRupees] = useState('2000');
  const [bonusRupees, setBonusRupees] = useState('100');
  const [introUnitRupees, setIntroUnitRupees] = useState('1');
  const [introDays, setIntroDays] = useState('7');
  const [usageLimit, setUsageLimit] = useState('3');
  const [startsAt, setStartsAt] = useState(() => new Date().toISOString());
  const [endsAt, setEndsAt] = useState(() => new Date(Date.now() + 90 * 86_400_000).toISOString());
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  if (isLoading) return <LoadingView label="Loading offers & stats..." />;

  const totalDiscount = (offers ?? []).reduce((s, o) => s + o.total_discount_paise, 0);
  const totalRedemptions = (offers ?? []).reduce((s, o) => s + o.redemptions_count, 0);

  return (
    <Screen maxWidth={1120}>
      <PageHeader
        title="Offers & Campaign Analytics"
        subtitle="Create scheduled promotions and monitor redemptions & discount spend"
      />

      <View style={styles.kpiGrid}>
        <StatCard label="Active / Total" value={offers?.length ?? 0} icon="pricetag-outline" tone="primary" />
        <StatCard label="Total Redemptions" value={totalRedemptions} icon="flash-outline" tone="info" />
        <StatCard label="Total Discount Given" value={formatPaise(totalDiscount)} icon="cash-outline" tone="success" />
      </View>

      <View style={[styles.split, isWide && styles.splitWide]}>
        <Card style={isWide ? styles.editorCol : undefined}>
          <Text style={styles.sectionTitle}>Create Offer</Text>
          <Field label="Offer Name" leftIcon="pricetag-outline" value={name} onChangeText={setName} placeholder="Weekend Recharge Bonus" />
          <SegmentedControl
            value={type}
            onChange={setType}
            options={[
              { value: 'recharge_bonus', label: 'Recharge Bonus' },
              { value: 'intro_price', label: 'Intro Price' }
            ]}
          />

          {type === 'recharge_bonus' ? (
            <View style={styles.row}>
              <View style={styles.flex1}>
                <Field label="Min Recharge (₹)" value={minRechargeRupees} onChangeText={setMinRechargeRupees} keyboardType="number-pad" />
              </View>
              <View style={styles.flex1}>
                <Field label="Bonus (₹)" value={bonusRupees} onChangeText={setBonusRupees} keyboardType="number-pad" />
              </View>
            </View>
          ) : (
            <View style={styles.row}>
              <View style={styles.flex1}>
                <Field label="Intro Price / Unit (₹)" value={introUnitRupees} onChangeText={setIntroUnitRupees} keyboardType="number-pad" />
              </View>
              <View style={styles.flex1}>
                <Field label="Days" value={introDays} onChangeText={setIntroDays} keyboardType="number-pad" />
              </View>
            </View>
          )}

          <Field label="Starts At (ISO)" value={startsAt} onChangeText={setStartsAt} />
          <Field label="Ends At (ISO)" value={endsAt} onChangeText={setEndsAt} />
          <Field label="Usage Limit / Customer" value={usageLimit} onChangeText={setUsageLimit} keyboardType="number-pad" />

          {msg ? <Banner tone={msg.tone} message={msg.text} /> : null}
          <Button
            label="Save Offer"
            leftIcon="checkmark-circle-outline"
            loading={upsert.isPending}
            onPress={async () => {
              setMsg(null);
              try {
                const config =
                  type === 'recharge_bonus'
                    ? {
                        min_recharge_paise: rupeesToPaise(Number(minRechargeRupees) || 2000),
                        bonus_paise: rupeesToPaise(Number(bonusRupees) || 100)
                      }
                    : {
                        category: 'milk',
                        unit_price_paise: rupeesToPaise(Number(introUnitRupees) || 1),
                        days: Math.max(1, parseInt(introDays, 10) || 7),
                        max_units_per_day: 2
                      };
                await upsert.mutateAsync({
                  name,
                  type,
                  config,
                  startsAt,
                  endsAt,
                  isActive: true,
                  usageLimit: Math.max(1, parseInt(usageLimit, 10) || 1)
                });
                setName('');
                setMsg({ tone: 'success', text: 'Offer created.' });
              } catch (e) {
                setMsg({ tone: 'danger', text: e instanceof Error ? e.message : 'Failed' });
              }
            }}
          />
        </Card>

        <View style={[styles.listCol, isWide && styles.flex1]}>
          {(offers ?? []).map((o) => (
            <Card key={o.id} accentColor={o.is_active ? colors.accent : colors.borderStrong}>
              <View style={styles.between}>
                <View style={styles.flex1}>
                  <Text style={styles.offerName}>{o.name}</Text>
                  <Text style={styles.muted}>
                    {o.type.replace('_', ' ').toUpperCase()} · Limit {o.usage_limit_per_customer}/customer
                  </Text>
                </View>
                <Badge label={o.is_active ? 'ACTIVE' : 'OFF'} tone={o.is_active ? 'success' : 'danger'} />
                <Button
                  label={o.is_active ? 'Disable' : 'Enable'}
                  size="sm"
                  variant="outline"
                  onPress={() => void toggle.mutateAsync({ id: o.id, isActive: !o.is_active })}
                />
              </View>
              <View style={styles.statsRow}>
                <Badge label={`Redemptions: ${o.redemptions_count}`} tone="info" />
                <Badge label={`Customers: ${o.distinct_customers}`} tone="neutral" />
                <Badge label={`Discount: ${formatPaise(o.total_discount_paise)}`} tone="success" />
              </View>
            </Card>
          ))}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  split: { gap: spacing.lg },
  splitWide: { flexDirection: 'row', alignItems: 'flex-start' },
  editorCol: { width: 380 },
  listCol: { gap: spacing.md },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  offerName: { fontSize: 15, fontWeight: '800', color: colors.text },
  muted: { fontSize: 12, color: colors.textMuted },
  statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  row: { flexDirection: 'row', gap: spacing.sm },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  flex1: { flex: 1 }
});
