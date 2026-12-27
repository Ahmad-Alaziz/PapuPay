# 06 — Wallet passes

Apple Wallet is a signed snapshot that can be refreshed after a loyalty event; the guest API remains the source of the live balance. Google Wallet uses a separate signed save-link flow. A guest must first have a card session to issue either pass. ([API handlers](../../src/guest-api/api.ts), [Apple issuer](../../src/guest-api/wallet.ts), [Google signer](../../src/guest-api/google-wallet.ts))

## Apple pass creation

Sweeto keeps its own illustrated pass (Sweeto's palette, its ticket-style stamp strip and, for its six-stamp card on iOS 27, a full-face poster with artwork for each stamp; [assets](../../src/guest-api/wallet-assets)). Every other pass uses one template filled from the venue's dashboard settings: its name as the organization and title, its theme's ink and paper as the card colours, its white logo as the header and notification icon (or its name in text when none is uploaded), and its colours on the stamp strip. Logos are fetched only from the dashboard's own storage. PapuPay appears on the back, as support. ([branding](../../src/guest-api/wallet-branding.ts))

The Apple issuer requires a Pass Type ID, Apple team ID, P12 signing credential and WWDR G4 certificate. It creates `pass.json` and required artwork/localization assets, hashes pass files into the manifest, signs the manifest with OpenSSL using detached S/MIME, and packages the pass as a ZIP with `.pkpass` MIME type. Credentials may be supplied by file path or base64 environment variable; do not put their contents in source control or documentation. ([issuer implementation](../../src/guest-api/wallet.ts))

The pass serial is stable for the venue/card. When update service is enabled, the server stores a pass record and includes its service URL, authentication token, serial/revision headers and recovery link in the signed pass profile. ([issuer](../../src/guest-api/wallet.ts), [PassKit protocol](../../src/guest-api/wallet-protocol.ts), [schema](../../prisma/schema.prisma))

## PassKit update protocol

Apple registers the device and its push token against a pass serial, asks which serials changed since a revision tag, then fetches the updated pass. The API checks the Pass Type ID and the per-pass `ApplePass` authorization token; update responses use ETag and Last-Modified validators. ([PassKit protocol](../../src/guest-api/wallet-protocol.ts))

```mermaid
sequenceDiagram
  participant Wallet as Apple Wallet
  participant API as PassKit endpoint
  participant DB as PostgreSQL
  Wallet->>API: POST registration with pushToken
  API->>DB: Save device and pass registration
  DB-->>API: Registered / already registered
  API-->>Wallet: 201 created or 200 existing
  Wallet->>API: GET changed serials since revision
  API->>DB: Find newer registered passes
  DB-->>API: Serial list / unchanged
  API-->>Wallet: 200 serials or 204
  Wallet->>API: GET pass with ApplePass token
  API->>DB: Read current card and pass revision
  DB-->>API: Current state
  API-->>Wallet: Signed replacement / 304
```

**What to notice:** APNs is only the prompt to fetch; Wallet obtains the current signed pass from the web service. ([protocol](../../src/guest-api/wallet-protocol.ts), [APNs sender](../../src/guest-api/wallet-apns.ts))

## Notification queue and APNs

The `wallet_card_changed` database trigger increments the relevant revision and upserts one notification per device, coalescing multiple changes. A drain claims jobs under a lease, processes up to 16 in one drain, retries transient failures with exponential backoff (up to six hours, honoring `Retry-After`), and removes invalid device tokens. `pushWalletUpdates()` runs the drain in Next.js `after()` after Counter responses. Vercel also calls [the retry endpoint](../../src/app/api/cron/wallet/route.ts) daily at 04:15 UTC. Set a random production-only `CRON_SECRET` to authorize it. ([trigger migration](../../prisma/migrations/20261130200000_guest_activity/migration.sql), [APNs queue](../../src/guest-api/wallet-apns.ts), [push integration](../../src/merchant/cards/wallet-push.ts))

APNs delivery uses the production HTTP/2 endpoint and the Wallet pass certificate; it is not the Apple development push channel. Failed notifications are eligible for the next Counter response or [daily retry](../../vercel.json). Monitor queue age. Each scheduled run checks up to 64 venues with due jobs and stops starting work after 42 seconds. ([APNs sender](../../src/guest-api/wallet-apns.ts), [Counter integration](../../src/merchant/cards/wallet-push.ts))

## Google Wallet

One PapuPay issuer account serves every venue: set `PAPUPAY_GOOGLE_WALLET_ISSUER_ID` and the service account, nothing per venue. When a guest saves a card, the server first makes sure the venue's loyalty class exists and is current through the Google Wallet API (class ID `<issuer>.papupay-venue-<slug>`, the venue's name as issuer, its logo and its card colour), creating or updating it as needed; classes already in sync cost no API calls. It then signs an RS256 JWT save URL with the card's loyalty object, which carries the checkout identifier; the live balance is looked up at the Counter. ([Google signer](../../src/guest-api/google-wallet.ts), [API handler](../../src/guest-api/api.ts))

### Enabling Google Wallet

1. Use a PapuPay-controlled [Google Pay & Wallet Console](https://pay.google.com/business/console/) account. Select or create the issuer. Enable the Google Wallet API and [grant the service account Developer access](https://developers.google.com/wallet/retail/loyalty-cards/getting-started/auth/rest) to that issuer.
2. Use an isolated test deployment with the numeric issuer ID and `PAPUPAY_GOOGLE_WALLET_SERVICE_ACCOUNT_JSON` in server secrets. Run `npm run wallet:check` to check the configuration and `npm run wallet:check -- --online` for a read-only access check. Neither command establishes public approval.
3. Save a test card with an authorized account, scan it at the Counter and capture screenshots. [Request publishing access](https://developers.google.com/wallet/retail/loyalty-cards/test-and-go-live/request-publishing-access) before enabling production credentials. Once approved, set `PAPUPAY_GOOGLE_WALLET_PUBLISHED=true` alongside the production credentials, redeploy and test with a regular customer account. This protects both the save button and the API from demo-only issuance.

When Google Wallet is unavailable, Android guests can save a private image of their QR and short code. Anyone with a copy can present that card. Only the guest page and staff lookup show the current balance.

## Recovery links

Set `PAPUPAY_WALLET_RECOVERY_ORIGIN` to the guest HTTPS origin and configure a dedicated `PAPUPAY_RECOVERY_SECRET`. Download a fresh pass, then confirm recovery in a clean browser before advertising this feature.

When recovery is configured, an Apple pass includes a signed link. Its token identifies a reference, version and expiry; the server verifies its HMAC, applies invalid-attempt limits and requires an explicit confirmation to create a new guest session. The default issuance window is one year; revocation increments a version and prevents future restoration without removing sessions already issued. ([recovery implementation](../../src/guest-api/wallet-recovery.ts), [API handler](../../src/guest-api/api.ts), [recovery UI](../../src/guest/RestoreCard.tsx))

## End-to-end update

The diagram traces a Counter stamp through the database trigger, post-response APNs push and Apple fetch. The sequence is the same when the event is a reward, reversal or recovery-version change. ([Counter actions](../../src/merchant/actions/counter.ts), [trigger migration](../../prisma/migrations/20261130200000_guest_activity/migration.sql), [push integration](../../src/merchant/cards/wallet-push.ts))

```mermaid
sequenceDiagram
  actor Staff
  participant Counter
  participant DB as PostgreSQL
  participant Next as Next.js after()
  participant APNS
  participant Wallet as Apple Wallet
  Staff->>Counter: Record stamp
  Counter->>DB: Insert card event
  DB->>DB: Trigger advances pass revision
  DB->>DB: Queue device notification
  Counter-->>Staff: Return updated balance
  Next->>DB: Claim due notification under lease
  Next->>APNS: Send push token notification
  APNS-->>Wallet: Prompt pass refresh
  Wallet->>Next: GET changed serials and pass
  Next->>DB: Read latest card/pass
  DB-->>Next: Current revision and balance
  Next-->>Wallet: Signed updated pass
```

**What to notice:** card state changes before the push; the pass gets its new balance only when Wallet fetches the replacement from the API. ([store](../../src/merchant/cards/store.ts), [protocol](../../src/guest-api/wallet-protocol.ts))
