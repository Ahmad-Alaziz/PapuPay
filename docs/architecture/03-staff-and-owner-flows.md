# 03 — Staff and owner flows

Venue owners and managers configure their organization and venue; staff can use the Counter but cannot edit venue settings. PapuPay platform admins create organizations and invite the first owner. Access is checked on server actions against the organization and venue in the request. ([roles](../../src/merchant/auth/organization.ts), [admin actions](../../src/merchant/actions/admin.ts), [Counter page](../../src/app/dashboard/%28app%29/%5Borg%5D/%5Bvenue%5D/counter/page.tsx))

## Sign in and sessions

The user requests a sign-in email, then uses a one-time link or 6-digit code. Link/code tokens expire after 15 minutes; the code allows up to five attempts. A successful sign-in creates a random session token, stores only its SHA-256 digest and sets an HttpOnly cookie. The database session is renewed at most daily while used, with a 30-day idle expiry and a 365-day maximum lifetime. ([auth actions](../../src/merchant/actions/auth.ts), [session implementation](../../src/merchant/auth/session.ts))

```mermaid
sequenceDiagram
  actor User
  participant Login as Login page
  participant Action as Auth action
  participant Mail as Mailjet / dev console
  participant DB as PostgreSQL
  User->>Login: Submit email
  Login->>Action: Request sign-in
  Action->>DB: Apply address limit, create token/code digests
  Action->>Mail: Send link and 6-digit code
  Mail-->>User: Email credentials
  User->>Login: Open link or enter code
  Login->>Action: POST confirmation
  Action->>DB: Consume one-use login token
  Action->>DB: Create hashed session record
  Action-->>User: Set HttpOnly session cookie
```

Opening an email link presents a confirmation page. The POST consumes the link. Both code and link sign-in preserve a local `/dashboard/<org>/<venue>/counter` destination. The Counter checks the signed-in user’s access to that venue. ([auth actions](../../src/merchant/actions/auth.ts), [destination validation](../../src/merchant/counter.ts), [venue authorization](../../src/merchant/venues.ts))

## Invitations and roles

An owner or an organization-wide manager can invite staff to one venue or all current and future venues. Owners can also invite managers and other owners. The invitation form initially selects one venue for staff and managers. People who already had organization-wide access retain it after migration. Review those assignments in **Team** before adding locations.

Invitation links expire after seven days. The server stores only a hash of the token. Sending a replacement withdraws the previous invitation to that address. The recipient confirms the invitation with a POST that signs them in as the invited address. Existing members keep their current role and venue access. ([invitation actions](../../src/merchant/actions/invitations.ts), [invitation implementation](../../src/merchant/invitations.ts), [organization permissions](../../src/merchant/auth/organization.ts))

```mermaid
sequenceDiagram
  actor Owner
  participant Dash as Dashboard
  participant Invite as Invitation action
  participant DB as PostgreSQL
  participant Email as Email provider
  actor Member
  Owner->>Dash: Select email, role and venue access
  Dash->>Invite: Submit invitation
  Invite->>DB: Save token digest and 7-day expiry
  Invite->>Email: Send one-time URL
  Email-->>Member: Invitation URL
  Member->>Dash: Open invitation and confirm
  Dash->>Invite: POST accept
  Invite->>DB: Claim valid token, add scoped membership
  DB-->>Invite: Membership saved
  Invite-->>Member: Dashboard access
```

| Role           | Main capabilities                                                                                         | Source                                                                                                                                                   |
| -------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Platform admin | Create organizations and first venues. Act as owner when supporting a merchant.                           | [Admin actions](../../src/merchant/actions/admin.ts), [organization access](../../src/merchant/auth/organization.ts)                                     |
| Owner          | Add venues, manage all members and settings, use Counter and reverse mistakes.                            | [Organization access](../../src/merchant/auth/organization.ts), [Counter actions](../../src/merchant/actions/counter.ts)                                 |
| Manager        | Edit assigned venues, use Counter and reverse mistakes. Only organization-wide managers can manage staff. | [Organization access](../../src/merchant/auth/organization.ts), [Counter actions](../../src/merchant/actions/counter.ts)                                 |
| Staff          | Stamp and redeem at assigned venues only.                                                                 | [Organization access](../../src/merchant/auth/organization.ts), [Counter page](../../src/app/dashboard/%28app%29/%5Borg%5D/%5Bvenue%5D/counter/page.tsx) |

## Venue setup and going live

An admin creates an organization and first venue, or an owner/manager edits its settings. Setup covers venue branding/theme, cropped logo/banner images, menu PDFs, Wi-Fi, review URL and loyalty rules; uploaded assets travel through signed Storage uploads and are checked by the server before attachment. An owner can add a venue from the organization overview. Each starts in `DRAFT` with its own address, cards and settings. Owners and authorized managers can switch a venue between `DRAFT` and `LIVE`. ([venue actions](../../src/merchant/actions/venue-settings.ts), [asset upload and crop](../../src/components/dashboard/asset-upload.tsx), [asset storage](../../src/merchant/storage.ts), [live catalog](../../src/merchant/guest-catalog.ts))

```mermaid
flowchart LR
  Draft["Draft venue"] -->|"configure details and assets"| Draft
  Draft -->|"owner / manager sets LIVE"| Live["Live for guests"]
  Live -->|"settings saved or loyalty rules published"| Edited["Updated live data"]
  Edited -->|"guest request"| Guest["Web / iOS / Clip reads current data"]
  Live -->|"set DRAFT"| Draft
```

Settings on a live venue update on the next guest request. Loyalty terms take effect for new members after the wizard’s final review. Existing cards keep their original reward, earning rules, limits and expiry. ([publish action](../../src/merchant/actions/loyalty.ts), [live catalog](../../src/merchant/guest-catalog.ts))

The **QR / NFC** shortcut on a live venue opens its downloadable SVGs. Use `https://papupay.com/go/<slug>/table` for the general sticker and write the identical URL to its NFC tag. The optional `/menu` and `/counter` endings open the menu or the guest’s card. The staff scanner lives in the dashboard. ([codes](../../src/components/dashboard/venue-codes.tsx), [decoding tests](../../src/merchant/venue-codes.test.ts))

The venue overview reports all-time activity. A return visit is a later local calendar day when the same card earns a stamp. Redemptions count rewards given. Both figures exclude reversed events. Google review clicks count taps on the review link and cannot establish how many guests posted reviews. ([aggregation](../../src/merchant/venue-activity.ts), [PostgreSQL rehearsal](../../src/merchant/cards/merchant-flow.db.test.ts))

## Counter: stamp and redeem

The Counter scans a guest QR or accepts the short code. The server verifies the venue/card and user's permissions, validates loyalty rules, serializes writes for the card, and uses an action ID to make retries idempotent. The event stores the staff actor; the balance is recomputed from card events. ([Counter actions](../../src/merchant/actions/counter.ts), [card store](../../src/merchant/cards/store.ts), [balance logic](../../src/merchant/cards/balance.ts))

```mermaid
sequenceDiagram
  actor Staff
  participant Counter as Counter screen
  participant Action as Server action
  participant Store as Card store
  participant DB as PostgreSQL
  Staff->>Counter: Scan QR / enter code
  Counter->>Action: Request stamp with action ID
  Action->>Store: Authorize role and apply rules
  Store->>DB: Lock card and read event history
  DB-->>Store: Current card and programme version
  Store->>DB: Insert event once by action ID
  DB-->>Store: Updated event history
  Store-->>Counter: New balance and reward state
  Counter-->>Staff: Show success / validation error
```

**What to notice:** the Counter writes events; balance, reward availability and pass updates derive from those writes rather than a separate mutable balance field. ([card store](../../src/merchant/cards/store.ts), [event schema](../../prisma/schema.prisma))

Staff may stamp and redeem; reversal is limited to owners/managers. Daily limits use the venue timezone, receipts can be unique per venue, and repeated use of the same action ID returns the first result rather than creating a second event. ([Counter actions](../../src/merchant/actions/counter.ts), [store](../../src/merchant/cards/store.ts), [balance logic](../../src/merchant/cards/balance.ts))

## Platform administration

There is no public merchant self-registration. A signed-in platform admin uses the dashboard to create the organization, initial venue and owner invitation. ([admin page](../../src/app/dashboard/%28app%29/page.tsx), [admin actions](../../src/merchant/actions/admin.ts))
