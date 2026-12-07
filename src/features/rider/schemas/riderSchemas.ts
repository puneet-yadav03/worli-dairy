import { z } from 'zod';

export const RouteStopItemSchema = z.object({
  product_id: z.string().uuid(),
  product_name: z.string(),
  unit_label: z.string(),
  quantity: z.number().int(),
  source: z.enum(['subscription', 'addon'])
});

export const RouteStopSchema = z.object({
  order_id: z.string().uuid().nullable(),
  customer_id: z.string().uuid(),
  customer_name: z.string(),
  customer_phone: z.string(),
  route_id: z.string().uuid(),
  seq: z.number().int(),
  address: z.string(),
  lat: z.number().nullable(),
  lng: z.number().nullable(),
  instructions: z.string().nullable(),
  status: z.enum(['scheduled', 'delivered', 'not_delivered']),
  failure_reason: z.string().nullable().optional(),
  gross_paise: z.number().int().optional(),
  discount_paise: z.number().int().optional(),
  items: z.array(RouteStopItemSchema)
});

export const RiderRouteResponseSchema = z.object({
  delivery_date: z.string(),
  lockout_at: z.string(),
  lockout_time: z.string(),
  is_locked_out: z.boolean(),
  server_now: z.string(),
  stops: z.array(RouteStopSchema)
});

export const RoutePreviewResponseSchema = z.object({
  delivery_date: z.string(),
  is_locked: z.boolean(),
  cutoff_time: z.string(),
  stops: z.array(RouteStopSchema)
});

export const LoadSummaryItemSchema = z.object({
  product_id: z.string().uuid(),
  product_name: z.string(),
  category: z.enum(['milk', 'dairy']),
  unit_label: z.string(),
  total_quantity: z.number().int()
});

export const LoadSummaryResponseSchema = z.object({
  delivery_date: z.string(),
  is_locked: z.boolean(),
  items: z.array(LoadSummaryItemSchema)
});

export type RouteStop = z.infer<typeof RouteStopSchema>;
export type RiderRouteResponse = z.infer<typeof RiderRouteResponseSchema>;
export type RoutePreviewResponse = z.infer<typeof RoutePreviewResponseSchema>;
export type LoadSummaryResponse = z.infer<typeof LoadSummaryResponseSchema>;
