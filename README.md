# Cloud Photos

End-to-end encrypted cloud photo sharing app (Expo + Fastify + Postgres + Cloudflare R2 + Clerk).

Photos are encrypted on-device before upload. The API and object storage only ever hold ciphertext and wrapped keys.

## Monorepo layout

```
apps/api        Fastify REST API
apps/mobile     Expo (iOS / Android / web)
packages/shared Shared Zod schemas + client crypto helpers
```

## Prerequisites

- Node.js 20+
- Docker (for local Postgres)
- Clerk account (publishable + secret keys)
- Cloudflare R2 bucket + API token (optional — without R2 the API uses local disk storage)

## Storage

Without Cloudflare R2 credentials, the API stores encrypted blobs under `apps/api/.local-storage/` and issues local PUT/GET URLs. Configure R2 in `.env` for production-like storage.

## Setup

1. Copy env defaults:

```bash
cp .env.example .env
cp .env.example apps/api/.env
# Also set EXPO_PUBLIC_* values for the mobile app (Expo reads process env / app .env)
cp .env.example apps/mobile/.env
```

2. Fill in Clerk and (when ready) R2 values in those `.env` files.

3. Start Postgres:

```bash
docker compose up -d
```

4. Install dependencies from the repo root:

```bash
npm install
```

5. Build shared package and run migrations:

```bash
npm run build -w @photo-sharing/shared
npm run db:migrate
```

6. Run API and mobile (separate terminals):

```bash
npm run dev:api
npm run dev:mobile
```

## MVP checklist

- Sign up / sign in with Clerk
- Create photo passphrase + save recovery phrase
- Upload a photo (encrypted client-side → R2 or local storage via URL)
- Open the photo (download ciphertext → decrypt locally)
- Create an album and share with a friend who already has an account

## Security notes

- Never commit real `.env` files
- Presigned URLs expire in minutes (`R2_PRESIGN_EXPIRES_SECONDS`)
- Audit logs record share/upload metadata only — never photo content
- Trust copy in the UI ("not even we can view them") matches the E2EE architecture in this codebase
- Client crypto uses TweetNaCl (secretbox/box) + scrypt for passphrase/recovery KDF

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev:api` | Start Fastify with watch mode |
| `npm run dev:mobile` | Start Expo |
| `npm run db:migrate` | Apply SQL migrations |
| `npm run build` | Build shared + API |
| `npm run typecheck` | Typecheck workspaces |
