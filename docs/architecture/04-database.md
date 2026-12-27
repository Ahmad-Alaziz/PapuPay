# 04 — Database

The database is the shared record of organizations, venue settings, anonymous guest cards, event history and Wallet state. Card balances are calculated from the event log, not stored as a mutable running balance. ([Prisma schema](../../prisma/schema.prisma), [card balance](../../src/merchant/cards/balance.ts))

## Entity relationships

These diagrams group the main Prisma models by domain so table relationships remain readable. Fields shown are primary and foreign keys; the complete column definitions are in the [Prisma schema](../../prisma/schema.prisma).

```mermaid
erDiagram
  ORGANIZATIONS ||--o{ USERS_MEMBERSHIPS : has
  USERS ||--o{ USERS_MEMBERSHIPS : joins
  ORGANIZATIONS ||--o{ VENUES : owns
  ORGANIZATIONS ||--o{ INVITATIONS : sends
  VENUES |o--o{ INVITATIONS : scopes
  VENUES |o--o{ USERS_MEMBERSHIPS : scopes
  VENUES ||--o| VENUE_BILLING : activates
  VENUE_BILLING ||--o{ BILLING_EVENTS : processes
  USERS ||--o{ LOGIN_TOKENS : receives
  USERS ||--o{ SESSIONS : owns
  USERS ||--o{ AUDIT_LOGS : acts
  ORGANIZATIONS ||--o{ AUDIT_LOGS : records
  ORGANIZATIONS {
    uuid id PK
    string slug UK
  }
  USERS {
    uuid id PK
    string email UK
  }
  USERS_MEMBERSHIPS {
    uuid id PK
    uuid user_id FK
    uuid organization_id FK
    uuid venue_id FK
  }
  VENUES {
    uuid id PK
    uuid organization_id FK
    string slug UK
  }
  INVITATIONS {
    uuid id PK
    uuid organization_id FK
    uuid venue_id FK
    string token_hash UK
  }
  LOGIN_TOKENS {
    uuid id PK
    uuid user_id FK
    string token_hash UK
  }
  SESSIONS {
    uuid id PK
    uuid user_id FK
    string token_hash UK
  }
  AUDIT_LOGS {
    uuid id PK
    uuid organization_id FK
    uuid actor_id FK
  }
```

A null venue scope grants organization-wide membership. Owners always have this scope. Managers and staff can instead be assigned one venue within the organization. Each billable venue has one [subscription record](../billing.md). Stripe event IDs prevent duplicate processing. ([schema](../../prisma/schema.prisma))

```mermaid
erDiagram
  VENUES ||--o| VENUE_SETTINGS : configures
  VENUES ||--o{ ASSETS : stores
  VENUES ||--o| LOYALTY_PROGRAMS : defines
  LOYALTY_PROGRAMS ||--o{ LOYALTY_PROGRAM_VERSIONS : freezes
  LOYALTY_PROGRAM_VERSIONS ||--o{ LOYALTY_CARDS : governs
  VENUES ||--o{ LOYALTY_CARDS : hosts
  VENUES {
    uuid id PK
  }
  VENUE_SETTINGS {
    uuid venue_id PK, FK
    uuid logo_asset_id
    uuid banner_asset_id
  }
  ASSETS {
    uuid id PK
    uuid venue_id FK
    string storage_path UK
  }
  LOYALTY_PROGRAMS {
    uuid id PK
    uuid venue_id FK, UK
  }
  LOYALTY_PROGRAM_VERSIONS {
    uuid id PK
    uuid program_id FK
    int version
  }
  LOYALTY_CARDS {
    uuid id PK
    uuid venue_id FK
    uuid version_id FK
    string checkout UK
  }
```

**What to notice:** the venue has one editable programme, while each card points to an immutable contractual programme version. ([schema](../../prisma/schema.prisma), [version freeze](../../src/merchant/cards/store.ts))

```mermaid
erDiagram
  LOYALTY_CARDS ||--o{ LOYALTY_GUEST_SESSIONS : identifies
  LOYALTY_CARDS ||--o{ LOYALTY_CARD_EVENTS : records
  LOYALTY_CARD_EVENTS ||--o| LOYALTY_RECEIPTS : uses
  LOYALTY_CARD_EVENTS ||--o| LOYALTY_CARD_EVENTS : reverses
  VENUES ||--o{ LOYALTY_REVIEW_CLICKS : counts
  VENUES ||--o{ LOYALTY_RATE_LIMITS : limits
  LOYALTY_CARDS {
    uuid id PK
    uuid venue_id FK
    string code
    string checkout UK
  }
  LOYALTY_GUEST_SESSIONS {
    string token_hash PK
    uuid card_id FK
    bigint expires_at
  }
  LOYALTY_CARD_EVENTS {
    uuid id PK
    uuid card_id FK
    string action_id
    bigint sequence UK
  }
  LOYALTY_RECEIPTS {
    uuid venue_id PK, FK
    string receipt PK
    uuid event_id FK, UK
  }
  LOYALTY_REVIEW_CLICKS {
    uuid venue_id PK
    string day PK
  }
  LOYALTY_RATE_LIMITS {
    uuid venue_id PK
    string scope PK
    string client_hash PK
  }
```

**What to notice:** anonymous guest identity is represented by a digest-linked session; the event history records stamps, redemptions and corrections. ([schema](../../prisma/schema.prisma), [store](../../src/merchant/cards/store.ts))

```mermaid
erDiagram
  VENUES ||--o| WALLET_REVISIONS : advances
  LOYALTY_CARDS ||--o{ WALLET_PASSES : has
  WALLET_DEVICES ||--o{ WALLET_REGISTRATIONS : registers
  WALLET_PASSES ||--o{ WALLET_REGISTRATIONS : targets
  WALLET_DEVICES ||--o| WALLET_NOTIFICATIONS : queues
  LOYALTY_CARDS ||--o| WALLET_RECOVERY : restores
  WALLET_PASSES {
    uuid venue_id PK
    string pass_type PK
    string serial PK
    uuid card_id FK
    string auth_token
  }
  WALLET_REVISIONS {
    uuid venue_id PK, FK
    bigint revision
  }
  WALLET_DEVICES {
    uuid venue_id PK
    string pass_type PK
    string device_hash PK
  }
  WALLET_REGISTRATIONS {
    uuid venue_id PK, FK
    string pass_type PK, FK
    string device_hash PK, FK
    string serial PK, FK
  }
  WALLET_NOTIFICATIONS {
    uuid venue_id PK, FK
    string pass_type PK, FK
    string device_hash PK, FK
    string lease_id
  }
  WALLET_RECOVERY {
    uuid card_id PK, FK
    string reference UK
    bigint version
  }
```

**What to notice:** pass registrations and notification jobs are scoped by venue and pass type, while each recovery record belongs to a card. ([schema](../../prisma/schema.prisma), [Wallet protocol](../../src/guest-api/wallet-protocol.ts))

## Table inventory

Retention is not globally scheduled for most records. “No general cleanup found” means the inspected app has no general retention/cleanup job; it does not assert a legal retention period. Rate-limit entries are opportunistically pruned by card-store code. ([card store](../../src/merchant/cards/store.ts), [schema](../../prisma/schema.prisma))

| Table                      | Purpose and key columns                                          | Writers → readers                                                                                                                                                                       | Retention / cleanup                                                 |
| -------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `organizations`            | Merchant identity; `id`, `slug`.                                 | Admin actions → dashboard, auth. ([admin](../../src/merchant/actions/admin.ts))                                                                                                         | No general cleanup found.                                           |
| `users`                    | Dashboard identity; `id`, unique `email`, `is_platform_admin`.   | Auth/admin → dashboard and authorization. ([auth](../../src/merchant/actions/auth.ts))                                                                                                  | No general cleanup found.                                           |
| `memberships`              | User/organization role; `user_id`, `organization_id`, `role`.    | Invitations/admin/team actions → authorization. ([invitations](../../src/merchant/invitations.ts))                                                                                      | Cascades with user/org; no separate cleanup job.                    |
| `venues`                   | Public venue slug, organization and `DRAFT`/`LIVE` status.       | Admin/settings actions → dashboard and guest catalog. ([venue actions](../../src/merchant/actions/venue-settings.ts), [catalog](../../src/merchant/guest-catalog.ts))                   | No general cleanup found.                                           |
| `invitations`              | Hashed invite token, role, expiry/accept/revoke timestamps.      | Invitation actions → team pages and accept handler. ([invitations](../../src/merchant/invitations.ts))                                                                                  | Expiry makes it invalid; row cleanup not found.                     |
| `login_tokens`             | Hashed sign-in link and code digest, attempts, expiry.           | Auth actions → sign-in confirmation. ([auth](../../src/merchant/actions/auth.ts))                                                                                                       | Expired/used rows; no general cleanup found.                        |
| `sessions`                 | Hashed merchant session token and expiry/renewal.                | Session auth → dashboard/server actions. ([session](../../src/merchant/auth/session.ts))                                                                                                | Expired sessions; no general cleanup found.                         |
| `audit_logs`               | Organization, actor, action, target and metadata.                | Audit helper/actions → dashboard audit views. ([audit helper](../../src/merchant/audit.ts))                                                                                             | No general cleanup found.                                           |
| `venue_settings`           | Guest-visible configuration and encrypted Wi-Fi password.        | Settings actions → guest catalog/API. ([settings](../../src/merchant/actions/venue-settings.ts), [catalog](../../src/merchant/guest-catalog.ts))                                        | One row per venue; cascades with venue.                             |
| `assets`                   | Storage path, kind, MIME, size and language.                     | Upload/settings actions → dashboard and guest catalog. ([storage](../../src/merchant/storage.ts), [catalog](../../src/merchant/guest-catalog.ts))                                       | Replaced/detached assets remain stored; no cleanup schedule found.  |
| `loyalty_programs`         | Editable rules/copy and wizard completion.                       | Loyalty actions → guest API for new members. ([loyalty actions](../../src/merchant/actions/loyalty.ts))                                                                                 | One per venue; cascades with venue.                                 |
| `loyalty_program_versions` | Frozen contractual reward rules; `program_id`, `version`.        | Freeze action → cards and balance replay. ([store](../../src/merchant/cards/store.ts), [balance](../../src/merchant/cards/balance.ts))                                                  | Immutable by trigger; retained with programme.                      |
| `loyalty_cards`            | Anonymous card; venue, version, short `code`, unique `checkout`. | Guest API → Counter, guest API, Wallet. ([store](../../src/merchant/cards/store.ts))                                                                                                    | Cascades with venue; no separate cleanup job.                       |
| `loyalty_guest_sessions`   | Digest and expiry for guest card cookie.                         | Guest API → guest-card lookup. ([API](../../src/guest-api/api.ts), [store](../../src/merchant/cards/store.ts))                                                                          | Expiry enforced on lookup; no general cleanup found.                |
| `loyalty_card_events`      | `STAMP`, `REDEEM`, `REVERSAL`; unique venue/action and sequence. | Counter/store → guest balance and Wallet trigger. ([store](../../src/merchant/cards/store.ts), [balance](../../src/merchant/cards/balance.ts))                                          | History retained; UPDATE blocked by trigger, DELETE is not blocked. |
| `loyalty_receipts`         | Venue-scoped unique receipt linked to event.                     | Counter/store → duplicate receipt validation. ([store](../../src/merchant/cards/store.ts))                                                                                              | Removed with associated event; reversed stamp frees receipt.        |
| `loyalty_review_clicks`    | Per-venue/day click counter.                                     | Guest API → dashboard/reporting if used. ([API](../../src/guest-api/api.ts))                                                                                                            | No general cleanup found.                                           |
| `loyalty_rate_limits`      | Hashed client, scope, attempts and expiry.                       | Recovery/rate-limit store → guest recovery checks. ([store](../../src/merchant/cards/store.ts), [recovery](../../src/guest-api/wallet-recovery.ts))                                     | Expired entries opportunistically deleted by card store.            |
| `wallet_revisions`         | Per-venue Wallet update revision.                                | Database trigger → PassKit changed-pass listing. ([trigger migration](../../prisma/migrations/20261130200000_guest_activity/migration.sql), [store](../../src/merchant/cards/store.ts)) | One row per venue; cascades with venue.                             |
| `wallet_passes`            | Pass serial, auth token, revision and card mapping.              | Pass issue/store → PassKit service and APNs queue. ([Wallet protocol](../../src/guest-api/wallet-protocol.ts), [store](../../src/merchant/cards/store.ts))                              | Cascades with card; no general cleanup found.                       |
| `wallet_devices`           | Device hash, push token and registration generation.             | PassKit registration → APNs sender. ([protocol](../../src/guest-api/wallet-protocol.ts), [APNs](../../src/guest-api/wallet-apns.ts))                                                    | Removed when invalid token is reported; otherwise no cleanup found. |
| `wallet_registrations`     | Device-to-pass subscription.                                     | PassKit register/unregister → update lookup. ([protocol](../../src/guest-api/wallet-protocol.ts))                                                                                       | Deleted on unregister or related record deletion.                   |
| `wallet_notifications`     | Per-device coalesced revision, due time, attempts and lease.     | DB trigger → APNs sender. ([trigger migration](../../prisma/migrations/20261130200000_guest_activity/migration.sql), [APNs](../../src/guest-api/wallet-apns.ts))                        | Drained/retried; no independent scheduled worker found.             |
| `wallet_recovery`          | Card recovery reference, expiry and revocation version.          | Recovery/pass issue → recovery API and Wallet pass. ([recovery](../../src/guest-api/wallet-recovery.ts), [protocol](../../src/guest-api/wallet-protocol.ts))                            | Expires after configured window; cascades with card.                |

## Balance and integrity rules

The balance engine replays events by sequence. Stamps are lots with their own expiry; spending consumes the oldest active lots first. Once the goal is reached, a reward is banked and extra stamps carry forward. Earned rewards do not expire. Daily caps use venue-local dates; amount-based earning uses minor currency units. ([balance implementation](../../src/merchant/cards/balance.ts), [loyalty rules](../../src/merchant/loyalty-rules.ts), [venue timezone](../../prisma/schema.prisma))

Example with a 10-stamp goal, 9 active stamps, then 3 new stamps: one reward is earned and 2 active stamps remain. Redeeming one reward reduces the banked reward count, not the remaining 2 stamps. ([balance implementation](../../src/merchant/cards/balance.ts))

| Event              | Active stamps before |    Change | Rewards after | Active stamps after |
| ------------------ | -------------------: | --------: | ------------: | ------------------: |
| Start              |                    0 |         — |             0 |                   0 |
| Nine valid stamps  |                    0 |        +9 |             0 |                   9 |
| Three valid stamps |                    9 |        +3 |             1 |                   2 |
| Redeem one reward  |                    2 | −1 reward |             0 |                   2 |

Counter card writes lock the relevant card row, use a unique `(venue_id, action_id)` for idempotency, and protect receipt use with a unique venue/receipt key. Rate-limit updates take a PostgreSQL transaction-scoped advisory lock per venue and scope so concurrent instances share one bucket safely. Reversals are new events referencing the event they correct. The migration's event trigger rejects UPDATE, but does not prevent DELETE; do not describe the table as fully database-enforced append-only. ([store](../../src/merchant/cards/store.ts), [schema](../../prisma/schema.prisma), [trigger migration](../../prisma/migrations/20261130200000_guest_activity/migration.sql))

The `wallet_card_changed` trigger advances pass/venue revisions and coalesces device notifications after a card event or recovery-version change. ([migration](../../prisma/migrations/20261130200000_guest_activity/migration.sql))

## Data consumers

`R` means read, `W` write, `RW` both, `—` no direct use identified. Background covers in-process expiry/cleanup and post-response tasks, not a separately deployed worker. The mappings summarize the call paths in the [dashboard actions](../../src/merchant/actions), [guest API](../../src/guest-api), [Counter store](../../src/merchant/cards/store.ts), [PassKit protocol](../../src/guest-api/wallet-protocol.ts) and [APNs sender](../../src/guest-api/wallet-apns.ts).

| Table                    | Dashboard | Guest API | Counter | Wallet web service | APNs sender / background |
| ------------------------ | --------- | --------- | ------- | ------------------ | ------------------------ |
| organizations            | RW        | —         | R       | —                  | —                        |
| users                    | RW        | —         | R       | —                  | —                        |
| memberships              | RW        | —         | R       | —                  | —                        |
| venues                   | RW        | R         | R       | R                  | —                        |
| invitations              | RW        | —         | —       | —                  | —                        |
| login_tokens             | RW        | —         | —       | —                  | —                        |
| sessions                 | RW        | —         | —       | —                  | —                        |
| audit_logs               | W/R       | —         | —       | —                  | —                        |
| venue_settings           | RW        | R         | R       | —                  | —                        |
| assets                   | RW        | R         | —       | —                  | —                        |
| loyalty_programs         | RW        | R         | —       | —                  | —                        |
| loyalty_program_versions | W/R       | R         | R       | R                  | —                        |
| loyalty_cards            | —         | RW        | RW      | R                  | R                        |
| loyalty_guest_sessions   | —         | RW        | —       | —                  | —                        |
| loyalty_card_events      | —         | R         | RW      | R                  | R                        |
| loyalty_receipts         | —         | —         | RW      | —                  | —                        |
| loyalty_review_clicks    | —         | W         | —       | —                  | —                        |
| loyalty_rate_limits      | —         | RW        | —       | —                  | —                        |
| wallet_revisions         | —         | —         | —       | R                  | W                        |
| wallet_passes            | —         | RW        | W       | RW                 | R                        |
| wallet_devices           | —         | —         | —       | RW                 | R/W                      |
| wallet_registrations     | —         | —         | —       | RW                 | R                        |
| wallet_notifications     | —         | —         | —       | —                  | RW                       |
| wallet_recovery          | —         | RW        | —       | R                  | —                        |

## Files and database access

Files are stored in the configured Supabase Storage bucket; the `assets` row records the storage path and metadata, while venue settings reference the relevant asset IDs. Browser uploads use signed URLs and the server validates content before attaching. ([storage service](../../src/merchant/storage.ts), [asset upload UI](../../src/components/dashboard/asset-upload.tsx), [schema](../../prisma/schema.prisma))

Prisma models and SQL migrations define the schema; application access runs through server-side code, not a public database API. The environment uses a pooled runtime `DATABASE_URL` and a direct/session `DIRECT_URL` for migration operations. ([Prisma config](../../prisma.config.ts), [database client](../../src/merchant/db.ts), [migrations](../../prisma/migrations))
