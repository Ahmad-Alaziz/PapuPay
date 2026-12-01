# PapuPay architecture: start here

PapuPay lets a venue publish its information and loyalty programme, while guests browse the venue and collect or redeem loyalty rewards. The merchant dashboard and guest experiences use the same live venue data and card history; guests do not need a PapuPay account. ([guest catalog](../../src/merchant/guest-catalog.ts), [guest API](../../src/guest-api/api.ts), [card store](../../src/merchant/cards/store.ts))

## Who uses it

| Person                         | What they do                                                                                | Source                                                                                                                   |
| ------------------------------ | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Guest                          | Opens a venue from a QR/link, browses details, holds a card and presents its checkout code. | [Guest web app](../../src/guest/GuestApp.tsx), [iOS client](../../apps/ios/Shared/VenueGuestAPI.swift)                   |
| Venue owner, manager or staff  | Configures a venue and/or uses the Counter, according to their role.                        | [Organization access](../../src/merchant/auth/organization.ts), [Counter actions](../../src/merchant/actions/counter.ts) |
| PapuPay platform administrator | Creates an organization and its first venue, and invites its owner.                         | [Admin actions](../../src/merchant/actions/admin.ts)                                                                     |

## System context

The guest's phone can use the web app, installed iOS app, App Clip or a saved Apple/Google Wallet pass. Requests go to the Next.js application; venue and loyalty state is stored in PostgreSQL, uploaded files use Supabase Storage, Apple pass updates go through APNs, and account/contact messages use Mailjet. ([app routes](../../src/app), [API route](../../src/app/api/%5B...venue%5D/route.ts), [storage](../../src/merchant/storage.ts), [APNs sender](../../src/guest-api/wallet-apns.ts), [Mailjet](../../src/lib/mailjet.ts))

```mermaid
flowchart LR
  subgraph GuestPhone["Guest phone"]
    Web["Web app"]
    IOS["iOS app"]
    Clip["App Clip"]
    Apple["Apple Wallet"]
    Google["Google Wallet"]
  end
  Staff["Dashboard users"]
  Next["Next.js on Vercel"]
  DB[("PostgreSQL / Supabase")]
  Files[("Supabase Storage")]
  APNS["Apple APNs"]
  Mail["Mailjet"]
  Web --> Next
  IOS --> Next
  Clip --> Next
  Apple -->|"PassKit updates"| Next
  Staff --> Next
  Next --> DB
  Next --> Files
  Next --> APNS
  Next --> Mail
  Next -->|"signed save URL"| Web
  Web -->|"guest follows link"| Google
```

**What to notice:** web, native, Clip, dashboard and Wallet traffic converge on the same Next.js deployment; the app's primary records live in the shared database. ([API route](../../src/app/api/%5B...venue%5D/route.ts), [Prisma schema](../../prisma/schema.prisma))

## Documentation map

| Document                                                     | What it explains                                                        |
| ------------------------------------------------------------ | ----------------------------------------------------------------------- |
| [01 — System overview](01-system-overview.md)                | Deployables, routing, caching and how saving changes guest-visible data |
| [02 — Guest flows](02-guest-flows.md)                        | Web, iOS and App Clip customer journeys                                 |
| [03 — Staff and owner flows](03-staff-and-owner-flows.md)    | Sign-in, roles, venue setup, invitations and Counter                    |
| [04 — Database](04-database.md)                              | Tables, relations, balance rules, triggers and data consumers           |
| [05 — Guest API reference](05-guest-api-reference.md)        | Guest endpoints and PassKit web-service routes                          |
| [06 — Wallet](06-wallet.md)                                  | Apple/Google pass creation, updates, APNs and recovery                  |
| [07 — Security and privacy](07-security-and-privacy.md)      | Identity, secrets, boundaries, limits and stored guest data             |
| [08 — Build, deploy and operate](08-build-deploy-operate.md) | Environment variables, CI, deploys, tests and diagnostics               |
| [Glossary](glossary.md)                                      | Shared product and technical terms                                      |
| [Open questions](open-questions.md)                          | Stale-doc conflicts, code risks and unresolved operational questions    |

Older focused guides remain available: [merchant dashboard](../merchant-dashboard.md), [venues and Wallet](../venues-and-wallet.md), [deployment](../deployment.md), [iOS cloud builds](../cloud-builds.md). Their current status and corrections are summarized in [Open questions](open-questions.md).
