import { z } from 'zod';
import { supabase } from '@/shared/lib/supabase';
import { ActiveOffer, ActiveOfferSchema, AdminOfferStat, AdminOfferStatSchema } from '../schemas/offerSchemas';

export const offersRepo = {
  async listActive(): Promise<ActiveOffer[]> {
    const { data, error } = await supabase.rpc('list_active_offers');
    if (error) throw new Error(error.message);
    return z.array(ActiveOfferSchema).parse(data ?? []);
  },

  async adminStats(): Promise<AdminOfferStat[]> {
    const { data, error } = await supabase.rpc('admin_offer_stats');
    if (error) throw new Error(error.message);
    return z.array(AdminOfferStatSchema).parse(data ?? []);
  },

  async adminUpsertOffer(params: {
    id?: string | null;
    name: string;
    type: 'intro_price' | 'recharge_bonus';
    config: Record<string, unknown>;
    eligibility?: Record<string, unknown>;
    startsAt: string;
    endsAt: string;
    isActive: boolean;
    usageLimit: number;
  }) {
    const { data, error } = await supabase.rpc('admin_upsert_offer', {
      p_id: params.id ?? null,
      p_name: params.name,
      p_type: params.type,
      p_config: params.config,
      p_eligibility: params.eligibility ?? {},
      p_starts_at: params.startsAt,
      p_ends_at: params.endsAt,
      p_is_active: params.isActive,
      p_usage_limit: params.usageLimit
    });
    if (error) throw new Error(error.message);
    return data;
  },

  async adminToggleOffer(offerId: string, isActive: boolean) {
    const { data, error } = await supabase.rpc('admin_toggle_offer', {
      p_offer_id: offerId,
      p_is_active: isActive
    });
    if (error) throw new Error(error.message);
    return data;
  }
};
