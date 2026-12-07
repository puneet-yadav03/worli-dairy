import { Platform } from 'react-native';
import type { RazorpayLaunchOptions, RazorpaySuccessPayload } from './RazorpayCheckout.native';

export type { RazorpayLaunchOptions, RazorpaySuccessPayload };

export async function openRazorpayCheckout(
  opts: RazorpayLaunchOptions
): Promise<RazorpaySuccessPayload> {
  if (Platform.OS === 'web') {
    const mod = await import('./RazorpayCheckout.web');
    return mod.openRazorpayCheckout(opts);
  }
  const mod = await import('./RazorpayCheckout.native');
  return mod.openRazorpayCheckout(opts);
}
