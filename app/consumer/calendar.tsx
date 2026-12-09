import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useDeliveryCalendar } from '@/features/deliveries/hooks/useCalendar';
import { CalendarDay } from '@/features/deliveries/schemas/calendarSchemas';
import { formatPaise } from '@/shared/lib/money';
import { formatIstDateLabel, todayIstDateStr } from '@/shared/lib/time';
import { Badge, Button, Card, LoadingView, PageHeader, Screen } from '@/shared/ui/Primitives';
import { colors, radii, spacing } from '@/shared/ui/theme';

function shiftMonth(yyyyMm: string, delta: number): string {
  const [y = 2026, m = 12] = yyyyMm.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

const STATUS_STYLE: Record<CalendarDay['status'], { bg: string; fg: string; label: string }> = {
  delivered: { bg: colors.successBg, fg: colors.success, label: 'Delivered' },
  not_delivered: { bg: colors.dangerBg, fg: colors.danger, label: 'Not Delivered' },
  scheduled: { bg: colors.infoBg, fg: colors.info, label: 'Scheduled' },
  paused: { bg: colors.warningBg, fg: colors.warning, label: 'Paused' },
  skipped: { bg: colors.surfaceMuted, fg: colors.textMuted, label: 'Skipped' },
  none: { bg: colors.surface, fg: '#94A3B8', label: 'No Delivery' }
};

export default function ConsumerCalendarScreen() {
  const { width } = useWindowDimensions();
  const isCompact = width < 380;
  const today = todayIstDateStr();
  const initialMonth = today.slice(0, 7);
  const [month, setMonth] = useState(initialMonth);
  const [selectedDay, setSelectedDay] = useState<CalendarDay | null>(null);
  const { data, isLoading } = useDeliveryCalendar(month);

  if (isLoading) return <LoadingView label="Loading delivery calendar..." />;

  const days = data?.days ?? [];
  const firstParts = `${month}-01`.split('-').map(Number);
  const firstDow = new Date(Date.UTC(firstParts[0] ?? 2026, (firstParts[1] ?? 1) - 1, 1)).getUTCDay();
  const leadingBlanks = firstDow === 0 ? 6 : firstDow - 1;

  return (
    <Screen maxWidth={720}>
      <PageHeader
        title="Delivery Calendar"
        subtitle="Tap any date to inspect items, charges, or skip status"
      />

      <Card>
        <View style={styles.monthHeader}>
          <Button
            label="Prev"
            leftIcon="chevron-back"
            size="sm"
            variant="secondary"
            onPress={() => setMonth((m) => shiftMonth(m, -1))}
          />
          <Text style={styles.monthTitle}>{month}</Text>
          <Button
            label="Next"
            leftIcon="chevron-forward"
            size="sm"
            variant="secondary"
            onPress={() => setMonth((m) => shiftMonth(m, 1))}
          />
        </View>

        <View style={styles.legendRow}>
          {(['delivered', 'scheduled', 'skipped', 'paused', 'not_delivered'] as const).map((s) => (
            <View key={s} style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: STATUS_STYLE[s].fg }]} />
              <Text style={styles.legendLabel}>{STATUS_STYLE[s].label}</Text>
            </View>
          ))}
        </View>

        <View style={styles.weekHeader}>
          {(isCompact ? ['M', 'T', 'W', 'T', 'F', 'S', 'S'] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']).map((d, idx) => (
            <Text key={idx} style={styles.weekLabel}>
              {d}
            </Text>
          ))}
        </View>

        <View style={styles.grid}>
          {Array.from({ length: leadingBlanks }).map((_, i) => (
            <View key={`b-${i}`} style={[styles.cellBlank, isCompact && styles.cellCompact]} />
          ))}
          {days.map((day) => {
            const st = STATUS_STYLE[day.status];
            const dayNum = Number(day.date.slice(-2));
            const isSel = selectedDay?.date === day.date;
            const isToday = day.date === today;
            return (
              <Pressable
                key={day.date}
                onPress={() => setSelectedDay(day)}
                style={[
                  styles.cell,
                  isCompact && styles.cellCompact,
                  {
                    backgroundColor: st.bg,
                    borderColor: isSel ? colors.primary : isToday ? colors.accent : colors.border,
                    borderWidth: isSel || isToday ? 2 : 1
                  }
                ]}
              >
                <Text style={[styles.cellNum, { color: st.fg }]}>{dayNum}</Text>
                {day.status !== 'none' ? <View style={[styles.dot, { backgroundColor: st.fg }]} /> : null}
              </Pressable>
            );
          })}
        </View>
      </Card>

      {selectedDay ? (
        <Card accentColor={STATUS_STYLE[selectedDay.status].fg}>
          <View style={styles.between}>
            <View>
              <Text style={styles.detailTitle}>{formatIstDateLabel(selectedDay.date)}</Text>
              <Text style={styles.muted}>{selectedDay.date}</Text>
            </View>
            <Badge
              label={STATUS_STYLE[selectedDay.status].label}
              tone={
                selectedDay.status === 'delivered'
                  ? 'success'
                  : selectedDay.status === 'not_delivered'
                    ? 'danger'
                    : selectedDay.status === 'paused'
                      ? 'warning'
                      : 'info'
              }
            />
          </View>
          {selectedDay.failure_reason ? (
            <Text style={styles.reason}>Reason: {selectedDay.failure_reason.replace(/_/g, ' ')}</Text>
          ) : null}
          {selectedDay.items.length === 0 ? (
            <Text style={styles.muted}>No items on this day.</Text>
          ) : (
            <View style={styles.itemList}>
              {selectedDay.items.map((it, idx) => (
                <View key={idx} style={styles.itemRow}>
                  <Ionicons name="water-outline" size={14} color={colors.primary} />
                  <Text style={styles.itemLine}>
                    {it.product_name} ({it.unit_label}) × {it.quantity}
                  </Text>
                  <Badge label={it.source} tone="neutral" />
                </View>
              ))}
            </View>
          )}
          {selectedDay.gross_paise > 0 ? (
            <Text style={styles.chargeLine}>
              Charged: {formatPaise(selectedDay.gross_paise - selectedDay.discount_paise)}
              {selectedDay.discount_paise > 0
                ? ` (saved ${formatPaise(selectedDay.discount_paise)})`
                : ''}
            </Text>
          ) : null}
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  monthHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  monthTitle: { fontSize: 19, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
  legendRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginVertical: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendLabel: { fontSize: 11, fontWeight: '600', color: colors.textMuted },
  weekHeader: { flexDirection: 'row', marginTop: 8 },
  weekLabel: { width: '14.28%', textAlign: 'center', fontSize: 11, fontWeight: '700', color: colors.textMuted },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 },
  cellBlank: { width: '14.28%', height: 48 },
  cell: {
    width: '13.28%',
    margin: '0.5%',
    height: 46,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2
  },
  cellCompact: {
    height: 38
  },
  cellNum: { fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
  dot: { width: 5, height: 5, borderRadius: 2.5 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  detailTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  reason: { fontSize: 13, fontWeight: '700', color: colors.danger },
  itemList: { gap: spacing.xs, marginTop: 4 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  itemLine: { fontSize: 14, fontWeight: '600', color: colors.text, flex: 1 },
  chargeLine: { fontSize: 13, fontWeight: '700', color: colors.primary, marginTop: 4 },
  muted: { fontSize: 12, color: colors.textMuted }
});
