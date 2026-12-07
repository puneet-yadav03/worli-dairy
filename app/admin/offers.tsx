import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  useAdminOfferStats,
  useAdminToggleOffer,
  useAdminUpsertOffer
} from '@/features/offers/hooks/useOffers';
import { formatPaise, rupeesToPaise } from '@/shared/lib/money';
import { Badge, Banner, Button, Card, Field, LoadingView, Screen } from '@/shared/ui/Primitives';
import { colors, spacing } from '@/shared/ui/theme';

export default function AdminOffersScreen() {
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

  return (
    <Screen>
      <Text style={styles.title}>Offers & Campaign Stats</Text>

      <Card>
        <Text style={styles.sectionTitle}>Create Offer</Text>
        <Field label="Offer Name" value={name} onChangeText={setName} placeholder="Weekend Recharge Bonus" />
        <View style={styles.row}>
          {(['recharge_bonus', 'intro_price'] as const).map((t) => (
            <Pressable
              key={t}
              onPress={() => setType(t)}
              style={[styles.chip, type === t && styles.chipActive]}
            >
              <Text style={[styles.chipText, type === t && styles.chipTextActive]}>{t}</Text>
            </Pressable>
          ))}
        </View>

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

        <View style={styles.row}>
          <View style={styles.flex1}>
            <Field label="Starts At (ISO)" value={startsAt} onChangeText={setStartsAt} />
          </View>
          <View style={styles.flex1}>
            <Field label="Ends At (ISO)" value={endsAt} onChangeText={setEndsAt} />
          </View>
          <View style={styles.flex1}>
            <Field label="Limit / Customer" value={usageLimit} onChangeText={setUsageLimit} keyboardType="number-pad" />
          </View>
        </View>

        {msg ? <Banner tone={msg.tone} message={msg.text} /> : null}
        <Button
          label="Save Offer"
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

      {(offers ?? []).map((o) => (
        <Card key={o.id}>
          <View style={styles.between}>
            <View style={styles.flex1}>
              <Text style={styles.offerName}>{o.name}</Text>
              <Text style={styles.muted}>
                {o.type} · Limit {o.usage_limit_per_customer}/customer
              </Text>
              <Text style={styles.statsLine}>
                Redemptions: {o.redemptions_count} · Customers: {o.distinct_customers} · Total Discount:{' '}
                {formatPaise(o.total_discount_paise)}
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
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 22, fontWeight: '800', color: colors.text },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  offerName: { fontSize: 15, fontWeight: '700', color: colors.text },
  muted: { fontSize: 12, color: colors.textMuted },
  statsLine: { fontSize: 13, fontWeight: '700', color: colors.primary, marginTop: 4 },
  row: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  flex1: { flex: 1, minWidth: 120 },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: colors.surfaceAlt
  },
  chipActive: { borderColor: colors.primary, backgroundColor: colors.primary },
  chipText: { fontSize: 12, fontWeight: '700', color: colors.text },
  chipTextActive: { color: '#FFFFFF' }
});
