export interface User {
  id: string;
  phone?: string;
  email?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  dob?: string | null;
  status?: 'ACTIVE' | 'BANNED' | 'INACTIVE';
  role?: 'ADMIN' | 'CUSTOMER';
  wishlist?: { productId: string; addedAt?: string }[] | string[];
  orders?: Order[];
  addresses?: Address[];
  lastLoginAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Subcategory {
  id: string;
  categoryId: string;
  name: string;
  slug: string;
  description?: string | null;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  sort_order: number;
  image_url?: string | null;
  subcategories?: Subcategory[];
  created_at?: string;
  updated_at?: string;
}

export interface HomeBanner {
  id: string;
  desktop_image_url?: string | null;
  mobile_image_url?: string | null;
  link_url: string;
  alt_text?: string | null;
  sort_order: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export type ProductStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type ProductVisibility = 'VISIBLE' | 'HIDDEN';

export interface ProductFeature {
  id?: string;
  productId?: string;
  featureText: string;
  sortOrder?: number;
}

export interface CareInstruction {
  id: string;
  productId: string;
  instructionType?: string;
  description: string;
  iconUrl?: string;
  sortOrder: number;
}

export interface PromotionalBanner {
  id: string;
  desktopUrl: string;
  mobileUrl: string;
  sortOrder: number;
}

export interface VariantInventory {
  id?: string;
  variantId?: string;
  warehouseId?: string | null;
  quantityAvailable: number;
  stockStatus?: string;
}

export interface ProductVariant {
  id: string;
  productId: string;
  sku: string;
  colorName?: string | null;
  colorHex?: string | null;
  colorValue?: string | null;
  sizeValue?: string | null;
  priceOverride?: number | null;
  media?: ProductMedia[];
  sortOrder?: number;
  inventory?: VariantInventory;
  createdAt?: string;
  updatedAt?: string;
}

export interface AttributeDefinition {
  id: string;
  name: string;
  code: string;
  dataType: string;
  isFilterable: boolean;
  sortOrder: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProductAttributeValue {
  id?: string;
  productId?: string;
  attributeId: string;
  attributeName?: string;
  attributeCode?: string;
  value: string;
}

export interface ProductMedia {
  id: string;
  url: string;
  isPrimary: boolean;
  sortOrder: number;
}

export interface Product {
  id: string;
  brand?: string;
  slug: string;
  name: string;
  shortDescription?: string;
  fullDescription?: string;
  productStory?: string;
  sku?: string;
  
  // Multi-Category & Multi-Subcategory Hierarchy
  categoryIds?: string[];
  categories?: Category[];
  subcategoryIds?: string[];
  subcategories?: Subcategory[];

  // Primary / Canonical Category Helpers (backward compatibility & breadcrumbs)
  categoryId?: string;
  subcategoryId?: string | null;
  categorySlug?: string;
  subcategorySlug?: string;
  category?: Category;
  subcategory?: Subcategory | null;

  // Pricing
  mrp?: number;
  sellingPrice?: number;
  discountPercentage?: number;
  gst?: number;
  shippingWeightKg?: number | null;
  shippingLengthCm?: number | null;
  shippingBreadthCm?: number | null;
  shippingHeightCm?: number | null;

  status: ProductStatus;
  
  // Relational Entities
  variants: ProductVariant[];
  attributes?: ProductAttributeValue[];
  specifications?: Record<string, string>;
  features?: ProductFeature[];
  careInstructions?: CareInstruction[];
  promotionalBanners?: PromotionalBanner[];
  
  createdAt: string;
  updatedAt: string;
}

export interface CartItem {
  id?: string;
  productId: string;
  variantId?: string;
  variantSku?: string;
  selectedColor?: string;
  selectedSize?: string;
  unitPrice?: number;
  originalPrice?: number;
  quantity: number;
  product: Partial<Product>;
  isAvailable?: boolean;
  unavailableReason?: string;
  priceChanged?: boolean;
  oldPrice?: number;
}

export interface SyncedCartProduct {
  id: string;
  name: string;
  slug?: string;
  sku?: string;
  sellingPrice: number;
  originalPrice?: number;
  primaryImageUrl?: string | null;
  stockStatus: 'IN_STOCK' | 'OUT_OF_STOCK';
  availableStock?: number;
}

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
  product: SyncedCartProduct;
}

export interface SyncCartPayloadItem {
  id?: string;
  productId?: string;
  variantId?: string;
  variantSku?: string;
  selectedColor?: string;
  selectedSize?: string;
  quantity: number;
  unitPrice?: number;
}

export interface SyncCartPayload {
  items: SyncCartPayloadItem[];
  couponCode?: string;
}

export interface SyncCartResult {
  items: SyncedCartItem[];
  summary: PaymentSummary;
  appliedCoupon: AppliedCoupon | null;
  hasPriceChanges: boolean;
  hasUnavailableItems: boolean;
  messages: string[];
}

export interface WishlistItem {
  id?: string;
  productId: string;
  product: Partial<Product>;
  createdAt?: string;
}

export interface AddToCartDto {
  productId: string;
  variantId?: string;
  variantSku?: string;
  selectedColor?: string;
  selectedSize?: string;
  quantity: number;
}

export interface AppliedCoupon {
  id?: string;
  code: string;
  type: 'PERCENTAGE' | 'FIXED_AMOUNT' | 'FREE_SHIPPING';
  value: number;
  discountAmount: number;
  source?: 'CODE' | 'STOREWIDE';
}

export interface CartData {
  id?: string;
  items: CartItem[];
  summary: PaymentSummary;
  appliedCoupon?: AppliedCoupon | null;
}

export interface ToggleWishlistDto {
  productId: string;
}

export interface ToggleWishlistResponseDto {
  inWishlist: boolean;
  productId: string;
}

export interface MergeWishlistDto {
  productIds: string[];
}

export interface Review {
  id: string;
  productId: string;
  authorName: string;
  rating: number;
  title: string;
  body: string;
  createdAt: string;
}

export interface Address {
  id: string;
  userId?: string;
  tag?: 'HOME' | 'WORK' | 'OTHER' | string;
  isDefault?: boolean;
  firstName?: string;
  lastName?: string;
  fullName?: string;
  phone?: string;
  alternativePhone?: string;
  addressLine1?: string;
  addressLine2?: string;
  landmark?: string;
  line1?: string;
  line2?: string;
  city: string;
  state?: string;
  region?: string;
  postalCode: string;
  country?: string;
}

export interface Coupon {
  code: string;
  type: 'fixed' | 'percentage';
  value: number;
  isActive: boolean;
}

export interface PaymentSummary {
  subtotal: number;
  discount: number;
  tax: number;
  shipping: number;
  total: number;
  currency: string;
  freeShippingThreshold?: number;
}

export interface ShippingAddress {
  fullName: string;
  phone: string;
  email?: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export interface OrderItem {
  id: string;
  orderId?: string;
  productId: string;
  productName: string;
  productSku?: string;
  variantSku?: string;
  selectedColor?: string;
  selectedSize?: string;
  unitPrice: number;
  quantity: number;
  totalPrice: number;
  productImage?: string;
}

export interface Payment {
  id: string;
  orderId: string;
  paymentMethod: 'ONLINE' | 'COD' | string;
  gateway: string;
  gatewayTransactionId?: string | null;
  subtotal: number;
  discountAmount: number;
  shippingFee: number;
  shippingCostCourier?: number;
  taxAmount: number;
  grandTotal?: number;
  amount: number;
  currency: string;
  status: 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED' | string;
  paidAt?: string | null;
  errorMessage?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ShipmentItem {
  shipmentId: string;
  orderItemId: string;
  quantity: number;
  productName?: string;
  productSku?: string;
}

export interface Shipment {
  id: string;
  orderId: string;
  carrier?: string | null;
  trackingNumber?: string | null;
  awbCode?: string | null;
  shiprocketOrderId?: string | null;
  shiprocketShipmentId?: string | null;
  shiprocketCourierId?: number | null;
  pickupStatus?: string | null;
  status: 'PENDING' | 'PROCESSING' | 'SHIPPED' | 'IN_TRANSIT' | 'DELIVERED' | 'CANCELLED' | 'FAILED' | string;
  shippedAt?: string | null;
  deliveredAt?: string | null;
  isReturn?: boolean;
  items?: ShipmentItem[];
  createdAt: string;
  updatedAt: string;
}

export type ReturnReason =
  | 'SIZE_FIT_ISSUE'
  | 'DEFECTIVE_DAMAGED'
  | 'WRONG_ITEM'
  | 'QUALITY_NOT_AS_EXPECTED'
  | 'DIFFERENT_FROM_PICTURES'
  | 'OTHER';

export type OrderStatus =
  | 'CONFIRMED'
  | 'PROCESSING'
  | 'PICKUP_SCHEDULED'
  | 'PICKED_UP'
  | 'IN_TRANSIT'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'UNDELIVERED'
  | 'DELAYED'
  | 'RTO_INITIATED'
  | 'RTO_IN_TRANSIT'
  | 'RTO_OUT_FOR_DELIVERY'
  | 'RTO_DELIVERED'
  | 'RETURN_REQUESTED'
  | 'RETURN_APPROVED'
  | 'RETURN_PICKUP_SCHEDULED'
  | 'RETURN_PICKED_UP'
  | 'RETURN_IN_TRANSIT'
  | 'RETURN_OUT_FOR_DELIVERY'
  | 'RETURN_DELIVERED'
  | 'RETURN_VERIFIED'
  | 'RETURN_REJECTED'
  | 'REFUNDED'
  | 'CANCELLED';

export interface Order {
  id: string;
  orderNumber?: string;
  userId?: string;
  items: Array<OrderItem | CartItem>;
  status: OrderStatus;
  paymentStatus?: 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED';
  paymentMethod?: 'ONLINE' | 'COD';
  paymentGateway?: string;
  paymentOrderId?: string;
  payments?: Payment[];
  shipments?: Shipment[];
  refunds?: PaymentRefund[];
  shippingAddress?: ShippingAddress;
  billingAddress?: ShippingAddress;
  trackingNumber?: string | null;
  carrier?: string | null;
  awbCode?: string | null;
  shipmentStatus?: string | null;
  shiprocketOrderId?: string | null;
  shiprocketShipmentId?: string | null;
  shiprocketCourierId?: number | null;
  pickupStatus?: string | null;
  shippedAt?: string | null;
  deliveredAt?: string | null;
  summary: PaymentSummary;
  couponId?: string | null;
  couponCode?: string | null;
  customerNotes?: string;
  returnReason?: ReturnReason | string | null;
  returnNotes?: string | null;
  returnRequestedAt?: string | null;
  statusHistory?: OrderStatusHistoryItem[];
  createdAt: string;
  updatedAt: string;
}

export type RefundPreference = 'ORIGINAL_SOURCE' | 'STORE_CREDIT' | 'UPI' | 'BANK_ACCOUNT';

export interface OrderStatusHistoryItem {
  id: string;
  orderId: string;
  previousStatus: string | null;
  newStatus: string;
  notes: string | null;
  createdAt: string;
}

export interface RefundItemBreakdown {
  orderItemId: string;
  productName: string;
  sku?: string;
  quantity: number;
  unitPrice: number;
  refundAmount: number;
}

export interface RefundPayoutDetails {
  upiId?: string | null;
  utrNumber?: string | null;
  accountHolderName?: string | null;
  accountNumber?: string | null;
  ifscCode?: string | null;
  bankName?: string | null;
  phonepeRefundId?: string | null;
  couponId?: string | null;
  couponCode?: string | null;
  validityDays?: number | null;
  expiresAt?: string | null;
}

export interface PaymentRefund {
  id: string;
  orderId: string;
  paymentId?: string | null;
  merchantRefundId: string;
  phonePeRefundId?: string;
  amountPaise: number;
  amount: number;
  itemRefundAmount: number;
  shippingRefundAmount: number;
  state: 'PENDING' | 'COMPLETED' | 'FAILED';
  refundType?: 'PHONEPE' | 'STORE_CREDIT' | 'UPI_MANUAL' | 'BANK_MANUAL';
  couponId?: string | null;
  couponCode?: string | null;
  payoutDetails?: RefundPayoutDetails | null;
  utrNumber?: string | null;
  upiId?: string | null;
  bankDetails?: any;
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SearchFilters {
  query?: string;
  categorySlug?: string; // Single slug or comma-separated
  categorySlugs?: string[];
  categoryIds?: string[];
  subcategorySlug?: string; // Single slug or comma-separated
  subcategorySlugs?: string[];
  subcategoryIds?: string[];
  sizes?: string[];
  colors?: string[];
  inStock?: boolean;
  brand?: string;
  minPrice?: number;
  maxPrice?: number;
  attributes?: Record<string, string[]>;
  minRating?: number;
  sort?: 'newest' | 'price-asc' | 'price-desc' | 'rating' | 'best-selling' | 'price_asc' | 'price_desc';
  page?: number;
  tags?: string[];
  status?: ProductStatus;
  limit?: number;
  excludeId?: string;
}

export interface FilterFacetOption {
  value: string;
  label: string;
  count?: number;
}

export interface ColorFacetOption {
  name: string;
  hex: string;
  count?: number;
}

export interface AttributeFacetOption {
  code: string;
  name: string;
  values: FilterFacetOption[];
}

export interface ProductFiltersData {
  categories: Category[];
  subcategories: Subcategory[];
  sizes: FilterFacetOption[];
  colors: ColorFacetOption[];
  priceRange: { min: number; max: number };
  attributes: AttributeFacetOption[];
}

export type GetProductFiltersResponseDto = ApiResponse<ProductFiltersData>;

export interface PaginatedResponse<T> {
  data: T[];
  meta: {
    total: number;
    page: number;
    limit: number;
  };
}

export interface ApiErrorDetail {
  code: string;
  message: string;
  field?: string;
}

export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
  };
}

export interface ApiResponse<T> {
  data: T;
  meta?: Record<string, unknown>;
}

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

// ==========================================
// API DTOs (Data Transfer Objects)
// ==========================================

export interface GetProductsRequestDto extends SearchFilters {
  limit?: number;
}

export type GetProductsResponseDto = PaginatedResponse<Product>;

export type GetProductByIdResponseDto = ApiResponse<Product>;

export type GetCategoriesResponseDto = ApiResponse<Category[]>;
export type GetSubcategoriesResponseDto = ApiResponse<Subcategory[]>;
export type GetCategoryNavigationResponseDto = ApiResponse<Category[]>;

export interface GetCategoryBySlugRequestDto {
  slug: string;
}

export type GetCategoryBySlugResponseDto = ApiResponse<Category>;
export type GetSubcategoryBySlugResponseDto = ApiResponse<Subcategory>;

export type GetCartResponseDto = ApiResponse<{ items: CartItem[]; summary: PaymentSummary }>;

export interface AddToCartRequestDto {
  variantId: string;
  quantity: number;
}
export type AddToCartResponseDto = GetCartResponseDto;

export interface UpdateCartItemRequestDto {
  quantity: number;
}
export type UpdateCartItemResponseDto = GetCartResponseDto;

export type RemoveFromCartResponseDto = GetCartResponseDto;

export type GetWishlistResponseDto = ApiResponse<{ items: Product[] }>;

export interface AddToWishlistRequestDto {
  productId: string;
}
export type AddToWishlistResponseDto = GetWishlistResponseDto;

export type RemoveFromWishlistResponseDto = GetWishlistResponseDto;

export type GetOrdersResponseDto = ApiResponse<Order[]>;
export type GetOrderByIdResponseDto = ApiResponse<Order>;

export interface CreateOrderRequestDto {
  shippingAddressId: string;
  billingAddressId?: string;
  paymentMethodId: string;
}
export type CreateOrderResponseDto = ApiResponse<Order>;

export type GetCurrentUserResponseDto = ApiResponse<User>;

// Auth DTOs
export interface SendOtpRequestDto {
  phone: string;
}

export type SendOtpResponseDto = ApiResponse<{
  message: string;
  phone: string;
  devOtp?: string;
}>;

export interface VerifyOtpRequestDto {
  phone: string;
  token: string;
}

export interface AuthSessionData {
  accessToken: string;
  refreshToken?: string;
  expiresIn?: number;
  user: User;
}

export type VerifyOtpResponseDto = ApiResponse<AuthSessionData>;

export interface UpdateProfileRequestDto {
  firstName?: string;
  lastName?: string;
  email?: string;
  dob?: string;
  addresses?: Address[];
}

export type UpdateProfileResponseDto = ApiResponse<User>;

export type GetReviewsResponseDto = ApiResponse<Review[]>;

// Bulk Operations DTOs
export interface BulkUpdateStatusDto {
  productIds: string[];
  status: ProductStatus;
}

export interface BulkDeleteDto {
  productIds: string[];
}

export * from './pages';
