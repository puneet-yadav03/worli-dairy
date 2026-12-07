import { z } from 'zod';

export const CalendarDayItemSchema = z.object({
  product_name: z.string(),
  unit_label: z.string(),
  quantity: z.number().int(),
  source: z.enum(['subscription', 'addon'])
});

export const CalendarDaySchema = z.object({
  date: z.string(),
  status: z.enum(['delivered', 'not_delivered', 'scheduled', 'paused', 'skipped', 'none']),
  failure_reason: z.string().nullable(),
  gross_paise: z.number().int(),
  discount_paise: z.number().int(),
  items: z.array(CalendarDayItemSchema)
});

export const CalendarResponseSchema = z.object({
  month: z.string(),
  days: z.array(CalendarDaySchema)
});

export type CalendarDay = z.infer<typeof CalendarDaySchema>;
export type CalendarResponse = z.infer<typeof CalendarResponseSchema>;
