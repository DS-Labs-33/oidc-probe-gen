import { FastifyRequest, FastifyReply } from 'fastify';
import { pool } from '../../infrastructure/database';
import { z } from 'zod';

const PageParamsSchema = z.object({
  slug: z.string(),
});

const UpdatePageBodySchema = z.object({
  title: z.string().optional(),
  slug: z.string().optional(),
  content: z.any().optional(),
  meta_title: z.string().optional(),
  meta_description: z.string().optional(),
});

export class PagesController {
  static async listPages(req: FastifyRequest, reply: FastifyReply) {
    try {
      const { rows: data } = await pool.query(
        'SELECT slug, title, meta_title, meta_description, updated_at FROM public.pages ORDER BY created_at ASC'
      );

      return reply.send({ data });
    } catch (err: any) {
      req.log.error(err);
      return reply.status(500).send({ error: { code: 'INTERNAL_ERROR', message: err?.message || 'Internal Server Error' } });
    }
  }

  static async getPageBySlug(req: FastifyRequest, reply: FastifyReply) {
    try {
      const { slug } = PageParamsSchema.parse(req.params);

      const { rows } = await pool.query('SELECT * FROM public.pages WHERE slug = $1 LIMIT 1', [slug]);
      let data = rows[0];

      // If not found, check for canonical slug alias
      if (!data) {
        const aliasMap: Record<string, string> = {
          'terms-and-conditions': 'terms',
          'terms': 'terms-and-conditions',
          'privacy-policy': 'privacy',
          'privacy': 'privacy-policy',
          'refund': 'cancellation-and-refund',
          'refund-policy': 'cancellation-and-refund',
          'cancellation-and-refund': 'refund',
          'shipping': 'shipping-and-delivery',
          'shipping-policy': 'shipping-and-delivery',
          'shipping-and-delivery': 'shipping',
        };

        const targetSlug = aliasMap[slug.toLowerCase()];
        if (targetSlug) {
          const aliasResult = await pool.query('SELECT * FROM public.pages WHERE slug = $1 LIMIT 1', [targetSlug]);
          data = aliasResult.rows[0];
        }
      }

      if (!data) {
        return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Page not found' } });
      }

      return reply.send({ data });
    } catch (err: any) {
      if (err instanceof z.ZodError) {
        return reply.status(400).send({ error: { code: 'VALIDATION_ERROR', message: err.errors[0].message } });
      }
      const errorMessage = err?.message || err?.details || 'Internal Server Error';
      req.log.error(err);
      return reply.status(500).send({ error: { code: 'INTERNAL_ERROR', message: errorMessage } });
    }
  }

  static async updatePageBySlug(req: FastifyRequest, reply: FastifyReply) {
    try {
      const { slug } = PageParamsSchema.parse(req.params);
      const updates = UpdatePageBodySchema.parse(req.body);

      // Separate the new slug from other updates
      const newSlug = updates.slug;
      const dbUpdates: Record<string, any> = { ...updates };
      // Don't include slug in the update payload if it hasn't changed
      if (newSlug && newSlug !== slug) {
        dbUpdates.slug = newSlug;
      } else {
        delete dbUpdates.slug;
      }

      const entries = Object.entries(dbUpdates);
      const values = entries.map(([, value]) => value);
      values.push(slug);
      const setClause = entries.map(([column], index) => `${column} = $${index + 1}`).join(', ');
      const { rows } = await pool.query(
        `UPDATE public.pages SET ${setClause} WHERE slug = $${values.length} RETURNING *`,
        values
      );
      const data = rows[0];

      if (!data) {
         // If page doesn't exist, upsert it
         const insertSlug = newSlug || slug;
         const insertData = { ...updates, slug: insertSlug, title: updates.title || insertSlug };
         const insertEntries = Object.entries(insertData);
         const insertValues = insertEntries.map(([, value]) => value);
         const insertColumns = insertEntries.map(([column]) => column).join(', ');
         const insertPlaceholders = insertEntries.map((_, index) => `$${index + 1}`).join(', ');
         const { rows: insertedRows } = await pool.query(
           `INSERT INTO public.pages (${insertColumns}) VALUES (${insertPlaceholders}) RETURNING *`,
           insertValues
         );
         return reply.send({ data: insertedRows[0] });
      }

      return reply.send({ data });
    } catch (err: any) {
      if (err instanceof z.ZodError) {
        return reply.status(400).send({ error: { code: 'VALIDATION_ERROR', message: err.errors[0].message } });
      }
      const errorMessage = err?.message || err?.details || 'Internal Server Error';
      req.log.error(err);
      return reply.status(500).send({ error: { code: 'INTERNAL_ERROR', message: errorMessage } });
    }
  }
}
