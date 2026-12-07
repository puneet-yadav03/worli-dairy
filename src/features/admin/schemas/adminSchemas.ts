import { z } from 'zod';

export const AdminDemandItemSchema = z.object({
  product_id: z.string().uuid(),
  product_name: z.string(),
  category: z.enum(['milk', 'dairy']),
  unit_label: z.string(),
  total_quantity: z.number().int(),
  total_paise: z.number().int(),
  customer_count: z.number().int()
});

export const AdminDemandResponseSchema = z.object({
  delivery_date: z.string(),
  is_locked: z.boolean(),
  cutoff_time: z.string(),
  total_units: z.number().int(),
  total_paise: z.number().int(),
  items: z.array(AdminDemandItemSchema)
});

export const AdminRouteStatusSchema = z.object({
  route_id: z.string().uuid(),
  route_name: z.string(),
  rider_name: z.string(),
  total: z.number().int(),
  delivered: z.number().int(),
  pending: z.number().int(),
  not_delivered: z.number().int(),
  completion_rate: z.number()
});

export const AdminTodayStatusSchema = z.object({
  delivery_date: z.string(),
  lockout_time: z.string(),
  cutoff_time: z.string(),
  total_orders: z.number().int(),
  delivered: z.number().int(),
  pending: z.number().int(),
  not_delivered: z.number().int(),
  completion_rate: z.number(),
  routes: z.array(AdminRouteStatusSchema)
});

export const AdminCustomerSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  phone: z.string(),
  address_line: z.string().nullable(),
  route_id: z.string().uuid().nullable(),
  route_name: z.string().nullable(),
  route_seq: z.number().int().nullable(),
  balance_paise: z.number().int(),
  current_streak: z.number().int(),
  subscriptions: z.array(
    z.object({
      id: z.string().uuid(),
      product_name: z.string(),
      unit_label: z.string(),
      quantity: z.number().int(),
      frequency: z.string()
    })
  )
});

export const AdminRidersRoutesSchema = z.object({
  riders: z.array(
    z.object({
      id: z.string().uuid(),
      name: z.string(),
      phone: z.string(),
      created_at: z.string()
    })
  ),
  routes: z.array(
    z.object({
      id: z.string().uuid(),
      name: z.string(),
      rider_id: z.string().uuid().nullable(),
      rider_name: z.string().nullable(),
      is_active: z.boolean(),
      customer_count: z.number().int()
    })
  )
});

export const AdminSettingsSchema = z.object({
  order_cutoff_time: z.string(),
  rider_lockout_time: z.string(),
  sync_grace_minutes: z.number().int(),
  anchor_max_age_minutes: z.number().int(),
  low_balance_days: z.number().int(),
  milestones: z.record(z.number())
});

export type AdminDemandResponse = z.infer<typeof AdminDemandResponseSchema>;
export type AdminTodayStatus = z.infer<typeof AdminTodayStatusSchema>;
export type AdminCustomer = z.infer<typeof AdminCustomerSchema>;
export type AdminRidersRoutes = z.infer<typeof AdminRidersRoutesSchema>;
export type AdminSettings = z.infer<typeof AdminSettingsSchema>;
