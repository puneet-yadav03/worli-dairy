import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAdminCustomers, useAdminWalletAdjust } from '@/features/admin/hooks/useAdmin';
import { AdminCustomer } from '@/features/admin/schemas/adminSchemas';
import { formatPaise, rupeesToPaise } from '@/shared/lib/money';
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
  Screen
} from '@/shared/ui/Primitives';
import { colors, radii, spacing } from '@/shared/ui/theme';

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
    <Screen maxWidth={1120}>
      <PageHeader
        title="Customers & Wallets"
        subtitle="Inspect active subscriptions, streaks, and apply audited wallet credits/debits"
        right={<Badge label={`${filtered.length} Customers`} tone="primary" />}
      />

      <Field
        label="Search"
        leftIcon="search-outline"
        value={search}
        onChangeText={setSearch}
        placeholder="Search by customer name or +91 phone..."
      />

      {msg ? <Banner tone={msg.tone} message={msg.text} /> : null}

      {filtered.length === 0 ? (
        <EmptyState icon="people-outline" title="No matching customers" message="Try a different phone or name." />
      ) : (
        filtered.map((c) => {
          const initials = c.name
            .split(' ')
            .map((p) => p[0])
            .join('')
            .slice(0, 2)
            .toUpperCase();
          return (
            <Card key={c.id}>
              <View style={styles.between}>
                <View style={styles.rowCenter}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{initials}</Text>
                  </View>
                  <View style={styles.flex1}>
                    <Text style={styles.custName}>{c.name}</Text>
                    <Text style={styles.muted}>
                      {c.phone} · {c.route_name ? `${c.route_name} (#${c.route_seq ?? '?'})` : 'Unassigned'} · 🔥{' '}
                      {c.current_streak}d
                    </Text>
                    <Text style={styles.subSummary}>
                      {c.subscriptions.length === 0
                        ? 'No active subscription'
                        : c.subscriptions
                            .map((s) => `${s.product_name} (${s.unit_label}) × ${s.quantity} [${s.frequency}]`)
                            .join(', ')}
                    </Text>
                  </View>
                </View>

                <View style={styles.rightActions}>
                  <Badge
                    label={formatPaise(c.balance_paise, true)}
                    tone={c.balance_paise < 10000 ? 'warning' : 'success'}
                  />
                  <Button
                    label="Adjust Wallet"
                    leftIcon="wallet-outline"
                    size="sm"
                    variant="outline"
                    onPress={() => {
                      setReason('');
                      setAmountRupees('100');
                      setSelected(c);
                    }}
                  />
                </View>
              </View>
            </Card>
          );
        })
      )}

      <ModalSheet
        visible={Boolean(selected)}
        title={selected ? `Adjust Wallet · ${selected.name}` : 'Adjust Wallet'}
        onClose={() => setSelected(null)}
      >
        {selected ? (
          <>
            <Banner
              tone="info"
              message={`${selected.phone} · Current Balance: ${formatPaise(selected.balance_paise, true)}`}
            />
            <Field
              label="Amount (₹)"
              leftIcon="cash-outline"
              value={amountRupees}
              onChangeText={setAmountRupees}
              keyboardType="decimal-pad"
            />
            <Field
              label="Audit Reason (required, ≥5 chars)"
              leftIcon="document-text-outline"
              value={reason}
              onChangeText={setReason}
              placeholder="e.g. Goodwill credit for damaged pouch"
            />
            <View style={styles.row}>
              <Button label="Cancel" variant="secondary" onPress={() => setSelected(null)} />
              <View style={styles.flex1}>
                <Button
                  label="+ Credit"
                  variant="success"
                  loading={adjustWallet.isPending}
                  onPress={() => void handleAdjust(1)}
                />
              </View>
              <View style={styles.flex1}>
                <Button
                  label="- Debit"
                  variant="danger"
                  loading={adjustWallet.isPending}
                  onPress={() => void handleAdjust(-1)}
                />
              </View>
            </View>
          </>
        ) : null}
      </ModalSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, flex: 1, minWidth: 240 },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: radii.pill,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center'
  },
  avatarText: { color: colors.primary, fontSize: 14, fontWeight: '800' },
  custName: { fontSize: 15, fontWeight: '800', color: colors.text },
  muted: { fontSize: 12, color: colors.textMuted, marginTop: 1 },
  subSummary: { fontSize: 13, color: colors.primary, fontWeight: '600', marginTop: 4 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md, flexWrap: 'wrap' },
  rightActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm },
  flex1: { flex: 1 }
});
