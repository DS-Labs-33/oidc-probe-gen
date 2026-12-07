export interface JourneyMilestone {
  id: string;
  year: string;
  title: string;
  description: string;
  imageUrl?: string;
}

export interface AboutPageContent {
  hero: {
    title: string;
    subtitle: string;
  };
  mission: {
    title: string;
    content: string;
  };
  journey: JourneyMilestone[];
}

export interface PrivacySection {
  id: string;
  title: string;
  body: string;
}

export interface PrivacyPageContent {
  title: string;
  sections: PrivacySection[];
}

export type TermsPageContent = PrivacyPageContent;
export type ReturnPageContent = PrivacyPageContent;

export interface LandingPageContent {
  announcement: {
    enabled: boolean;
    text: string;
    highlightText?: string;
    link?: string;
  };
  hero: {
    badge: string;
    title: string;
    subtitle: string;
    mediaType: 'image' | 'video';
    imageUrl?: string;
    videoUrl?: string;
    posterUrl?: string;
    overlayOpacity: number;
    primaryCtaText: string;
    primaryCtaLink: string;
    secondaryCtaText?: string;
    secondaryCtaLink?: string;
    trustBadgeText: string;
  };
  featuredIn: {
    enabled: boolean;
    title: string;
    logos: string[];
  };
  promotionalGrid: {
    title: string;
    cards: Array<{
      id: string;
      tag: string;
      title: string;
      subtitle: string;
      ctaText: string;
      ctaLink: string;
      imageUrl: string;
    }>;
  };
  features: Array<{
    id: string;
    icon: string;
    title: string;
    description: string;
  }>;
  testimonials: {
    enabled: boolean;
    title: string;
    items: Array<{
      id: string;
      author: string;
      location?: string;
      rating: number;
      verified: boolean;
      quote: string;
      product?: string;
    }>;
  };
  newsletter: {
    title: string;
    subtitle: string;
    buttonText: string;
    placeholder: string;
    perkBadge?: string;
  };
}

export interface Page {
  id: string;
  slug: string;
  title: string;
  content: AboutPageContent | PrivacyPageContent | TermsPageContent | ReturnPageContent | LandingPageContent | any;
  meta_title?: string;
  meta_description?: string;
  created_at: string;
  updated_at: string;
}

