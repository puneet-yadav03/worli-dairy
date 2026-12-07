import { create } from 'zustand';

interface OfflineState {
  isConnected: boolean;
  pendingCount: number;
  syncedCount: number;
  rejectedCount: number;
  isSyncing: boolean;
  lastSyncedAt: string | null;
  setConnected: (connected: boolean) => void;
  setCounts: (counts: { pending: number; synced: number; rejected: number }) => void;
  setSyncing: (syncing: boolean) => void;
  setLastSyncedAt: (iso: string | null) => void;
}

export const useOfflineStore = create<OfflineState>((set) => ({
  isConnected: true,
  pendingCount: 0,
  syncedCount: 0,
  rejectedCount: 0,
  isSyncing: false,
  lastSyncedAt: null,
  setConnected: (isConnected) => set({ isConnected }),
  setCounts: ({ pending, synced, rejected }) =>
    set({ pendingCount: pending, syncedCount: synced, rejectedCount: rejected }),
  setSyncing: (isSyncing) => set({ isSyncing }),
  setLastSyncedAt: (lastSyncedAt) => set({ lastSyncedAt })
}));
