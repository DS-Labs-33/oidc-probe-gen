import { z } from 'zod';

const optionalImageUrl = z
  .string()
  .trim()
  .optional()
  .nullable()
  .refine(
    (val) => !val || val === '' || val.startsWith('/') || /^https?:\/\//i.test(val),
    { message: 'Image URL must be a valid relative path or http(s) URL' }
  )
  .transform((val) => (val === undefined ? undefined : !val || val === '' ? null : val));

const safeLinkUrl = z
  .string()
  .trim()
  .min(1, 'Link route is required')
  .refine(
    (val) => val.startsWith('/') || /^https?:\/\//i.test(val),
    { message: 'Link route must start with / or https://' }
  );

export const createHomeBannerSchema = z
  .object({
    desktop_image_url: optionalImageUrl,
    mobile_image_url: optionalImageUrl,
    link_url: safeLinkUrl.default('/shop'),
    alt_text: z.string().trim().max(200).optional().nullable(),
    sort_order: z.number().int().default(0),
    is_active: z.boolean().default(true),
  })
  .refine((data) => Boolean(data.desktop_image_url || data.mobile_image_url), {
    message: 'At least one banner image (desktop or mobile) is required',
  });

export const updateHomeBannerSchema = z.object({
  desktop_image_url: optionalImageUrl,
  mobile_image_url: optionalImageUrl,
  link_url: safeLinkUrl.optional(),
  alt_text: z.string().trim().max(200).optional().nullable(),
  sort_order: z.number().int().optional(),
  is_active: z.boolean().optional(),
});

export const reorderHomeBannersSchema = z.object({
  updates: z.array(
    z.object({
      id: z.string().uuid('Invalid banner ID in reorder list'),
      sort_order: z.number().int(),
    })
  ).min(1),
});
