# Glossary

This glossary uses the same plain-language terms throughout the architecture guide, so product and engineering readers can follow the same flows. Definitions link to the implementation that gives each term its meaning.

| Term | Meaning | Source |
| --- | --- | --- |
| Organization | Merchant account that owns venues and memberships. | [Schema](../../prisma/schema.prisma) |
| Venue | A restaurant/café location with its own public guest slug, settings and loyalty programme. | [Schema](../../prisma/schema.prisma) |
| Slug | Public URL identifier, for example the `<slug>` in `/v/<slug>`. | [Schema](../../prisma/schema.prisma), [guest routing](../../src/guest/route.ts) |
| Live | Venue status that permits the guest catalog to serve its saved settings. | [Venue status action](../../src/merchant/actions/venue-settings.ts), [catalog](../../src/merchant/guest-catalog.ts) |
| Guest | Anonymous person using venue information or a loyalty card without a PapuPay login. | [Guest API](../../src/guest-api/api.ts) |
| Guest session | Per-venue random browser credential that associates a client with a card; only its digest is stored. | [API](../../src/guest-api/api.ts), [schema](../../prisma/schema.prisma) |
| Card | A guest's membership at one venue, linked to the loyalty rules version they joined under. | [Schema](../../prisma/schema.prisma) |
| Card code | Short human-readable identifier shown under the guest's QR for manual lookup. | [Schema](../../prisma/schema.prisma) |
| Checkout code | Unique `pp_…` credential encoded in the checkout QR and Wallet barcode. | [Card store](../../src/merchant/cards/store.ts), [pass issuer](../../src/guest-api/wallet.ts) |
| Stamp | Event that grants loyalty progress according to purchase, item or amount rules. | [Loyalty rules](../../src/merchant/loyalty-rules.ts), [balance](../../src/merchant/cards/balance.ts) |
| Lot | Group of stamps earned by one event and sharing its expiry date. | [Balance logic](../../src/merchant/cards/balance.ts) |
| Reward | Earned redemption entitlement created when the goal is met; earned rewards do not expire. | [Balance logic](../../src/merchant/cards/balance.ts) |
| Counter | Dashboard screen where authorized staff scan cards and stamp/redeem. | [Counter page](../../src/app/dashboard/%28app%29/%5Borg%5D/%5Bvenue%5D/counter/page.tsx) |
| Event | Immutable-intended card history row of kind stamp, redeem or reversal; DB trigger prevents UPDATE but not DELETE. | [Schema](../../prisma/schema.prisma), [migration](../../prisma/migrations/20261130200000_guest_activity/migration.sql) |
| Programme version | Snapshot of contractual loyalty rules; cards remain on the version they joined. | [Schema](../../prisma/schema.prisma), [freeze logic](../../src/merchant/cards/store.ts) |
| Pass | Signed Apple Wallet package or Google Wallet object/save-link representation of a guest's membership. | [Apple issuer](../../src/guest-api/wallet.ts), [Google signer](../../src/guest-api/google-wallet.ts) |
| Serial | Stable identifier for an Apple pass, used by PassKit to request updates. | [Wallet issuer](../../src/guest-api/wallet.ts) |
| Revision | Monotonic version marker used to tell Apple Wallet that a pass changed. | [Wallet protocol](../../src/guest-api/wallet-protocol.ts), [migration](../../prisma/migrations/20261130200000_guest_activity/migration.sql) |
| Recovery token | Signed, time-limited bearer link used to restore a card session on another device. | [Recovery implementation](../../src/guest-api/wallet-recovery.ts) |
| App Clip invocation | URL-based entry that launches the small iOS App Clip for a venue/task. | [Association file](../../public/.well-known/apple-app-site-association), [URL handler](../../apps/ios/Shared/SweetoGuestView.swift) |
| Cache Components | Next.js app caching model enabled in this project's configuration. | [Next config](../../next.config.ts) |
| APNs | Apple's push-notification service used to prompt Wallet pass refresh. | [APNs sender](../../src/guest-api/wallet-apns.ts) |
