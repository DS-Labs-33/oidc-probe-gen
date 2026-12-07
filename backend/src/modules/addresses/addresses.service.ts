import { pool } from '../../infrastructure/database';
import { AppError } from '../../errors/AppError';
import { logger } from '../../logger';
import type { CreateAddressInput, UpdateAddressInput } from './addresses.schema';

export interface AddressResponse {
  id: string;
  userId: string;
  tag: 'HOME' | 'WORK' | 'OTHER' | string;
  isDefault: boolean;
  firstName: string;
  lastName: string;
  fullName: string;
  phone: string;
  alternativePhone?: string;
  addressLine1: string;
  addressLine2?: string;
  landmark?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  createdAt: string;
  updatedAt: string;
}

function mapDbToAddress(row: any): AddressResponse {
  const firstName = row.first_name || '';
  const lastName = row.last_name || '';
  const fullName = `${firstName} ${lastName}`.trim() || 'Customer';

  return {
    id: row.id,
    userId: row.user_id,
    tag: row.tag || 'HOME',
    isDefault: !!row.is_default,
    firstName,
    lastName,
    fullName,
    phone: row.phone || '',
    alternativePhone: row.alternative_phone || undefined,
    addressLine1: row.address_line1 || '',
    addressLine2: row.address_line2 || undefined,
    landmark: row.landmark || undefined,
    city: row.city || '',
    state: row.state || '',
    postalCode: row.postal_code || '',
    country: row.country || 'India',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const addressesService = {
  async listAddresses(userId: string): Promise<AddressResponse[]> {
    let rows;
    try {
      ({ rows } = await pool.query(
        `SELECT * FROM public.addresses
         WHERE user_id = $1 AND deleted_at IS NULL
         ORDER BY is_default DESC, created_at DESC`,
        [userId]
      ));
    } catch (error) {
      logger.error({ error, userId }, 'Failed to fetch addresses from database');
      throw new AppError({ message: 'Failed to fetch addresses', statusCode: 500, code: 'FETCH_ADDRESSES_FAILED' });
    }

    return rows.map(mapDbToAddress);
  },

  async createAddress(userId: string, input: CreateAddressInput): Promise<AddressResponse> {
    const now = new Date().toISOString();

    const { rows: existing } = await pool.query(
      'SELECT id FROM public.addresses WHERE user_id = $1 AND deleted_at IS NULL',
      [userId]
    );

    const isFirst = existing.length === 0;
    const isDefault = input.isDefault || isFirst;

    if (isDefault) {
      await pool.query(
        'UPDATE public.addresses SET is_default = false, updated_at = $1 WHERE user_id = $2 AND is_default = true',
        [now, userId]
      );
    }

    const firstName = input.firstName.trim();
    const lastName = input.lastName.trim();

    let data;
    try {
      const result = await pool.query(
        `INSERT INTO public.addresses (
          user_id, tag, is_default, first_name, last_name, phone, alternative_phone,
          address_line1, address_line2, landmark, city, state, postal_code,
          country, type, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $16)
        RETURNING *`,
        [
          userId, input.tag || 'HOME', isDefault, firstName, lastName, input.phone.trim(),
          input.alternativePhone?.trim() || null, input.addressLine1.trim(), input.addressLine2.trim(),
          input.landmark.trim(), input.city.trim(), input.state.trim(), input.postalCode.trim(),
          input.country || 'India', 'SHIPPING', now,
        ]
      );
      data = result.rows[0];
    } catch (error) {
      logger.error({ error, userId }, 'Failed to insert address into database');
      throw new AppError({ message: 'Failed to create address', statusCode: 500, code: 'CREATE_ADDRESS_FAILED' });
    }

    return mapDbToAddress(data);
  },

  async updateAddress(userId: string, addressId: string, input: UpdateAddressInput): Promise<AddressResponse> {
    const now = new Date().toISOString();

    const { rows: existingRows } = await pool.query(
      'SELECT * FROM public.addresses WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL LIMIT 1',
      [addressId, userId]
    );
    const existing = existingRows[0];

    if (!existing) {
      throw new AppError({ message: 'Address not found', statusCode: 404, code: 'ADDRESS_NOT_FOUND' });
    }

    if (input.isDefault) {
      await pool.query(
        'UPDATE public.addresses SET is_default = false, updated_at = $1 WHERE user_id = $2 AND is_default = true',
        [now, userId]
      );
    }

    const updatePayload: Record<string, unknown> = {
      updated_at: now,
    };

    if (input.tag !== undefined) updatePayload.tag = input.tag;
    if (input.isDefault !== undefined) updatePayload.is_default = input.isDefault;
    if (input.firstName !== undefined) updatePayload.first_name = input.firstName.trim();
    if (input.lastName !== undefined) updatePayload.last_name = input.lastName.trim();
    if (input.phone !== undefined) updatePayload.phone = input.phone.trim();
    if (input.alternativePhone !== undefined) updatePayload.alternative_phone = input.alternativePhone?.trim() || null;
    if (input.addressLine1 !== undefined) updatePayload.address_line1 = input.addressLine1.trim();
    if (input.addressLine2 !== undefined) updatePayload.address_line2 = input.addressLine2?.trim() || null;
    if (input.landmark !== undefined) updatePayload.landmark = input.landmark?.trim() || null;
    if (input.city !== undefined) updatePayload.city = input.city.trim();
    if (input.state !== undefined) updatePayload.state = input.state.trim();
    if (input.postalCode !== undefined) updatePayload.postal_code = input.postalCode.trim();
    if (input.country !== undefined) updatePayload.country = input.country || 'India';

    const entries = Object.entries(updatePayload);
    const values = entries.map(([, value]) => value);
    values.push(addressId, userId);
    const setClause = entries.map(([column], index) => `${column} = $${index + 1}`).join(', ');
    let data;
    try {
      const { rows } = await pool.query(
        `UPDATE public.addresses SET ${setClause} WHERE id = $${values.length - 1} AND user_id = $${values.length} RETURNING *`,
        values
      );
      data = rows[0];
    } catch (error) {
      logger.error({ error, addressId }, 'Failed to update address in database');
      throw new AppError({ message: 'Failed to update address', statusCode: 500, code: 'UPDATE_ADDRESS_FAILED' });
    }

    return mapDbToAddress(data);
  },

  async deleteAddress(userId: string, addressId: string): Promise<{ success: boolean; id: string }> {
    const now = new Date().toISOString();

    const { rows: existingRows } = await pool.query(
      'SELECT * FROM public.addresses WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL LIMIT 1',
      [addressId, userId]
    );
    const existing = existingRows[0];

    if (!existing) {
      throw new AppError({ message: 'Address not found', statusCode: 404, code: 'ADDRESS_NOT_FOUND' });
    }

    try {
      await pool.query(
        'UPDATE public.addresses SET deleted_at = $1, is_default = false WHERE id = $2 AND user_id = $3',
        [now, addressId, userId]
      );

      // If the deleted address was default, promote the most recently created remaining address to default
      if (existing.is_default) {
        const { rows: remaining } = await pool.query(
          'SELECT id FROM public.addresses WHERE user_id = $1 AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 1',
          [userId]
        );
        if (remaining.length > 0) {
          await pool.query('UPDATE public.addresses SET is_default = true, updated_at = $1 WHERE id = $2', [now, remaining[0].id]);
        }
      }
    } catch (error) {
      logger.error({ error, addressId, userId }, 'Failed to delete address from database');
      throw new AppError({ message: 'Failed to delete address', statusCode: 500, code: 'DELETE_ADDRESS_FAILED' });
    }

    return { success: true, id: addressId };
  },

  async setDefault(userId: string, addressId: string): Promise<AddressResponse> {
    const now = new Date().toISOString();

    const { rows: existingRows } = await pool.query(
      'SELECT * FROM public.addresses WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL LIMIT 1',
      [addressId, userId]
    );
    const existing = existingRows[0];

    if (!existing) {
      throw new AppError({ message: 'Address not found', statusCode: 404, code: 'ADDRESS_NOT_FOUND' });
    }

    await pool.query('UPDATE public.addresses SET is_default = false, updated_at = $1 WHERE user_id = $2', [now, userId]);

    const { rows: [data] } = await pool.query(
      'UPDATE public.addresses SET is_default = true, updated_at = $1 WHERE id = $2 AND user_id = $3 RETURNING *',
      [now, addressId, userId]
    );

    if (!data) {
      throw new AppError({ message: 'Failed to set default address', statusCode: 500, code: 'SET_DEFAULT_FAILED' });
    }

    return mapDbToAddress(data);
  },
};
