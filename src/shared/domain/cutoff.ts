import { addDaysToDateStr, toIstParts } from '@/shared/lib/time';

/**
 * UI-hint only. Authoritative earliest_editable_date lives in Postgres.
 */
export function earliestEditableDateIst(nowUtc: Date | string, cutoffHHMM = '20:00'): string {
  const ist = toIstParts(nowUtc);
  const [cHour = 20, cMin = 0] = cutoffHHMM.split(':').map(Number);
  const nowMinutes = ist.hours * 60 + ist.minutes;
  const cutoffMinutes = cHour * 60 + cMin;
  // Strictly before cutoff -> tomorrow (+1); at or after cutoff -> day after (+2)
  const delta = nowMinutes < cutoffMinutes ? 1 : 2;
  return addDaysToDateStr(ist.dateStr, delta);
}
