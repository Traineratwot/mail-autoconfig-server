# AGENTS.md

## What this is

Single-file Bun HTTP server (`server.ts`) that serves email client autoconfig XML for Thunderbird/Outlook/Apple Mail. All logic lives in one file — no build step, no framework, no tests.

## Quick commands

- **Dev server**: `bun --watch server.ts` (hot reload)
- **Run**: `bun run server.ts`
- **Docker dev**: `docker-compose up -d`
- **Docker prod**: `docker-compose -f docker-compose.prod.yml up -d`
- **Smoke test** (server must be running): `make test`
- **Manual test endpoints**:
  - `curl http://localhost:3000/health`
  - `curl "http://localhost:3000/mail/config-v1.1.xml?emailaddress=test@example.com"`
  - `curl -X POST http://localhost:3000/autodiscover/autodiscover.xml -H "Content-Type: text/xml" -d '<Autodiscover xmlns="http://schemas.microsoft.com/exchange/autodiscover/outlook/requestschema/2006"><Request><EMailAddress>test@example.com</EMailAddress><AcceptableResponseSchema>http://schemas.microsoft.com/exchange/autodiscover/outlook/responseschema/2006a</AcceptableResponseSchema></Request></Autodiscover>'`

## Key facts

- **Runtime**: Bun (not Node). Uses `bun serve()` API. No `node_modules` build step.
- **No test suite**: There are no unit/integration tests. Verify changes manually via curl or `make test`.
- **No linter/formatter configured**: No ESLint, Prettier, or similar config exists.
- **All config via env vars**: IMAP/SMTP host, port, socket type, display names. See `server.ts` lines 4-22 for defaults (Timeweb Cloud).
- **Two XML endpoints**: Thunderbird autoconfig (GET, query param `emailaddress`) and Outlook autodiscover (POST, XML body with `<EMailAddress>`).
- **CI**: GitHub Actions pushes Docker image to `ghcr.io` on push to `master` or version tags. See `.github/workflows/docker.yml`.
- **Docker image**: Alpine-based (`oven/bun:1-alpine`), runs as unprivileged user `nodejs:1001`, read-only filesystem in prod.
- **Production compose** (`docker-compose.prod.yml`): binds to `127.0.0.1:3000` only, expects `.env.production` file, read-only with tmpfs.

## Gotchas

- The `package.json` has `"module": "index.ts"` but the entrypoint is `server.ts` — run `bun run server.ts` explicitly.
- The Makefile `test` target depends on `jq` being installed (for the health check output).
- No `.env.example` file exists despite the README referencing one. Env vars are documented in the README and hardcoded as defaults in `server.ts`.
