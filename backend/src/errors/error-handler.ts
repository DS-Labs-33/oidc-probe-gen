import type { FastifyError, FastifyRequest, FastifyReply } from 'fastify';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';
import { AppError } from './AppError';
import { logger } from '../logger';

export function errorHandler(
  error: FastifyError | Error,
  request: FastifyRequest,
  reply: FastifyReply
) {
  console.log('ErrorHandler caught error:', {
    code: (error as any).code,
    message: error.message,
    validation: (error as any).validation,
    isZod: hasZodFastifySchemaValidationErrors(error)
  });

  // Normalize fastify validation errors (e.g. from Zod or internal schema)
  if (hasZodFastifySchemaValidationErrors(error)) {
    reply.status(400).send({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details: error.validation,
      },
    });
    return;
  }

  // Handle generic fastify validation errors not caught by above (fallback)
  if ((error as any).code === 'FST_ERR_VALIDATION' || ('validation' in error && (error as any).validation)) {
    const details = (error as any).validation || (error as any).details;
    reply.status(400).send({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details: details,
      },
    });
    return;
  }

  // Handle our custom AppErrors
  if (error instanceof AppError) {
    reply.status(error.statusCode).send({
      error: {
        code: error.code,
        message: error.message,
        details: error.details,
      },
    });
    return;
  }

  // Default fallback for unknown errors
  logger.error({ err: error, reqId: request.id }, 'Unhandled exception');

  const statusCode = ('statusCode' in error && error.statusCode) ? error.statusCode : 500;
  const message = statusCode >= 500 ? 'Internal Server Error' : error.message;

  reply.status(statusCode).send({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message,
    },
  });
}
