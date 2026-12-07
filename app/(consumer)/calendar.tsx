import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useDeliveryCalendar } from '@/features/deliveries/hooks/useCalendar';
import { CalendarDay } from '@/features/deliveries/schemas/calendarSchemas';
import { formatPaise } from '@/shared/lib/money';
import { todayIstDateStr } from '@/shared/lib/time';
import { Badge, Button, Card, LoadingView, Screen } from '@/shared/ui/Primitives';
import { colors } from '@/shared/ui/theme';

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
  skipped: { bg: colors.surfaceAlt, fg: colors.textMuted, label: 'Skipped' },
  none: { bg: '#FFFFFF', fg: '#94A3B8', label: 'No Delivery' }
};

export default function ConsumerCalendarScreen() {
  const initialMonth = todayIstDateStr().slice(0, 7);
  const [month, setMonth] = useState(initialMonth);
  const [selectedDay, setSelectedDay] = useState<CalendarDay | null>(null);
  const { data, isLoading } = useDeliveryCalendar(month);

  if (isLoading) return <LoadingView label="Loading delivery calendar..." />;

  const days = data?.days ?? [];
  const firstParts = `${month}-01`.split('-').map(Number);
  const firstDow = new Date(Date.UTC(firstParts[0] ?? 2026, (firstParts[1] ?? 1) - 1, 1)).getUTCDay();
  const leadingBlanks = firstDow === 0 ? 6 : firstDow - 1; // Mon=0 .. Sun=6

  return (
    <Screen>
      <Card>
        <View style={styles.monthHeader}>
          <Button label="‹ Prev" size="sm" variant="secondary" onPress={() => setMonth((m) => shiftMonth(m, -1))} />
          <Text style={styles.monthTitle}>{month}</Text>
          <Button label="Next ›" size="sm" variant="secondary" onPress={() => setMonth((m) => shiftMonth(m, 1))} />
        </View>

        <View style={styles.legendRow}>
          {(['delivered', 'scheduled', 'skipped', 'paused', 'not_delivered'] as const).map((s) => (
            <View key={s} style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: STATUS_STYLE[s].bg, borderColor: STATUS_STYLE[s].fg }]} />
              <Text style={styles.legendLabel}>{STATUS_STYLE[s].label}</Text>
            </View>
          ))}
        </View>

        <View style={styles.weekHeader}>
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, idx) => (
            <Text key={idx} style={styles.weekLabel}>
              {d}
            </Text>
          ))}
        </View>

        <View style={styles.grid}>
          {Array.from({ length: leadingBlanks }).map((_, i) => (
            <View key={`b-${i}`} style={styles.cellBlank} />
          ))}
          {days.map((day) => {
            const st = STATUS_STYLE[day.status];
            const dayNum = Number(day.date.slice(-2));
            const isSel = selectedDay?.date === day.date;
            return (
              <Pressable
                key={day.date}
                onPress={() => setSelectedDay(day)}
                style={[
                  styles.cell,
                  { backgroundColor: st.bg, borderColor: isSel ? colors.primary : colors.border }
                ]}
              >
                <Text style={[styles.cellNum, { color: st.fg }]}>{dayNum}</Text>
              </Pressable>
            );
          })}
        </View>
      </Card>

      {selectedDay ? (
        <Card>
          <View style={styles.between}>
            <Text style={styles.detailTitle}>{selectedDay.date}</Text>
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
            selectedDay.items.map((it, idx) => (
              <Text key={idx} style={styles.itemLine}>
                • {it.product_name} ({it.unit_label}) × {it.quantity} [{it.source}]
              </Text>
            ))
          )}
          {selectedDay.gross_paise > 0 ? (
            <Text style={styles.muted}>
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
  monthTitle: { fontSize: 18, fontWeight: '800', color: colors.text },
  legendRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginVertical: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendDot: { width: 10, height: 10, borderRadius: 5, borderWidth: 1 },
  legendLabel: { fontSize: 11, color: colors.textMuted },
  weekHeader: { flexDirection: 'row', marginTop: 8 },
  weekLabel: { width: '14.28%', textAlign: 'center', fontSize: 12, fontWeight: '700', color: colors.textMuted },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cellBlank: { width: '14.28%', height: 42 },
  cell: {
    width: '13.28%',
    margin: '0.5%',
    height: 40,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  cellNum: { fontSize: 13, fontWeight: '700' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  detailTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  reason: { fontSize: 13, fontWeight: '600', color: colors.danger },
  itemLine: { fontSize: 14, color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted }
});
