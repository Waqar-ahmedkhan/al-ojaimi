#!/usr/bin/env bash
set -euo pipefail

TMP_ENV=".env.vercel.tmp"
trap 'rm -f "$TMP_ENV"' EXIT

echo "==> Checking Vercel authentication..."
if ! npx --yes vercel whoami >/dev/null 2>&1; then
  echo "==> Please complete Vercel login in your browser..."
  npx --yes vercel login
fi

if [ ! -f ".vercel/project.json" ]; then
  echo "==> Linking this directory to a Vercel project..."
  npx --yes vercel link
fi

echo "==> Pulling production environment variables..."
npx --yes vercel env pull "$TMP_ENV" --environment=production >/dev/null 2>&1 || true

if ! grep -q '^DATABASE_URL=' "$TMP_ENV" 2>/dev/null; then
  echo "==> No DATABASE_URL found. Adding Neon PostgreSQL via Vercel Marketplace..."
  npx --yes vercel integration add neon
  npx --yes vercel env pull "$TMP_ENV" --environment=production
fi

if ! grep -q '^AUTH_SECRET=' "$TMP_ENV" 2>/dev/null; then
  echo "==> Generating AUTH_SECRET for Vercel Production..."
  SECRET="$(openssl rand -hex 32)"
  printf '%s' "$SECRET" | npx --yes vercel env add AUTH_SECRET production
  npx --yes vercel env pull "$TMP_ENV" --environment=production
fi

echo "==> Loading Neon PostgreSQL connection strings..."
set -a
# shellcheck disable=SC1090
source "$TMP_ENV"
set +a

if [[ "${DATABASE_URL:-}" != postgres* ]]; then
  echo "ERROR: DATABASE_URL is missing or not a PostgreSQL connection string."
  echo "Check Vercel -> Storage -> Neon, then re-run: npm run deploy:vercel"
  exit 1
fi

export DATABASE_URL_UNPOOLED="${DATABASE_URL_UNPOOLED:-$DATABASE_URL}"

echo "==> Pushing Prisma schema to Neon PostgreSQL..."
npx prisma db push --skip-generate

echo "==> Checking whether initial seed is needed..."
EXISTING_COUNT="$(npx tsx -e '
import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();
p.project.count()
  .then((c) => { console.log(c); return p.$disconnect(); })
  .catch(async (e) => { console.error(e); await p.$disconnect(); process.exit(1); });
')"

if [ "$EXISTING_COUNT" = "0" ]; then
  echo "==> Empty database detected — running initial seed..."
  npm run db:seed
else
  echo "==> Database already contains $EXISTING_COUNT project(s) — skipping seed to protect live data."
fi

echo "==> Deploying to Vercel Production..."
npx --yes vercel deploy --prod
