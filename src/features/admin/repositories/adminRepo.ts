import { z } from 'zod';
import { Product, ProductSchema } from '@/features/catalog/schemas/catalogSchemas';
import { supabase } from '@/shared/lib/supabase';
import {
  AdminCustomer,
  AdminCustomerSchema,
  AdminDemandResponse,
  AdminDemandResponseSchema,
  AdminRidersRoutes,
  AdminRidersRoutesSchema,
  AdminSettings,
  AdminSettingsSchema,
  AdminTodayStatus,
  AdminTodayStatusSchema
} from '../schemas/adminSchemas';

export const adminRepo = {
  async getTodayStatus(dateStr: string): Promise<AdminTodayStatus> {
    const { data, error } = await supabase.rpc('admin_today_status', { p_date: dateStr });
    if (error) throw new Error(error.message);
    return AdminTodayStatusSchema.parse(data);
  },

  async getDemand(dateStr: string): Promise<AdminDemandResponse> {
    const { data, error } = await supabase.rpc('admin_get_demand', { p_date: dateStr });
    if (error) throw new Error(error.message);
    return AdminDemandResponseSchema.parse(data);
  },

  async listProducts(): Promise<Product[]> {
    const { data, error } = await supabase.rpc('admin_list_products');
    if (error) throw new Error(error.message);
    return z.array(ProductSchema).parse(data ?? []);
  },

  async upsertProduct(params: {
    id?: string | null;
    name: string;
    category: 'milk' | 'dairy';
    unitLabel: string;
    pricePaise: number;
    isActive: boolean;
  }): Promise<Product> {
    const { data, error } = await supabase.rpc('admin_upsert_product', {
      p_id: params.id ?? null,
      p_name: params.name,
      p_category: params.category,
      p_unit_label: params.unitLabel,
      p_price_paise: params.pricePaise,
      p_is_active: params.isActive
    });
    if (error) throw new Error(error.message);
    return ProductSchema.parse(data);
  },

  async toggleProduct(id: string, isActive: boolean): Promise<Product> {
    const { data, error } = await supabase.rpc('admin_toggle_product', {
      p_id: id,
      p_is_active: isActive
    });
    if (error) throw new Error(error.message);
    return ProductSchema.parse(data);
  },

  async listCustomers(): Promise<AdminCustomer[]> {
    const { data, error } = await supabase.rpc('admin_list_customers');
    if (error) throw new Error(error.message);
    return z.array(AdminCustomerSchema).parse(data ?? []);
  },

  async adjustWallet(customerId: string, amountPaise: number, reason: string) {
    const { data, error } = await supabase.rpc('admin_wallet_adjust', {
      p_customer_id: customerId,
      p_amount_paise: amountPaise,
      p_reason: reason
    });
    if (error) throw new Error(error.message);
    return data;
  },

  async listRidersAndRoutes(): Promise<AdminRidersRoutes> {
    const { data, error } = await supabase.rpc('admin_list_riders_and_routes');
    if (error) throw new Error(error.message);
    return AdminRidersRoutesSchema.parse(data);
  },

  async createRider(params: { phone: string; name: string; routeName?: string }) {
    const { data, error } = await supabase.functions.invoke('admin-create-rider', {
      body: {
        phone: params.phone,
        name: params.name,
        route_name: params.routeName || undefined
      }
    });
    if (error) throw new Error(error.message);
    if (data?.error) throw new Error(String(data.error));
    return data;
  },

  async upsertRoute(params: {
    id?: string | null;
    name: string;
    riderId: string | null;
    isActive: boolean;
  }) {
    const { data, error } = await supabase.rpc('admin_upsert_route', {
      p_id: params.id ?? null,
      p_name: params.name,
      p_rider_id: params.riderId,
      p_is_active: params.isActive
    });
    if (error) throw new Error(error.message);
    return data;
  },

  async assignRoute(customerId: string, routeId: string | null, routeSeq: number | null) {
    const { data, error } = await supabase.rpc('admin_assign_route', {
      p_customer_id: customerId,
      p_route_id: routeId,
      p_route_seq: routeSeq
    });
    if (error) throw new Error(error.message);
    return data;
  },

  async getSettings(): Promise<AdminSettings> {
    const { data, error } = await supabase.rpc('admin_get_settings');
    if (error) throw new Error(error.message);
    return AdminSettingsSchema.parse(data);
  },

  async updateSettings(params: {
    orderCutoffTime: string;
    riderLockoutTime: string;
    syncGraceMinutes: number;
    anchorMaxAgeMinutes: number;
    lowBalanceDays: number;
  }): Promise<AdminSettings> {
    const { data, error } = await supabase.rpc('admin_update_settings', {
      p_order_cutoff_time: params.orderCutoffTime,
      p_rider_lockout_time: params.riderLockoutTime,
      p_sync_grace_minutes: params.syncGraceMinutes,
      p_anchor_max_age_minutes: params.anchorMaxAgeMinutes,
      p_low_balance_days: params.lowBalanceDays
    });
    if (error) throw new Error(error.message);
    return AdminSettingsSchema.parse(data);
  },

  async demoResetToday() {
    const { data, error } = await supabase.rpc('demo_reset_today');
    if (error) throw new Error(error.message);
    return data;
  }
};
