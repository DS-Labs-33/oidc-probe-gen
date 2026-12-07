import { brand } from './brand';
import { FEATURE_FLAGS } from './constants';
import { routes } from '../routes';

export const appConfig = {
  brand,
  company: {
    name: brand.companyName,
    address: brand.address,
    supportEmail: brand.supportEmail,
    phone: brand.phone,
  },
  seo: brand.seo,
  social: brand.social,
  commerce: {
    currency: brand.currency,
    locale: brand.locale,
    freeShippingThreshold: 499,
    defaultShippingEstimate: '3-5 business days',
    defaultTaxRate: 0,
  },
  i18n: {
    language: 'en',
    country: 'IN',
  },
  labels: {
    menu: 'Menu',
    account: 'My Account',
  },
  pagination: {
    defaultPage: 1,
    defaultPageSize: 12,
    visiblePages: 3,
  },
  limits: {
    maxCartQuantity: 99,
    maxSearchLength: 80,
    maxReviewRating: 5,
  },
  featureFlags: FEATURE_FLAGS,
  navigation: [
    { label: 'Home', href: routes.public.home },
    { label: 'Maternity Bra', href: routes.public.category('maternity-bra'), slug: 'maternity-bra' },
    { label: 'Seamless Bra', href: routes.public.category('seamless-bra'), slug: 'seamless-bra' },
    { label: 'Maternity Pantie', href: routes.public.category('maternity-pantie'), slug: 'maternity-pantie' },
    { label: 'About', href: routes.public.about },
    { label: 'Contact', href: routes.public.contact },
  ],
  footerLinks: [
    {
      title: 'Shop',
      links: [
        { label: 'All Products', href: routes.public.shop },
        { label: 'Wishlist', href: routes.public.wishlist },
        { label: 'Shopping Cart', href: routes.public.cart },
      ],
    },
    {
      title: 'Company',
      links: [
        { label: 'About Us', href: routes.public.about },
        { label: 'Contact', href: routes.public.contact },
        { label: 'FAQ', href: routes.public.faq },
      ],
    },
    {
      title: 'Account',
      links: [
        { label: 'My Account', href: routes.auth.account },
      ],
    },
  ],
} as const;

export type AppConfig = typeof appConfig;
