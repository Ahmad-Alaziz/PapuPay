# Merchant dashboard

`/dashboard` is where venue owners and managers configure what their guests see in the App Clip and the Android web app. PapuPay onboards each client by hand, so there's no public sign-up.

## Setup

1. Copy the Supabase values into `.env.local`: `DATABASE_URL` (transaction pooler, port 6543), `DIRECT_URL` (session pooler, port 5432) and the `SUPABASE_*` keys. Generate `PAPUPAY_SECRETS_KEY` as described in `.env.example`, and use the same value in every environment that shares the database. See `.env.example`.
2. Apply the schema: `npm run db:deploy`. During development, `npx prisma migrate dev --name <change>` creates a migration, and `npm run db:generate` refreshes the client.
3. Make yourself a platform admin: `npm run admin:grant -- you@example.com pl`. Undo it with `--revoke`.
4. Start the app and sign in at `/dashboard/login`.

Without Mailjet keys, `npm run dev` prints sign-in and invitation links to the server console instead of emailing them. Production refuses to send without them.

Prisma manages only the `public` schema. The venue API keeps its own per-venue schemas in the same database, migrated by `npm run db:migrate`.

## Addresses

The organisation, and the venue where relevant, are always in the address, so a page never depends on hidden state, links can be shared, and several cafés can be open in different tabs.

| Address | Page |
| --- | --- |
| `/dashboard` | Home. For platform admins: all merchants and "create organisation". For café members: their café, or a list if they belong to several. |
| `/dashboard/<organisation>` | The café's overview: venues and setup checklist. |
| `/dashboard/<organisation>/team` | Members and invitations. |
| `/dashboard/<organisation>/<venue>/<section>` | Venue settings: `branding`, `wifi`, `reviews`, `menu`, `loyalty`. |

Every page and action checks access against the organisation in the address (or, for actions, the ID in the form): members get their role, platform admins act as owner with a banner saying so, and anyone else gets a 404. Organisation and venue web names follow the same rules (3–32 lower-case letters, digits and hyphens) and can't be words the dashboard uses, such as `team` or `login`.

## Roles

| Role | Can do |
| --- | --- |
| Platform admin | PapuPay team. Creates organisations and their first venue, invites the owner, and can open any organisation as an owner. |
| Owner | Everything in their organisation, including adding and removing owners. An organisation always keeps at least one owner. |
| Manager | All venue settings and publishing. Invites and removes staff. |
| Staff | No dashboard settings. Signs in for the counter screen (not built yet). |

Nobody can change their own role or remove themselves.

## Venue settings

Owners and managers edit each venue under `/dashboard/<organisation>/<venue>/`:

| Page | Draft fields | Guest app field |
| --- | --- | --- |
| Branding | Name, address, Google Maps link, banner photo, logo, white logo, colour theme, font | `name`, `address`, `mapUrl`, `photoUrl`, `logoUrl`, `logoWhiteUrl`, `theme` |
| Wi-Fi | Network name, security, password, hidden | `wifi` (the password is served separately) |
| Google reviews | Review link | `reviewUrl` |
| Menu | PDF per language: Polish, English, Russian, Ukrainian | `menuPdf` |

Everything is a draft in `venue_settings` until the Publish step sends it to the guest apps. Review, map and Wi-Fi values follow the same rules as `server/api.mjs` and `server/venues.mjs`, so the guest apps accept anything the dashboard saves.

- Wi-Fi passwords are encrypted with AES-256-GCM using `PAPUPAY_SECRETS_KEY`, bound to the venue. Changing the key makes saved passwords unreadable.
- Files go from the browser straight to the public `venue-assets` bucket with a signed upload URL. The server then checks the stored size, type and file signature before attaching the file, and deletes files that fail. Images up to 5 MB, PDFs up to 15 MB.
- Replacing or removing a file keeps the stored original, since a published release may still point at it.

## Loyalty programme

Each venue has one programme, set up in a five-step wizard at `/dashboard/<organisation>/<venue>/loyalty`: reward, earning, limits, expiry and review. It follows "PapuPay — MVP Loyalty Programme Configuration and Business Rules".

- **Earning methods:** one stamp per purchase (the default), one per eligible item, or one per full spending threshold such as 20 zł.
- **Optional limits:** per transaction (always 1 for per-purchase) and per guest per day.
- **Expiry:** stamps never expire (the default), or each stamp expires a number of months after it's earned.
- **Receipt numbers:** optional, off by default.
- **Languages:** Polish is required. English, Russian and Ukrainian are optional.

The wizard edits a draft in `loyalty_programs`. The contractual rules are the reward, threshold, earning method, amount, limits, expiry and receipt rule. Publishing the venue calls `freezeLoyaltyVersion()`, which creates a `loyalty_program_versions` row only if those rules differ from the latest version. Renaming the programme or changing its description doesn't create a version. Cards stay on the version they joined under, and a database trigger blocks updates and deletes on versions.

The rule logic lives in `src/merchant/loyalty-rules.ts` and is unit-tested in `npm run test:merchant`. That includes `stampsForPurchase()`, which the counter screen will use.

To delete test data that has versions, disable the trigger inside one transaction: `ALTER TABLE loyalty_program_versions DISABLE TRIGGER loyalty_program_versions_immutable;`, delete, then enable it again before `COMMIT`.

## Sign-in

- Sign-in links are single-use and expire after 15 minutes. Invitations expire after 7 days, and a new invitation to the same address replaces the old one.
- Opening a link only shows a button; signing in or accepting is a separate POST, so email scanners that open links can't use them up.
- The login form answers the same way whether or not an address has access. Each address gets at most 3 links per 15 minutes.
- Only SHA-256 hashes of link and session tokens are stored. Sessions last 30 days in an `HttpOnly`, `SameSite=Lax` cookie (`__Host-` prefixed in production), and signing out deletes the session.
- Email links use `NEXT_PUBLIC_SITE_URL` (or the Vercel URL), never the request's Host header.
- Every sign-in, invitation and membership change is recorded in `audit_logs`.
