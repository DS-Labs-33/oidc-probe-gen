import { FastifyInstance } from 'fastify';
import * as addressesController from './addresses.controller';
import {
  createAddressSchema,
  updateAddressSchema,
  addressIdParamSchema,
} from './addresses.schema';
import { verifyUser } from '../../middleware/auth';

export async function addressesRoutes(fastify: FastifyInstance) {
  fastify.addHook('onRequest', verifyUser);

  fastify.get(
    '/',
    {
      schema: {
        description: 'Get all address presets for authenticated user',
        tags: ['Addresses'],
      },
    },
    addressesController.listAddresses as any
  );

  fastify.post(
    '/',
    {
      schema: {
        description: 'Create a new address preset in the database',
        tags: ['Addresses'],
        body: createAddressSchema,
      },
    },
    addressesController.createAddress as any
  );

  fastify.put(
    '/:id',
    {
      schema: {
        description: 'Update an existing address preset',
        tags: ['Addresses'],
        params: addressIdParamSchema,
        body: updateAddressSchema,
      },
    },
    addressesController.updateAddress as any
  );

  fastify.delete(
    '/:id',
    {
      schema: {
        description: 'Delete an address preset',
        tags: ['Addresses'],
        params: addressIdParamSchema,
      },
    },
    addressesController.deleteAddress as any
  );

  fastify.patch(
    '/:id/default',
    {
      schema: {
        description: 'Set an address as default delivery address',
        tags: ['Addresses'],
        params: addressIdParamSchema,
      },
    },
    addressesController.setDefaultAddress as any
  );
}
