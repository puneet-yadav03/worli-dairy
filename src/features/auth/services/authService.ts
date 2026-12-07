import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';
import { useAuthStore } from '@/shared/state/authStore';
import { authRepo } from '../repositories/authRepo';
import { OtpSchema, PhoneSchema } from '../schemas/authSchemas';

const DEVICE_ID_KEY = 'worli_device_id';

async function getOrCreateDeviceId(): Promise<string> {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const existing = window.localStorage.getItem(DEVICE_ID_KEY);
    if (existing) return existing;
    const generated = `web-${Crypto.randomUUID()}`;
    window.localStorage.setItem(DEVICE_ID_KEY, generated);
    return generated;
  }
  const existing = await AsyncStorage.getItem(DEVICE_ID_KEY);
  if (existing) return existing;
  const generated = `app-${Crypto.randomUUID()}`;
  await AsyncStorage.setItem(DEVICE_ID_KEY, generated);
  return generated;
}

export const authService = {
  async hydrate(): Promise<void> {
    const store = useAuthStore.getState();
    try {
      const deviceId = await getOrCreateDeviceId();
      store.setDeviceId(deviceId);
      const { session, profile } = await authRepo.fetchSessionAndProfile();
      store.setSessionAndProfile(session, profile);
    } catch {
      store.clear();
    } finally {
      store.setHydrated(true);
    }
  },

  async login(rawPhone: string, rawOtp: string) {
    const phone = PhoneSchema.parse(rawPhone);
    const otp = OtpSchema.parse(rawOtp);
    const deviceId = await getOrCreateDeviceId();
    useAuthStore.getState().setDeviceId(deviceId);

    const res = await authRepo.loginWithMockOtp(phone, otp, deviceId);
    const session = await authRepo.setSession(res.session.access_token, res.session.refresh_token);
    useAuthStore.getState().setSessionAndProfile(session, res.profile);
    return res.profile;
  },

  async logout(): Promise<void> {
    await authRepo.signOut();
    useAuthStore.getState().clear();
  }
};
