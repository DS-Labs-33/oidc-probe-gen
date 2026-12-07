import fs from 'fs/promises';
import path from 'path';
import { FastifyRequest, FastifyReply } from 'fastify';
import { pool } from '../../infrastructure/database';
import { config } from '../../config/env';
import { settingsService, type OutfitFinderOption } from './settings.service';
import { couponService } from '../coupons/coupon.service';

const MAX_INFLUENCER_REELS = 24;
const MAX_OUTFIT_FINDER_OPTIONS = 8;

function validateAndNormalizeOutfitFinderOptions(
  raw: unknown
): { options?: OutfitFinderOption[]; error?: string } {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_OUTFIT_FINDER_OPTIONS) {
    return {
      error: `Outfit finder options must contain between 1 and ${MAX_OUTFIT_FINDER_OPTIONS} items.`,
    };
  }

  const seenIds = new Set<string>();
  const normalized: OutfitFinderOption[] = [];

  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== 'object') {
      return { error: `Outfit option #${i + 1} must be an object.` };
    }

    const record = item as Record<string, unknown>;
    const chipLabel = typeof record.chipLabel === 'string' ? record.chipLabel.trim() : '';
    const categorySlug =
      typeof record.categorySlug === 'string'
        ? record.categorySlug.trim()
        : typeof record.targetCategorySlug === 'string'
        ? record.targetCategorySlug.trim()
        : '';
    const rawId = typeof record.id === 'string' ? record.id.trim() : '';
    const id = (rawId || `option-${i + 1}`).toLowerCase().replace(/[^a-z0-9-_]/g, '-').slice(0, 64);

    if (!id) {
      return { error: `Outfit option #${i + 1} must have a valid id.` };
    }
    if (seenIds.has(id)) {
      return { error: `Duplicate outfit option id "${id}".` };
    }
    if (!chipLabel || chipLabel.length > 40) {
      return { error: `Option #${i + 1}: outfit label is required (max 40 characters).` };
    }
    if (!categorySlug || categorySlug.length > 100) {
      return { error: `Option #${i + 1}: recommended category is required.` };
    }

    seenIds.add(id);
    normalized.push({
      id,
      chipLabel,
      categorySlug,
    });
  }

  return { options: normalized };
}

function isValidReelUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 500) return false;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  return /^https?:\/\/.+/i.test(trimmed);
}

async function removeUnreferencedLocalReels(previousUrls: string[], nextUrls: string[]): Promise<void> {
  const nextSet = new Set(nextUrls);
  const removedUrls = previousUrls.filter((url) => !nextSet.has(url));
  if (removedUrls.length === 0) return;

  const storageRoot = path.resolve(config.MEDIA_STORAGE_DIR);
  const prefixSegments = config.MEDIA_URL_PREFIX.split(/[\\/]+/).filter(Boolean);
  const reelsDir = path.resolve(storageRoot, ...prefixSegments, 'site-assets', 'reels');
  const publicOrigin = config.MEDIA_PUBLIC_URL.replace(/\/+$/, '');
  const expectedPrefix = `/${prefixSegments.map(encodeURIComponent).join('/')}/site-assets/reels/`;

  for (const rawUrl of removedUrls) {
    try {
      const pathname = rawUrl.startsWith(publicOrigin)
        ? rawUrl.slice(publicOrigin.length)
        : rawUrl.startsWith('/') ? rawUrl : null;
      if (!pathname || !pathname.startsWith(expectedPrefix)) continue;

      const filename = decodeURIComponent(pathname.slice(expectedPrefix.length));
      if (!filename || filename.includes('/') || filename.includes('\\') || filename === '.' || filename === '..') {
        continue;
      }

      const targetPath = path.resolve(reelsDir, filename);
      if (path.dirname(targetPath) !== reelsDir) continue;
      await fs.rm(targetPath, { force: true });
    } catch {
      // Non-fatal cleanup
    }
  }
}

export class SettingsController {
  static async getPublicOfferBar(req: FastifyRequest, reply: FastifyReply) {
    try {
      const [barSettings, offer] = await Promise.all([
        settingsService.getOfferBarSettings(),
        couponService.getActiveStorewideOffer(),
      ]);

      return reply.send({
        data: {
          active: Boolean(offer),
          discountPercentage: offer?.value ?? null,
          barEnabled: Boolean(offer && barSettings.enabled && barSettings.text),
          barText: offer ? barSettings.text : '',
        },
      });
    } catch (err: any) {
      req.log.error(err);
      return reply.status(500).send({ error: { code: 'INTERNAL_ERROR', message: 'Failed to fetch the active store offer' } });
    }
  }

  static async getPublicSettings(req: FastifyRequest, reply: FastifyReply) {
    try {
      const settingsMap = await settingsService.getSettings();
      return reply.send({ data: settingsMap });
    } catch (err: any) {
      req.log.error(err);
      return reply.status(500).send({ error: { code: 'INTERNAL_ERROR', message: err?.message || 'Failed to fetch settings' } });
    }
  }

  static async getAdminSettings(req: FastifyRequest, reply: FastifyReply) {
    try {
      const { rows: data } = await pool.query('SELECT * FROM public.site_settings ORDER BY key ASC');

      const settingsMap: Record<string, any> = {};
      data.forEach((row) => {
        settingsMap[row.key] = row.value;
      });

      return reply.send({ data: settingsMap, raw: data || [] });
    } catch (err: any) {
      req.log.error(err);
      return reply.status(500).send({ error: { code: 'INTERNAL_ERROR', message: err?.message || 'Failed to fetch settings' } });
    }
  }

  static async updateSettings(req: FastifyRequest, reply: FastifyReply) {
    try {
      const body = req.body as Record<string, any>;
      if (!body || typeof body !== 'object') {
        return reply.status(400).send({ error: { code: 'INVALID_BODY', message: 'Body must be an object of key-value pairs' } });
      }

      const entries = Object.entries(body);
      if (entries.length === 0) return reply.send({ data: {} });

      if (body.offer_bar_enabled !== undefined && typeof body.offer_bar_enabled !== 'boolean') {
        return reply.status(400).send({ error: { code: 'INVALID_OFFER_BAR_SETTINGS', message: 'Offer bar enabled must be a boolean.' } });
      }
      if (body.offer_bar_text !== undefined && (typeof body.offer_bar_text !== 'string' || body.offer_bar_text.trim().length > 180)) {
        return reply.status(400).send({ error: { code: 'INVALID_OFFER_BAR_SETTINGS', message: 'Offer bar text must be a string of at most 180 characters.' } });
      }
      if (
        body.outfit_finder_title !== undefined &&
        (typeof body.outfit_finder_title !== 'string' ||
          body.outfit_finder_title.trim().length === 0 ||
          body.outfit_finder_title.trim().length > 120)
      ) {
        return reply.status(400).send({
          error: {
            code: 'INVALID_OUTFIT_FINDER_SETTINGS',
            message: 'Outfit finder title must be a non-empty string of at most 120 characters.',
          },
        });
      }
      if (
        body.hero_headline !== undefined &&
        (typeof body.hero_headline !== 'string' ||
          body.hero_headline.trim().length === 0 ||
          body.hero_headline.trim().length > 160)
      ) {
        return reply.status(400).send({
          error: {
            code: 'INVALID_HERO_SETTINGS',
            message: 'Hero headline must be a non-empty string of at most 160 characters.',
          },
        });
      }
      if (
        body.hero_subtitle !== undefined &&
        (typeof body.hero_subtitle !== 'string' ||
          body.hero_subtitle.trim().length === 0 ||
          body.hero_subtitle.trim().length > 400)
      ) {
        return reply.status(400).send({
          error: {
            code: 'INVALID_HERO_SETTINGS',
            message: 'Hero description must be a non-empty string of at most 400 characters.',
          },
        });
      }

      let normalizedOutfitOptions: OutfitFinderOption[] | undefined;
      if (body.outfit_finder_options !== undefined) {
        const result = validateAndNormalizeOutfitFinderOptions(body.outfit_finder_options);
        if (result.error || !result.options) {
          return reply.status(400).send({
            error: {
              code: 'INVALID_OUTFIT_FINDER_SETTINGS',
              message: result.error || 'Invalid outfit finder options.',
            },
          });
        }
        normalizedOutfitOptions = result.options;
      }

      let previousReels: string[] = [];
      let normalizedReels: string[] | undefined;
      if (body.influencer_reels !== undefined) {
        if (!Array.isArray(body.influencer_reels) || body.influencer_reels.length > MAX_INFLUENCER_REELS) {
          return reply.status(400).send({
            error: {
              code: 'INVALID_INFLUENCER_REELS',
              message: `Influencer reels must be a list of at most ${MAX_INFLUENCER_REELS} video URLs.`,
            },
          });
        }
        const seen = new Set<string>();
        normalizedReels = [];
        for (const item of body.influencer_reels) {
          if (!isValidReelUrl(item)) {
            return reply.status(400).send({
              error: {
                code: 'INVALID_INFLUENCER_REELS',
                message: 'Each reel entry must be a valid media URL or path.',
              },
            });
          }
          const clean = item.trim();
          if (!seen.has(clean)) {
            seen.add(clean);
            normalizedReels.push(clean);
          }
        }

        const existingRes = await pool.query(
          "SELECT value FROM public.site_settings WHERE key = 'influencer_reels' LIMIT 1"
        );
        if (Array.isArray(existingRes.rows[0]?.value)) {
          previousReels = existingRes.rows[0].value.filter((u: unknown): u is string => typeof u === 'string');
        }
      }

      const values: unknown[] = [];
      const valueGroups = entries.map(([key, value], index) => {
        let safeValue = value;
        if (key === 'offer_bar_text' && typeof value === 'string') {
          safeValue = value.trim();
        } else if (key === 'outfit_finder_title' && typeof value === 'string') {
          safeValue = value.trim();
        } else if (key === 'hero_headline' && typeof value === 'string') {
          safeValue = value.trim();
        } else if (key === 'hero_subtitle' && typeof value === 'string') {
          safeValue = value.trim();
        } else if (key === 'outfit_finder_options' && normalizedOutfitOptions !== undefined) {
          safeValue = normalizedOutfitOptions;
        } else if (key === 'influencer_reels' && normalizedReels !== undefined) {
          safeValue = normalizedReels;
        }
        values.push(key, JSON.stringify(safeValue), new Date().toISOString());
        const offset = index * 3;
        return `($${offset + 1}, $${offset + 2}::jsonb, $${offset + 3})`;
      });
      const { rows: data } = await pool.query(
        `INSERT INTO public.site_settings (key, value, updated_at)
         VALUES ${valueGroups.join(', ')}
         ON CONFLICT (key) DO UPDATE
         SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at
         RETURNING *`,
        values
      );

      settingsService.invalidateCache();

      if (normalizedReels !== undefined && previousReels.length > 0) {
        await removeUnreferencedLocalReels(previousReels, normalizedReels);
      }

      const updatedMap: Record<string, any> = {};
      data.forEach((row) => {
        updatedMap[row.key] = row.value;
      });

      return reply.send({ data: updatedMap });
    } catch (err: any) {
      req.log.error(err);
      return reply.status(500).send({ error: { code: 'INTERNAL_ERROR', message: err?.message || 'Failed to update settings' } });
    }
  }
}
