export const API_ROUTES = {
  v1: {
    auth: '/api/v1/auth',
    products: '/api/v1/products',
    orders: '/api/v1/orders',
    users: '/api/v1/users',
  }
} as const;

export const FEATURE_FLAGS = {
  ENABLE_NEW_CHECKOUT: process.env.ENABLE_NEW_CHECKOUT === 'true',
  ENABLE_REVIEWS: process.env.ENABLE_REVIEWS === 'true',
};
