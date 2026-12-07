import { offlineDb } from '@/offline/sqlite';
import { refreshTimeAnchor } from '@/offline/timeAnchor';
import { supabase } from '@/shared/lib/supabase';
import {
  LoadSummaryResponse,
  LoadSummaryResponseSchema,
  RiderRouteResponse,
  RiderRouteResponseSchema,
  RoutePreviewResponse,
  RoutePreviewResponseSchema
} from '../schemas/riderSchemas';

const ROUTE_CACHE_KEY = 'rider_today_route';
const LOAD_CACHE_KEY = 'rider_today_load';

export const riderRepo = {
  async getTodayRoute(dateStr: string): Promise<RiderRouteResponse> {
    try {
      const { data, error } = await supabase.rpc('get_route', { p_date: dateStr });
      if (error) throw new Error(error.message);
      const parsed = RiderRouteResponseSchema.parse(data);
      offlineDb.setCache(ROUTE_CACHE_KEY, JSON.stringify(parsed));
      await refreshTimeAnchor().catch(() => null);
      return parsed;
    } catch (err) {
      const cached = offlineDb.getCache(ROUTE_CACHE_KEY);
      if (cached) {
        return RiderRouteResponseSchema.parse(JSON.parse(cached));
      }
      throw err;
    }
  },

  async getTomorrowPreview(dateStr: string): Promise<RoutePreviewResponse> {
    const { data, error } = await supabase.rpc('get_route_preview', { p_date: dateStr });
    if (error) throw new Error(error.message);
    return RoutePreviewResponseSchema.parse(data);
  },

  async getLoadSummary(dateStr: string): Promise<LoadSummaryResponse> {
    try {
      const { data, error } = await supabase.rpc('get_load_summary', { p_date: dateStr });
      if (error) throw new Error(error.message);
      const parsed = LoadSummaryResponseSchema.parse(data);
      offlineDb.setCache(LOAD_CACHE_KEY, JSON.stringify(parsed));
      return parsed;
    } catch (err) {
      const cached = offlineDb.getCache(LOAD_CACHE_KEY);
      if (cached) {
        return LoadSummaryResponseSchema.parse(JSON.parse(cached));
      }
      throw err;
    }
  }
};
