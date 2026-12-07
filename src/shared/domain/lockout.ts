import { istDateTimeToUtcMs } from '@/shared/lib/time';

export interface LockoutEvalInput {
  deliveryDate: string; // YYYY-MM-DD
  lockoutTime: string; // HH:MM
  receivedAtUtc: string | Date;
  anchorServerTimeUtc: string | Date | null;
  elapsedMs: number | null;
  syncGraceMinutes: number;
  anchorMaxAgeMinutes: number;
}

export interface LockoutEvalResult {
  allowed: boolean;
  verification: 'online' | 'anchored' | null;
  code: 'OK' | 'LOCKED_OUT' | 'UNVERIFIED_TIME' | 'GRACE_EXPIRED';
  estEventTimeMs: number | null;
}

/**
 * UI-hint mirror of server sync_rider_action time-lockout evaluation.
 */
export function evaluateDeliveryTiming(input: LockoutEvalInput): LockoutEvalResult {
  const lockoutMs = istDateTimeToUtcMs(input.deliveryDate, input.lockoutTime);
  const receivedMs =
    typeof input.receivedAtUtc === 'string'
      ? Date.parse(input.receivedAtUtc)
      : input.receivedAtUtc.getTime();

  if (receivedMs < lockoutMs) {
    return {
      allowed: true,
      verification: 'online',
      code: 'OK',
      estEventTimeMs: receivedMs
    };
  }

  const graceDeadlineMs = lockoutMs + input.syncGraceMinutes * 60_000;
  if (receivedMs > graceDeadlineMs) {
    return {
      allowed: false,
      verification: null,
      code: 'GRACE_EXPIRED',
      estEventTimeMs: null
    };
  }

  if (!input.anchorServerTimeUtc && input.elapsedMs === null) {
    return {
      allowed: false,
      verification: null,
      code: 'LOCKED_OUT',
      estEventTimeMs: null
    };
  }

  if (
    !input.anchorServerTimeUtc ||
    input.elapsedMs === null ||
    !Number.isFinite(input.elapsedMs) ||
    input.elapsedMs < 0
  ) {
    return {
      allowed: false,
      verification: null,
      code: 'UNVERIFIED_TIME',
      estEventTimeMs: null
    };
  }

  if (input.elapsedMs > input.anchorMaxAgeMinutes * 60_000) {
    return {
      allowed: false,
      verification: null,
      code: 'UNVERIFIED_TIME',
      estEventTimeMs: null
    };
  }

  const anchorMs =
    typeof input.anchorServerTimeUtc === 'string'
      ? Date.parse(input.anchorServerTimeUtc)
      : input.anchorServerTimeUtc.getTime();
  const estMs = anchorMs + input.elapsedMs;

  if (estMs > receivedMs + 60_000) {
    return {
      allowed: false,
      verification: null,
      code: 'UNVERIFIED_TIME',
      estEventTimeMs: estMs
    };
  }

  if (estMs > lockoutMs) {
    return {
      allowed: false,
      verification: null,
      code: 'LOCKED_OUT',
      estEventTimeMs: estMs
    };
  }

  return {
    allowed: true,
    verification: 'anchored',
    code: 'OK',
    estEventTimeMs: estMs
  };
}
