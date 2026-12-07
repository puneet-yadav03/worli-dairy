import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAdminCustomers, useAdminWalletAdjust } from '@/features/admin/hooks/useAdmin';
import { AdminCustomer } from '@/features/admin/schemas/adminSchemas';
import { formatPaise, rupeesToPaise } from '@/shared/lib/money';
import { Badge, Banner, Button, Card, Field, LoadingView, Screen } from '@/shared/ui/Primitives';
import { colors, spacing } from '@/shared/ui/theme';

export default function AdminCustomersScreen() {
  const { data: customers, isLoading } = useAdminCustomers();
  const adjustWallet = useAdminWalletAdjust();

  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<AdminCustomer | null>(null);
  const [amountRupees, setAmountRupees] = useState('100');
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  if (isLoading) return <LoadingView label="Loading customers..." />;

  const filtered = (customers ?? []).filter(
    (c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.phone.includes(search)
  );

  const handleAdjust = async (sign: 1 | -1) => {
    if (!selected) return;
    setMsg(null);
    try {
      const paise = sign * Math.abs(rupeesToPaise(Number(amountRupees) || 0));
      await adjustWallet.mutateAsync({
        customerId: selected.id,
        amountPaise: paise,
        reason
      });
      setMsg({ tone: 'success', text: `Wallet adjusted by ${formatPaise(paise)} for ${selected.name}.` });
      setReason('');
      setSelected(null);
    } catch (e) {
      setMsg({ tone: 'danger', text: e instanceof Error ? e.message : 'Adjustment failed' });
    }
  };

  return (
    <Screen>
      <Text style={styles.title}>Customers & Wallet Adjustments</Text>
      <Field label="Search name or phone" value={search} onChangeText={setSearch} placeholder="+91..." />
      {msg ? <Banner tone={msg.tone} message={msg.text} /> : null}

      {selected ? (
        <Card style={styles.adjustCard}>
          <Text style={styles.sectionTitle}>
            Adjust Wallet: {selected.name} ({selected.phone})
          </Text>
          <Text style={styles.muted}>Current Balance: {formatPaise(selected.balance_paise, true)}</Text>
          <Field label="Amount (₹)" value={amountRupees} onChangeText={setAmountRupees} keyboardType="decimal-pad" />
          <Field
            label="Reason (required, ≥5 chars)"
            value={reason}
            onChangeText={setReason}
            placeholder="e.g. Goodwill credit for spilled pack"
          />
          <View style={styles.row}>
            <Button label="Cancel" variant="secondary" onPress={() => setSelected(null)} />
            <View style={styles.flex1}>
              <Button label="+ Credit" variant="success" loading={adjustWallet.isPending} onPress={() => void handleAdjust(1)} />
            </View>
            <View style={styles.flex1}>
              <Button label="- Debit" variant="danger" loading={adjustWallet.isPending} onPress={() => void handleAdjust(-1)} />
            </View>
          </View>
        </Card>
      ) : null}

      {filtered.map((c) => (
        <Card key={c.id}>
          <View style={styles.between}>
            <View style={styles.flex1}>
              <Text style={styles.custName}>{c.name}</Text>
              <Text style={styles.muted}>
                {c.phone} · {c.route_name ? `${c.route_name} (#${c.route_seq ?? '?'})` : 'No route'} · 🔥 {c.current_streak}d
              </Text>
              <Text style={styles.subSummary}>
                {c.subscriptions.length === 0
                  ? 'No active subscription'
                  : c.subscriptions
                      .map((s) => `${s.product_name} (${s.unit_label}) × ${s.quantity} [${s.frequency}]`)
                      .join(', ')}
              </Text>
            </View>
            <Badge label={formatPaise(c.balance_paise, true)} tone={c.balance_paise < 10000 ? 'warning' : 'success'} />
            <Button label="Adjust Wallet" size="sm" variant="outline" onPress={() => setSelected(c)} />
          </View>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 22, fontWeight: '800', color: colors.text },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  custName: { fontSize: 15, fontWeight: '700', color: colors.text },
  muted: { fontSize: 12, color: colors.textMuted },
  subSummary: { fontSize: 13, color: colors.primary, fontWeight: '600', marginTop: 4 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  row: { flexDirection: 'row', gap: spacing.sm },
  flex1: { flex: 1 },
  adjustCard: { borderColor: colors.primary, borderWidth: 2 }
});
