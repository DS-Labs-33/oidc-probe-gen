import { pool } from '../../infrastructure/database';
import { HomeBanner } from '@dclub/types';
import { AppError } from '../../errors/AppError';

function mapBanner(row: any): HomeBanner {
  return {
    id: row.id,
    desktop_image_url: row.desktop_image_url ?? null,
    mobile_image_url: row.mobile_image_url ?? null,
    link_url: row.link_url || '/shop',
    alt_text: row.alt_text ?? null,
    sort_order: Number(row.sort_order ?? 0),
    is_active: Boolean(row.is_active),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export class HomeBannersRepository {
  async listActive(): Promise<HomeBanner[]> {
    const { rows } = await pool.query(
      `SELECT * FROM public.home_banners
       WHERE is_active = true
       ORDER BY sort_order ASC, created_at ASC`
    );
    return (rows || []).map(mapBanner);
  }

  async listAll(): Promise<HomeBanner[]> {
    const { rows } = await pool.query(
      `SELECT * FROM public.home_banners
       ORDER BY sort_order ASC, created_at ASC`
    );
    return (rows || []).map(mapBanner);
  }

  async create(payload: {
    desktop_image_url?: string | null;
    mobile_image_url?: string | null;
    link_url: string;
    alt_text?: string | null;
    sort_order?: number;
    is_active?: boolean;
  }): Promise<HomeBanner> {
    const { rows } = await pool.query(
      `INSERT INTO public.home_banners (
        desktop_image_url, mobile_image_url, link_url, alt_text, sort_order, is_active
      ) VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *`,
      [
        payload.desktop_image_url ?? null,
        payload.mobile_image_url ?? null,
        payload.link_url,
        payload.alt_text ?? null,
        payload.sort_order ?? 0,
        payload.is_active ?? true,
      ]
    );
    return mapBanner(rows[0]);
  }

  async update(
    id: string,
    payload: {
      desktop_image_url?: string | null;
      mobile_image_url?: string | null;
      link_url?: string;
      alt_text?: string | null;
      sort_order?: number;
      is_active?: boolean;
    }
  ): Promise<HomeBanner> {
    const existing = await pool.query('SELECT * FROM public.home_banners WHERE id = $1 LIMIT 1', [id]);
    if (!existing.rows[0]) {
      throw new AppError({ message: 'Home banner not found', statusCode: 404, code: 'NOT_FOUND' });
    }

    const current = existing.rows[0];
    const nextDesktop =
      payload.desktop_image_url !== undefined ? payload.desktop_image_url : current.desktop_image_url;
    const nextMobile =
      payload.mobile_image_url !== undefined ? payload.mobile_image_url : current.mobile_image_url;

    if (!nextDesktop && !nextMobile) {
      throw new AppError({
        message: 'At least one banner image (desktop or mobile) is required',
        statusCode: 400,
        code: 'VALIDATION_ERROR',
      });
    }

    const { rows } = await pool.query(
      `UPDATE public.home_banners
       SET desktop_image_url = $1,
           mobile_image_url = $2,
           link_url = $3,
           alt_text = $4,
           sort_order = $5,
           is_active = $6,
           updated_at = now()
       WHERE id = $7
       RETURNING *`,
      [
        nextDesktop ?? null,
        nextMobile ?? null,
        payload.link_url !== undefined ? payload.link_url : current.link_url,
        payload.alt_text !== undefined ? payload.alt_text : current.alt_text,
        payload.sort_order !== undefined ? payload.sort_order : current.sort_order,
        payload.is_active !== undefined ? payload.is_active : current.is_active,
        id,
      ]
    );

    return mapBanner(rows[0]);
  }

  async remove(id: string): Promise<void> {
    const result = await pool.query('DELETE FROM public.home_banners WHERE id = $1', [id]);
    if (result.rowCount === 0) {
      throw new AppError({ message: 'Home banner not found', statusCode: 404, code: 'NOT_FOUND' });
    }
  }

  async reorder(updates: Array<{ id: string; sort_order: number }>): Promise<void> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const item of updates) {
        await client.query(
          'UPDATE public.home_banners SET sort_order = $1, updated_at = now() WHERE id = $2',
          [item.sort_order, item.id]
        );
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}
