import NetInfo from '@react-native-community/netinfo';
import { AppState } from 'react-native';
import { supabase } from '@/shared/lib/supabase';
import { useOfflineStore } from '@/shared/state/offlineStore';
import { refreshOfflineCounts, RiderActionPayload } from './outbox';
import { offlineDb } from './sqlite';
import { refreshTimeAnchor } from './timeAnchor';

let syncInFlight = false;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let onSyncCompleteCallback: (() => void) | null = null;

export function setOnSyncComplete(cb: (() => void) | null) {
  onSyncCompleteCallback = cb;
}

export async function flushOutbox(): Promise<void> {
  if (syncInFlight) return;
  const store = useOfflineStore.getState();
  const pending = offlineDb.listPendingOutbox();
  refreshOfflineCounts();
  if (pending.length === 0) return;

  syncInFlight = true;
  store.setSyncing(true);
  let maxAttempts = 0;
  let hadNetworkFailure = false;

  try {
    for (const row of pending) {
      const payload = JSON.parse(row.payload) as RiderActionPayload;
      try {
        const { data, error } = await supabase.rpc('sync_rider_action', {
          p_event_id: payload.event_id,
          p_order_id: payload.order_id,
          p_action: payload.action,
          p_reason: payload.reason,
          p_lat: payload.lat,
          p_lng: payload.lng,
          p_accuracy_m: payload.accuracy_m,
          p_anchor_id: payload.anchor_id,
          p_elapsed_ms: payload.elapsed_ms,
          p_client_created_at: payload.client_created_at
        });

        if (error) {
          hadNetworkFailure = true;
          offlineDb.updateOutboxStatus(row.event_id, 'pending', null, error.message, true);
          maxAttempts = Math.max(maxAttempts, row.attempts + 1);
          break;
        }

        const result = String(data?.result ?? 'rejected');
        const code = data?.code ? String(data.code) : null;

        if (result === 'applied' || result === 'duplicate') {
          offlineDb.updateOutboxStatus(row.event_id, 'synced', code ?? 'OK', null, true);
        } else {
          offlineDb.updateOutboxStatus(
            row.event_id,
            'rejected',
            code ?? 'REJECTED',
            `Server rejected: ${code ?? 'unknown'}`,
            true
          );
        }
      } catch (err) {
        hadNetworkFailure = true;
        const msg = err instanceof Error ? err.message : 'Network error';
        offlineDb.updateOutboxStatus(row.event_id, 'pending', null, msg, true);
        maxAttempts = Math.max(maxAttempts, row.attempts + 1);
        break;
      }
    }

    if (!hadNetworkFailure) {
      await refreshTimeAnchor().catch(() => null);
      store.setLastSyncedAt(new Date().toISOString());
    }
  } finally {
    syncInFlight = false;
    store.setSyncing(false);
    refreshOfflineCounts();
    onSyncCompleteCallback?.();

    if (hadNetworkFailure) {
      if (retryTimer) clearTimeout(retryTimer);
      const delayMs = Math.min(60_000, 2000 * Math.pow(2, Math.min(maxAttempts, 5)));
      retryTimer = setTimeout(() => {
        void flushOutbox();
      }, delayMs);
    }
  }
}

export function startRiderSyncListeners(): () => void {
  refreshOfflineCounts();

  const unsubNet = NetInfo.addEventListener((state) => {
    const connected = Boolean(state.isConnected && state.isInternetReachable !== false);
    useOfflineStore.getState().setConnected(connected);
    if (connected) {
      void flushOutbox();
    }
  });

  const subApp = AppState.addEventListener('change', (nextState) => {
    if (nextState === 'active') {
      void flushOutbox();
    }
  });

  const interval = setInterval(() => {
    void flushOutbox();
  }, 30_000);

  return () => {
    unsubNet();
    subApp.remove();
    clearInterval(interval);
    if (retryTimer) clearTimeout(retryTimer);
  };
}
