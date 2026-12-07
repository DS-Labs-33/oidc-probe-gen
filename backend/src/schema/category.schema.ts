import { z } from 'zod';

const nonEmptyString = z.string().trim().min(1, 'Field cannot be empty');

const optionalUrlOrPath = z
  .string()
  .trim()
  .optional()
  .nullable()
  .refine(
    (val) => !val || val === '' || val.startsWith('/') || /^https?:\/\//i.test(val),
    { message: 'Must be a valid URL or path' }
  )
  .transform((val) => (!val || val === '' ? null : val));

export const createCategorySchema = z.object({
  name: nonEmptyString,
  slug: z.string().trim().optional(),
  description: z.string().optional().nullable(),
  sort_order: z.number().default(0),
  image_url: optionalUrlOrPath,
});

export const updateCategorySchema = createCategorySchema.partial();

export const createSubcategorySchema = z.object({
  categoryId: z.string().uuid('Category ID must be a valid UUID'),
  name: nonEmptyString,
  slug: z.string().trim().optional(),
  description: z.string().optional().nullable(),
  sort_order: z.number().default(0),
});

export const updateSubcategorySchema = createSubcategorySchema.partial();
