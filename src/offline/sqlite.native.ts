import * as SQLite from 'expo-sqlite';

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

let dbInstance: SQLite.SQLiteDatabase | null = null;

function getDb(): SQLite.SQLiteDatabase {
  if (!dbInstance) {
    dbInstance = SQLite.openDatabaseSync('worli_rider.db');
    dbInstance.execSync(`
      CREATE TABLE IF NOT EXISTS outbox (
        event_id TEXT PRIMARY KEY NOT NULL,
        order_id TEXT NOT NULL,
        action TEXT NOT NULL,
        payload TEXT NOT NULL,
        status TEXT NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        result_code TEXT,
        error_message TEXT,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS route_cache (
        cache_key TEXT PRIMARY KEY NOT NULL,
        payload TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS kv_store (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL
      );
    `);
  }
  return dbInstance;
}

export const offlineDb = {
  insertOutbox(row: OutboxRow): void {
    const db = getDb();
    db.runSync(
      `INSERT OR IGNORE INTO outbox (event_id, order_id, action, payload, status, attempts, result_code, error_message, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        row.event_id,
        row.order_id,
        row.action,
        row.payload,
        row.status,
        row.attempts,
        row.result_code,
        row.error_message,
        row.created_at
      ]
    );
  },

  listOutbox(): OutboxRow[] {
    const db = getDb();
    return db.getAllSync<OutboxRow>(`SELECT * FROM outbox ORDER BY created_at ASC`);
  },

  listPendingOutbox(): OutboxRow[] {
    const db = getDb();
    return db.getAllSync<OutboxRow>(
      `SELECT * FROM outbox WHERE status = 'pending' ORDER BY created_at ASC`
    );
  },

  updateOutboxStatus(
    eventId: string,
    status: 'pending' | 'synced' | 'rejected',
    resultCode: string | null,
    errorMessage: string | null,
    incrementAttempt = false
  ): void {
    const db = getDb();
    db.runSync(
      `UPDATE outbox
       SET status = ?,
           result_code = ?,
           error_message = ?,
           attempts = attempts + ?
       WHERE event_id = ?`,
      [status, resultCode, errorMessage, incrementAttempt ? 1 : 0, eventId]
    );
  },

  getOutboxCounts(): { pending: number; synced: number; rejected: number } {
    const db = getDb();
    const rows = db.getAllSync<{ status: string; cnt: number }>(
      `SELECT status, COUNT(*) as cnt FROM outbox GROUP BY status`
    );
    const counts = { pending: 0, synced: 0, rejected: 0 };
    for (const r of rows) {
      if (r.status === 'pending') counts.pending = r.cnt;
      if (r.status === 'synced') counts.synced = r.cnt;
      if (r.status === 'rejected') counts.rejected = r.cnt;
    }
    return counts;
  },

  setCache(cacheKey: string, payload: string): void {
    const db = getDb();
    db.runSync(
      `INSERT OR REPLACE INTO route_cache (cache_key, payload, updated_at) VALUES (?, ?, ?)`,
      [cacheKey, payload, new Date().toISOString()]
    );
  },

  getCache(cacheKey: string): string | null {
    const db = getDb();
    const row = db.getFirstSync<{ payload: string }>(
      `SELECT payload FROM route_cache WHERE cache_key = ?`,
      [cacheKey]
    );
    return row?.payload ?? null;
  },

  setKv(key: string, value: string): void {
    const db = getDb();
    db.runSync(`INSERT OR REPLACE INTO kv_store (key, value) VALUES (?, ?)`, [key, value]);
  },

  getKv(key: string): string | null {
    const db = getDb();
    const row = db.getFirstSync<{ value: string }>(`SELECT value FROM kv_store WHERE key = ?`, [key]);
    return row?.value ?? null;
  }
};
