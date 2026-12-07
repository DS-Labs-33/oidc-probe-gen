const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const dotenv = require('dotenv');

// Load environment variables
dotenv.config({ path: path.resolve(__dirname, '../../backend/.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL is required. Configure it in database/.env.');
}

async function runMigrations() {
  console.log('🔄 Connecting to database...');

  const client = new Client({ connectionString });
  await client.connect();
  let migrationLockAcquired = false;

  try {
    await client.query(
      'SELECT pg_advisory_lock(hashtext($1), hashtext($2))',
      ['dclub', 'schema_migrations']
    );
    migrationLockAcquired = true;

    const tracker = await client.query(
      "SELECT to_regclass('public._schema_migrations') IS NOT NULL AS exists"
    );
    if (!tracker.rows[0].exists) {
      const existingTables = await client.query(`
        SELECT count(*)::int AS count
        FROM information_schema.tables
        WHERE table_schema NOT IN ('pg_catalog', 'information_schema')
          AND table_type = 'BASE TABLE'
      `);
      if (existingTables.rows[0].count > 0) {
        throw new Error(
          'This database has an existing schema but no migration history. Refusing to replay historical migrations.'
        );
      }
    }

    // 1. Ensure migrations tracker table exists
    await client.query(`
      CREATE TABLE IF NOT EXISTS public._schema_migrations (
        version VARCHAR(255) PRIMARY KEY,
        applied_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);

    // 2. Read all files in migrations directory
    const migrationsDir = path.resolve(__dirname, '../migrations');
    const files = fs
      .readdirSync(migrationsDir)
      .filter((file) => file.endsWith('.sql'))
      .sort();

    // 3. Fetch already applied versions
    const res = await client.query('SELECT version FROM public._schema_migrations');
    const applied = new Set(res.rows.map((r) => r.version));

    let executedCount = 0;

    for (const file of files) {
      if (applied.has(file)) {
        continue;
      }

      console.log(`⚡ Applying migration: ${file}...`);
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');

      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query(
          'INSERT INTO public._schema_migrations (version) VALUES ($1)',
          [file]
        );
        await client.query('COMMIT');
        console.log(`✅ Applied: ${file}`);
        executedCount++;
      } catch (err) {
        await client.query('ROLLBACK');
        console.error(`❌ Migration failed at ${file}:`, err.message);
        throw err;
      }
    }

    if (executedCount === 0) {
      console.log('✨ Database is already up to date. No pending migrations.');
    } else {
      console.log(`🎉 Successfully applied ${executedCount} migration(s).`);
    }
  } finally {
    if (migrationLockAcquired) {
      await client.query(
        'SELECT pg_advisory_unlock(hashtext($1), hashtext($2))',
        ['dclub', 'schema_migrations']
      );
    }
    await client.end();
  }
}

runMigrations().catch((err) => {
  console.error('Migration error:', err);
  process.exit(1);
});
