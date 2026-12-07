import { supabase } from '@/shared/lib/supabase';
import { ConsumerHome, ConsumerHomeSchema } from '../schemas/homeSchemas';

export const homeRepo = {
  async getHome(): Promise<ConsumerHome> {
    const { data, error } = await supabase.rpc('get_home');
    if (error) throw new Error(error.message);
    return ConsumerHomeSchema.parse(data);
  },

  async markNotificationsRead(): Promise<void> {
    const { error } = await supabase.rpc('mark_notifications_read');
    if (error) throw new Error(error.message);
  }
};
