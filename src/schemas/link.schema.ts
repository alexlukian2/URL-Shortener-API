import { z } from 'zod';

export const createLinkSchema = z.object({
  body: z.object({
    originalUrl: z.string().url('Must be a valid URL'),
    customSlug: z
      .string()
      .min(3)
      .max(30)
      .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid custom slug')
      .optional(),
    isOneTime: z.boolean().optional().default(false),
    expiresAt: z.string().datetime().optional(),
  }),
});
