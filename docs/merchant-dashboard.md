# Merchant dashboard

> **Current architecture:** use the [architecture guide](architecture/README.md) for current behavior, especially live venue data, Counter permissions, database integrity and guest API behavior. The setup, role, fallback and publish statements below were reconciled against current code; the new guide supersedes this document's end-to-end architecture coverage.

`/dashboard` is where merchants (the cafés and restaurants using PapuPay) configure what their guests see in the App Clip and the Android web app. PapuPay onboards each merchant by hand, so there's no public sign-up. The code calls a merchant an _organization_; the interface says _merchant_.

## Setup

1. Copy the Supabase values into `.env.local`: `DATABASE_URL` (transaction pooler, port 6543), `DIRECT_URL` (session pooler, port 5432) and the `SUPABASE_*` keys. Generate `PAPUPAY_SECRETS_KEY` as described in `.env.example`, and use the same value in every environment that shares the database. See `.env.example`.
2. Apply the schema: `npm run db:deploy`. During development, `npx prisma migrate dev --name <change>` creates a migration, and `npm run db:generate` refreshes the client.
3. Make yourself a platform admin: `npm run admin:grant -- you@example.com pl`. Undo it with `--revoke`.
4. Start the app and sign in at `/dashboard/login`.

Without Mailjet keys, `npm run dev` prints sign-in and invitation links to the server console instead of emailing them. Production refuses to send without them.

Prisma manages the whole app database: dashboard, venues, and guest cards and Wallet passes. (The guest API's old per-venue `papupay_*` schemas from before the dashboard are no longer used.)

## Addresses

The merchant, and the venue where relevant, are always in the address, so a page never depends on hidden state, links can be shared, and several cafés can be open in different tabs.

| Address                                   | Page                                                                                                                                                                  |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/dashboard`                              | Home. For platform admins: the merchant list (search by name, 20 per page) and "Add merchant". For café members: their merchant, or a list if they belong to several. |
| `/dashboard/<merchant>`                   | The merchant's overview: venues and setup checklist.                                                                                                                  |
| `/dashboard/<merchant>/team`              | One table of members and invitations, with Active / Invited / Expired pills and a "…" menu per row (change role, remove, send a new invitation, withdraw).            |
| `/dashboard/<merchant>/<venue>/<section>` | Venue settings: `branding`, `wifi`, `reviews`, `menu`, `loyalty`.                                                                                                     |

Every page and action checks access against the merchant in the address (or, for actions, the ID in the form): members get their role, platform admins act as owner with their second panel saying so, and anyone else gets a 404. Merchant and venue web names follow the same rules (3–32 lower-case letters, digits and hyphens) and can't be words the dashboard uses, such as `team` or `login`.

## Layout

Signed-in pages live in the `(app)` route group. Its layout draws the main sidebar and stays mounted while people move between pages; each page streams only its content, with a skeleton while it loads. Café members get one sidebar with their merchant's sections. Platform admins keep their own sidebar (Merchants), and `[org]/layout.tsx` adds the merchant's sections as a second panel beside it, marked "Viewing as PapuPay admin".

Adding a merchant takes its name, the owner's email and the invitation language. The merchant's web name, its first venue and the venue's web name all come from the name (`Żółta Łódź` → `zolta-lodz`, then `-2` if taken or reserved). The venue can be renamed in Branding.

## Forms and feedback

- Forms use react-hook-form with the zod schemas in `src/merchant/forms.ts`. The same schema validates in the browser, so errors appear under each field before anything is sent, and again in the server action. Error messages are short codes mapped to the dashboard's language.
- Settings, team and merchant actions return `{ ok }` or `{ ok: false, error, field }` instead of redirecting. They call `refresh()`, so the server-rendered parts update in place without a page reload. Buttons show a spinner and are disabled while saving, and a toast (sonner) confirms the result.
- The menu editor previews unsaved items in the selected language. Only saved edits reach the public guest API.
- The loyalty wizard is a client-side stepper: steps slide in immediately and save in the background, one after another, so a step is never checked against stale data. If a save fails, the wizard goes back to that step with the error on its field.
- Adding a merchant and inviting a team member happen in drawers from the right (shadcn Sheet).
- Both sidebars collapse to icon rails; the state is kept in a cookie so the server renders the right width. Inside a merchant, platform admins see a dismissible orange strip across the top instead of a badge.

## Languages

The dashboard and its emails are in Polish, English, Ukrainian, Russian and Arabic (`src/merchant/i18n/`). The language comes from the `NEXT_LOCALE` cookie (shared with the landing page, which has Polish, English and Arabic), then the browser, then Polish. The picker lists each language in its own script, without flags. Sign-in emails use the language of the page they were requested from; invitations use the language chosen when sending.

## Roles

| Role           | Can do                                                                                                           |
| -------------- | ---------------------------------------------------------------------------------------------------------------- |
| Platform admin | PapuPay team. Adds merchants (with their first venue), invites the owner, and can open any merchant as an owner. |
| Owner          | Everything in their merchant, including adding and removing owners. A merchant always keeps at least one owner.  |
| Manager        | All venue settings, including whether the venue is live for guests. Invites and removes staff.                   |
| Staff          | No venue settings. Can use the implemented Counter to stamp and redeem; reversals require owner/manager access.  |

Nobody can change their own role or remove themselves.

## Venue settings

Owners and managers edit each venue under `/dashboard/<merchant>/<venue>/`:

| Page           | Draft fields                                                                        | Guest app field                                                             |
| -------------- | ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Branding       | Name, address, Google Maps link, banner photo, logo, white logo, colour theme, font | `name`, `address`, `mapUrl`, `photoUrl`, `logoUrl`, `logoWhiteUrl`, `theme` |
| Wi-Fi          | Network name, security, password, hidden                                            | `wifi` (the password is served separately)                                  |
| Google reviews | Review link                                                                         | `reviewUrl`                                                                 |
| Menu           | Up to 80 items and optional PDFs in five languages                                  | `menuItems`, `menuPdf`                                                      |

Edit prices in major units, using a decimal point or comma. Leave the field blank for an unpriced item. Zero is shown as a price. The editor saves integer hundredths in `priceMinor`, defaults `currency` to PLN and stores `soldOut` separately. Group dishes by their Polish category and translate each category once. The item list appears before any PDF. Update the PDF separately whenever the printed information changes.

Saves are live: there's no publish step. A venue is shown to guests once an owner or manager switches it to live on Overview (`venues.status = LIVE`); from then on every save reaches the App Clip and the Android web app on the next request. Guest-facing URLs are filtered by `src/guest-api/api.ts` and `src/guest-api/venues.ts`; Wi-Fi passwords are served separately from other venue data.

### How the guest apps get it

`src/app/api/[...venue]/route.ts` passes `liveGuestVenue()` (`src/merchant/guest-catalog.ts`) to the guest API (`src/guest-api/api.ts`) as `options.catalog`. For each request to `/api/v/<slug>/…` the API asks the catalog for that venue; a live dashboard venue is served from `venue_settings`, its assets, its Wi-Fi (decrypted for `/venue/wifi` only) and its latest loyalty version (as `loyalty` in `/venue`). A venue that is not live or does not exist returns `404 venue_not_found`; there is no built-in guest API fallback.

### Cards, stamps and the Counter

Guest activity for dashboard venues lives in this database: `loyalty_cards` (each on the loyalty version the guest joined), `loyalty_guest_sessions`, `loyalty_card_events` (stamps, rewards, reversals, with the staff member who did it; corrections use reversals, while the database trigger blocks updates but not deletes), `loyalty_receipts`, and the Apple Wallet tables (`wallet_*`, per venue). One store, `src/merchant/cards/store.ts`, writes them for both callers:

- the guest API (`options.openStore` in `route.ts`): guest cards, Wallet passes and recovery, with the same methods and card shape as the API's original per-venue store, so the App Clip and web app are unchanged;
- the dashboard's Counter (`/dashboard/<merchant>/<venue>/counter`, every role; undo for owners and managers).

Balances are replayed from the history (`src/merchant/cards/balance.ts`): stamps per purchase, item or amount, per-transaction and daily limits (venue time zone), receipts used once, per-stamp expiry with oldest stamps used first, and earned rewards that never expire. Each counter action carries an ID made when it starts, so retries count once. A database trigger queues Wallet pushes when a card changes; `pushWalletUpdates()` sends them right after the response.

The QR reader is `barcode-detector`: the browser's own detector where available, otherwise WebAssembly served from `/dashboard/scanner/zxing_reader.wasm`.

Every venue is a dashboard merchant like any other: everything guests see comes from its dashboard settings, with no bundled fallbacks (`guestBrand()` in `src/guest-api/venues.ts`).

Card store tests need PostgreSQL: `PAPUPAY_CARDS_TEST_DATABASE_URL=postgresql://… npx vitest run src/merchant/cards` (a throwaway database with the Prisma migrations applied; never one with real data).

- Wi-Fi passwords are encrypted with AES-256-GCM using `PAPUPAY_SECRETS_KEY`, bound to the venue. Changing the key makes saved passwords unreadable.
- Files go from the browser straight to the public `venue-assets` bucket with a signed upload URL. The server then checks the stored size, type and file signature before attaching the file, and deletes files that fail. Images up to 5 MB, PDFs up to 15 MB.
- Replacing or removing a file keeps the stored original.

## Loyalty programme

Each venue has one programme, set up in a five-step wizard at `/dashboard/<merchant>/<venue>/loyalty`: reward, earning, limits, expiry and review. It follows "PapuPay — MVP Loyalty Programme Configuration and Business Rules".

- **Earning methods:** one stamp per purchase (the default), one per eligible item, or one per full spending threshold such as 20 zł.
- **Optional limits:** per transaction (always 1 for per-purchase) and per guest per day.
- **Expiry:** stamps never expire (the default), or each stamp expires a number of months after it's earned.
- **Receipt numbers:** optional, off by default.
- **Languages:** Polish is required. English, Russian and Ukrainian are optional.

The wizard edits a draft in `loyalty_programs`. The contractual rules are the reward, threshold, earning method, amount, limits, expiry and receipt rule. Pressing Done at the end of the wizard calls `freezeLoyaltyVersion()`, which creates a `loyalty_program_versions` row only if those rules differ from the latest version. Renaming the programme or changing its description doesn't create a version. Cards stay on the version they joined under, and a database trigger blocks updates and deletes on versions.

The rule logic lives in `src/merchant/loyalty-rules.ts` and is unit-tested in `npm run test:merchant`; the implemented Counter applies these rules through the card store.

The loyalty-version trigger blocks updates and deletes. Avoid disabling it for routine cleanup; discard and recreate the isolated test database when test data must be reset.

## Sign-in

- Sign-in links are single-use and expire after 15 minutes. Invitations expire after 7 days, and a new invitation to the same address replaces the old one.
- Opening a link only shows a button; signing in or accepting is a separate POST, so email scanners that open links can't use them up.
- The login form answers the same way whether or not an address has access. Each address gets at most 3 links per 15 minutes.
- Only SHA-256 hashes of link and session tokens are stored. Sessions last 30 days in an `HttpOnly`, `SameSite=Lax` cookie (`__Host-` prefixed in production), and signing out deletes the session.
- Email links use `NEXT_PUBLIC_SITE_URL` (or the Vercel URL), never the request's Host header.
- Every sign-in, invitation and membership change is recorded in `audit_logs`.
