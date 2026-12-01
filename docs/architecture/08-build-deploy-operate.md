# 08 — Build, deploy and operate

The production web app is deployed on Vercel from `main`; GitHub Actions runs PostgreSQL-backed application checks and native iOS archive/TestFlight workflows. Database schema changes ship as Prisma migrations. ([Vercel config](../../vercel.json), [Postgres checks](../../.github/workflows/postgres-checks.yml), [iOS checks](../../.github/workflows/ios-checks.yml), [TestFlight](../../.github/workflows/testflight.yml))

## Environment variables

Names below describe configuration only; never place real values in documentation or commit them. Local development uses `.env.local`; production/preview values belong in Vercel project settings. Signing and App Store Connect secrets belong in GitHub's `apple-signing` environment, not source files. ([environment example](../../.env.example), [deployment guide](../deployment.md), [TestFlight workflow](../../.github/workflows/testflight.yml))

| Variable(s) | Purpose | Where configured |
| --- | --- | --- |
| `DATABASE_URL`, `DIRECT_URL` | Runtime pooled DB connection; direct/session connection for Prisma migrations and admin tooling. | `.env.local`; Vercel for runtime; migration environment. ([Prisma config](../../prisma.config.ts), [DB client](../../src/merchant/db.ts)) |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_STORAGE_BUCKET` | Server-side signed uploads and Storage access. | `.env.local`, Vercel. ([storage](../../src/merchant/storage.ts)) |
| `SUPABASE_PUBLISHABLE_KEY` | Present in `.env.example`, but no source consumer was found; confirm whether it is still needed or remove the sample entry. | `.env.example` only until verified. ([environment example](../../.env.example), [Storage integration](../../src/merchant/storage.ts)) |
| `PAPUPAY_SECRETS_KEY` | AES-GCM Wi-Fi encryption and keyed hashing; 32-byte key material. | `.env.local`, same persistent secret in each environment using the DB; Vercel. ([secrets](../../src/merchant/secrets.ts)) |
| `MAILJET_API_KEY`, `MAILJET_SECRET_KEY`, `MAILJET_SENDER_EMAIL`, `MAILJET_ACCOUNT_SENDER_EMAIL`, `CONTACT_RECIPIENTS` | Sign-in/invitation and contact email delivery. | `.env.local`, Vercel Production/Preview as needed. ([Mailjet client](../../src/lib/mailjet.ts), [email](../../src/merchant/email.ts)) |
| `NEXT_PUBLIC_SITE_URL`, `VERCEL`, `VERCEL_PROJECT_PRODUCTION_URL`, `VERCEL_BRANCH_URL`, `VERCEL_ENV` | Canonical URL, trusted Vercel client-IP header selection and safe origin selection for links/cookies. | `NEXT_PUBLIC_SITE_URL` local/Vercel; remaining values supplied by Vercel. ([site helper](../../src/lib/site.ts), [origin helper](../../src/merchant/auth/origin.ts), [API dispatcher](../../src/guest-api/api.ts)) |
| `PAPUPAY_TRUSTED_CLIENT_IP_HEADER` | Name of a reverse-proxy header that the trusted proxy overwrites; Vercel uses its own forwarded header. | Self-hosted environment only, behind a trusted ingress. ([API dispatcher](../../src/guest-api/api.ts)) |
| `PAPUPAY_WALLET_PASS_TYPE_ID`, `PAPUPAY_WALLET_TEAM_ID` | Apple pass type and Apple Developer team identifiers. | Vercel; local issuer configuration if testing passes. ([Wallet config](../../src/guest-api/wallet.ts)) |
| `PAPUPAY_WALLET_P12_BASE64`, `PAPUPAY_WALLET_P12_PATH`, `PAPUPAY_WALLET_P12_PASSWORD`, `PAPUPAY_WALLET_WWDR_BASE64`, `PAPUPAY_WALLET_WWDR_PATH` | Apple signing certificate/key, password and WWDR intermediate. | Secret manager/Vercel; path alternatives only where private files are mounted. ([Wallet config](../../src/guest-api/wallet.ts)) |
| `PAPUPAY_WALLET_ORIGIN`, `PAPUPAY_WALLET_OPENSSL`, `PAPUPAY_WALLET_WEBSERVICE_ORIGIN`, `PAPUPAY_WALLET_RECOVERY_ORIGIN`, `PAPUPAY_RECOVERY_SECRET` | Pass links, OpenSSL binary, PassKit update service, recovery link origin and recovery signing key. | Vercel; local `.env.local` for issuer testing. ([Wallet config](../../src/guest-api/wallet.ts), [recovery](../../src/guest-api/wallet-recovery.ts)) |
| `PAPUPAY_GOOGLE_WALLET_SERVICE_ACCOUNT_JSON`, `PAPUPAY_GOOGLE_WALLET_SERVICE_ACCOUNT_PATH`, `PAPUPAY_GOOGLE_WALLET_ISSUER_ID`, `PAPUPAY_GOOGLE_WALLET_ORIGIN` | Google service-account signing material, the single PapuPay issuer ID (venue classes are created automatically) and public save-link origin. | Vercel; local `.env.local` for testing. ([Google signer](../../src/guest-api/google-wallet.ts), [class lookup](../../src/guest-api/api.ts)) |
| `PAPUPAY_CARDS_TEST_DATABASE_URL` | Disposable PostgreSQL database for card/Counter/Wallet integration tests. | Local test shell or PostgreSQL CI service. ([Postgres workflow](../../.github/workflows/postgres-checks.yml), [DB tests](../../src/merchant/cards/store.db.test.ts)) |
| `PAPUPAY_BASE_URL` | Target origin for HTTP route smoke tests. | Test shell or CI environment. ([route test](../../scripts/test-web-routes.mjs)) |
| `PAPUPAY_WEB_ORIGIN`, `PAPUPAY_DEVELOPMENT_TEAM`, optional `PAPUPAY_SPM_PATH` | iOS URL build setting, team selection and Swift package cache path. | iOS build environment / GitHub runner. ([project generator](../../scripts/generate-ios.rb), [archive script](../../scripts/ci/archive-ios.sh)) |
| `APP_STORE_CONNECT_KEY_IDENTIFIER`, `APP_STORE_CONNECT_ISSUER_ID`, `APP_STORE_CONNECT_PRIVATE_KEY`, `CERTIFICATE_PRIVATE_KEY` | Signing/provisioning and TestFlight upload credentials. | GitHub `apple-signing` encrypted environment secrets only. ([TestFlight workflow](../../.github/workflows/testflight.yml)) |

`NEXT_PUBLIC_APPLE_WALLET_BADGES` is a client-visible badge feature toggle where used. `NODE_ENV`, `PATH` and `PORT` are runtime/platform values; do not treat them as application secrets. ([Wallet actions](../../src/guest/WalletActions.tsx), [Wallet signer](../../src/guest-api/wallet.ts), [origin helper](../../src/merchant/auth/origin.ts))

## Web deployment and migrations

The `papupay` Vercel project builds the Next.js app on Node 24; `main` is the production branch. `vercel.json` skips deploys when only documentation/native-only files change, except web-served Wallet badge assets. Apply migrations with `npm run db:deploy` before serving code that depends on a new schema. ([Vercel config](../../vercel.json), [Node version](../../.nvmrc), [package scripts](../../package.json), [deployment guide](../deployment.md))

For a fresh local environment, install dependencies, configure `.env.local`, run `npm run db:deploy`, then `npm run dev`. Database migrations need a working `DIRECT_URL`; runtime requests need `DATABASE_URL`. ([Prisma config](../../prisma.config.ts), [README setup](../../README.md))

## CI, tests and iOS releases

The PostgreSQL workflow starts a disposable PostgreSQL 17 service, installs with `npm ci`, deploys migrations, runs `npm test`, `npm run build` and `npm run typecheck`. `npm test` includes guest, merchant and server test suites; DB integration tests use `PAPUPAY_CARDS_TEST_DATABASE_URL`. ([workflow](../../.github/workflows/postgres-checks.yml), [scripts](../../package.json))

`npm run test:routes` makes HTTP checks against an already-running server; set `PAPUPAY_BASE_URL` to target a different origin. ([route test](../../scripts/test-web-routes.mjs), [package scripts](../../package.json))

The iOS archive workflow builds the app and App Clip unsigned on GitHub's Xcode runner, checks packaging and enforces the raw Clip size gate; packaging reports are retained for seven days. ([iOS workflow](../../.github/workflows/ios-checks.yml), [archive script](../../scripts/ci/archive-ios.sh))

The TestFlight workflow is manually dispatched on `main`; it uses the `apple-signing` environment, signs/archives/exports the IPA and uploads through App Store Connect. To test on a phone: (1) dispatch the workflow from `main`, (2) wait for processing, (3) optionally select internal distribution and assign the build to the PapuPay Demo group, (4) accept the TestFlight invitation on the iPhone, then install either the full app or App Clip (only one at a time), and (5) open one of the invocation URLs below. App Clip invocations are configured in App Store Connect/TestFlight; the web association file declares `/app`, `/go/*` and `/v/*` entry points. ([TestFlight workflow](../../.github/workflows/testflight.yml), [association file](../../public/.well-known/apple-app-site-association), [iOS project generator](../../scripts/generate-ios.rb), [cloud-build notes](../cloud-builds.md))

Every venue uses the same three printed links; replace `<slug>` with a live venue's slug. Enter that slug as **clip_venue** when you start the TestFlight workflow and it registers these as the build's App Clip test links.

| TestFlight invocation | URL |
| --- | --- |
| Table | `https://papupay.com/go/<slug>/table` |
| Menu | `https://papupay.com/go/<slug>/menu` |
| Counter | `https://papupay.com/go/<slug>/counter` |

## Common failures

| Symptom | Check |
| --- | --- |
| Guest sees venue not found | Confirm venue status is `LIVE`, slug is correct and DB connectivity is healthy; there is no fallback demo data. ([catalog](../../src/merchant/guest-catalog.ts), [API tests](../../src/guest-api/api.test.ts)) |
| Settings save but guest data seems old | Confirm the save completed and refetch the no-store `/api/v/<slug>/venue` response; verify the venue catalog stamp reflects the saved data. ([venue action](../../src/merchant/actions/venue-settings.ts), [API](../../src/guest-api/api.ts)) |
| Wi-Fi password cannot decrypt | Check `PAPUPAY_SECRETS_KEY` matches the key used to encrypt the saved password; do not rotate without a data migration. ([secrets](../../src/merchant/secrets.ts)) |
| Apple pass unavailable or invalid | Check pass type/team match the certificate, P12 password and WWDR certificate; verify OpenSSL is installed and inspect server logs by error name. ([Wallet issuer](../../src/guest-api/wallet.ts)) |
| Apple pass installs but does not update | Verify web-service origin, pass registration/token, APNs credentials and queue lease; remember drains are triggered after Counter actions, not by a scheduled worker. ([protocol](../../src/guest-api/wallet-protocol.ts), [APNs](../../src/guest-api/wallet-apns.ts), [push integration](../../src/merchant/cards/wallet-push.ts)) |
| Database tests are skipped/fail to connect | Use an isolated PostgreSQL database, apply migrations, and set `PAPUPAY_CARDS_TEST_DATABASE_URL`; never point tests at production data. ([DB tests](../../src/merchant/cards/store.db.test.ts), [workflow](../../.github/workflows/postgres-checks.yml)) |
| Recovery returns unavailable/invalid | Verify recovery origin and stable `PAPUPAY_RECOVERY_SECRET`; check expiry/version and rate-limit response. ([recovery](../../src/guest-api/wallet-recovery.ts)) |

The Next.js app uses Cache Components and the Next 16 `proxy.ts` convention; dashboard refreshes use `revalidatePath`, and post-response tasks use `after()`. Consult the repository-installed Next 16 guides before changing those mechanisms. ([Next config](../../next.config.ts), [proxy](../../src/proxy.ts), [refresh](../../src/merchant/refresh.ts), [Wallet push](../../src/merchant/cards/wallet-push.ts))
