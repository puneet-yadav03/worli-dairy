import { z } from 'zod';

export const WalletTransactionSchema = z.object({
  id: z.string().uuid(),
  type: z.enum([
    'recharge',
    'recharge_bonus',
    'delivery_debit',
    'offer_discount',
    'manual_credit',
    'manual_debit',
    'milestone_reward'
  ]),
  amount_paise: z.number().int(),
  balance_after_paise: z.number().int(),
  reason: z.string(),
  created_at: z.string()
});

export const WalletSummarySchema = z.object({
  balance_paise: z.number().int(),
  days_covered: z.number().int(),
  low_balance_days: z.number().int(),
  low_balance: z.boolean(),
  transactions: z.array(WalletTransactionSchema)
});

export const RechargePreviewSchema = z.object({
  bonus_paise: z.number().int(),
  offer_id: z.string().uuid().nullable().optional(),
  offer_name: z.string().nullable().optional()
});

export const RazorpayOrderSchema = z.object({
  razorpay_order_id: z.string(),
  amount_paise: z.number().int(),
  key_id: z.string()
});

export const CreditRechargeResultSchema = z.object({
  already_paid: z.boolean().optional(),
  amount_paise: z.number().int(),
  bonus_paise: z.number().int(),
  balance_paise: z.number().int()
});

export type WalletSummary = z.infer<typeof WalletSummarySchema>;
export type WalletTransaction = z.infer<typeof WalletTransactionSchema>;
export type RechargePreview = z.infer<typeof RechargePreviewSchema>;
