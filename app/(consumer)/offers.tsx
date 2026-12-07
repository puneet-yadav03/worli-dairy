import { useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useActiveOffers } from '@/features/offers/hooks/useOffers';
import { formatPaise } from '@/shared/lib/money';
import { Badge, Button, Card, EmptyState, LoadingView, Screen } from '@/shared/ui/Primitives';
import { colors } from '@/shared/ui/theme';

export default function ConsumerOffersScreen() {
  const router = useRouter();
  const { data: offers, isLoading } = useActiveOffers();

  if (isLoading) return <LoadingView label="Loading offers..." />;

  return (
    <Screen>
      {(offers ?? []).length === 0 ? (
        <EmptyState title="No active offers" message="Check back soon for milk and wallet rewards." />
      ) : (
        offers?.map((offer) => {
          const isIntro = offer.type === 'intro_price';
          const daysLimit = Number(offer.config.days ?? 7);
          const minRecharge = Number(offer.config.min_recharge_paise ?? 200000);
          const bonus = Number(offer.config.bonus_paise ?? 10000);

          return (
            <Card key={offer.id}>
              <View style={styles.between}>
                <Text style={styles.title}>{offer.name}</Text>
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
                  Recharge {formatPaise(minRecharge)} or more and get {formatPaise(bonus)} instant wallet bonus.
                </Text>
              )}

              <Text style={styles.meta}>
                {isIntro
                  ? offer.enrolled
                    ? `Enrolled · ${offer.redemptions_used}/${daysLimit} delivered days used`
                    : 'Auto-applies on your first eligible milk subscription delivery'
                  : `Used ${offer.redemptions_used}/${offer.usage_limit_per_customer} times`}
              </Text>

              <Button
                label={isIntro ? 'Browse Milk Plans' : 'Recharge Wallet'}
                variant="outline"
                onPress={() => router.push(isIntro ? '/(consumer)/subscriptions' : '/(consumer)/wallet')}
              />
            </Card>
          );
        })
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { fontSize: 16, fontWeight: '800', color: colors.text, flex: 1 },
  desc: { fontSize: 14, color: colors.text, lineHeight: 20 },
  meta: { fontSize: 12, color: colors.textMuted }
});
