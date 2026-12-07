import { z } from 'zod';

// Helper to ensure a string is not just whitespace
const nonEmptyString = z.string().trim().min(1, 'Field cannot be empty');

export const productStatusSchema = z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']);

export const productVariantSchema = z.object({
  id: z.string().optional(),
  productId: z.string().optional(),
  sku: z.string().trim().optional(),
  priceOverride: z.number().min(0, 'Price override must be positive').nullable().optional(),
  colorName: z.string().optional().nullable(),
  colorHex: z.string().optional().nullable(),
  colorValue: z.string().optional().nullable(),
  sizeValue: z.string().optional().nullable(),
  media: z.array(z.any()).optional(),
  sortOrder: z.number().default(0).optional(),
  inventory: z.object({
    quantityAvailable: z.number().min(0).default(0),
    stockStatus: z.string().optional()
  }).optional()
});

export const productFeatureSchema = z.object({
  id: z.string().optional(),
  featureText: z.string(),
  sortOrder: z.number().default(0)
});

export const productSpecificationSchema = z.record(z.string(), z.string()).optional();

export const productAttributeValueSchema = z.object({
  attributeId: z.string().optional(),
  attributeCode: z.string().optional(),
  attributeName: z.string().optional(),
  value: z.string()
});

export const careInstructionSchema = z.object({
  id: z.string().optional(),
  instructionType: z.string().optional(),
  description: z.string(),
  iconUrl: z.string().optional(),
  sortOrder: z.number().default(0)
});

export const promotionalBannerSchema = z.object({
  id: z.string().optional(),
  desktopUrl: z.string(),
  mobileUrl: z.string(),
  sortOrder: z.number().default(0)
});

export const createProductSchema = z.object({
  name: nonEmptyString,
  slug: z.string().trim().optional(),
  sku: z.string().trim().optional(),
  brand: nonEmptyString.default('Dclub'),
  
  // Multi-Category & Multi-Subcategory
  categoryIds: z.array(z.string()).optional().default([]),
  subcategoryIds: z.array(z.string()).optional().default([]),
  
  // Backwards compatibility aliases
  categoryId: z.string().optional(),
  subcategoryId: z.string().nullable().optional(),

  shortDescription: nonEmptyString,
  fullDescription: nonEmptyString,
  productStory: z.string().optional(),
  status: productStatusSchema.default('PUBLISHED'),
  
  mrp: z.number().min(0, 'MRP must be positive').default(0),
  sellingPrice: z.number().min(0, 'Selling Price must be positive').default(0),
  discountPercentage: z.number().min(0).max(100).default(0),
  gst: z.number().min(0).max(100).default(0),
  shippingWeightKg: z.number().positive().nullable().optional(),
  shippingLengthCm: z.number().positive().nullable().optional(),
  shippingBreadthCm: z.number().positive().nullable().optional(),
  shippingHeightCm: z.number().positive().nullable().optional(),

  variants: z.array(productVariantSchema).optional(),
  attributes: z.array(productAttributeValueSchema).optional(),
  features: z.array(productFeatureSchema).optional(),
  specifications: productSpecificationSchema,
  careInstructions: z.array(careInstructionSchema).optional(),
  promotionalBanners: z.array(promotionalBannerSchema).optional(),
});

export const updateProductSchema = createProductSchema.partial();
