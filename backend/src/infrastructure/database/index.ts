import { Pool } from 'pg';
import { config } from '../../config/env';
import { logger } from '../../logger';

export const pool = new Pool({
  connectionString: config.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

pool.on('error', (err) => {
  logger.error({ err }, 'Unexpected idle client error on database pool');
});

export const initializeDatabase = async () => {
  await pool.query('SELECT 1');
  logger.info('Database infrastructure initialized.');
  
  return {
    status: 'ready'
  };
};

export const shutdownDatabase = async () => {
  await pool.end();
  logger.info('Database infrastructure shut down.');
};
