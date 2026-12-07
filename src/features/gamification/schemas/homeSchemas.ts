import { z } from 'zod';

export const NotificationItemSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  body: z.string(),
  read_at: z.string().nullable(),
  created_at: z.string()
});

export const ConsumerHomeSchema = z.object({
  balance_paise: z.number().int(),
  days_covered: z.number().int(),
  low_balance: z.boolean(),
  streak: z.object({
    current: z.number().int(),
    longest: z.number().int(),
    earned_milestones: z.array(z.number().int()),
    next_milestone: z.number().int().nullable(),
    next_milestone_reward_paise: z.number().int()
  }),
  next_delivery: z.object({
    date: z.string(),
    status: z.string(),
    items: z.array(
      z.object({
        product_name: z.string(),
        unit_label: z.string(),
        quantity: z.number().int()
      })
    )
  }),
  cutoff_time: z.string(),
  unread_notifications: z.number().int(),
  notifications: z.array(NotificationItemSchema)
});

export type ConsumerHome = z.infer<typeof ConsumerHomeSchema>;
