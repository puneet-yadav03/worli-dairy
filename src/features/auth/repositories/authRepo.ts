import { supabase } from '@/shared/lib/supabase';
import { Profile } from '@/shared/types/database';
import { MockOtpResponse, MockOtpResponseSchema, ProfileSchema } from '../schemas/authSchemas';

export const authRepo = {
  async loginWithMockOtp(phone: string, otp: string, deviceId: string): Promise<MockOtpResponse> {
    const { data, error } = await supabase.functions.invoke('auth-mock-otp', {
      body: { phone, otp, device_id: deviceId }
    });
    if (error) {
      throw new Error(error.message || 'Login failed');
    }
    if (data && typeof data === 'object' && 'error' in data && typeof data.error === 'string') {
      throw new Error(data.error);
    }
    return MockOtpResponseSchema.parse(data);
  },

  async setSession(accessToken: string, refreshToken: string) {
    const { data, error } = await supabase.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken
    });
    if (error) throw new Error(error.message);
    return data.session;
  },

  async fetchSessionAndProfile(): Promise<{
    session: Awaited<ReturnType<typeof supabase.auth.getSession>>['data']['session'];
    profile: Profile | null;
  }> {
    const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
    if (sessionErr || !sessionData.session) {
      return { session: null, profile: null };
    }
    const { data: profData, error: profErr } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', sessionData.session.user.id)
      .maybeSingle();

    if (profErr || !profData) {
      return { session: sessionData.session, profile: null };
    }
    return {
      session: sessionData.session,
      profile: ProfileSchema.parse(profData)
    };
  },

  async signOut(): Promise<void> {
    await supabase.auth.signOut();
  }
};
