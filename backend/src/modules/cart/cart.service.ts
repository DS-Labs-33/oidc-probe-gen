import { pool } from '../../infrastructure/database';
import { SyncCartInput } from '../../schema/cart.schema';
import { couponService } from '../coupons/coupon.service';
import { settingsService } from '../settings/settings.service';
import { logger } from '../../logger';
import { roundMoney } from '../coupons/coupon-pricing';

export interface SyncedCartItem {
  id: string;
  productId: string;
  variantId?: string | null;
  variantSku?: string | null;
  selectedColor?: string | null;
  selectedSize?: string | null;
  quantity: number;
  unitPrice: number;
  originalPrice?: number;
  isAvailable: boolean;
  unavailableReason?: string;
  priceChanged?: boolean;
  oldPrice?: number;
  product: {
    id: string;
    name: string;
    slug?: string;
    sku?: string;
    sellingPrice: number;
    originalPrice?: number;
    primaryImageUrl?: string | null;
    stockStatus: 'IN_STOCK' | 'OUT_OF_STOCK';
    availableStock?: number;
  };
}

export interface SyncCartResult {
  items: SyncedCartItem[];
  summary: {
    subtotal: number;
    discount: number;
    shipping: number;
    tax: number;
    total: number;
    currency: string;
    freeShippingThreshold?: number;
  };
  appliedCoupon: any | null;
  hasPriceChanges: boolean;
  hasUnavailableItems: boolean;
  messages: string[];
}

function getProductImageUrl(product: any, variant?: any): string | null {
  if (variant?.image_url) return variant.image_url;
  if (Array.isArray(variant?.media) && variant.media.length > 0) {
    const vm = variant.media[0];
    return typeof vm === 'string' ? vm : (vm?.url || null);
  }
  return null;
}

export class CartService {
  async syncCart(input: SyncCartInput, userId?: string): Promise<SyncCartResult> {
    const { items: inputItems, couponCode } = input;

    const freeShippingThreshold = await settingsService.getFreeShippingThreshold();
    if (!inputItems || inputItems.length === 0) {
      return {
        items: [],
        summary: {
          subtotal: 0,
          discount: 0,
          shipping: 0,
          tax: 0,
          total: 0,
          currency: 'INR',
          freeShippingThreshold,
        },
        appliedCoupon: null,
        hasPriceChanges: false,
        hasUnavailableItems: false,
        messages: [],
      };
    }

    // 1. Resolve variant IDs to product IDs
    const variantIds = Array.from(
      new Set(inputItems.map((item) => item.variantId).filter(Boolean))
    ) as string[];

    let variantRows: any[] = [];
    if (variantIds.length > 0) {
      try {
        const vResult = await pool.query(
          `SELECT pv.id as variant_id, pv.product_id FROM public.product_variants pv WHERE pv.id = ANY($1::uuid[])`,
          [variantIds]
        );
        variantRows = vResult.rows;
      } catch (err) {
        logger.error({ err, variantIds }, 'Failed to resolve variant IDs');
      }
    }
    const variantToProductId = new Map(variantRows.map((r) => [r.variant_id, r.product_id]));

    const directProductIds = inputItems.map((item) => item.productId).filter(Boolean) as string[];
    const resolvedFromVariant = inputItems
      .map((item) => (item.variantId ? variantToProductId.get(item.variantId) : null))
      .filter(Boolean) as string[];
    const allProductIds = Array.from(new Set([...directProductIds, ...resolvedFromVariant]));

    let productsRows: any[] = [];
    if (allProductIds.length > 0) {
      try {
        const { rows: prodRows } = await pool.query(
          `SELECT p.id, p.name, p.slug, p.sku, p.status, p.deleted_at, p.selling_price, p.mrp
           FROM public.products p
           WHERE p.id = ANY($1::uuid[])`,
          [allProductIds]
        );

        const { rows: varRows } = await pool.query(
          `SELECT pv.*, i.quantity_available
           FROM public.product_variants pv
           LEFT JOIN public.inventory i ON i.variant_id = pv.id
           WHERE pv.product_id = ANY($1::uuid[])`,
          [allProductIds]
        );

        const variantsByProdId = new Map<string, any[]>();
        for (const v of varRows) {
          const list = variantsByProdId.get(v.product_id) || [];
          list.push({
            ...v,
            inventory: v.quantity_available != null ? [{
              quantity_available: v.quantity_available,
            }] : [],
          });
          variantsByProdId.set(v.product_id, list);
        }

        productsRows = prodRows.map((p) => ({
          ...p,
          product_variants: variantsByProdId.get(p.id) || [],
        }));
      } catch (error) {
        logger.error({ error }, 'Failed to query database during cart sync');
        throw error;
      }
    }

    const productById = new Map(productsRows.map((p) => [p.id, p]));

    let hasPriceChanges = false;
    let hasUnavailableItems = false;
    const messages: string[] = [];

    const syncedItems: SyncedCartItem[] = inputItems.map((item, index) => {
      const resolvedProductId = item.productId || (item.variantId ? variantToProductId.get(item.variantId) : null);
      const product = resolvedProductId ? productById.get(resolvedProductId) : null;
      const itemId = item.id || `${resolvedProductId || item.variantId || 'item'}-${Date.now()}-${index}`;

      // 1. Check if product exists and is active
      if (!product || product.deleted_at || product.status !== 'PUBLISHED') {
        hasUnavailableItems = true;
        const fallbackName = product?.name || 'Item';
        messages.push(`"${fallbackName}" is no longer available and was removed.`);
        return {
          id: itemId,
          productId: resolvedProductId || '',
          variantId: item.variantId || null,
          variantSku: item.variantSku || null,
          selectedColor: item.selectedColor || null,
          selectedSize: item.selectedSize || null,
          quantity: item.quantity,
          unitPrice: Number(item.unitPrice) || 0,
          isAvailable: false,
          unavailableReason: 'Product is no longer available',
          product: {
            id: resolvedProductId || '',
            name: product?.name || 'Unavailable Product',
            sellingPrice: Number(item.unitPrice) || 0,
            primaryImageUrl: getProductImageUrl(product),
            stockStatus: 'OUT_OF_STOCK',
            availableStock: 0,
          },
        };
      }

      // 2. Resolve variant & pricing
      const variants: any[] = product.product_variants || [];
      const hasVariantSelection = Boolean(item.variantId || item.variantSku || item.selectedColor || item.selectedSize);
      let variant: any;

      if (item.variantId) {
        variant = variants.find((candidate) => candidate.id === item.variantId);
      } else if (item.variantSku) {
        variant = variants.find((candidate) => candidate.sku === item.variantSku);
      } else if (hasVariantSelection) {
        variant = variants.find((candidate) => {
          const combinedColor = candidate.color_name && candidate.color_hex
            ? `${candidate.color_name}|${candidate.color_hex}`
            : candidate.color_name || candidate.color_hex || '';
          const colorMatches = !item.selectedColor ||
            item.selectedColor === combinedColor ||
            item.selectedColor === candidate.color_name ||
            item.selectedColor === candidate.color_hex;
          const sizeMatches = !item.selectedSize || item.selectedSize === candidate.size_value;
          return colorMatches && sizeMatches;
        });
      }

      if (hasVariantSelection && !variant) {
        hasUnavailableItems = true;
        messages.push(`The selected size/color for "${product.name}" is no longer available.`);
        return {
          id: itemId,
          productId: product.id,
          variantId: variant?.id || item.variantId || null,
          variantSku: item.variantSku || null,
          selectedColor: item.selectedColor || null,
          selectedSize: item.selectedSize || null,
          quantity: item.quantity,
          unitPrice: Number(item.unitPrice) || Number(product.selling_price),
          isAvailable: false,
          unavailableReason: 'Selected variant is no longer available',
          product: {
            id: product.id,
            name: product.name,
            slug: product.slug,
            sku: product.sku,
            sellingPrice: Number(product.selling_price),
            originalPrice: product.mrp ? Number(product.mrp) : undefined,
            primaryImageUrl: getProductImageUrl(product, variant),
            stockStatus: 'OUT_OF_STOCK',
            availableStock: 0,
          },
        };
      }

      // 3. Resolve inventory / stock
      let availableStock = 999;
      if (variant && variant.inventory && Array.isArray(variant.inventory) && variant.inventory.length > 0) {
        const inv = variant.inventory[0];
        availableStock = Math.max(0, Number(inv.quantity_available) || 0);
      }

      if (availableStock <= 0) {
        hasUnavailableItems = true;
        messages.push(`"${product.name}" is currently out of stock.`);
        return {
          id: itemId,
          productId: product.id,
          variantId: variant?.id || item.variantId || null,
          variantSku: variant?.sku || item.variantSku || null,
          selectedColor: item.selectedColor || (variant?.color_name ? `${variant.color_name}|${variant.color_hex || ''}` : null),
          selectedSize: item.selectedSize || variant?.size_value || null,
          quantity: item.quantity,
          unitPrice: Number(variant?.price_override ?? product.selling_price),
          isAvailable: false,
          unavailableReason: 'Out of stock',
          product: {
            id: product.id,
            name: product.name,
            slug: product.slug,
            sku: product.sku,
            sellingPrice: Number(variant?.price_override ?? product.selling_price),
            originalPrice: product.mrp ? Number(product.mrp) : undefined,
            primaryImageUrl: getProductImageUrl(product, variant),
            stockStatus: 'OUT_OF_STOCK',
            availableStock: 0,
          },
        };
      }

      let adjustedQuantity = item.quantity;
      if (item.quantity > availableStock) {
        adjustedQuantity = availableStock;
        messages.push(`Only ${availableStock} units left for "${product.name}". Quantity adjusted.`);
      }

      // 4. Live prices
      const liveUnitPrice = Number(variant?.price_override ?? product.selling_price);
      const liveOriginalPrice = product.mrp ? Number(product.mrp) : liveUnitPrice;

      let itemPriceChanged = false;
      if (item.unitPrice != null && Math.abs(Number(item.unitPrice) - liveUnitPrice) > 0.01) {
        itemPriceChanged = true;
        hasPriceChanges = true;
        messages.push(
          `Price of "${product.name}" was updated from ₹${Number(item.unitPrice).toLocaleString('en-IN')} to ₹${liveUnitPrice.toLocaleString('en-IN')}`
        );
      }

      const resolvedColor = item.selectedColor || (variant?.color_name ? (variant.color_hex ? `${variant.color_name}|${variant.color_hex}` : variant.color_name) : null);
      const resolvedSize = item.selectedSize || variant?.size_value || null;

      return {
        id: itemId,
        productId: product.id,
        variantId: variant?.id || item.variantId || null,
        variantSku: variant?.sku || item.variantSku || null,
        selectedColor: resolvedColor,
        selectedSize: resolvedSize,
        quantity: adjustedQuantity,
        unitPrice: liveUnitPrice,
        originalPrice: liveOriginalPrice,
        isAvailable: true,
        priceChanged: itemPriceChanged,
        oldPrice: item.unitPrice != null ? Number(item.unitPrice) : undefined,
        product: {
          id: product.id,
          name: product.name,
          slug: product.slug,
          sku: product.sku,
          sellingPrice: liveUnitPrice,
          originalPrice: liveOriginalPrice,
          primaryImageUrl: getProductImageUrl(product, variant),
          stockStatus: 'IN_STOCK',
          availableStock,
        },
      };
    });

    // 5. Calculate live summary for available items
    const availableItems = syncedItems.filter((i) => i.isAvailable);
    const subtotal = roundMoney(availableItems.reduce((acc, i) => acc + i.unitPrice * i.quantity, 0));

    let appliedCoupon: any = null;
    let discount = 0;
    if (couponCode && subtotal > 0) {
      try {
        appliedCoupon = await couponService.validate(couponCode, subtotal, userId);
        discount = roundMoney(appliedCoupon?.discountAmount || 0);
      } catch (err: any) {
        messages.push(`Coupon "${couponCode}" could not be applied: ${err?.message || 'Invalid'}`);
      }
    } else if (subtotal > 0) {
      appliedCoupon = await couponService.applyActiveStorewideOffer(subtotal);
      discount = roundMoney(appliedCoupon?.discountAmount || 0);
    }

    const shipping = subtotal >= freeShippingThreshold || subtotal === 0 || appliedCoupon?.type === 'FREE_SHIPPING' ? 0 : 99;
    const total = Math.max(0, roundMoney(subtotal - discount + shipping));

    return {
      items: syncedItems,
      summary: {
        subtotal,
        discount,
        shipping,
        tax: 0,
        total,
        currency: 'INR',
        freeShippingThreshold,
      },
      appliedCoupon,
      hasPriceChanges,
      hasUnavailableItems,
      messages,
    };
  }
}

export const cartService = new CartService();
