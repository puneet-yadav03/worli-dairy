import { supabase } from '@/shared/lib/supabase';
import { Product, ProductSchema } from '../schemas/catalogSchemas';
import { z } from 'zod';

export const catalogRepo = {
  async listActiveProducts(): Promise<Product[]> {
    const { data, error } = await supabase.rpc('list_catalogue');
    if (error) throw new Error(error.message);
    return z.array(ProductSchema).parse(data ?? []);
  }
};
