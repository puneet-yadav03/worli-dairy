export interface RazorpayLaunchOptions {
  keyId: string;
  orderId: string;
  amountPaise: number;
  customerName: string;
  customerPhone: string;
}

export interface RazorpaySuccessPayload {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export async function openRazorpayCheckout(
  opts: RazorpayLaunchOptions
): Promise<RazorpaySuccessPayload> {
  // Dynamic import so web bundles never evaluate react-native-razorpay native module
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const RazorpayCheckout = require('react-native-razorpay').default;
  const res = await RazorpayCheckout.open({
    description: 'Worli Dairy Wallet Recharge',
    currency: 'INR',
    key: opts.keyId,
    amount: opts.amountPaise,
    name: 'Worli Dairy',
    order_id: opts.orderId,
    prefill: {
      contact: opts.customerPhone,
      name: opts.customerName
    },
    theme: { color: '#0F4C81' }
  });
  return {
    razorpay_order_id: res.razorpay_order_id,
    razorpay_payment_id: res.razorpay_payment_id,
    razorpay_signature: res.razorpay_signature
  };
}
