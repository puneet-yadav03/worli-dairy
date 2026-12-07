import { supabase } from '@/shared/lib/supabase';
import {
  MutationApplied,
  MutationAppliedSchema,
  MySubscriptionsResponse,
  MySubscriptionsResponseSchema,
  OfferSubPreview,
  OfferSubPreviewSchema
} from '../schemas/subscriptionSchemas';

export const subscriptionRepo = {
  async getMySubscriptions(): Promise<MySubscriptionsResponse> {
    const { data, error } = await supabase.rpc('get_my_subscriptions');
    if (error) throw new Error(error.message);
    return MySubscriptionsResponseSchema.parse(data);
  },

  async createSubscription(params: {
    productId: string;
    quantity: number;
    frequency: 'daily' | 'alternate' | 'weekdays';
    weekdays: number[];
    startDate: string;
  }): Promise<MutationApplied> {
    const { data, error } = await supabase.rpc('create_subscription', {
      p_product_id: params.productId,
      p_quantity: params.quantity,
      p_frequency: params.frequency,
      p_weekdays: params.weekdays,
      p_start_date: params.startDate
    });
    if (error) throw new Error(error.message);
    return MutationAppliedSchema.parse(data);
  },

  async updateQuantity(subscriptionId: string, newQuantity: number): Promise<MutationApplied> {
    const { data, error } = await supabase.rpc('update_subscription_qty', {
      p_subscription_id: subscriptionId,
      p_new_quantity: newQuantity
    });
    if (error) throw new Error(error.message);
    return MutationAppliedSchema.parse(data);
  },

  async cancelSubscription(subscriptionId: string): Promise<MutationApplied> {
    const { data, error } = await supabase.rpc('cancel_subscription', {
      p_subscription_id: subscriptionId
    });
    if (error) throw new Error(error.message);
    return MutationAppliedSchema.parse(data);
  },

  async skipDay(targetDate: string): Promise<MutationApplied> {
    const { data, error } = await supabase.rpc('skip_day', { p_target_date: targetDate });
    if (error) throw new Error(error.message);
    return MutationAppliedSchema.parse(data);
  },

  async pauseRange(dateFrom: string, dateTo: string): Promise<MutationApplied> {
    const { data, error } = await supabase.rpc('pause_range', {
      p_date_from: dateFrom,
      p_date_to: dateTo
    });
    if (error) throw new Error(error.message);
    return MutationAppliedSchema.parse(data);
  },

  async addOneTimeAddon(productId: string, quantity: number, targetDate: string): Promise<MutationApplied> {
    const { data, error } = await supabase.rpc('add_one_time_addon', {
      p_product_id: productId,
      p_quantity: quantity,
      p_target_date: targetDate
    });
    if (error) throw new Error(error.message);
    return MutationAppliedSchema.parse(data);
  },

  async previewSubscriptionOffer(productId: string, quantity: number): Promise<OfferSubPreview | null> {
    const { data, error } = await supabase.rpc('preview_subscription_offer', {
      p_product_id: productId,
      p_quantity: quantity
    });
    if (error) return null;
    return OfferSubPreviewSchema.parse(data);
  }
};
