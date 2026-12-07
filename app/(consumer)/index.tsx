import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useConsumerHome, useMarkNotificationsRead } from '@/features/gamification/hooks/useHome';
import { useSkipDay } from '@/features/subscriptions/hooks/useSubscriptions';
import { formatCutoffBanner } from '@/features/subscriptions/services/subscriptionService';
import { formatPaise } from '@/shared/lib/money';
import { addDaysToDateStr, todayIstDateStr } from '@/shared/lib/time';
import { useAuthStore } from '@/shared/state/authStore';
import { Badge, Banner, Button, Card, EmptyState, LoadingView, Screen } from '@/shared/ui/Primitives';
import { colors, spacing } from '@/shared/ui/theme';

const MILESTONES = [7, 30, 90] as const;

export default function ConsumerHomeScreen() {
  const router = useRouter();
  const profile = useAuthStore((s) => s.profile);
  const { data: home, isLoading } = useConsumerHome();
  const skipDay = useSkipDay();
  const markRead = useMarkNotificationsRead();
  const [skipBanner, setSkipBanner] = useState<{ text: string; tone: 'success' | 'warning' | 'danger' } | null>(null);

  if (isLoading) return <LoadingView label="Loading your dairy dashboard..." />;

  const tomorrow = addDaysToDateStr(todayIstDateStr(), 1);
  const currentStreak = home?.streak.current ?? 0;
  const nextMilestone = home?.streak.next_milestone;
  const progressPct = nextMilestone ? Math.min(100, Math.round((currentStreak / nextMilestone) * 100)) : 100;

  return (
    <Screen>
      <Text style={styles.greeting}>Hello, {profile?.name ?? 'Customer'}</Text>

      {home?.low_balance ? (
        <Banner
          tone="danger"
          title="Low Wallet Balance"
          message={`Covers ${home.days_covered} delivery day(s). Recharge to protect your streak!`}
          actionLabel="Recharge"
          onAction={() => router.push('/(consumer)/wallet')}
        />
      ) : null}

      {skipBanner ? <Banner tone={skipBanner.tone} message={skipBanner.text} /> : null}

      <Card>
        <View style={styles.between}>
          <View>
            <Text style={styles.muted}>Wallet Balance</Text>
            <Text style={styles.balance}>{formatPaise(home?.balance_paise ?? 0, true)}</Text>
          </View>
          <Button label="Recharge" size="sm" onPress={() => router.push('/(consumer)/wallet')} />
        </View>
      </Card>

      <Card>
        <View style={styles.between}>
          <Text style={styles.sectionTitle}>Next Delivery ({home?.next_delivery.date ?? tomorrow})</Text>
          <Badge
            label={(home?.next_delivery.status ?? 'none').toUpperCase()}
            tone={home?.next_delivery.status === 'scheduled' ? 'info' : 'warning'}
          />
        </View>

        {(home?.next_delivery.items.length ?? 0) === 0 ? (
          <Text style={styles.muted}>
            {home?.next_delivery.status === 'skipped'
              ? 'Skipped for this date.'
              : home?.next_delivery.status === 'paused'
                ? 'Paused under vacation mode.'
                : 'No active subscription items scheduled.'}
          </Text>
        ) : (
          home?.next_delivery.items.map((it, idx) => (
            <Text key={idx} style={styles.itemLine}>
              • {it.product_name} ({it.unit_label}) × {it.quantity}
            </Text>
          ))
        )}

        <View style={styles.row}>
          <View style={styles.flex1}>
            <Button
              label={`Skip Tomorrow (${tomorrow})`}
              variant="outline"
              size="sm"
              loading={skipDay.isPending}
              onPress={async () => {
                try {
                  const res = await skipDay.mutateAsync(tomorrow);
                  setSkipBanner({
                    text: formatCutoffBanner(res),
                    tone: res.was_clamped ? 'warning' : 'success'
                  });
                } catch (e) {
                  setSkipBanner({
                    text: e instanceof Error ? e.message : 'Unable to skip',
                    tone: 'danger'
                  });
                }
              }}
            />
          </View>
          <Button
            label="Manage Plans"
            variant="secondary"
            size="sm"
            onPress={() => router.push('/(consumer)/subscriptions')}
          />
        </View>
      </Card>

      <Card>
        <View style={styles.between}>
          <Text style={styles.sectionTitle}>Delivery Streak</Text>
          <Badge label={`🔥 ${currentStreak} days`} tone="success" />
        </View>
        <Text style={styles.muted}>
          Longest streak: {home?.streak.longest ?? 0} days · Vacation pauses preserve your streak
        </Text>

        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
        </View>
        <Text style={styles.muted}>
          {nextMilestone
            ? `${currentStreak}/${nextMilestone} days toward ${formatPaise(home?.streak.next_milestone_reward_paise ?? 0)} reward`
            : 'All milestones unlocked!'}
        </Text>

        <View style={styles.milestoneRow}>
          {MILESTONES.map((m) => {
            const earned = home?.streak.earned_milestones.includes(m) ?? false;
            return (
              <Badge
                key={m}
                label={earned ? `✓ ${m}d` : `${m}d`}
                tone={earned ? 'success' : 'neutral'}
              />
            );
          })}
        </View>
      </Card>

      <View style={styles.between}>
        <Text style={styles.heading}>Notifications</Text>
        {(home?.unread_notifications ?? 0) > 0 ? (
          <Button
            label="Mark all read"
            size="sm"
            variant="secondary"
            onPress={() => void markRead.mutateAsync()}
          />
        ) : null}
      </View>

      {(home?.notifications.length ?? 0) === 0 ? (
        <EmptyState title="No notifications yet" message="Delivery updates and streak rewards appear here." />
      ) : (
        home?.notifications.map((n) => (
          <Card key={n.id}>
            <View style={styles.between}>
              <Text style={styles.notifTitle}>{n.title}</Text>
              {!n.read_at ? <Badge label="NEW" tone="primary" /> : null}
            </View>
            <Text style={styles.notifBody}>{n.body}</Text>
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  greeting: { fontSize: 22, fontWeight: '800', color: colors.text },
  heading: { fontSize: 18, fontWeight: '800', color: colors.text },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  balance: { fontSize: 26, fontWeight: '800', color: colors.text, marginTop: 2 },
  muted: { fontSize: 13, color: colors.textMuted },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm, marginTop: 4 },
  flex1: { flex: 1 },
  itemLine: { fontSize: 14, fontWeight: '600', color: colors.text },
  progressTrack: {
    height: 10,
    backgroundColor: colors.surfaceAlt,
    borderRadius: 999,
    overflow: 'hidden',
    marginTop: 4
  },
  progressFill: { height: '100%', backgroundColor: colors.success },
  milestoneRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  notifTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  notifBody: { fontSize: 13, color: colors.textMuted }
});
