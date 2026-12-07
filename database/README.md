# DClub local database

For the six-container Docker deployment, native PostgreSQL backup/restore,
Cloudflare Access database administration, and manual operations, see
[`deployment/DOCKER.md`](../deployment/DOCKER.md).

The backend uses plain PostgreSQL through the `pg` driver. SQL repositories and queries do not depend on a database vendor. The default local setup stores PostgreSQL data under `database/data` and media files in the project-root `media` directory.

## Start local PostgreSQL on Windows

Install PostgreSQL command-line/server tools (`initdb`, `pg_ctl`, and `pg_isready`) and make them available on `PATH`, then run:

```powershell
.\database\scripts\start-local.ps1
```

On first start the script creates a private local database password in the ignored `database/.env`, initializes the data directory, and listens on `127.0.0.1:5432` only. The backend reads the database connection from this file. Stop the server with:

```powershell
pg_ctl -D .\database\data stop
```

## Migrating a complete PostgreSQL database

For a full migration, `scripts/migrate-postgres.js` streams a custom-format `pg_dump` archive directly into `pg_restore`. It does not create a plaintext dump file. The destination must be an empty local database, and the script refuses to run unless `MIGRATE_POSTGRES_CONFIRM=YES` is set.

1. Start PostgreSQL locally.
2. Set `SOURCE_DATABASE_URL` to the old PostgreSQL connection string in a private environment (use the unpooled connection if the provider recommends one).
3. Set `DATABASE_URL` to the local connection string in `database/.env`.
4. Set the confirmation variable and run the migration from PowerShell:

   ```powershell
   $env:MIGRATE_POSTGRES_CONFIRM = 'YES'
   node .\database\scripts\migrate-postgres.js
   Remove-Item Env:\MIGRATE_POSTGRES_CONFIRM
   ```

The import includes the source schema and all database data, so do not run the baseline schema or seeds first. The migration is transactional on the destination. Keep the source available until application-level checks and row-count comparisons are complete.

If the source has no `_schema_migrations` history, the script refuses to guess which migrations match its schema. Verify the source schema first, then set `RESTORED_SCHEMA_VERSION` to the exact migration filename (for example, `009_production_hardening.sql`) in `database/.env` or the process environment. Only migrations through that explicitly verified version are recorded on the restored database.

The previous partial legacy export was removed after the complete PostgreSQL restore. Do not use partial exports in place of a full database backup.

## Media storage

Configure `MEDIA_STORAGE_DIR`, `MEDIA_PUBLIC_URL`, and `MEDIA_URL_PREFIX` in the ignored `backend/.env`. The backend writes each file beneath `MEDIA_STORAGE_DIR` using the configured URL prefix and bucket as the relative path, then constructs its public URL from `MEDIA_PUBLIC_URL` plus that same relative path. With `MEDIA_STORAGE_DIR` set to the project root and `MEDIA_URL_PREFIX=media`, uploads are stored under the root-level `media\...` directory and URLs remain `/media/...`. Nginx serves only that media URL path from the media directory; it does not accept admin upload requests or expose the rest of the project.

Legacy remote media must be copied to paths that match their URL paths, and database URLs updated to the configured public media host before disabling the old storage account. The database migration script does not transfer object-storage files.

## Schema maintenance

`schema/init.sql` is the current baseline schema. The sequential files in `migrations/` remain for incremental schema changes, and `scripts/migrate.js` applies each pending migration and its history record atomically under a database advisory lock. Use `scripts/seed.js` only for a newly initialized development database. Re-running it does not overwrite existing `site_settings` values.

```powershell
node .\database\scripts\migrate.js
node .\database\scripts\seed.js
npx tsx .\database\scripts\create-admin.ts
```
