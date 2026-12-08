import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useActiveOffers } from '@/features/offers/hooks/useOffers';
import { formatPaise } from '@/shared/lib/money';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  LoadingView,
  PageHeader,
  ProgressBar,
  Screen
} from '@/shared/ui/Primitives';
import { colors, radii, spacing } from '@/shared/ui/theme';

export default function ConsumerOffersScreen() {
  const router = useRouter();
  const { data: offers, isLoading } = useActiveOffers();

  if (isLoading) return <LoadingView label="Loading offers..." />;

  return (
    <Screen>
      <PageHeader
        title="Offers & Savings"
        subtitle="Discounts are verified and credited automatically on the server"
      />

      {(offers ?? []).length === 0 ? (
        <EmptyState
          icon="pricetag-outline"
          title="No active offers"
          message="Check back soon for milk intro pricing and wallet bonuses."
        />
      ) : (
        offers?.map((offer) => {
          const isIntro = offer.type === 'intro_price';
          const daysLimit = Number(offer.config.days ?? 7);
          const minRecharge = Number(offer.config.min_recharge_paise ?? 200000);
          const bonus = Number(offer.config.bonus_paise ?? 10000);
          const maxCount = isIntro ? daysLimit : offer.usage_limit_per_customer;

          return (
            <Card key={offer.id} accentColor={isIntro ? colors.accent : colors.primary}>
              <View style={styles.between}>
                <View style={styles.rowCenter}>
                  <View
                    style={[
                      styles.iconWrap,
                      { backgroundColor: isIntro ? colors.accentBg : colors.primaryLight }
                    ]}
                  >
                    <Ionicons
                      name={isIntro ? 'sparkles' : 'gift'}
                      size={20}
                      color={isIntro ? colors.accent : colors.primary}
                    />
                  </View>
                  <Text style={styles.title}>{offer.name}</Text>
                </View>
                <Badge
                  label={isIntro ? 'Intro Offer' : 'Wallet Bonus'}
                  tone={isIntro ? 'success' : 'primary'}
                />
              </View>

              {isIntro ? (
                <Text style={styles.desc}>
                  Pay ₹{Number(offer.config.unit_price_paise ?? 100) / 100}/unit on up to{' '}
                  {Number(offer.config.max_units_per_day ?? 2)} milk units/day for your first {daysLimit}{' '}
                  delivered days.
                </Text>
              ) : (
                <Text style={styles.desc}>
                  Recharge {formatPaise(minRecharge)} or more and receive {formatPaise(bonus)} instant
                  wallet bonus.
                </Text>
              )}

              <ProgressBar
                progress={maxCount > 0 ? offer.redemptions_used / maxCount : 0}
                color={isIntro ? colors.accent : colors.primary}
              />

              <Text style={styles.meta}>
                {isIntro
                  ? offer.enrolled
                    ? `Enrolled · ${offer.redemptions_used} of ${daysLimit} delivered days used`
                    : 'Auto-applies on your first eligible milk delivery'
                  : `Used ${offer.redemptions_used} of ${offer.usage_limit_per_customer} times`}
              </Text>

              <Button
                label={isIntro ? 'Browse Milk Plans' : 'Recharge Wallet'}
                leftIcon={isIntro ? 'repeat-outline' : 'wallet-outline'}
                variant="outline"
                onPress={() => router.push(isIntro ? '/consumer/subscriptions' : '/consumer/wallet')}
              />
            </Card>
          );
        })
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flex: 1 },
  iconWrap: { width: 40, height: 40, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 16, fontWeight: '800', color: colors.text, flex: 1 },
  desc: { fontSize: 14, color: colors.text, lineHeight: 20 },
  meta: { fontSize: 12, fontWeight: '600', color: colors.textMuted }
});
