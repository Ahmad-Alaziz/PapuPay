# 02 — Guest flows

PapuPay has one guest experience with three ways to open it. Guests can use it without an account. The separate [merchant dashboard](../merchant-dashboard.md) is for staff.

| Where         | Who uses it                     | How it works                                                                                      |
| ------------- | ------------------------------- | ------------------------------------------------------------------------------------------------- |
| App Clip      | A guest with an eligible iPhone | A QR code or NFC tag opens a specific venue or task without installing the full app.              |
| Full iOS app  | A guest who installs PapuPay    | The same links open the installed app. It can resume a Clip membership and reopen the last venue. |
| Guest website | A guest using a browser         | The same URLs work on the web. Browser cookies hold the web membership.                           |
| Staff Counter | Authorized venue staff          | Staff sign in to the dashboard, scan a guest’s checkout code, and award stamps or redeem rewards. |
| Wallet pass   | A guest who saves a card        | A shortcut to an existing membership. Availability depends on the venue and device.               |

The iOS targets share [the home screen](../../apps/ios/Shared/VenueHome.swift) and [guest features](../../apps/ios/Shared/VenueGuestFeatures.swift). The website and native apps use the same [guest API](../../src/guest-api/api.ts), but separate sessions can have different cards. Use the existing Wallet recovery flow to reconnect a card where supported.

## Open a venue

The last word of a printed link selects the first screen. It does not identify a table number, start an order or grant staff access.

| Printed link         | TestFlight title      | What the guest sees                                                                                                           |
| -------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `/go/<slug>/table`   | Venue home            | Enabled guest features, including private feedback. The equivalent short link is `/v/<slug>`.                                 |
| `/go/<slug>/menu`    | View menu             | The venue’s menu. Sweeto has a dessert catalog and a PDF option.                                                              |
| `/go/<slug>/counter` | Show card at checkout | The QR side of an existing card. Guests without a card can review the offer and choose to create one at participating venues. |

Use **Venue home** for a single all-purpose QR code. Use **View menu** on printed menus and **Show card at checkout** beside the register. A guest shows their code to staff. Staff scan it in **Dashboard → Counter**. There is no Kitchen app or kitchen order queue in this project.

Direct links under `/v/<slug>/` include `menu`, `card`, `wifi`, `feedback`, `reviews` and `wallet`. The native Wallet link opens the card with its Wallet actions. The separate `restore` link uses the recovery flow. Guests can switch between Polish, English, Russian, Ukrainian and Arabic.

The card shows the balance and goal for the membership’s own programme version. When the server supplies them, the guest can see visits, rewards ready to claim and the next stamp expiry in local time. That date applies to unspent stamps. Earned rewards do not expire. When the app only has an offline copy, it labels the saved balance and omits the live details.

The QR/NFC link points to `/go/<slug>/…` or `/v/<slug>`. App Clip invocation rules and universal links route eligible iPhones into the Clip or installed app; the browser renders the guest experience. ([association file](../../public/.well-known/apple-app-site-association), [guest route](../../src/guest/route.ts), [iOS URL handling](../../apps/ios/Shared/VenueGuestAPI.swift))

```mermaid
sequenceDiagram
  actor Guest
  participant Web as Web app
  participant IOS as Installed iOS app
  participant Clip as App Clip
  participant API as Next.js API
  participant DB as PostgreSQL
  Note over IOS,Clip: The Clip is embedded in PapuPay’s App Store iOS release; installing the parent app is optional.
  alt Browser
    Guest->>Web: Open venue QR in browser
    Web->>API: GET venue data
    API->>DB: Resolve live venue
    DB-->>API: Live venue or no match
    API-->>Web: Venue data / not found
  else PapuPay app installed
    Guest->>IOS: Open universal link
    IOS->>API: GET venue data
    API->>DB: Resolve live venue
    DB-->>API: Live venue or no match
    API-->>IOS: Venue data / not found
  else PapuPay app not installed
    Guest->>Clip: Invoke eligible App Clip link
    Clip->>API: GET venue data
    API->>DB: Resolve live venue
    DB-->>API: Live venue or no match
    API-->>Clip: Venue data / not found
  end
```

**What to notice:** the entry surface differs, but all three clients depend on the same live venue lookup; a draft venue has no guest demo fallback. ([catalog](../../src/merchant/guest-catalog.ts), [API tests](../../src/guest-api/api.test.ts))

## Guest controls and feedback

In the dashboard, owners and managers can open **App & feedback** to set each service independently, switch between a full cover and a transparent cutout, enter an HTTPS Wi-Fi portal and read private messages. **Branding** controls the logo, cover file and theme. **Menu** supports categories, optional prices and currency, sold-out status, photos, descriptions, calories and allergens, plus PDFs. A venue’s own dishes appear first. The web-only sales demo at `/showcase` uses separate local sample data.

The iOS app, App Clip and Android web app use the same venue settings. With no valid Wi-Fi network or portal the Wi-Fi action stays hidden. When a portal is present it takes precedence over network details. Turning off loyalty leaves existing Wallet registrations intact.

`POST /api/v/<slug>/venue/feedback` accepts a JSON message of up to 1,000 characters for a live venue with feedback enabled. It stores the text, submission time and venue. The public API never lists messages. The private dashboard uses venue-scoped access and pagination.

## Home, menu, reviews and Wi-Fi

Guests can choose the web UI language; the selection is saved locally. The menu reader shows the venue’s items and offers a PDF when available. It prefers a translation in the guest’s language and falls back to Polish. Native screens use the same venue data. The venue response provides guest-safe details; the Wi-Fi password is fetched separately only when the guest opens Wi-Fi. A review tap is counted by a POST before opening the configured destination. The web can display Wi-Fi details/QR; native code can request a network join using iOS Wi-Fi configuration. ([guest app](../../src/guest/GuestApp.tsx), [menu reader](../../src/guest/MenuReader.tsx), [API handlers](../../src/guest-api/api.ts), [iOS guest features](../../apps/ios/Shared/VenueGuestFeatures.swift))

```mermaid
sequenceDiagram
  actor Guest
  participant Web as Web app
  participant IOS as iOS app / Clip
  participant API as Guest API
  participant DB as PostgreSQL
  Guest->>Web: Open home, menu or Wi-Fi
  Guest->>IOS: Open same section
  Web->>API: GET /venue
  IOS->>API: GET /venue
  API->>DB: Read live settings
  DB-->>API: Menu, review, Wi-Fi settings
  API-->>Web: Safe venue data
  API-->>IOS: Safe venue data
  Guest->>API: GET /venue/wifi when requested
  API-->>Guest: Wi-Fi password / null
  Guest->>API: POST /venue/review-click on review tap
```

**What to notice:** Wi-Fi credentials are not in the general venue response; the dedicated Wi-Fi endpoint is the only guest API response that includes the password. ([API handler](../../src/guest-api/api.ts), [secret encryption](../../src/merchant/secrets.ts))

## Create and show a loyalty card

`GET /loyalty/card` reads the current anonymous session and returns `card: null` if there is none. `POST` creates a card and sends a per-venue HttpOnly cookie; the guest API hashes the session token before storage. This endpoint has no explicit card-creation rate limit in the current implementation. ([API handler](../../src/guest-api/api.ts), [card store](../../src/merchant/cards/store.ts), [session helper](../../src/guest-api/api.ts))

```mermaid
sequenceDiagram
  actor Guest
  participant Web as Web app
  participant IOS as iOS app / Clip
  participant API as Guest API
  participant Store as Card store
  participant DB as PostgreSQL
  Guest->>Web: Tap join / request card
  Guest->>IOS: Tap join / request card
  Web->>API: POST /loyalty/card
  IOS->>API: POST /loyalty/card
  API->>Store: Create guest card and token digest
  Store->>DB: Insert card and guest session
  DB-->>Store: Card record
  Store-->>API: Guest-safe card
  API-->>Web: 201 card + HttpOnly cookie
  API-->>IOS: 201 card + HttpOnly cookie
```

**What to notice:** a guest is identified by possession of a random session credential, not an email/account; web and native share the server-side card model. ([API handler](../../src/guest-api/api.ts), [guest session model](../../prisma/schema.prisma))

At the Counter, the guest presents the checkout QR (or types the short card code); web refreshes while visible, and the iOS view can retain its last card display while offline. Server-confirmed card state remains authoritative. ([Loyalty screen](../../src/guest/Loyalty.tsx), [iOS client](../../apps/ios/Shared/VenueGuestAPI.swift), [Counter actions](../../src/merchant/actions/counter.ts))

```mermaid
sequenceDiagram
  actor Guest
  participant Web as Web app
  participant IOS as iOS app / Clip
  participant Counter as Staff Counter
  participant API as Guest API
  participant DB as PostgreSQL
  Guest->>Web: Display checkout QR
  Guest->>IOS: Display checkout QR
  Counter->>DB: Resolve checkout code and record stamp
  DB-->>Counter: Updated event history
  Web->>API: Poll GET /loyalty/card
  IOS->>API: Refresh GET /loyalty/card
  API->>DB: Replay current card state
  DB-->>API: Balance and reward state
  API-->>Web: Updated card
  API-->>IOS: Updated card
```

**What to notice:** the guest apps do not award stamps; the authorized Counter writes the event, and guest clients then read the resulting balance. ([Counter action](../../src/merchant/actions/counter.ts), [balance replay](../../src/merchant/cards/balance.ts), [API handler](../../src/guest-api/api.ts))

## Earn, reward and redeem

Each card retains the loyalty version it joined. The server replays its events, consumes active stamp lots FIFO, carries extra stamps after a reward threshold, and tracks earned rewards separately so they do not expire. Redemption is a separate Counter action; an authorized user cannot redeem if no reward is available. ([balance rules](../../src/merchant/cards/balance.ts), [Counter action](../../src/merchant/actions/counter.ts), [program versions](../../src/merchant/cards/store.ts))

```mermaid
stateDiagram-v2
  [*] --> NoCard
  NoCard --> Active: Join live venue
  Active --> Active: Stamp added / lot updated
  Active --> Active: Lot expires / balance recalculated
  Active --> RewardAvailable: Goal reached
  RewardAvailable --> RewardAvailable: More stamps / reward banked
  RewardAvailable --> Redeemed: Redeem one reward
  Redeemed --> Active: Continue with carried stamps
  Active --> NoCard: Session lost; restore required
```

**What to notice:** reward availability is derived from the event history, while stamp expiry applies to stamp lots; redeeming a reward does not retroactively erase the stamps that carried forward. ([balance rules](../../src/merchant/cards/balance.ts))

At redemption, the guest shows the reward state in any client, and staff record a separate redemption at the Counter. The server verifies that at least one reward is available; after the event, each connected client refreshes the same card state. ([Counter actions](../../src/merchant/actions/counter.ts), [balance rules](../../src/merchant/cards/balance.ts), [guest API](../../src/guest-api/api.ts))

```mermaid
sequenceDiagram
  actor Guest
  participant Web as Web app
  participant IOS as iOS app
  participant Clip as App Clip
  participant Counter as Staff Counter
  participant API as Guest API
  participant Store as Card store
  participant DB as PostgreSQL
  Guest->>Web: Show reward available
  Guest->>IOS: Show reward available
  Guest->>Clip: Show reward available
  Counter->>Store: Request redeem with action ID
  Store->>DB: Lock card and replay current events
  DB-->>Store: Reward count and active stamps
  Store->>DB: Insert redemption event once
  DB-->>Store: Updated event history
  Store-->>Counter: Redemption success / no reward
  Web->>API: GET loyalty/card
  API->>DB: Replay current card events
  DB-->>API: Updated card state
  API-->>Web: Updated card
  IOS->>API: GET loyalty/card
  API-->>IOS: Updated card
  Clip->>API: GET loyalty/card
  API-->>Clip: Updated card
```

**What to notice:** Web, iOS and Clip display the same state, but only the authenticated Counter can record redemption. ([Counter action](../../src/merchant/actions/counter.ts), [guest API](../../src/guest-api/api.ts))

## Add a Wallet pass

The guest first needs a card. Apple Wallet receives a signed `.pkpass` from the API; Google Wallet receives a signed save URL. Wallet configuration is reported separately so the guest client can hide or disable unavailable providers. ([Wallet status and issue handlers](../../src/guest-api/api.ts), [Apple signing](../../src/guest-api/wallet.ts), [Google signer](../../src/guest-api/google-wallet.ts))

```mermaid
sequenceDiagram
  actor Guest
  participant Web as Web app
  participant IOS as iOS app / Clip
  participant API as Guest API
  participant Apple as Apple Wallet
  participant Google as Google Wallet
  Guest->>Web: Choose a Wallet option
  Guest->>IOS: Choose a Wallet option
  Web->>API: GET /loyalty/wallet
  IOS->>API: GET /loyalty/wallet
  API-->>Web: Provider readiness
  API-->>IOS: Provider readiness
  Web->>API: GET Apple .pkpass or POST Google link
  IOS->>API: GET Apple .pkpass or POST Google link
  API-->>Web: Signed .pkpass / Google save URL
  API-->>IOS: Signed .pkpass / Google save URL
  Web->>Apple: Add signed pass
  IOS->>Apple: Add signed pass
  Web->>Google: Open save URL
  IOS->>Google: Open save URL
```

**What to notice:** the Apple pass and Google Wallet object carry the card's checkout identifier, but the live balance remains available from PapuPay's card service. ([Apple pass issuer](../../src/guest-api/wallet.ts), [Google signer](../../src/guest-api/google-wallet.ts))

## Pass update and card recovery

For Apple updates, a pass registration links a device to a pass serial. After a card event, the database queues a notification; the app sends APNs after the Counter response, and Apple Wallet fetches a replacement pass. Recovery uses a signed link carried on the pass; on a new device the guest previews the target card and confirms whether to switch away from any current membership. ([protocol](../../src/guest-api/wallet-protocol.ts), [trigger migration](../../prisma/migrations/20261130200000_guest_activity/migration.sql), [push sender](../../src/merchant/cards/wallet-push.ts), [recovery UI](../../src/guest/RestoreCard.tsx), [iOS recovery](../../apps/ios/Shared/VenueWalletRecovery.swift))

```mermaid
sequenceDiagram
  actor Guest
  participant Wallet as Apple Wallet
  participant Web as Web / iOS / Clip
  participant API as Guest API
  participant Store as Recovery service
  participant DB as PostgreSQL
  Guest->>Wallet: Open recovery link on new phone
  Wallet->>Web: Open /v/<slug>/restore#token
  Web->>API: POST /restore/preview with token
  API->>Store: Validate signature and rate limit
  Store->>DB: Resolve recovery reference/version
  DB-->>Store: Valid card reference / absent
  Store-->>API: Preview card or invalid
  API-->>Web: Show card and current-membership choice
  Guest->>Web: Confirm restore / switch
  Web->>API: POST /restore with expected current code
  API->>DB: Create new guest session
  DB-->>API: Restored card
  API-->>Web: Card + session cookie
```

**What to notice:** a recovery link restores the same card identity; it does not merge balances, and the expected-current-card check can return `409 membership_changed`. ([recovery handler](../../src/guest-api/api.ts), [recovery implementation](../../src/guest-api/wallet-recovery.ts))

## Failures and stale displays

If the venue is not live or unknown, the API returns `404 venue_not_found`; it no longer falls back to demo data. API responses use no-store caching, but the web UI may keep the last rendered card during polling errors and the iOS app can display a cached card offline. Such a display is informational: stamping and redemption require the server-backed Counter. ([catalog](../../src/merchant/guest-catalog.ts), [API tests](../../src/guest-api/api.test.ts), [guest UI](../../src/guest/Loyalty.tsx), [iOS client](../../apps/ios/Shared/VenueGuestAPI.swift), [Counter](../../src/merchant/actions/counter.ts))
