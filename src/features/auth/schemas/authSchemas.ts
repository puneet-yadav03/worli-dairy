import { z } from 'zod';

export const PhoneSchema = z
  .string()
  .trim()
  .transform((v) => {
    const cleaned = v.replace(/[\s-]/g, '');
    if (/^\d{10}$/.test(cleaned)) return `+91${cleaned}`;
    if (/^91\d{10}$/.test(cleaned)) return `+${cleaned}`;
    return cleaned;
  })
  .refine((v) => /^\+91\d{10}$/.test(v), 'Enter a valid 10-digit Indian phone number');

export const OtpSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'OTP must be 6 digits');

export const ProfileSchema = z.object({
  id: z.string().uuid(),
  role: z.enum(['consumer', 'rider', 'admin']),
  phone: z.string(),
  name: z.string(),
  address_line: z.string().nullable(),
  lat: z.number().nullable(),
  lng: z.number().nullable(),
  delivery_instructions: z.string().nullable(),
  route_id: z.string().uuid().nullable(),
  route_seq: z.number().nullable(),
  address_key: z.string().nullable(),
  device_id: z.string().nullable(),
  created_at: z.string()
});

export const MockOtpResponseSchema = z.object({
  session: z.object({
    access_token: z.string().min(1),
    refresh_token: z.string().min(1)
  }),
  profile: ProfileSchema
});

export type MockOtpResponse = z.infer<typeof MockOtpResponseSchema>;
