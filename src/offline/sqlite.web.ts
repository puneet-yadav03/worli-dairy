export interface OutboxRow {
  event_id: string;
  order_id: string;
  action: 'delivered' | 'not_delivered';
  payload: string;
  status: 'pending' | 'synced' | 'rejected';
  attempts: number;
  result_code: string | null;
  error_message: string | null;
  created_at: string;
}

const OUTBOX_KEY = 'worli_web_outbox';
const CACHE_PREFIX = 'worli_web_cache:';
const KV_PREFIX = 'worli_web_kv:';

function readOutbox(): OutboxRow[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(OUTBOX_KEY);
    return raw ? (JSON.parse(raw) as OutboxRow[]) : [];
  } catch {
    return [];
  }
}

function writeOutbox(rows: OutboxRow[]) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(OUTBOX_KEY, JSON.stringify(rows));
}

export const offlineDb = {
  insertOutbox(row: OutboxRow): void {
    const rows = readOutbox();
    if (!rows.some((r) => r.event_id === row.event_id)) {
      rows.push(row);
      writeOutbox(rows);
    }
  },

  listOutbox(): OutboxRow[] {
    return readOutbox();
  },

  listPendingOutbox(): OutboxRow[] {
    return readOutbox().filter((r) => r.status === 'pending');
  },

  updateOutboxStatus(
    eventId: string,
    status: 'pending' | 'synced' | 'rejected',
    resultCode: string | null,
    errorMessage: string | null,
    incrementAttempt = false
  ): void {
    const rows = readOutbox().map((r) =>
      r.event_id === eventId
        ? {
            ...r,
            status,
            result_code: resultCode,
            error_message: errorMessage,
            attempts: r.attempts + (incrementAttempt ? 1 : 0)
          }
        : r
    );
    writeOutbox(rows);
  },

  getOutboxCounts(): { pending: number; synced: number; rejected: number } {
    const rows = readOutbox();
    return {
      pending: rows.filter((r) => r.status === 'pending').length,
      synced: rows.filter((r) => r.status === 'synced').length,
      rejected: rows.filter((r) => r.status === 'rejected').length
    };
  },

  setCache(cacheKey: string, payload: string): void {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(CACHE_PREFIX + cacheKey, payload);
    }
  },

  getCache(cacheKey: string): string | null {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(CACHE_PREFIX + cacheKey);
  },

  setKv(key: string, value: string): void {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(KV_PREFIX + key, value);
    }
  },

  getKv(key: string): string | null {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(KV_PREFIX + key);
  }
};
