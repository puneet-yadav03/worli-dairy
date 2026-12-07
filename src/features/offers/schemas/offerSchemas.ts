import { z } from 'zod';

export const ActiveOfferSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  type: z.enum(['intro_price', 'recharge_bonus']),
  config: z.record(z.unknown()),
  eligibility: z.record(z.unknown()),
  starts_at: z.string(),
  ends_at: z.string(),
  usage_limit_per_customer: z.number().int(),
  enrolled: z.boolean(),
  redemptions_used: z.number().int()
});

export const AdminOfferStatSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  type: z.enum(['intro_price', 'recharge_bonus']),
  config: z.record(z.unknown()),
  starts_at: z.string(),
  ends_at: z.string(),
  is_active: z.boolean(),
  usage_limit_per_customer: z.number().int(),
  redemptions_count: z.number().int(),
  distinct_customers: z.number().int(),
  total_discount_paise: z.number().int()
});

export type ActiveOffer = z.infer<typeof ActiveOfferSchema>;
export type AdminOfferStat = z.infer<typeof AdminOfferStatSchema>;
