const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../backend/.env') });

function quoteIdentifier(identifier) {
  return `"${identifier.replace(/"/g, '""')}"`;
}

async function verify() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required. Configure it in database/.env.');
  }
  if (!process.env.MEDIA_STORAGE_DIR || !process.env.MEDIA_PUBLIC_URL) {
    throw new Error('MEDIA_STORAGE_DIR and MEDIA_PUBLIC_URL are required. Configure them in backend/.env.');
  }

  const mediaHost = new URL(process.env.MEDIA_PUBLIC_URL).host.toLowerCase();
  const mediaRoot = path.resolve(process.env.MEDIA_STORAGE_DIR);
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();

  try {
    const tables = await client.query(`
      SELECT table_schema, table_name
      FROM information_schema.tables
      WHERE table_type = 'BASE TABLE'
        AND table_schema NOT IN ('pg_catalog', 'information_schema')
      ORDER BY table_schema, table_name
    `);

    let totalRows = 0;
    for (const { table_schema: schema, table_name: table } of tables.rows) {
      const result = await client.query(
        `SELECT count(*)::bigint AS count FROM ${quoteIdentifier(schema)}.${quoteIdentifier(table)}`
      );
      const count = Number(result.rows[0].count);
      totalRows += count;
      console.log(`${schema}.${table}: ${count}`);
    }

    const mediaColumns = await client.query(`
      SELECT table_schema, table_name, column_name
      FROM information_schema.columns
      WHERE table_schema NOT IN ('pg_catalog', 'information_schema')
        AND data_type IN ('text', 'character varying', 'character', 'json', 'jsonb')
        AND column_name ~* '(url|media|image|banner|thumbnail)'
        AND column_name <> 'label_url'
      ORDER BY table_schema, table_name, column_name
    `);

    let staleReferences = 0;
    let checkedMediaReferences = 0;
    const missingMediaFiles = new Set();
    for (const { table_schema: schema, table_name: table, column_name: column } of mediaColumns.rows) {
      const result = await client.query(
        `SELECT ${quoteIdentifier(column)}::text AS value
         FROM ${quoteIdentifier(schema)}.${quoteIdentifier(table)}
         WHERE ${quoteIdentifier(column)} IS NOT NULL
           AND ${quoteIdentifier(column)}::text ~* 'https?://'`
      );

      for (const { value } of result.rows) {
        const urls = value.match(/https?:\/\/[^\s"'<>]+/gi) || [];
        for (const urlValue of urls) {
          const url = new URL(urlValue);
          if (url.host.toLowerCase() !== mediaHost) {
            const hostname = url.hostname.toLowerCase();
            const isNeonStorage = hostname.endsWith('.neon.tech')
              && (/storage/i.test(hostname) || /\/storage\//i.test(url.pathname));
            const isSupabaseStorage = hostname.endsWith('.supabase.co')
              && /\/storage\/v1\/object\//i.test(url.pathname);
            const isObjectStorage = /\.(?:amazonaws\.com|r2\.cloudflarestorage\.com|storage\.googleapis\.com)$/.test(hostname)
              || /\.blob\.core\.windows\.net$/.test(hostname);
            if (isNeonStorage || isSupabaseStorage || isObjectStorage) {
              staleReferences += 1;
            }
            continue;
          }

          const segments = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
          const mediaFile = path.resolve(mediaRoot, ...segments);
          const relativePath = path.relative(mediaRoot, mediaFile);
          if (!relativePath || relativePath === '..' || relativePath.startsWith(`..${path.sep}`) || path.isAbsolute(relativePath)) {
            throw new Error('A local media URL resolves outside the configured storage directory.');
          }

          checkedMediaReferences += 1;
          if (!fs.existsSync(mediaFile) || !fs.statSync(mediaFile).isFile()) {
            missingMediaFiles.add(relativePath);
          }
        }
      }
    }

    console.log(
      `Verified ${tables.rowCount} tables and ${totalRows} rows; ` +
      `checked ${checkedMediaReferences} local media references and found ${missingMediaFiles.size} missing files.`
    );
    for (const missingFile of missingMediaFiles) {
      console.error(`Missing media file: ${missingFile}`);
    }
    if (staleReferences > 0) {
      throw new Error(`${staleReferences} legacy remote media references remain.`);
    }
    if (missingMediaFiles.size > 0) {
      throw new Error(`${missingMediaFiles.size} referenced media files are missing from ${mediaRoot}.`);
    }
  } finally {
    await client.end();
  }
}

verify().catch((error) => {
  console.error(`Database verification failed: ${error.message}`);
  process.exitCode = 1;
});
