import * as Crypto from 'expo-crypto';
import { useOfflineStore } from '@/shared/state/offlineStore';
import { offlineDb, OutboxRow } from './sqlite';
import { getAnchorProofNow } from './timeAnchor';

export interface RiderActionPayload {
  event_id: string;
  order_id: string;
  action: 'delivered' | 'not_delivered';
  reason: string | null;
  lat: number | null;
  lng: number | null;
  accuracy_m: number | null;
  anchor_id: string | null;
  elapsed_ms: number | null;
  client_created_at: string;
}

export function refreshOfflineCounts() {
  useOfflineStore.getState().setCounts(offlineDb.getOutboxCounts());
}

export function enqueueRiderAction(input: {
  orderId: string;
  action: 'delivered' | 'not_delivered';
  reason?: string | null;
  lat?: number | null;
  lng?: number | null;
  accuracyM?: number | null;
}): OutboxRow {
  const eventId = Crypto.randomUUID();
  const { anchorId, elapsedMs } = getAnchorProofNow();
  const createdAt = new Date().toISOString();

  const payload: RiderActionPayload = {
    event_id: eventId,
    order_id: input.orderId,
    action: input.action,
    reason: input.reason ?? null,
    lat: input.lat ?? null,
    lng: input.lng ?? null,
    accuracy_m: input.accuracyM ?? null,
    anchor_id: anchorId,
    elapsed_ms: elapsedMs,
    client_created_at: createdAt
  };

  const row: OutboxRow = {
    event_id: eventId,
    order_id: input.orderId,
    action: input.action,
    payload: JSON.stringify(payload),
    status: 'pending',
    attempts: 0,
    result_code: null,
    error_message: null,
    created_at: createdAt
  };

  offlineDb.insertOutbox(row);
  refreshOfflineCounts();
  return row;
}

export function getOutboxEvents(): OutboxRow[] {
  return offlineDb.listOutbox();
}

export function getPendingMapByOrder(): Record<string, OutboxRow> {
  const map: Record<string, OutboxRow> = {};
  for (const row of offlineDb.listOutbox()) {
    if (row.status === 'pending' || row.status === 'rejected') {
      map[row.order_id] = row;
    }
  }
  return map;
}
