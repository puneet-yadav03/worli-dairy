import { ProfileSchema } from '@/features/auth/schemas/authSchemas';
import { supabase } from '@/shared/lib/supabase';
import { Profile } from '@/shared/types/database';
import { CalendarResponse, CalendarResponseSchema } from '../schemas/calendarSchemas';

export const calendarRepo = {
  async getCalendar(month: string): Promise<CalendarResponse> {
    const { data, error } = await supabase.rpc('get_calendar', { p_month: month });
    if (error) throw new Error(error.message);
    return CalendarResponseSchema.parse(data);
  },

  async updateDeliveryInstructions(params: {
    name?: string;
    addressLine?: string;
    deliveryInstructions: string;
  }): Promise<Profile> {
    const { data, error } = await supabase.rpc('update_delivery_instructions', {
      p_name: params.name ?? null,
      p_address_line: params.addressLine ?? null,
      p_delivery_instructions: params.deliveryInstructions
    });
    if (error) throw new Error(error.message);
    return ProfileSchema.parse(data);
  }
};
