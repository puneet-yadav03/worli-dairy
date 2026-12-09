import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import {
  useRechargePreview,
  useRechargeWallet,
  useWalletSummary
} from '@/features/wallet/hooks/useWallet';
import { formatPaise, rupeesToPaise } from '@/shared/lib/money';
import {
  Badge,
  Banner,
  Button,
  Card,
  EmptyState,
  Field,
  LoadingView,
  PageHeader,
  Screen
} from '@/shared/ui/Primitives';
import { colors, heroShadow, radii, spacing } from '@/shared/ui/theme';

const PRESET_RUPEES = [500, 1000, 2000, 5000];

export default function ConsumerWalletScreen() {
  const { width } = useWindowDimensions();
  const isWide = width >= 760;
  const isCompact = width < 380;
  const { data: wallet, isLoading } = useWalletSummary();
  const [rupeesInput, setRupeesInput] = useState('2000');
  const amountPaise = rupeesToPaise(Math.max(0, Number(rupeesInput) || 0));
  const { data: preview } = useRechargePreview(amountPaise);
  const recharge = useRechargeWallet();
  const [statusBanner, setStatusBanner] = useState<{ tone: 'success' | 'danger'; msg: string } | null>(null);

  if (isLoading) return <LoadingView label="Loading wallet..." />;

  return (
    <Screen>
      <PageHeader
        title="Wallet & Passbook"
        subtitle="Instant Razorpay Test Mode top-ups with auto-applied bonus offers"
      />

      {wallet?.low_balance ? (
        <Banner
          tone="danger"
          title="Low Wallet Balance"
          message={`Balance covers ${wallet.days_covered} delivery day(s) (threshold: ${wallet.low_balance_days} days). Recharge below to keep your streak intact.`}
        />
      ) : null}

      <View style={[styles.topGrid, isWide && styles.topGridWide]}>
        <Card style={[styles.heroCard, heroShadow, isWide && styles.flex1]}>
          <View style={styles.between}>
            <View style={styles.rowCenter}>
              <Ionicons name="wallet" size={18} color="#93C5FD" />
              <Text style={styles.heroLabel}>AVAILABLE BALANCE</Text>
            </View>
            <View style={styles.coveragePill}>
              <Text style={styles.coverageText}>
                {(wallet?.days_covered ?? 0) >= 99
                  ? 'No active plan'
                  : `${wallet?.days_covered ?? 0} days covered`}
              </Text>
            </View>
          </View>
          <Text style={[styles.balance, isCompact && styles.balanceCompact]}>
            {formatPaise(wallet?.balance_paise ?? 0, true)}
          </Text>
          <Text style={styles.heroHint}>
            Daily deliveries debit automatically upon rider proof.
          </Text>
        </Card>

        <Card style={isWide ? styles.flex1 : undefined}>
          <Text style={styles.sectionTitle}>Add Money (Razorpay Test Mode)</Text>
          <View style={styles.presetRow}>
            {PRESET_RUPEES.map((amt) => {
              const active = Number(rupeesInput) === amt;
              return (
                <Pressable
                  key={amt}
                  onPress={() => setRupeesInput(String(amt))}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    ₹{amt.toLocaleString('en-IN')}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Field
            label="Amount (₹100 – ₹10,000)"
            leftIcon="cash-outline"
            value={rupeesInput}
            onChangeText={setRupeesInput}
            keyboardType="number-pad"
          />

          {(preview?.bonus_paise ?? 0) > 0 ? (
            <Banner
              tone="success"
              title={preview?.offer_name ?? 'Recharge Bonus Applied'}
              message={`You will receive +${formatPaise(preview?.bonus_paise ?? 0)} bonus credit automatically!`}
            />
          ) : null}

          {statusBanner ? <Banner tone={statusBanner.tone} message={statusBanner.msg} /> : null}

          <Button
            label={`Pay ${formatPaise(amountPaise)} via Razorpay`}
            leftIcon="card-outline"
            size="lg"
            disabled={amountPaise < 10_000 || amountPaise > 1_000_000}
            loading={recharge.isPending}
            onPress={async () => {
              setStatusBanner(null);
              try {
                const res = await recharge.mutateAsync(amountPaise);
                setStatusBanner({
                  tone: 'success',
                  msg:
                    res.bonus_paise > 0
                      ? `Credited ${formatPaise(res.amount_paise)} + ${formatPaise(res.bonus_paise)} bonus!`
                      : `Credited ${formatPaise(res.amount_paise)}!`
                });
              } catch (e) {
                setStatusBanner({
                  tone: 'danger',
                  msg: e instanceof Error ? e.message : 'Recharge failed'
                });
              }
            }}
          />
        </Card>
      </View>

      <View style={styles.between}>
        <Text style={styles.heading}>Wallet Ledger</Text>
        <Badge label={`${wallet?.transactions.length ?? 0} entries`} tone="neutral" />
      </View>

      {(wallet?.transactions.length ?? 0) === 0 ? (
        <EmptyState
          icon="receipt-outline"
          title="No transactions yet"
          message="Your recharges, deliveries, and rewards appear here."
        />
      ) : (
        wallet?.transactions.map((tx) => {
          const isCredit = tx.amount_paise >= 0;
          return (
            <Card key={tx.id}>
              <View style={styles.between}>
                <View style={styles.rowCenterFlex}>
                  <View
                    style={[
                      styles.txIcon,
                      { backgroundColor: isCredit ? colors.successBg : colors.surfaceMuted }
                    ]}
                  >
                    <Ionicons
                      name={isCredit ? 'arrow-down-circle' : 'arrow-up-circle'}
                      size={20}
                      color={isCredit ? colors.success : colors.danger}
                    />
                  </View>
                  <View style={styles.flex1}>
                    <Text style={styles.txReason}>{tx.reason || tx.type.replace(/_/g, ' ')}</Text>
                    <Text style={styles.muted}>
                      {tx.type.replace(/_/g, ' ').toUpperCase()} ·{' '}
                      {new Date(tx.created_at).toLocaleString('en-IN')}
                    </Text>
                  </View>
                </View>
                <View style={styles.rightCol}>
                  <Text style={[styles.txAmt, { color: isCredit ? colors.success : colors.danger }]}>
                    {isCredit ? '+' : ''}
                    {formatPaise(tx.amount_paise, true)}
                  </Text>
                  <Text style={styles.muted}>Bal {formatPaise(tx.balance_after_paise, true)}</Text>
                </View>
              </View>
            </Card>
          );
        })
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  topGrid: { gap: spacing.md },
  topGridWide: { flexDirection: 'row', alignItems: 'stretch' },
  heroCard: {
    backgroundColor: colors.primary,
    borderColor: colors.primaryMid,
    justifyContent: 'space-between',
    gap: spacing.md
  },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowCenterFlex: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flex: 1 },
  heroLabel: { fontSize: 11, fontWeight: '800', color: '#BAE6FD', letterSpacing: 0.8 },
  coveragePill: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill
  },
  coverageText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  balance: { fontSize: 36, fontWeight: '900', color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  balanceCompact: { fontSize: 28 },
  heroHint: { fontSize: 12, color: '#CBD5E1' },
  heading: { fontSize: 18, fontWeight: '800', color: colors.text, marginTop: 4 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  muted: { fontSize: 12, color: colors.textMuted },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  flex1: { flex: 1 },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
    minWidth: '22%',
    flexGrow: 1,
    alignItems: 'center',
    backgroundColor: colors.surfaceAlt
  },
  chipActive: { borderColor: colors.primary, backgroundColor: colors.primary },
  chipText: { fontSize: 13, fontWeight: '700', color: colors.text },
  chipTextActive: { color: '#FFFFFF' },
  txIcon: { width: 38, height: 38, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  txReason: { fontSize: 14, fontWeight: '700', color: colors.text },
  rightCol: { alignItems: 'flex-end' },
  txAmt: { fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] }
});
