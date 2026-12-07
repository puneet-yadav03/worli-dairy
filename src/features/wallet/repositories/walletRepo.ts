import { supabase } from '@/shared/lib/supabase';
import {
  CreditRechargeResultSchema,
  RazorpayOrderSchema,
  RechargePreview,
  RechargePreviewSchema,
  WalletSummary,
  WalletSummarySchema
} from '../schemas/walletSchemas';

export const walletRepo = {
  async getSummary(): Promise<WalletSummary> {
    const { data, error } = await supabase.rpc('get_wallet_summary');
    if (error) throw new Error(error.message);
    return WalletSummarySchema.parse(data);
  },

  async previewRecharge(amountPaise: number): Promise<RechargePreview> {
    const { data, error } = await supabase.rpc('preview_recharge', {
      p_amount_paise: amountPaise
    });
    if (error) return { bonus_paise: 0 };
    return RechargePreviewSchema.parse(data);
  },

  async createRazorpayOrder(amountPaise: number) {
    const { data, error } = await supabase.functions.invoke('create-razorpay-order', {
      body: { amount_paise: amountPaise }
    });
    if (error) throw new Error(error.message);
    if (data?.error) throw new Error(String(data.error));
    return RazorpayOrderSchema.parse(data);
  },

  async verifyRazorpayPayment(params: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }) {
    const { data, error } = await supabase.functions.invoke('verify-razorpay-payment', {
      body: params
    });
    if (error) throw new Error(error.message);
    if (data?.error) throw new Error(String(data.error));
    return CreditRechargeResultSchema.parse(data);
  }
};
