# 07 — Security and privacy

Merchant users authenticate with email links/codes and role-based memberships. Guests are anonymous: possession of a random card-session cookie identifies a card; Wallet recovery is a separately signed credential. PapuPay does not need a guest email to operate a loyalty card. ([auth actions](../../src/merchant/actions/auth.ts), [guest API](../../src/guest-api/api.ts), [session schema](../../prisma/schema.prisma))

## Trust boundaries

The browser and mobile clients are untrusted; authorization and loyalty validation happen in server actions/API handlers. Database credentials, encryption/signing keys, email keys and Apple/Google issuer credentials stay server-side. ([Counter actions](../../src/merchant/actions/counter.ts), [API route](../../src/app/api/%5B...venue%5D/route.ts), [environment consumers](../../src))

```mermaid
flowchart LR
  Guest["Guest browser / iOS"] -->|"session cookie / recovery token"| API["Next.js guest API"]
  Staff["Dashboard browser"] -->|"session cookie"| Actions["Authorized server actions"]
  API --> DB[("PostgreSQL")]
  Actions --> DB
  API -->|"signed uploads"| Storage[("Supabase Storage")]
  API -->|"issuer credential"| Apple["Apple Wallet / APNs"]
  API -->|"service-account signature"| Google["Google Wallet"]
  Actions -->|"email API key"| Mail["Mailjet"]
  Admin["PapuPay administrator"] --> Actions
```

**What to notice:** users never receive database credentials or Wallet signing keys; all privileged writes pass through server-side authorization and validation. ([server actions](../../src/merchant/actions), [Wallet signers](../../src/guest-api/wallet.ts), [Google signer](../../src/guest-api/google-wallet.ts))

## Identity, hashing and encryption

| Credential/data                          | Protection and use                                                                                                                     | Source                                                                                                 |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Merchant sign-in link and session tokens | High-entropy random token; only SHA-256 digest stored.                                                                                 | [Auth actions](../../src/merchant/actions/auth.ts), [session code](../../src/merchant/auth/session.ts) |
| Six-digit login code                     | HMAC digest bound to the sign-in link; attempt-limited.                                                                                | [Auth actions](../../src/merchant/actions/auth.ts), [secret helpers](../../src/merchant/secrets.ts)    |
| Guest session cookie                     | Random token in per-venue HttpOnly cookie; SHA-256 digest in `loyalty_guest_sessions`; no guest account/email.                         | [API](../../src/guest-api/api.ts), [card store](../../src/merchant/cards/store.ts)                     |
| Invitation token                         | Random URL token; SHA-256 digest stored; single acceptance flow and expiry.                                                            | [Invitations](../../src/merchant/invitations.ts)                                                       |
| Wi-Fi password                           | AES-256-GCM encrypted with `PAPUPAY_SECRETS_KEY` and bound to venue ID; password is fetched only through the dedicated Wi-Fi endpoint. | [Secret helper](../../src/merchant/secrets.ts), [API](../../src/guest-api/api.ts)                      |
| Recovery token                           | HMAC-signed reference/version/expiry using `PAPUPAY_RECOVERY_SECRET`; separate from Wallet pass signing.                               | [Recovery](../../src/guest-api/wallet-recovery.ts)                                                     |
| Pass auth token                          | Per-pass random bearer credential stored with the pass and compared in constant time by PassKit routes.                                | [Protocol](../../src/guest-api/wallet-protocol.ts), [schema](../../prisma/schema.prisma)               |
| Rate-limit client identifier             | HMAC/keyed hash so raw IP is not stored in the rate-limit table.                                                                       | [Secret helper](../../src/merchant/secrets.ts), [rate limit store](../../src/merchant/cards/store.ts)  |

Never reuse or publish secret values. Rotating `PAPUPAY_SECRETS_KEY` without decrypt/re-encrypt migration makes existing Wi-Fi passwords unreadable; keep the recovery signing key stable to preserve issued links. ([secrets helper](../../src/merchant/secrets.ts), [recovery](../../src/guest-api/wallet-recovery.ts))

## Cookies and rate limits

Merchant sessions use `papupay_session` in development and `__Host-papupay_session` in production, with HttpOnly, SameSite=Lax and Secure in production. Database sessions have a 30-day idle expiry, renewed at most daily, and a one-year hard lifetime. Guest card sessions use `papupay_<slug>_card`, HttpOnly and SameSite=Strict, Secure on HTTPS, and one-year max age. ([merchant session](../../src/merchant/auth/session.ts), [guest cookie helper](../../src/guest-api/api.ts))

| Flow                | Current limit                                                                              | Storage / caveat                                                       | Source                                                                                           |
| ------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Sign-in requests    | 10 per client per 15 minutes in process; at most 3 per email address per 15 minutes in DB. | Client counter is instance-local; email limit persists in DB.          | [Auth actions](../../src/merchant/actions/auth.ts)                                               |
| Email code          | 5 incorrect attempts per one-time token.                                                   | Attempt count stored in `login_tokens`.                                | [Auth actions](../../src/merchant/actions/auth.ts), [schema](../../prisma/schema.prisma)         |
| Recovery            | 12 invalid requests per 15 minutes per venue/client key.                                   | Client key is hashed; successful validation clears/updates the bucket. | [Recovery](../../src/guest-api/wallet-recovery.ts), [store](../../src/merchant/cards/store.ts)   |
| Contact form        | 5 requests per client IP per 10 minutes.                                                   | In-memory per app instance; honeypot returns success without sending.  | [Contact route](../../src/app/api/contact/route.ts), [rate limiter](../../src/lib/rate-limit.ts) |
| Guest card creation | No explicit limit identified.                                                              | Risk/follow-up.                                                        | [API handler](../../src/guest-api/api.ts)                                                        |

Non-GET/HEAD API requests enforce same-origin checks. Client IP is trusted only from Vercel's ingress header or an explicitly configured reverse-proxy header; do not accept a spoofable client-supplied header. ([API dispatcher](../../src/guest-api/api.ts))

## Guest data and audit trail

The guest card stores a short display code, a checkout identifier, card version, timestamps and loyalty events; the guest session stores only a token hash and expiry. Wallet tables add pass serial/auth token, device hash/push token, registration and recovery reference. Wi-Fi passwords are encrypted at rest; venue assets store file metadata and a Storage path. ([schema](../../prisma/schema.prisma), [secrets](../../src/merchant/secrets.ts), [storage](../../src/merchant/storage.ts))

Dashboard account, configuration, invite and membership changes write `audit_logs`; Counter activity is represented by card events with the actor ID and role, rather than a separate audit-log entry for every stamp. No general retention schedule for old sessions/tokens/assets/audit records was found. ([audit helper](../../src/merchant/audit.ts), [card event schema](../../prisma/schema.prisma), [open questions](open-questions.md))

The foundation, accounts, venue settings, loyalty and guest-activity migrations enable row-level security for all application tables; application requests still use server-side database credentials and authorization. Review migration policies whenever a new table is added. ([foundation migration](../../prisma/migrations/20261127005209_foundation/migration.sql), [accounts migration](../../prisma/migrations/20261127010027_accounts/migration.sql), [venue settings migration](../../prisma/migrations/20261127015012_venue_settings/migration.sql), [loyalty migration](../../prisma/migrations/20261129143655_loyalty_programs/migration.sql), [guest activity migration](../../prisma/migrations/20261130200000_guest_activity/migration.sql))
