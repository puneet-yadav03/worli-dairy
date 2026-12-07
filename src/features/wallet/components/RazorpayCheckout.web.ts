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

interface RazorpayWindow {
  Razorpay?: new (options: Record<string, unknown>) => {
    open: () => void;
    on: (event: string, cb: (err: { error?: { description?: string } }) => void) => void;
  };
}

function loadCheckoutScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') {
      reject(new Error('Window unavailable'));
      return;
    }
    const w = window as unknown as RazorpayWindow;
    if (w.Razorpay) {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Razorpay Checkout.js'));
    document.body.appendChild(script);
  });
}

export async function openRazorpayCheckout(
  opts: RazorpayLaunchOptions
): Promise<RazorpaySuccessPayload> {
  await loadCheckoutScript();
  const w = window as unknown as RazorpayWindow;
  if (!w.Razorpay) {
    throw new Error('Razorpay Checkout SDK did not initialize.');
  }
  const RazorpayCtor = w.Razorpay;

  return new Promise((resolve, reject) => {
    const rzp = new RazorpayCtor({
      key: opts.keyId,
      amount: opts.amountPaise,
      currency: 'INR',
      name: 'Worli Dairy',
      description: 'Wallet Recharge (Test Mode)',
      order_id: opts.orderId,
      prefill: {
        name: opts.customerName,
        contact: opts.customerPhone
      },
      theme: { color: '#0F4C81' },
      handler: (response: RazorpaySuccessPayload) => {
        resolve({
          razorpay_order_id: response.razorpay_order_id,
          razorpay_payment_id: response.razorpay_payment_id,
          razorpay_signature: response.razorpay_signature
        });
      },
      modal: {
        ondismiss: () => reject(new Error('Payment cancelled'))
      }
    });
    rzp.on('payment.failed', (err) => {
      reject(new Error(err?.error?.description ?? 'Payment failed'));
    });
    rzp.open();
  });
}
