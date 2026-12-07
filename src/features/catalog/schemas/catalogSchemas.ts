import { z } from 'zod';

export const ProductSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  category: z.enum(['milk', 'dairy']),
  unit_label: z.string(),
  price_paise: z.number().int(),
  is_active: z.boolean()
});

export type Product = z.infer<typeof ProductSchema>;
