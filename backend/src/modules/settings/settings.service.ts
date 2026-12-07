import { pool } from '../../infrastructure/database';

export interface OutfitFinderOption {
  id: string;
  chipLabel: string;
  categorySlug: string;
}

export interface SiteSettingsMap {
  store_name?: string;
  store_domain?: string;
  company_name?: string;
  address?: string;
  contact_email?: string;
  contact_phone?: string;
  phone_display?: string;
  instagram_handle?: string;
  social_instagram?: string;
  social_facebook?: string;
  social_twitter?: string;
  social_whatsapp?: string;
  free_shipping_threshold?: number;
  currency?: string;
  maintenance_mode?: boolean;
  offer_bar_enabled?: boolean;
  offer_bar_text?: string;
  influencer_reels?: string[];
  outfit_finder_title?: string;
  outfit_finder_options?: OutfitFinderOption[];
  hero_headline?: string;
  hero_subtitle?: string;
  [key: string]: any;
}

export interface OfferBarSettings {
  enabled: boolean;
  text: string;
}

export class SettingsService {
  private cache: SiteSettingsMap | null = null;
  private cacheExpiry = 0;
  private readonly TTL_MS = 5 * 60 * 1000;

  async getSettings(): Promise<SiteSettingsMap> {
    const now = Date.now();
    if (this.cache && this.cacheExpiry > now) {
      return this.cache;
    }

    const { rows } = await pool.query('SELECT key, value FROM public.site_settings');
    const settingsMap: SiteSettingsMap = {};
    for (const row of rows) {
      settingsMap[row.key] = row.value;
    }

    this.cache = settingsMap;
    this.cacheExpiry = now + this.TTL_MS;
    return settingsMap;
  }

  async getFreeShippingThreshold(): Promise<number> {
    const settings = await this.getSettings();
    const threshold = Number(settings.free_shipping_threshold);
    return Number.isFinite(threshold) && threshold >= 0 ? threshold : 499;
  }

  async isMaintenanceMode(): Promise<boolean> {
    const settings = await this.getSettings();
    return Boolean(settings.maintenance_mode);
  }

  async getOfferBarSettings(): Promise<OfferBarSettings> {
    const settings = await this.getSettings();
    const textValue = settings.offer_bar_text;

    return {
      enabled: settings.offer_bar_enabled === true,
      text: typeof textValue === 'string' ? textValue.trim().slice(0, 180) : '',
    };
  }

  invalidateCache(): void {
    this.cache = null;
    this.cacheExpiry = 0;
  }
}

export const settingsService = new SettingsService();
