import { Session } from '@supabase/supabase-js';
import { create } from 'zustand';
import { Profile } from '@/shared/types/database';

interface AuthState {
  session: Session | null;
  profile: Profile | null;
  isHydrated: boolean;
  deviceId: string;
  setSessionAndProfile: (session: Session | null, profile: Profile | null) => void;
  setProfile: (profile: Profile | null) => void;
  setHydrated: (hydrated: boolean) => void;
  setDeviceId: (deviceId: string) => void;
  clear: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  session: null,
  profile: null,
  isHydrated: false,
  deviceId: 'web-device',
  setSessionAndProfile: (session, profile) => set({ session, profile }),
  setProfile: (profile) => set({ profile }),
  setHydrated: (isHydrated) => set({ isHydrated }),
  setDeviceId: (deviceId) => set({ deviceId }),
  clear: () => set({ session: null, profile: null })
}));
