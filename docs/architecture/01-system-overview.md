# 01 — System overview

PapuPay runs as one web service: venue marketing pages, the merchant dashboard, the guest web experience and the guest API share a Next.js deployment. The iOS app and App Clip are separate clients, but they call the same public venue API; Apple Wallet calls the same deployment's PassKit web service. ([app routes](../../src/app), [guest API route](../../src/app/api/%5B...venue%5D/route.ts), [iOS client](../../apps/ios/Shared/VenueGuestAPI.swift), [Wallet protocol](../../src/guest-api/wallet-protocol.ts))

## Deployable pieces

| Piece                   | Responsibility                                                                               | Source                                                                                                |
| ----------------------- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Next.js app             | Marketing, dashboard, guest UI, contact handler and API routes.                              | [App tree](../../src/app), [contact route](../../src/app/api/contact/route.ts)                        |
| PostgreSQL via Supabase | Organizations, venues, loyalty cards/events, sessions, Wallet registrations and queue state. | [Prisma schema](../../prisma/schema.prisma)                                                           |
| Supabase Storage        | Venue logos, banners and menu files.                                                         | [Storage integration](../../src/merchant/storage.ts)                                                  |
| iOS app / App Clip      | Native presentation, API client, Wi-Fi join and Wallet/recovery controls.                    | [Swift shared code](../../apps/ios/Shared)                                                            |
| Apple Wallet / APNs     | PassKit asks for updates; APNs notifies devices to fetch replacement passes.                 | [Protocol](../../src/guest-api/wallet-protocol.ts), [APNs sender](../../src/guest-api/wallet-apns.ts) |
| Google Wallet           | Server signs a save URL for a venue's configured class.                                      | [Google signer](../../src/guest-api/google-wallet.ts)                                                 |
| Mailjet                 | Sends sign-in, invitation and contact messages.                                              | [Merchant email](../../src/merchant/email.ts), [contact mail](../../src/lib/mailjet.ts)               |

The guest API route creates the API with a database-backed live venue catalog and card store; its route exports GET, HEAD, POST and DELETE. ([route handler](../../src/app/api/%5B...venue%5D/route.ts))

```mermaid
flowchart LR
  Guest["Web / iOS / App Clip"] -->|"guest requests"| API["Next.js app"]
  Dash["Dashboard browser"] -->|"server actions"| API
  API -->|"live venue + card data"| DB[("PostgreSQL")]
  API -->|"issue signed upload URL"| Dash
  Dash -->|"direct signed upload"| Storage[("Supabase Storage")]
  Apple["Apple Wallet"] -->|"PassKit web service"| API
  API -->|"push notification"| APNS["APNs"]
  APNS --> Apple
  API -->|"signed save URL"| Guest
  Guest -->|"guest follows link"| Google["Google Wallet"]
```

**What to notice:** the guest API is not a second application or database; it composes the live venue catalog with the shared card store. ([route handler](../../src/app/api/%5B...venue%5D/route.ts), [catalog](../../src/merchant/guest-catalog.ts))

## Request routing

`src/proxy.ts` is Next.js 16's request proxy. It selects a marketing locale using the `NEXT_LOCALE` cookie, then `Accept-Language`, and redirects the marketing root; its matcher excludes API, app, Clip, venue, dashboard and static-asset paths. It is not the merchant authentication layer. ([proxy](../../src/proxy.ts))

The guest route group serves `/v/<slug>` and `/go/<slug>/…`; rewrites in `next.config.ts` map printed `/go/<slug>/table|menu|counter` links to the venue screens. The API route receives `/api/v/<slug>/…`; its handler strips the slug before dispatching and only accepts the resource families `venue`, `loyalty`, `wallet` and `test`. ([guest route group](../../src/app/%28venue%29), [Next config](../../next.config.ts), [API dispatcher](../../src/guest-api/api.ts))

The guest catalog selects a venue only when its database status is `LIVE`. A non-live or unknown venue returns `venue_not_found`; there is no built-in guest API/demo fallback. ([catalog](../../src/merchant/guest-catalog.ts), [API tests](../../src/guest-api/api.test.ts))

## Save is live

There is no second publish action for venue settings. A save updates the current database rows, and the next guest API request asks the catalog for current live venue data; the handler cache is reused only while its guest-visible data stamp is unchanged. ([venue actions](../../src/merchant/actions/venue-settings.ts), [catalog](../../src/merchant/guest-catalog.ts), [API service cache](../../src/guest-api/api.ts))

```mermaid
sequenceDiagram
  actor Owner
  participant Dash as Dashboard action
  participant DB as PostgreSQL
  participant Guest as Guest client
  participant API as Guest API
  Owner->>Dash: Save venue setting
  Dash->>DB: Update settings / asset reference
  DB-->>Dash: Saved
  Guest->>API: GET /api/v/<slug>/venue
  API->>DB: Read live venue catalog
  DB-->>API: Current settings and loyalty
  API-->>Guest: Current guest-safe response
```

**What to notice:** `LIVE` controls whether guests can read the venue; settings are served directly from their saved state, not from a separate published snapshot. ([catalog](../../src/merchant/guest-catalog.ts), [venue API](../../src/guest-api/api.ts))

Loyalty contractual rules are the exception in form, not in visibility: the wizard freezes a version when the review step is completed; new cards join the latest version and existing cards keep their joined version. ([loyalty actions](../../src/merchant/actions/loyalty.ts), [card store](../../src/merchant/cards/store.ts), [schema](../../prisma/schema.prisma))

## Caching and revalidation

The app enables Cache Components and partial prefetching; the only explicit `use cache` found in the app is the current-year component. Guest API responses default to `Cache-Control: no-store`, and browser guest API fetches opt out of fetch caching. ([Next config](../../next.config.ts), [current year](../../src/components/layout/current-year.tsx), [API response helper](../../src/guest-api/api.ts), [guest fetch client](../../src/guest/api.ts))

Dashboard mutations call `revalidatePath` through `refresh()` so rendered dashboard views are refreshed. Wallet APNs work uses Next.js `after()` to continue after the Counter response; it is not a separate worker process. ([refresh helper](../../src/merchant/refresh.ts), [Wallet push](../../src/merchant/cards/wallet-push.ts))
