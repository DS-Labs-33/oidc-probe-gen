const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { Client } = require('pg');
const dotenv = require('dotenv');

const databaseDir = path.resolve(__dirname, '..');
const databaseEnvPath = path.join(databaseDir, '.env');
const backendEnvPath = path.resolve(databaseDir, '../backend/.env');

function readEnv(filePath) {
  return fs.existsSync(filePath)
    ? dotenv.parse(fs.readFileSync(filePath))
    : {};
}

function parseConnectionString(value, name) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${name} must be a valid PostgreSQL connection URL.`);
  }

  if (!['postgres:', 'postgresql:'].includes(url.protocol)) {
    throw new Error(`${name} must use the PostgreSQL protocol.`);
  }

  return {
    host: url.hostname.replace(/^\[|\]$/g, ''),
    port: url.port || '5432',
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.slice(1)),
    sslmode: url.searchParams.get('sslmode'),
    channelBinding: url.searchParams.get('channel_binding'),
  };
}

function postgresEnvironment(connection) {
  const env = { ...process.env };
  env.PGHOST = connection.host;
  env.PGPORT = connection.port;
  env.PGUSER = connection.user;
  env.PGPASSWORD = connection.password;
  env.PGDATABASE = connection.database;
  env.PGSSLMODE = connection.sslmode || 'prefer';
  if (connection.channelBinding) {
    env.PGCHANNELBINDING = connection.channelBinding;
  }
  return env;
}

function waitForExit(child, label) {
  return new Promise((resolve, reject) => {
    child.once('error', (error) => reject(new Error(`Could not start ${label}: ${error.message}`)));
    child.once('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`${label} exited with status ${code}.`));
      }
    });
  });
}

function getMigrationFiles() {
  const migrationsDir = path.join(databaseDir, 'migrations');
  return fs.readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort();
}

async function getSourceBaseline(sourceUrl, migrationFiles, requestedVersion) {
  const client = new Client({ connectionString: sourceUrl });
  await client.connect();
  try {
    const tracker = await client.query(
      "SELECT to_regclass('public._schema_migrations') IS NOT NULL AS exists"
    );
    let trackedVersions = 0;
    if (tracker.rows[0].exists) {
      const result = await client.query(
        'SELECT count(*)::int AS count FROM public._schema_migrations'
      );
      trackedVersions = result.rows[0].count;
    }

    const tables = await client.query(`
      SELECT count(*)::int AS count
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE c.relkind IN ('r', 'p')
        AND n.nspname NOT IN ('pg_catalog', 'information_schema')
        AND n.nspname NOT LIKE 'pg_toast%'
    `);
    if (trackedVersions > 0 || tables.rows[0].count === 0) {
      return [];
    }

    if (!requestedVersion || !migrationFiles.includes(requestedVersion)) {
      throw new Error(
        'The source has a schema but no migration history. Set RESTORED_SCHEMA_VERSION to the exact migration filename that matches the source schema; no baseline was guessed.'
      );
    }

    return migrationFiles.slice(0, migrationFiles.indexOf(requestedVersion) + 1);
  } finally {
    await client.end();
  }
}

async function recordBaseline(targetUrl, baselineVersions) {
  if (baselineVersions.length === 0) {
    return;
  }

  const client = new Client({ connectionString: targetUrl });
  await client.connect();
  try {
    await client.query('BEGIN');
    try {
      await client.query(`
        CREATE TABLE IF NOT EXISTS public._schema_migrations (
          version VARCHAR(255) PRIMARY KEY,
          applied_at TIMESTAMPTZ DEFAULT NOW()
        )
      `);
      const existing = await client.query(
        'SELECT count(*)::int AS count FROM public._schema_migrations'
      );
      if (existing.rows[0].count > 0) {
        await client.query('COMMIT');
        return;
      }

      for (const version of baselineVersions) {
        await client.query(
          'INSERT INTO public._schema_migrations (version) VALUES ($1)',
          [version]
        );
      }
      await client.query('COMMIT');
      console.log(
        `Recorded ${baselineVersions.length} migrations through ${baselineVersions[baselineVersions.length - 1]} as the explicitly confirmed restored schema baseline.`
      );
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }
  } finally {
    await client.end();
  }
}

async function run() {
  if (process.env.MIGRATE_POSTGRES_CONFIRM !== 'YES') {
    throw new Error('Set MIGRATE_POSTGRES_CONFIRM=YES to confirm the full database restore.');
  }

  const databaseEnv = readEnv(databaseEnvPath);
  const backendEnv = readEnv(backendEnvPath);
  const sourceUrl = process.env.SOURCE_DATABASE_URL
    || databaseEnv.SOURCE_DATABASE_URL
    || backendEnv.DATABASE_URL_UNPOOLED
    || databaseEnv.DATABASE_URL_UNPOOLED
    || backendEnv.DATABASE_URL
    || databaseEnv.DATABASE_URL;
  const targetUrl = process.env.DATABASE_URL || databaseEnv.DATABASE_URL;

  if (!sourceUrl || !targetUrl) {
    throw new Error('A source connection and a local DATABASE_URL are required.');
  }

  const source = parseConnectionString(sourceUrl, 'Source connection');
  const target = parseConnectionString(targetUrl, 'Local DATABASE_URL');
  if (!['localhost', '127.0.0.1', '::1'].includes(target.host)) {
    throw new Error('The restore destination must be a local PostgreSQL server.');
  }
  if (source.host === target.host && source.port === target.port && source.database === target.database) {
    throw new Error('The source and destination databases must be different.');
  }

  const migrationFiles = getMigrationFiles();
  const requestedVersion = process.env.RESTORED_SCHEMA_VERSION
    || databaseEnv.RESTORED_SCHEMA_VERSION;
  const baselineVersions = await getSourceBaseline(
    sourceUrl,
    migrationFiles,
    requestedVersion
  );

  const targetClient = new Client({ connectionString: targetUrl });
  await targetClient.connect();
  try {
    const { rows } = await targetClient.query(`
      SELECT count(*)::int AS table_count
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE c.relkind IN ('r', 'p', 'v', 'm', 'f')
        AND n.nspname NOT IN ('pg_catalog', 'information_schema')
        AND n.nspname NOT LIKE 'pg_toast%'
    `);
    if (rows[0].table_count !== 0) {
      throw new Error('The local destination database is not empty; refusing to overwrite it.');
    }
  } finally {
    await targetClient.end();
  }

  console.log('Streaming a full PostgreSQL dump into the empty local database...');
  const dump = spawn('pg_dump', [
    '--format=custom',
    '--no-owner',
    '--no-acl',
    '--dbname', source.database,
  ], { env: postgresEnvironment(source), stdio: ['ignore', 'pipe', 'inherit'] });

  const restore = spawn('pg_restore', [
    '--no-owner',
    '--no-acl',
    '--exit-on-error',
    '--single-transaction',
    '--dbname', target.database,
  ], { env: postgresEnvironment(target), stdio: ['pipe', 'inherit', 'inherit'] });

  let streamError;
  restore.stdin.on('error', (error) => {
    if (error.code !== 'EPIPE') {
      streamError = error;
    }
  });
  dump.stdout.pipe(restore.stdin);

  try {
    await Promise.all([
      waitForExit(dump, 'pg_dump'),
      waitForExit(restore, 'pg_restore'),
    ]);
  } catch (error) {
    if (dump.exitCode === null) dump.kill();
    if (restore.exitCode === null) restore.kill();
    throw error;
  }
  if (streamError) {
    throw new Error(`Database archive stream failed: ${streamError.message}`);
  }

  await recordBaseline(targetUrl, baselineVersions);
  console.log('Full database restore completed.');
}

run().catch((error) => {
  console.error(`Database migration failed: ${error.message}`);
  process.exitCode = 1;
});
