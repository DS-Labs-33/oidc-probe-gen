# DClub Docker deployment (Windows host)

This is a manually operated, single-host deployment. The root Compose file
defines the backend, media, database, and tunnel; `compose.frontends.yaml`
defines the storefront and admin panel. Use both files together to run all
six containers. It does not include CI/CD, a deployment watcher, or automatic
database migrations. The only host bind mount is the existing
project-root `media/` directory; PostgreSQL data lives in the named Docker
volume `dclub-postgres-data`. The read-only Nginx configuration and
PostgreSQL initialization script are also mounted from the project.

The storefront, admin panel, API, and media origin are reachable through
Cloudflare Tunnel only. PostgreSQL has no published host port and is reachable
only on the private `backend-db` Docker network. Do not publish port 5432.

## 1. Prerequisites and private configuration

1. Install Docker Desktop for Windows and use Linux containers. Start Docker
   Desktop manually; this project does not start or manage Docker Desktop.
2. Confirm the repository-root `media/` directory contains the migrated media.
   Keep the stopped native PostgreSQL data under `database/data` as an
   untouched fallback until the Docker database has been accepted and backed
   up.
3. Use the existing `storefront/.env`, `admin/.env`, `backend/.env`, and
   `database/.env` files. Do not create Docker-specific frontend settings or
   env files. Compose loads each frontend's existing `.env` into its container,
   and each image build reads that same project `.env`. Set their existing API
   URLs to the production API origin; do not add Docker-specific frontend
   variables or put secrets in the frontend env files. Use the project's
   `.env.example` files as references without overwriting local settings or
   copying placeholder secrets over real credentials. Create the tunnel-token
   file:

   ```powershell
   New-Item -ItemType Directory -Force .\.secrets | Out-Null
   ```

4. Set `API_URL=https://api.thedclub.com` and
   `NEXT_PUBLIC_API_URL=https://api.thedclub.com/api/v1` in both frontend
   `.env` files. Keep each `.env`'s `PORT` aligned with its container port
   (3000 for storefront, 3001 for admin). In `backend/.env`, set `API_URL` to
   the public API origin, `FRONTEND_URL` to the storefront origin, and
   `CORS_ORIGIN` to the comma-separated storefront/admin origins. Set
   `MEDIA_PUBLIC_URL` to `https://media.thedclub.com`. Media storage is fixed
   to the repository's `media/` directory.
5. Use your existing `POSTGRES_PASSWORD` and `JWT_SECRET` values from
   `database/.env` and `backend/.env`; do not replace them for Docker. The
   Compose file builds the container database URL from the database
   credentials, so the local `DATABASE_URL` remains unchanged.

6. Create a Cloudflare Tunnel token in Cloudflare Zero Trust and save the
   token as a single line in the ignored file
   `.secrets/cloudflare-tunnel-token`. Keep it private and out of source
   control or support tickets.
7. Restrict the existing environment files and secret directory to the
   deploying account:

   ```powershell
   $currentUser = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
   @('.\storefront\.env', '.\admin\.env', '.\backend\.env', '.\database\.env') | ForEach-Object {
     icacls $_ /inheritance:r /grant:r "${currentUser}:(F)"
   }
   icacls .\.secrets /inheritance:r /grant:r "${currentUser}:(OI)(CI)F"
   ```

Compose passes database and application secrets as container environment
variables. Docker administrators can inspect container configuration; restrict
access to the Windows account and Docker Desktop host accordingly.

Set this once in each PowerShell window before running Compose:

```powershell
$composeFiles = @('-f', '.\compose.yaml', '-f', '.\compose.frontends.yaml')
$composeEnvFiles = @(
  '--env-file', '.\storefront\.env',
  '--env-file', '.\admin\.env',
  '--env-file', '.\backend\.env',
  '--env-file', '.\database\.env'
)
```

Use `docker compose @composeFiles @composeEnvFiles` for commands, for example
`docker compose @composeFiles @composeEnvFiles ps`. The two Compose files
combine into one application; the frontend services are defined in
`compose.frontends.yaml` and share the root file's `ingress` network. Compose
reads the existing env files for `${...}` interpolation, and each service
loads only its own project `.env` as configured in its Compose file.

## 2. Preserve and transfer the native database

The Windows PostgreSQL data directory is not compatible with the Linux
PostgreSQL container. Export a custom-format logical backup from the running
native server and restore that backup into the new named volume. This does not
modify or remove the native database. Do not initialize the container from
`database/data`, run the baseline schema over the restored database, or seed
the restored production data.

1. Start the existing local PostgreSQL server and verify it is healthy:

   ```powershell
   .\database\scripts\start-local.ps1
   ```

2. Create and verify a protected, custom-format database dump. The password
   is read into the child process environment and is not printed:

   ```powershell
   New-Item -ItemType Directory -Force .\.backups | Out-Null
   $local = @{}
   foreach ($line in Get-Content .\database\.env) {
     if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)$') {
       $local[$matches[1]] = $matches[2].Trim().Trim('"').Trim("'")
     }
   }
   $env:PGPASSWORD = $local.POSTGRES_PASSWORD
   try {
     pg_dump --host 127.0.0.1 --port 5432 --username $local.POSTGRES_USER `
       --dbname $local.POSTGRES_DB --format=custom --no-owner --no-acl `
       --file .\.backups\dclub.dump
     if ($LASTEXITCODE -ne 0) { throw 'Native PostgreSQL dump failed.' }
   } finally {
     Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
   }
   if ((Get-Item .\.backups\dclub.dump).Length -eq 0) {
     throw 'The database dump is empty.'
   }
   Get-FileHash .\.backups\dclub.dump -Algorithm SHA256
   ```

   `pg_dump` must be PostgreSQL 18 or newer for the PostgreSQL 18 source
   server. Store the dump and its checksum somewhere outside this machine
   before accepting the migration.
3. Back up media separately. Keep the original folder in place; the copy
   command does not mirror-delete the destination:

   ```powershell
   robocopy .\media .\.backups\media /E /R:1 /W:1
   if ($LASTEXITCODE -ge 8) { throw 'Media backup failed.' }
   ```

   Copy the media backup off-machine too. The database dump does not contain
   the uploaded files.
   A previous media audit found one referenced product image missing from
   the source folder:
   `product-media/products/56c5a788-6765-4aeb-a9fb-9edfb92b7d71/variants/PINKGREY000000/1789644173517-4.jpg`.
   Recover it from the original source if available, or resolve/document that
   specific database reference before cutover; the verifier below will fail
   while the file is absent.
4. Stop the native PostgreSQL server gracefully and leave it stopped while
   operating the container deployment. Retain both `database/data` and its
   credentials unchanged as a rollback source.

## 3. Restore, validate, and start

Run all commands from the repository root. Every Compose command uses both
Compose files and the existing four project `.env` files; no root or
Docker-specific env file is needed.

1. Start only a new, empty container database for the initial migration. Do
   not run this restore procedure against an existing deployment or a named
   volume that already contains valuable data:

   ```powershell
   docker compose @composeFiles @composeEnvFiles up -d database
   docker compose @composeFiles @composeEnvFiles ps
   ```

   The `database` health check must report healthy before restoring. On first
   initialization, the mounted init script removes superuser, database-create,
   role-create, and replication privileges from the application database
   role. It remains the database owner so the application and migration
   scripts can manage their schema.
2. Restore the native dump into the empty database. Replace `dclub` in the
   command if `POSTGRES_USER` or `POSTGRES_DB` was changed. Run the redirection
   through `cmd.exe` so PowerShell does not reinterpret the binary archive:

   ```powershell
   cmd.exe /d /c "docker compose -f compose.yaml -f compose.frontends.yaml --env-file .\storefront\.env --env-file .\admin\.env --env-file .\backend\.env --env-file .\database\.env exec -T database pg_restore --no-owner --no-acl --exit-on-error --single-transaction -U dclub -d dclub < .backups\dclub.dump"
   if ($LASTEXITCODE -ne 0) { throw 'Database restore failed; do not start the app.' }
   ```

   If restore fails, the transaction rolls back. Investigate the error and
   retain the source and dump; do not delete the named volume or native data.
3. Build the backend image, then run the existing migration tracker and
   database/media verifier against the restored database. The migration
   runner applies only unapplied migrations; it does not replay the baseline
   schema. Review every migration before running it on production data:

   ```powershell
   docker compose @composeFiles @composeEnvFiles build backend
   docker compose @composeFiles @composeEnvFiles run --rm --no-deps backend node database/scripts/migrate.js
   docker compose @composeFiles @composeEnvFiles run --rm --no-deps backend node database/scripts/verify-all.js
   ```

   Resolve any verifier failures before exposing the site. Do not proceed if
   the restored row counts, migration history, or media references differ from
   the expected source.
4. Build and manually start the complete stack:

   ```powershell
   docker compose @composeFiles @composeEnvFiles up -d --build
   docker compose @composeFiles @composeEnvFiles ps
   docker compose @composeFiles @composeEnvFiles logs --tail 100
   ```

   Confirm all six services are healthy. `docker compose up` does not run the
   migration or seed scripts automatically.

## 4. Configure Cloudflare Tunnel and Access

In Cloudflare Zero Trust, attach the token to the intended remotely managed
tunnel and create these public-hostname routes. The service names are the
Compose DNS names; use HTTP between the tunnel and the private containers:

| Hostname setting | Tunnel service |
|---|---|
| Host from `FRONTEND_URL` in `backend/.env` | `http://storefront:3000` |
| Your chosen admin hostname | `http://admin-panel:3001` |
| Host from `API_URL` in `backend/.env` | `http://backend:3002` |
| `media.thedclub.com` | `http://media:80` |

Create explicit Cloudflare Access policies appropriate to the admin site and
operators. Choose a hostname for database administration and protect it with
a Cloudflare Access application and an allow-list limited to the intended
database administrators. Add a separate TCP public-hostname route for that
hostname and the service `tcp://database:5432`. Do not create a direct public database port or a
non-Access database hostname. The DB hostname is for Cloudflare Access TCP
clients, not ordinary direct Internet connections.

Configure provider callbacks using the public API origin in `backend/.env`
(`API_URL`):
`<BACKEND_URL>/api/v1/checkout/webhook` for PhonePe and
`<BACKEND_URL>/api/v1/shipping/tracking-events` for Shiprocket. Set matching
webhook credentials/tokens in `backend/.env`.

For remote administration, an authorized operator installs/runs `cloudflared`
locally and opens the Access tunnel:

```powershell
cloudflared access tcp --hostname db-admin.example.com --url 127.0.0.1:15432
```

Use `127.0.0.1:15432` with `psql`, pgAdmin, or another PostgreSQL client, with
the configured database/user/password. Complete the Cloudflare Access login
when prompted. Stop the local `cloudflared` process when finished. Locally,
use the same client against `127.0.0.1:15432` only while this Access TCP
forward is running; the database is intentionally not published on a host
port.

The media Nginx service is a read-only origin for `GET /media/...` on port 80
inside the Compose network. Admin image uploads remain authenticated multipart
`POST` requests to the API (`/api/v1/media/upload`); the API writes into the
shared host media folder and the media origin serves those files afterward.
Nginx does not accept uploads and returns 404 for paths outside `/media/` and
`/healthz`.

## 5. Routine manual operations

```powershell
# Status and recent logs
docker compose @composeFiles @composeEnvFiles ps
docker compose @composeFiles @composeEnvFiles logs --tail 100 backend

# Stop containers without deleting persistent data
docker compose @composeFiles @composeEnvFiles stop

# Start existing containers again
docker compose @composeFiles @composeEnvFiles start

# Rebuild after reviewing source changes; this does not auto-deploy
docker compose @composeFiles @composeEnvFiles up -d --build

# Run a reviewed database migration explicitly, after taking a backup
docker compose @composeFiles @composeEnvFiles run --rm --no-deps backend node database/scripts/migrate.js

# Open an interactive SQL session on the host through Docker's private network
docker compose @composeFiles @composeEnvFiles exec -it database psql -U dclub -d dclub
```

The PostgreSQL database is the named volume `dclub-postgres-data`; media is
the repository-root `media/` directory. Back these up independently.
Keep `database/data` as the native rollback copy until the new deployment has
been accepted and tested.

For a logical production backup of the container database, redirect a
custom-format dump to a protected host path:

```powershell
cmd.exe /d /c "docker compose -f compose.yaml -f compose.frontends.yaml --env-file .\storefront\.env --env-file .\admin\.env --env-file .\backend\.env --env-file .\database\.env exec -T database pg_dump --format=custom --no-owner --no-acl -U dclub -d dclub > .backups\dclub-container.dump"
if ($LASTEXITCODE -ne 0) { throw 'Container database backup failed.' }
Get-FileHash .\.backups\dclub-container.dump -Algorithm SHA256
```

To restore that archive in place, first take a fresh backup, verify the dump
and checksum, then stop the application services while keeping `database`
running:

```powershell
docker compose @composeFiles @composeEnvFiles stop storefront admin-panel backend media cloudflare-tunnel
cmd.exe /d /c "docker compose -f compose.yaml -f compose.frontends.yaml --env-file .\storefront\.env --env-file .\admin\.env --env-file .\backend\.env --env-file .\database\.env exec -T database pg_restore --clean --if-exists --no-owner --no-acl --exit-on-error --single-transaction -U dclub -d dclub < .backups\dclub-container.dump"
if ($LASTEXITCODE -ne 0) { throw 'Database restore failed; keep the app services stopped.' }
docker compose @composeFiles @composeEnvFiles run --rm --no-deps backend node database/scripts/verify-all.js
docker compose @composeFiles @composeEnvFiles start
```

This replaces database objects, so confirm the target and configured database
and user names before executing it. Change `dclub` and the archive path when
needed. If the restore or verification fails, leave the application services
stopped and recover deliberately; do not use `docker compose down --volumes`.

`docker compose @composeFiles @composeEnvFiles down` preserves the named volume by default, but it removes
the containers and networks. Never add `--volumes`/`-v` for routine shutdown:
that deletes the persistent PostgreSQL volume. Changing `POSTGRES_PASSWORD`
in `database/.env` does not rotate the password inside an already initialized
database; coordinate a SQL role-password change with the connection-string
update instead.

## Network and operational boundaries

- The four application/origin services and `cloudflare-tunnel` share the
  `ingress` network; only the API and tunnel also join the internal
  `backend-db` network alongside PostgreSQL.
- Compose has no `ports:` mappings. App and database ports are not bound to
  the Windows host.
- The tunnel token is a Docker Compose secret mounted read-only in the tunnel
  container. The database password and application keys are private
  project-local `.env` values; keep backups encrypted and access-limited.
- Image versions are pinned in Compose/Dockerfiles. Updates, builds, restores,
  migrations, and rollouts are operator-initiated. No CI/CD or auto-update
  service is installed.
- The existing local PostgreSQL files, credentials, and media folder are
  preserved. This guide describes an operator-run migration; no migration or
  deployment has been run by adding these files.
