import { z } from 'zod';

export const SubscriptionItemSchema = z.object({
  id: z.string().uuid(),
  product_id: z.string().uuid(),
  product_name: z.string(),
  category: z.enum(['milk', 'dairy']),
  unit_label: z.string(),
  price_paise: z.number().int(),
  quantity: z.number().int(),
  frequency: z.enum(['daily', 'alternate', 'weekdays']),
  weekdays: z.array(z.number().int()),
  start_date: z.string(),
  next_quantity: z.number().int().nullable(),
  next_quantity_from: z.string().nullable(),
  status: z.enum(['active', 'cancelled'])
});

export const ExceptionItemSchema = z.object({
  id: z.string().uuid(),
  kind: z.enum(['skip', 'pause', 'addon']),
  date_from: z.string(),
  date_to: z.string(),
  product_id: z.string().uuid().nullable(),
  product_name: z.string().nullable(),
  unit_label: z.string().nullable(),
  quantity: z.number().int().nullable(),
  created_at: z.string()
});

export const MySubscriptionsResponseSchema = z.object({
  subscriptions: z.array(SubscriptionItemSchema),
  exceptions: z.array(ExceptionItemSchema),
  earliest_editable_date: z.string(),
  cutoff_time: z.string()
});

export const MutationAppliedSchema = z.object({
  applied_from: z.string(),
  was_clamped: z.boolean(),
  cutoff_time: z.string(),
  subscription_id: z.string().uuid().optional(),
  date_to: z.string().optional()
});

export const OfferSubPreviewSchema = z.object({
  eligible: z.boolean(),
  offer_name: z.string().nullable().optional(),
  intro_unit_price_paise: z.number().int().optional(),
  days: z.number().int().optional(),
  max_units_per_day: z.number().int().optional(),
  estimated_daily_savings_paise: z.number().int().optional()
});

export type SubscriptionItem = z.infer<typeof SubscriptionItemSchema>;
export type ExceptionItem = z.infer<typeof ExceptionItemSchema>;
export type MySubscriptionsResponse = z.infer<typeof MySubscriptionsResponseSchema>;
export type MutationApplied = z.infer<typeof MutationAppliedSchema>;
export type OfferSubPreview = z.infer<typeof OfferSubPreviewSchema>;
