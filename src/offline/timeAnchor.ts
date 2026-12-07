import { getMonotonicMs } from '../../modules/monotonic-clock/src';
import { supabase } from '@/shared/lib/supabase';
import { offlineDb } from './sqlite';

const ANCHOR_KV_KEY = 'rider_time_anchor';

export interface StoredTimeAnchor {
  anchor_id: string;
  server_time: string;
  mono_at_anchor: number;
  is_weak_fallback: boolean;
}

export async function refreshTimeAnchor(): Promise<StoredTimeAnchor | null> {
  const { data, error } = await supabase.rpc('issue_time_anchor');
  if (error || !data?.anchor_id || !data?.server_time) {
    return null;
  }
  const reading = getMonotonicMs();
  const stored: StoredTimeAnchor = {
    anchor_id: String(data.anchor_id),
    server_time: String(data.server_time),
    mono_at_anchor: reading.elapsedMs,
    is_weak_fallback: reading.isWeakFallback
  };
  offlineDb.setKv(ANCHOR_KV_KEY, JSON.stringify(stored));
  return stored;
}

export function getStoredTimeAnchor(): StoredTimeAnchor | null {
  const raw = offlineDb.getKv(ANCHOR_KV_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredTimeAnchor;
  } catch {
    return null;
  }
}

export function getAnchorProofNow(): { anchorId: string | null; elapsedMs: number | null } {
  const anchor = getStoredTimeAnchor();
  if (!anchor) return { anchorId: null, elapsedMs: null };
  const reading = getMonotonicMs();
  const elapsed = Math.round(reading.elapsedMs - anchor.mono_at_anchor);
  if (!Number.isFinite(elapsed) || elapsed < 0) {
    // Monotonic clock reset (device reboot) -> unverifiable
    return { anchorId: anchor.anchor_id, elapsedMs: null };
  }
  return { anchorId: anchor.anchor_id, elapsedMs: elapsed };
}
