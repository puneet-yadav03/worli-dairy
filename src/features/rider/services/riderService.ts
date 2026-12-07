import * as Location from 'expo-location';
import { Linking } from 'react-native';
import { enqueueRiderAction } from '@/offline/outbox';
import { flushOutbox } from '@/offline/syncEngine';

const MAX_FIX_AGE_MS = 120_000;

export async function captureGpsProof(): Promise<{
  lat: number;
  lng: number;
  accuracyM: number | null;
}> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') {
    throw new Error('Location permission is required to mark Delivered.');
  }

  const lastKnown = await Location.getLastKnownPositionAsync({
    maxAge: MAX_FIX_AGE_MS,
    requiredAccuracy: 200
  });
  if (lastKnown && Date.now() - lastKnown.timestamp <= MAX_FIX_AGE_MS) {
    return {
      lat: lastKnown.coords.latitude,
      lng: lastKnown.coords.longitude,
      accuracyM: lastKnown.coords.accuracy ?? null
    };
  }

  const fresh = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Balanced
  });
  if (Date.now() - fresh.timestamp > MAX_FIX_AGE_MS) {
    throw new Error('GPS fix is older than 2 minutes. Move to open sky and retry.');
  }
  return {
    lat: fresh.coords.latitude,
    lng: fresh.coords.longitude,
    accuracyM: fresh.coords.accuracy ?? null
  };
}

export async function submitDeliveredAction(orderId: string) {
  const gps = await captureGpsProof();
  const row = enqueueRiderAction({
    orderId,
    action: 'delivered',
    lat: gps.lat,
    lng: gps.lng,
    accuracyM: gps.accuracyM
  });
  void flushOutbox();
  return row;
}

export function submitNotDeliveredAction(
  orderId: string,
  reason: 'customer_unavailable' | 'gate_locked' | 'address_not_found'
) {
  const row = enqueueRiderAction({
    orderId,
    action: 'not_delivered',
    reason
  });
  void flushOutbox();
  return row;
}

export async function openGoogleMapsNavigation(lat: number, lng: number) {
  const url = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  await Linking.openURL(url);
}
