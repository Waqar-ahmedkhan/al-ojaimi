# Al-Ojaimi DMM-Branch P6 Control Dashboard

Executive Primavera P6 schedule control, site delivery tracking, earned value (EVM) cost control, and commercial reporting dashboard built with **Next.js 16 (App Router + Turbopack)**, **Prisma**, **PostgreSQL**, **Tailwind CSS v4**, and **Recharts**.

## Workspace Modules

1. **Overview (`/`)** — Sparkline KPIs, 4-stage EPC delivery pipeline, S-Curve (`Monthly | Weekly`, `Budget | Contract`), and 40-tick completion gauge.
2. **Schedule & Delays (`/schedule`)** — Delays & Float (`Float | Trend`, Schedule Health arc, 3×2 Delayed Areas grid, sortable task table), Lookahead & Tasks (`Table | Timeline`), and Milestones (`Start → FAT → TCC → PAC → FAC`, burn-up trajectory, tracker).
3. **Site & Delivery (`/delivery`)** — Above-the-fold tabs for Engineering, Materials & FAT, Outage & Testing, and WBS Breakdown with clickable KPI filters and `Delivery Readiness` arc gauge.
4. **Budget & Cash (`/finance`)** — Segmented budget bar, EVM reconciliation, contractual handover dates, `Unbilled Earned (EV − Invoiced)`, and monthly cost histogram.
5. **Updates & Reports (`/updates`)** — 3-channel data ingestion (`.xer`/`.xml`/`.zip`, `.xlsx`/`.csv`, connectors), Manager Notes & Risks register, and print-ready Executive Brief with CSV/XLSX exports.

## Security

- HMAC-SHA256 session cookie verification in `src/proxy.ts` (Web Crypto)
- DB-backed `requireAuth()` and `PROJECT_DIRECTOR` project-scoping across all API routes
- Per-IP/username login rate limiting (`429` on brute force) and safe redirect validation
- Security headers (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`)
- Export filename sanitization, CSV formula injection neutralization, and `25 MB` upload size limit

## Local Setup

```bash
npm install
cp .env.example .env
# Set DATABASE_URL (PostgreSQL) and AUTH_SECRET (openssl rand -hex 32)
npx prisma generate
npx prisma db push
npm run db:seed
npm run dev
```

## Deploy to Vercel + Neon PostgreSQL

> The GitHub repository `Waqar-ahmedkhan/al-ojaimi` is configured as **Private** to protect contract figures and seed data.

### Option 1: One-Command Terminal Deploy (Recommended)

```bash
npm run deploy:vercel
```

`scripts/deploy-vercel.sh` handles everything in order:
1. Logs into Vercel (if your session expired).
2. Links this folder as a Vercel project.
3. Provisions **Neon PostgreSQL** via `vercel integration add neon` (if `DATABASE_URL` is missing), setting both `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` (direct).
4. Generates and uploads `AUTH_SECRET` to Production (if missing).
5. Runs `npx prisma db push --skip-generate` and seeds **only** if the database is empty (`project.count() === 0`).
6. Runs `vercel deploy --prod` and prints your live production URL.

### Option 2: Vercel Dashboard

1. Import `Waqar-ahmedkhan/al-ojaimi` on [vercel.com/new](https://vercel.com/new).
2. Add **Neon (Serverless Postgres)** from Vercel **Storage** (automatically sets `DATABASE_URL` and `DATABASE_URL_UNPOOLED`).
3. Set `AUTH_SECRET` in **Settings → Environment Variables** (`openssl rand -hex 32`).
4. Deploy.
5. Push the schema and seed once against production:

```bash
DATABASE_URL="postgresql://...pooler..." DATABASE_URL_UNPOOLED="postgresql://..." npx prisma db push
DATABASE_URL="postgresql://...pooler..." DATABASE_URL_UNPOOLED="postgresql://..." npm run db:seed
```

> **Note:** Vercel Serverless Functions enforce a **4.5 MB** request body limit. Compress large Primavera P6 `.xml`/`.xer` schedules into `.zip` archives before uploading in production — the importer extracts them automatically.

## Scripts

- `npm run dev` — Start local dev server
- `npm run build` — Generate Prisma client and build Next.js production bundle
- `npm run db:push` — Push Prisma schema to configured PostgreSQL database
- `npm run db:seed` — Seed initial portfolio, schedules, users, and sample registers
- `npm run deploy:vercel` — One-command Vercel + Neon Postgres provisioning & production deploy
- `npx playwright test` — Run end-to-end Playwright test suite
