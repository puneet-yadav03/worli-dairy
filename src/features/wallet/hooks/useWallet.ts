import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/shared/state/authStore';
import { openRazorpayCheckout } from '../components/RazorpayCheckout';
import { walletRepo } from '../repositories/walletRepo';

export function useWalletSummary() {
  return useQuery({
    queryKey: ['wallet_summary'],
    queryFn: () => walletRepo.getSummary()
  });
}

export function useRechargePreview(amountPaise: number) {
  return useQuery({
    queryKey: ['preview_recharge', amountPaise],
    enabled: amountPaise >= 10_000,
    queryFn: () => walletRepo.previewRecharge(amountPaise)
  });
}

export function useRechargeWallet() {
  const qc = useQueryClient();
  const profile = useAuthStore((s) => s.profile);

  return useMutation({
    mutationFn: async (amountPaise: number) => {
      const order = await walletRepo.createRazorpayOrder(amountPaise);
      const payment = await openRazorpayCheckout({
        keyId: order.key_id,
        orderId: order.razorpay_order_id,
        amountPaise: order.amount_paise,
        customerName: profile?.name ?? 'Worli Customer',
        customerPhone: profile?.phone ?? '+919000000001'
      });
      return walletRepo.verifyRazorpayPayment(payment);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['wallet_summary'] });
      void qc.invalidateQueries({ queryKey: ['consumer_home'] });
      void qc.invalidateQueries({ queryKey: ['offers_list'] });
    }
  });
}
