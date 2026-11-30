# Open questions and known risks

This document records implementation risks and places where older documentation disagreed with the current source. Source code is treated as authoritative. The top five operational/product questions are first.

## Top five follow-ups

1. **Should card creation be rate-limited?** `POST /loyalty/card` creates anonymous cards but has no explicit per-client limit; decide whether abuse controls are needed. ([API handler](../../src/guest-api/api.ts))
2. **Should Wallet notifications have a scheduled drain?** Queue retry/backoff exists, but draining is triggered by Counter actions and there is no dedicated periodic worker; a failure may wait for a later Counter response. ([queue](../../src/guest-api/wallet-apns.ts), [trigger](../../prisma/migrations/20261130200000_guest_activity/migration.sql), [push hook](../../src/merchant/cards/wallet-push.ts))
3. **Should card-event DELETE be blocked at the database layer?** The event trigger rejects UPDATE, but does not reject DELETE; application corrections are modeled as reversals. ([migration](../../prisma/migrations/20261130200000_guest_activity/migration.sql), [schema](../../prisma/schema.prisma))
4. **What are retention/cleanup requirements?** No general cleanup schedule was found for expired sessions/tokens/invitations, detached assets, review counters, old audit rows or Wallet records. ([schema](../../prisma/schema.prisma), [storage](../../src/merchant/storage.ts))
5. **Can dead Sweeto-specific iOS code be removed?** `SweetoGuestView.swift` has `isSweeto` hard-coded false, leaving special-case drawing branches unreachable; confirm intent before deleting. ([guest view](../../apps/ios/Shared/SweetoGuestView.swift))

## Documentation/source disagreements found

| Older statement | Current implementation / resolution | Source |
| --- | --- | --- |
| Root README required Node 22. | `.nvmrc` and `package.json` require Node 24; README is corrected. | [`.nvmrc`](../../.nvmrc), [`package.json`](../../package.json), [root README](../../README.md) |
| Merchant guide said staff Counter was “not built yet.” | Counter page/actions exist; staff can stamp/redeem, while reversals require owner/manager access. | [Counter page](../../src/app/dashboard/%28app%29/%5Borg%5D/%5Bvenue%5D/counter/page.tsx), [Counter actions](../../src/merchant/actions/counter.ts) |
| Merchant guide said non-live venues fell back to built-in Sweeto data; schema comments described settings as unpublished until Publish. | Guest catalog serves only `LIVE` database venues; there is no guest API demo fallback. Settings saves are live, with no separate publish step. | [Catalog](../../src/merchant/guest-catalog.ts), [API tests](../../src/guest-api/api.test.ts), [venue settings action](../../src/merchant/actions/venue-settings.ts), [schema comments](../../prisma/schema.prisma) |
| Merchant guide said review/map/Wi-Fi values accept anything saved by the dashboard. | Guest API filters/validates public URLs and exposes Wi-Fi password only through `/venue/wifi`; not every saved value is returned unfiltered. | [API](../../src/guest-api/api.ts), [venue sanitizers](../../src/guest-api/venues.ts) |
| Merchant guide said the Counter would use `stampsForPurchase()` in the future. | Counter stamping is implemented; the production card store validates rules and records events. | [Counter action](../../src/merchant/actions/counter.ts), [card store](../../src/merchant/cards/store.ts) |
| Schema comments referred to published releases/Publish, test-only Wi-Fi disclosure and fully append-only card events. | Comments now describe live settings, the dedicated Wi-Fi endpoint, loyalty versioning at review, and the UPDATE-only event trigger; DELETE remains possible and is tracked above. | [schema](../../prisma/schema.prisma), [catalog](../../src/merchant/guest-catalog.ts), [loyalty actions](../../src/merchant/actions/loyalty.ts), [API](../../src/guest-api/api.ts), [guest-activity migration](../../prisma/migrations/20261130200000_guest_activity/migration.sql) |
| Deployment guide said to run a separate Wallet worker. | No worker deployment exists in the repository; APNs drain runs via `after()` after Counter work. | [Wallet push](../../src/merchant/cards/wallet-push.ts), [workflow/scripts](../../.github/workflows) |
| Wallet guide wording implied failed pushes retry automatically on a schedule. | Retry metadata/backoff is persisted, but another drain must be invoked; no scheduler is present. | [APNs queue](../../src/guest-api/wallet-apns.ts), [push hook](../../src/merchant/cards/wallet-push.ts) |
| `.env.example` includes `SUPABASE_PUBLISHABLE_KEY`. | No source consumer was found; confirm whether an external tool still needs it or remove the unused sample variable. | [Environment example](../../.env.example), [Storage integration](../../src/merchant/storage.ts) |
| Legacy Merchant guide said the event table was append-only without qualification. | The migration blocks UPDATE, not DELETE; application reversals remain the intended correction mechanism. | [migration](../../prisma/migrations/20261130200000_guest_activity/migration.sql) |

Older guides now link to this architecture set. Their operational/live-data, database, Wallet protocol, Counter, deployment and build sections are superseded by these current docs; visual/branding notes in the legacy venue guide are retained as historical implementation notes, not a complete runtime contract. ([merchant guide](../merchant-dashboard.md), [venue guide](../venues-and-wallet.md), [deployment guide](../deployment.md), [cloud builds](../cloud-builds.md))

## Other risks and test gaps

- **Distributed rate limits:** sign-in client and contact limits are process-local; a multi-instance deployment does not share those counters. ([auth actions](../../src/merchant/actions/auth.ts), [contact rate limiter](../../src/lib/rate-limit.ts))
- **Audit coverage distinction:** Counter actions are recorded as card events with actor identity, not as individual `audit_logs` entries. Confirm whether reporting needs both. ([schema](../../prisma/schema.prisma), [audit helper](../../src/merchant/audit.ts))
- **Storage retention:** replaced or detached asset objects remain stored; no cleanup lifecycle was identified. ([storage](../../src/merchant/storage.ts), [schema](../../prisma/schema.prisma))
- **RLS review:** migrations enable row-level security; verify new tables continue to get appropriate policies and are accessed only server-side. ([migrations](../../prisma/migrations))
- **iOS special-case code:** unreachable Sweeto-only drawing paths add maintenance burden; confirm whether the intended behavior is to remove them or re-enable a configurable mode. ([guest view](../../apps/ios/Shared/SweetoGuestView.swift))
- **Tests:** unit/integration suites cover card-store concurrency, idempotency, expiry, receipts and Wallet queue behavior; confirm API abuse limits, cleanup, service recovery and real-device APNs/Wallet delivery have appropriate automated or operational checks. ([card store DB tests](../../src/merchant/cards/store.db.test.ts), [guest API tests](../../src/guest-api/api.test.ts), [APNs tests](../../src/guest-api/wallet-apns.test.ts))
