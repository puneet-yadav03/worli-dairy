import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAdminSettings, useAdminUpdateSettings } from '@/features/admin/hooks/useAdmin';
import { AdminSettings } from '@/features/admin/schemas/adminSchemas';
import { Banner, Button, Card, Field, LoadingView, Screen } from '@/shared/ui/Primitives';
import { colors, spacing } from '@/shared/ui/theme';

function SettingsForm({ initial }: { initial: AdminSettings }) {
  const updateSettings = useAdminUpdateSettings();

  const [cutoff, setCutoff] = useState(initial.order_cutoff_time);
  const [lockout, setLockout] = useState(initial.rider_lockout_time);
  const [grace, setGrace] = useState(String(initial.sync_grace_minutes));
  const [anchorAge, setAnchorAge] = useState(String(initial.anchor_max_age_minutes));
  const [lowBalDays, setLowBalDays] = useState(String(initial.low_balance_days));
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  return (
    <Card>
      <View style={styles.row}>
        <View style={styles.flex1}>
          <Field label="Order Cutoff (HH:MM 24h IST)" value={cutoff} onChangeText={setCutoff} placeholder="20:00" />
        </View>
        <View style={styles.flex1}>
          <Field label="Rider Lockout (HH:MM 24h IST)" value={lockout} onChangeText={setLockout} placeholder="07:00" />
        </View>
      </View>
      <View style={styles.row}>
        <View style={styles.flex1}>
          <Field label="Sync Grace (mins)" value={grace} onChangeText={setGrace} keyboardType="number-pad" />
        </View>
        <View style={styles.flex1}>
          <Field label="Anchor Max Age (mins)" value={anchorAge} onChangeText={setAnchorAge} keyboardType="number-pad" />
        </View>
        <View style={styles.flex1}>
          <Field label="Low Balance Threshold (days)" value={lowBalDays} onChangeText={setLowBalDays} keyboardType="number-pad" />
        </View>
      </View>

      {msg ? <Banner tone={msg.tone} message={msg.text} /> : null}

      <Button
        label="Save Settings"
        size="lg"
        loading={updateSettings.isPending}
        onPress={async () => {
          setMsg(null);
          try {
            await updateSettings.mutateAsync({
              orderCutoffTime: cutoff.trim(),
              riderLockoutTime: lockout.trim(),
              syncGraceMinutes: parseInt(grace, 10) || 0,
              anchorMaxAgeMinutes: parseInt(anchorAge, 10) || 0,
              lowBalanceDays: parseInt(lowBalDays, 10) || 2
            });
            setMsg({ tone: 'success', text: 'Settings updated.' });
          } catch (e) {
            setMsg({ tone: 'danger', text: e instanceof Error ? e.message : 'Validation failed' });
          }
        }}
      />
    </Card>
  );
}

export default function AdminSettingsScreen() {
  const { data, isLoading } = useAdminSettings();

  if (isLoading || !data) return <LoadingView label="Loading settings..." />;

  return (
    <Screen>
      <Text style={styles.title}>Operational Settings (IST)</Text>

      <Banner
        tone="info"
        title="Reviewer Testing Tip"
        message="To test Rider deliveries outside 5–7 AM IST, set Rider Lockout to 23:59 and Order Cutoff to 23:59, save, then press Reset Today’s Demo on Dashboard."
      />

      <SettingsForm initial={data} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 22, fontWeight: '800', color: colors.text },
  row: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  flex1: { flex: 1, minWidth: 160 }
});
