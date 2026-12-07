import { requireOptionalNativeModule } from 'expo-modules-core';

interface NativeMonotonicClock {
  getElapsedRealtimeMs: () => number;
}

let cachedNative: NativeMonotonicClock | null | undefined;

function getNativeModule(): NativeMonotonicClock | null {
  if (cachedNative !== undefined) return cachedNative;
  try {
    cachedNative = requireOptionalNativeModule<NativeMonotonicClock>('MonotonicClock');
  } catch {
    cachedNative = null;
  }
  return cachedNative;
}

export interface MonotonicReading {
  elapsedMs: number;
  isWeakFallback: boolean;
}

/**
 * Returns monotonic milliseconds since boot (Android SystemClock.elapsedRealtime,
 * counts deep sleep, resets on reboot). Falls back to performance.now() on web.
 */
export function getMonotonicMs(): MonotonicReading {
  const nativeMod = getNativeModule();
  if (nativeMod && typeof nativeMod.getElapsedRealtimeMs === 'function') {
    return {
      elapsedMs: nativeMod.getElapsedRealtimeMs(),
      isWeakFallback: false
    };
  }
  const perfNow = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    elapsedMs: perfNow,
    isWeakFallback: true
  };
}
