import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useConsumerHome, useMarkNotificationsRead } from '@/features/gamification/hooks/useHome';
import { useSkipDay } from '@/features/subscriptions/hooks/useSubscriptions';
import { formatCutoffBanner } from '@/features/subscriptions/services/subscriptionService';
import { formatPaise } from '@/shared/lib/money';
import { addDaysToDateStr, formatIstDateLabel, todayIstDateStr } from '@/shared/lib/time';
import { useAuthStore } from '@/shared/state/authStore';
import {
  Badge,
  Banner,
  Button,
  Card,
  EmptyState,
  LoadingView,
  PageHeader,
  ProgressBar,
  Screen
} from '@/shared/ui/Primitives';
import { colors, heroShadow, radii, spacing } from '@/shared/ui/theme';

const MILESTONES = [
  { days: 7, label: '7d · ₹20' },
  { days: 30, label: '30d · ₹100' },
  { days: 90, label: '90d · ₹300' }
] as const;

export default function ConsumerHomeScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isWide = width >= 720;
  const isCompact = width < 380;
  const profile = useAuthStore((s) => s.profile);
  const { data: home, isLoading } = useConsumerHome();
  const skipDay = useSkipDay();
  const markRead = useMarkNotificationsRead();
  const [skipBanner, setSkipBanner] = useState<{ text: string; tone: 'success' | 'warning' | 'danger' } | null>(null);

  if (isLoading) return <LoadingView label="Loading your dairy dashboard..." />;

  const tomorrow = addDaysToDateStr(todayIstDateStr(), 1);
  const currentStreak = home?.streak.current ?? 0;
  const nextMilestone = home?.streak.next_milestone;
  const progress = nextMilestone ? Math.min(1, currentStreak / nextMilestone) : 1;
  const nextDate = home?.next_delivery.date ?? tomorrow;

  return (
    <Screen>
      <PageHeader
        title={`Good morning, ${profile?.name?.split(' ')[0] ?? 'Customer'}`}
        subtitle={`Order cut-off: ${home?.cutoff_time ?? '20:00'} IST · ${profile?.phone ?? ''}`}
        right={<Badge label={`🔥 ${currentStreak}d streak`} tone="success" />}
      />

      {home?.low_balance ? (
        <Banner
          tone="danger"
          title="Low Wallet Balance"
          message={`Covers ${home.days_covered} delivery day(s). Recharge to protect your streak!`}
          actionLabel="Recharge"
          onAction={() => router.push('/consumer/wallet')}
        />
      ) : null}

      {skipBanner ? <Banner tone={skipBanner.tone} message={skipBanner.text} /> : null}

      <View style={[styles.heroGrid, isWide && styles.heroGridWide]}>
        <Card style={[styles.walletHero, heroShadow, isWide && styles.flex1]}>
          <View style={styles.between}>
            <View style={styles.walletLabelRow}>
              <Ionicons name="wallet" size={16} color="#93C5FD" />
              <Text style={styles.walletLabel}>WALLET BALANCE</Text>
            </View>
            <View style={styles.coveragePill}>
              <Text style={styles.coverageText}>
                {(home?.days_covered ?? 0) >= 99
                  ? 'No active plan'
                  : `${home?.days_covered ?? 0} days covered`}
              </Text>
            </View>
          </View>
          <Text style={[styles.walletAmount, isCompact && styles.walletAmountCompact]}>
            {formatPaise(home?.balance_paise ?? 0, true)}
          </Text>
          <View style={styles.walletActions}>
            <Button
              label="Recharge Wallet"
              leftIcon="add-circle-outline"
              variant="secondary"
              size="sm"
              onPress={() => router.push('/consumer/wallet')}
            />
          </View>
        </Card>

        <Card style={isWide ? styles.flex1 : undefined}>
          <View style={styles.between}>
            <View style={styles.rowCenter}>
              <View style={styles.iconCircle}>
                <Ionicons name="bicycle" size={18} color={colors.primary} />
              </View>
              <View>
                <Text style={styles.sectionTitle}>Next Delivery</Text>
                <Text style={styles.muted}>{formatIstDateLabel(nextDate)} ({nextDate})</Text>
              </View>
            </View>
            <Badge
              label={(home?.next_delivery.status ?? 'none').toUpperCase()}
              tone={home?.next_delivery.status === 'scheduled' ? 'info' : 'warning'}
            />
          </View>

          {(home?.next_delivery.items.length ?? 0) === 0 ? (
            <Text style={styles.emptyDeliveryText}>
              {home?.next_delivery.status === 'skipped'
                ? 'Delivery skipped for this date.'
                : home?.next_delivery.status === 'paused'
                  ? 'Paused under vacation mode.'
                  : 'No active subscription items scheduled.'}
            </Text>
          ) : (
            <View style={styles.deliveryList}>
              {home?.next_delivery.items.map((it, idx) => (
                <View key={idx} style={styles.deliveryRow}>
                  <Ionicons name="water-outline" size={15} color={colors.primary} />
                  <Text style={styles.itemName}>{it.product_name}</Text>
                  <Text style={styles.muted}>{it.unit_label}</Text>
                  <Badge label={`× ${it.quantity}`} tone="primary" />
                </View>
              ))}
            </View>
          )}

          <View style={styles.row}>
            <View style={styles.flex1}>
              <Button
                label="Skip Tomorrow"
                leftIcon="pause-circle-outline"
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
              label="Plans"
              leftIcon="repeat-outline"
              variant="secondary"
              size="sm"
              onPress={() => router.push('/consumer/subscriptions')}
            />
          </View>
        </Card>
      </View>

      <Card accentColor={colors.accent}>
        <View style={styles.between}>
          <View>
            <Text style={styles.sectionTitle}>Delivery Streak & Rewards</Text>
            <Text style={styles.muted}>
              Best: {home?.streak.longest ?? 0} days · Vacation pauses preserve your streak
            </Text>
          </View>
          <Badge label={`🔥 ${currentStreak} days`} tone="success" />
        </View>

        <ProgressBar progress={progress} color={colors.accent} />

        <Text style={styles.progressCaption}>
          {nextMilestone
            ? `${currentStreak} / ${nextMilestone} paid deliveries toward ${formatPaise(home?.streak.next_milestone_reward_paise ?? 0)} bonus`
            : 'All streak milestones unlocked!'}
        </Text>

        <View style={styles.milestoneGrid}>
          {MILESTONES.map((m) => {
            const earned = home?.streak.earned_milestones.includes(m.days) ?? false;
            return (
              <View key={m.days} style={[styles.milestonePill, earned && styles.milestonePillEarned]}>
                <Ionicons
                  name={earned ? 'checkmark-circle' : 'ribbon-outline'}
                  size={16}
                  color={earned ? colors.success : colors.textMuted}
                />
                <Text style={[styles.milestoneText, earned && styles.milestoneTextEarned]}>
                  {m.label}
                </Text>
              </View>
            );
          })}
        </View>
      </Card>

      <View style={styles.between}>
        <Text style={styles.heading}>Recent Updates</Text>
        {(home?.unread_notifications ?? 0) > 0 ? (
          <Button
            label="Mark all read"
            leftIcon="checkmark-done-outline"
            size="sm"
            variant="ghost"
            onPress={() => void markRead.mutateAsync()}
          />
        ) : null}
      </View>

      {(home?.notifications.length ?? 0) === 0 ? (
        <EmptyState
          icon="notifications-outline"
          title="All caught up"
          message="Delivery confirmations and streak milestone credits will appear here."
        />
      ) : (
        home?.notifications.map((n) => (
          <Card key={n.id} accentColor={!n.read_at ? colors.primary : undefined}>
            <View style={styles.between}>
              <View style={styles.rowCenter}>
                <Ionicons
                  name={!n.read_at ? 'notifications' : 'notifications-outline'}
                  size={16}
                  color={!n.read_at ? colors.primary : colors.textMuted}
                />
                <Text style={styles.notifTitle}>{n.title}</Text>
              </View>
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
  heroGrid: { gap: spacing.md },
  heroGridWide: { flexDirection: 'row', alignItems: 'stretch' },
  walletHero: {
    backgroundColor: colors.primary,
    borderColor: colors.primaryMid,
    justifyContent: 'space-between',
    gap: spacing.md
  },
  walletLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  walletLabel: { fontSize: 11, fontWeight: '800', color: '#BAE6FD', letterSpacing: 0.8 },
  coveragePill: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill
  },
  coverageText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  walletAmount: {
    fontSize: 34,
    fontWeight: '900',
    color: '#FFFFFF',
    fontVariant: ['tabular-nums']
  },
  walletAmountCompact: {
    fontSize: 28
  },
  walletActions: { flexDirection: 'row' },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: radii.md,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center'
  },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  heading: { fontSize: 18, fontWeight: '800', color: colors.text },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  muted: { fontSize: 12, color: colors.textMuted },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm, marginTop: 4 },
  flex1: { flex: 1 },
  deliveryList: { gap: 6, paddingVertical: 4 },
  deliveryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surfaceAlt,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: radii.sm
  },
  itemName: { fontSize: 14, fontWeight: '700', color: colors.text, flex: 1 },
  emptyDeliveryText: { fontSize: 13, color: colors.textMuted, paddingVertical: 8 },
  progressCaption: { fontSize: 13, fontWeight: '600', color: colors.text },
  milestoneGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: 4 },
  milestonePill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexGrow: 1,
    minWidth: 96,
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border
  },
  milestonePillEarned: {
    backgroundColor: colors.successBg,
    borderColor: '#86EFAC'
  },
  milestoneText: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  milestoneTextEarned: { color: colors.success },
  notifTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  notifBody: { fontSize: 13, color: colors.textMuted, lineHeight: 18 }
});
