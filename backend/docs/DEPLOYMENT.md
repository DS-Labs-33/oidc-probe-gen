# Local DClub Backend

For the six-container Docker deployment, Cloudflare Tunnel routes, media
upload flow, and database backup/restore procedures, see
[`deployment/DOCKER.md`](../../deployment/DOCKER.md).

The backend and PostgreSQL database run on the same Windows machine. PostgreSQL listens on `127.0.0.1:5432`; the API defaults to `127.0.0.1:3002`.

## Start services

From the repository root, start PostgreSQL and run the migration check:

```powershell
.\database\scripts\start-local.ps1
npm --prefix database run migrate
```

Then build and start the API:

```powershell
npm --prefix backend run build
npm --prefix backend start
```

Check the API at `http://127.0.0.1:3002/health`. The backend reads its database connection from the ignored `database/.env` and other settings, including `JWT_SECRET`, from the ignored `backend/.env`. Keep local credentials private and do not commit them.

## Frontend and media URLs

For frontends running on this same machine, set their API URL to `http://localhost:3002/api/v1`. A frontend hosted on Vercel cannot use `localhost` to reach this backend: each visitor's browser would connect to their own computer. Public frontends therefore need a secure public API hostname routed to this machine, and the backend's `CORS_ORIGIN` must list only the trusted frontend origins.

Configure `MEDIA_STORAGE_DIR`, `MEDIA_PUBLIC_URL`, and `MEDIA_URL_PREFIX` in the ignored `backend/.env`. With the project root as `MEDIA_STORAGE_DIR` and `MEDIA_URL_PREFIX=media`, uploads are stored under the root-level `media\<bucket>\...` directory while public URLs remain `/media/...`. Nginx listens on local port 80 and serves only that media URL path from the media directory; admin image uploads are authenticated POST requests to the API, not Nginx. Verify the Nginx listener and a known media URL before relying on uploads from public clients.

## Webhooks

PhonePe and Shiprocket callbacks must target a public HTTPS API hostname routed securely to this machine. Keep their credentials and webhook secrets in private environment configuration; do not put them in source files or deployment manifests.
