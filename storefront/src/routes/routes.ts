export const routes = {
  public: {
    home: '/',
    shop: '/shop',
    categories: '/categories',
    category: (slug: string) => `/shop?category=${encodeURIComponent(slug)}`,
    subcategory: (categorySlug: string, subcategorySlug: string) => `/shop?category=${encodeURIComponent(categorySlug)}&subcategory=${encodeURIComponent(subcategorySlug)}`,
    product: (slug: string) => `/product/${slug}`,
    wishlist: '/wishlist',
    cart: '/cart',
    checkout: '/checkout',
    checkoutSuccess: '/checkout/success',
    about: '/about',
    contact: '/contact',
    faq: '/faq',
    terms: '/terms',
    privacy: '/privacy',
    refund: '/cancellation-and-refund',
    shipping: '/shipping-and-delivery',
  },
  auth: {
    signIn: '/account/sign-in',
    account: '/account',
  },
} as const;

export const routeGroups = {
  public: [
    routes.public.home,
    routes.public.shop,
    routes.public.categories,
    routes.public.wishlist,
    routes.public.cart,
    routes.public.about,
    routes.public.contact,
    routes.public.faq,
    routes.public.terms,
    routes.public.privacy,
    routes.public.refund,
    routes.public.shipping,
  ],
  protected: [routes.auth.account, routes.public.checkout, routes.public.checkoutSuccess],
  guest: [routes.auth.signIn],
} as const;

export type RouteGroupName = keyof typeof routeGroups;
