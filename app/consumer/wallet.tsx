import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  useRechargePreview,
  useRechargeWallet,
  useWalletSummary
} from '@/features/wallet/hooks/useWallet';
import { formatPaise, rupeesToPaise } from '@/shared/lib/money';
import { Badge, Banner, Button, Card, EmptyState, Field, LoadingView, Screen } from '@/shared/ui/Primitives';
import { colors, spacing } from '@/shared/ui/theme';

const PRESET_RUPEES = [500, 1000, 2000, 5000];

export default function ConsumerWalletScreen() {
  const { data: wallet, isLoading } = useWalletSummary();
  const [rupeesInput, setRupeesInput] = useState('2000');
  const amountPaise = rupeesToPaise(Math.max(0, Number(rupeesInput) || 0));
  const { data: preview } = useRechargePreview(amountPaise);
  const recharge = useRechargeWallet();
  const [statusBanner, setStatusBanner] = useState<{ tone: 'success' | 'danger'; msg: string } | null>(null);

  if (isLoading) return <LoadingView label="Loading wallet..." />;

  return (
    <Screen>
      {wallet?.low_balance ? (
        <Banner
          tone="danger"
          title="Low Wallet Balance"
          message={`Balance covers ${wallet.days_covered} delivery day(s) (threshold: ${wallet.low_balance_days} days). Recharge below to keep your streak intact.`}
        />
      ) : null}

      <Card>
        <View style={styles.between}>
          <View>
            <Text style={styles.muted}>Available Balance</Text>
            <Text style={styles.balance}>{formatPaise(wallet?.balance_paise ?? 0, true)}</Text>
          </View>
          <Badge
            label={
              (wallet?.days_covered ?? 0) >= 99
                ? 'No active plan'
                : `${wallet?.days_covered ?? 0} days covered`
            }
            tone={wallet?.low_balance ? 'danger' : 'success'}
          />
        </View>
      </Card>

      <Card>
        <Text style={styles.sectionTitle}>Recharge Wallet (Razorpay Test Mode)</Text>
        <View style={styles.presetRow}>
          {PRESET_RUPEES.map((amt) => (
            <Pressable
              key={amt}
              onPress={() => setRupeesInput(String(amt))}
              style={[styles.chip, Number(rupeesInput) === amt && styles.chipActive]}
            >
              <Text style={[styles.chipText, Number(rupeesInput) === amt && styles.chipTextActive]}>
                ₹{amt.toLocaleString('en-IN')}
              </Text>
            </Pressable>
          ))}
        </View>

        <Field
          label="Amount (₹100 – ₹10,000)"
          value={rupeesInput}
          onChangeText={setRupeesInput}
          keyboardType="number-pad"
        />

        {(preview?.bonus_paise ?? 0) > 0 ? (
          <Banner
            tone="success"
            title={preview?.offer_name ?? 'Recharge Bonus Applied'}
            message={`You will receive +${formatPaise(preview?.bonus_paise ?? 0)} bonus credit automatically on completion!`}
          />
        ) : null}

        {statusBanner ? <Banner tone={statusBanner.tone} message={statusBanner.msg} /> : null}

        <Button
          label={`Recharge ${formatPaise(amountPaise)}`}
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

      <Text style={styles.heading}>Wallet Ledger</Text>
      {(wallet?.transactions.length ?? 0) === 0 ? (
        <EmptyState title="No transactions yet" message="Your recharges, deliveries, and rewards appear here." />
      ) : (
        wallet?.transactions.map((tx) => {
          const isCredit = tx.amount_paise >= 0;
          return (
            <Card key={tx.id}>
              <View style={styles.between}>
                <View style={styles.flex1}>
                  <Text style={styles.txReason}>{tx.reason || tx.type.replace(/_/g, ' ')}</Text>
                  <Text style={styles.muted}>
                    {tx.type.replace(/_/g, ' ')} · {new Date(tx.created_at).toLocaleString('en-IN')}
                  </Text>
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
  balance: { fontSize: 28, fontWeight: '800', color: colors.text, marginTop: 4 },
  heading: { fontSize: 18, fontWeight: '800', color: colors.text, marginTop: 4 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  muted: { fontSize: 12, color: colors.textMuted },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  flex1: { flex: 1 },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: colors.surfaceAlt
  },
  chipActive: { borderColor: colors.primary, backgroundColor: colors.primary },
  chipText: { fontSize: 13, fontWeight: '700', color: colors.text },
  chipTextActive: { color: '#FFFFFF' },
  txReason: { fontSize: 14, fontWeight: '700', color: colors.text },
  rightCol: { alignItems: 'flex-end' },
  txAmt: { fontSize: 15, fontWeight: '800' }
});
