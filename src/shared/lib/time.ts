/**
 * Fixed Asia/Kolkata (+05:30) helpers. Never uses device local timezone.
 */
export const IST_OFFSET_MS = 330 * 60 * 1000;

export interface IstParts {
  year: number;
  month: number;
  day: number;
  hours: number;
  minutes: number;
  seconds: number;
  dateStr: string; // YYYY-MM-DD
  timeStr: string; // HH:MM:SS
  isoWeekday: number; // 1 (Mon) .. 7 (Sun)
}

export function toIstParts(input: Date | string | number): IstParts {
  const utcMs =
    typeof input === 'number'
      ? input
      : typeof input === 'string'
        ? Date.parse(input)
        : input.getTime();
  const ist = new Date(utcMs + IST_OFFSET_MS);
  const year = ist.getUTCFullYear();
  const month = ist.getUTCMonth() + 1;
  const day = ist.getUTCDate();
  const hours = ist.getUTCHours();
  const minutes = ist.getUTCMinutes();
  const seconds = ist.getUTCSeconds();
  const pad = (n: number) => String(n).padStart(2, '0');
  const dow = ist.getUTCDay();
  const isoWeekday = dow === 0 ? 7 : dow;
  return {
    year,
    month,
    day,
    hours,
    minutes,
    seconds,
    dateStr: `${year}-${pad(month)}-${pad(day)}`,
    timeStr: `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`,
    isoWeekday
  };
}

export function addDaysToDateStr(dateStr: string, days: number): string {
  const parts = dateStr.split('-').map(Number);
  const y = parts[0] ?? 2026;
  const m = parts[1] ?? 1;
  const d = parts[2] ?? 1;
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

export function diffDaysDateStr(a: string, b: string): number {
  const pa = a.split('-').map(Number);
  const pb = b.split('-').map(Number);
  const ta = Date.UTC(pa[0] ?? 2026, (pa[1] ?? 1) - 1, pa[2] ?? 1);
  const tb = Date.UTC(pb[0] ?? 2026, (pb[1] ?? 1) - 1, pb[2] ?? 1);
  return Math.round((ta - tb) / 86_400_000);
}

export function istDateTimeToUtcMs(dateStr: string, hhmm: string): number {
  const dp = dateStr.split('-').map(Number);
  const tp = hhmm.split(':').map(Number);
  const y = dp[0] ?? 2026;
  const m = dp[1] ?? 1;
  const d = dp[2] ?? 1;
  const hh = tp[0] ?? 0;
  const mm = tp[1] ?? 0;
  const ss = tp[2] ?? 0;
  return Date.UTC(y, m - 1, d, hh, mm, ss) - IST_OFFSET_MS;
}

export function formatTime12h(hhmm: string): string {
  const [hRaw, mRaw] = hhmm.split(':').map(Number);
  const h = hRaw ?? 0;
  const m = mRaw ?? 0;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function formatIstDateLabel(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(parts[0] ?? 2026, (parts[1] ?? 1) - 1, parts[2] ?? 1));
  return dt.toLocaleDateString('en-IN', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short'
  });
}

export function todayIstDateStr(now: Date = new Date()): string {
  return toIstParts(now).dateStr;
}
