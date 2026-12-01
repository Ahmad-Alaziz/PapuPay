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

**What to notice:** opening an email link only presents a confirmation page; the subsequent POST consumes the link, which protects against email scanners consuming it. ([auth actions](../../src/merchant/actions/auth.ts), [login UI](../../src/app/dashboard/login))

## Invitations and roles

An owner or manager invites an email with a role; the recipient accepts through a POST while signed in as the matching email. Invitation tokens are random, stored as SHA-256 hashes, expire after seven days, and a new invite to the same address replaces a pending one. Authorized dashboard users can revoke or resend invitations; acceptance rejects revoked or expired invites. Owners can manage owners and invite all roles; managers can invite/manage staff; staff have Counter access only. ([invitation actions](../../src/merchant/actions/invitations.ts), [invitation implementation](../../src/merchant/invitations.ts), [organization permissions](../../src/merchant/auth/organization.ts))

```mermaid
sequenceDiagram
  actor Owner
  participant Dash as Dashboard
  participant Invite as Invitation action
  participant DB as PostgreSQL
  participant Email as Email provider
  actor Member
  Owner->>Dash: Invite email and role
  Dash->>Invite: Submit invitation
  Invite->>DB: Save token digest and 7-day expiry
  Invite->>Email: Send one-time URL
  Email-->>Member: Invitation URL
  Member->>Dash: Open invite and sign in
  Dash->>Invite: POST accept
  Invite->>DB: Verify email/token, add membership
  DB-->>Invite: Membership saved
  Invite-->>Member: Dashboard access
```

**What to notice:** the URL alone is insufficient to accept an invitation: acceptance is an explicit POST and the signed-in email must match. ([accept action](../../src/merchant/invitations.ts))

| Role           | Main capabilities                                                                       | Source                                                                                                                                                   |
| -------------- | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Platform admin | Create organizations/first venues; act as an owner when opening an organization.        | [Admin actions](../../src/merchant/actions/admin.ts), [organization access](../../src/merchant/auth/organization.ts)                                     |
| Owner          | Manage organization membership and venue settings; Counter actions including reversals. | [Organization access](../../src/merchant/auth/organization.ts), [Counter actions](../../src/merchant/actions/counter.ts)                                 |
| Manager        | Edit venue settings, manage staff and use Counter; may reverse a Counter action.        | [Organization access](../../src/merchant/auth/organization.ts), [Counter actions](../../src/merchant/actions/counter.ts)                                 |
| Staff          | Use Counter to stamp/redeem; no venue-setting access.                                   | [Organization access](../../src/merchant/auth/organization.ts), [Counter page](../../src/app/dashboard/%28app%29/%5Borg%5D/%5Bvenue%5D/counter/page.tsx) |

## Venue setup and going live

An admin creates an organization and first venue, or an owner/manager edits its settings. Setup covers venue branding/theme, cropped logo/banner images, menu PDFs, Wi-Fi, review URL and loyalty rules; uploaded assets travel through signed Storage uploads and are checked by the server before attachment. A manager or owner switches a venue between `DRAFT` and `LIVE`; subsequent saves to a live venue are visible to the next guest API request. ([venue actions](../../src/merchant/actions/venue-settings.ts), [asset upload and crop](../../src/components/dashboard/asset-upload.tsx), [asset storage](../../src/merchant/storage.ts), [live catalog](../../src/merchant/guest-catalog.ts))

```mermaid
flowchart LR
  Draft["Draft venue"] -->|"configure details and assets"| Draft
  Draft -->|"owner / manager sets LIVE"| Live["Live for guests"]
  Live -->|"settings saved"| Edited["Updated live data"]
  Edited -->|"guest request"| Guest["Web / iOS / Clip reads current data"]
  Live -->|"set DRAFT"| Draft
```

**What to notice:** the flow has no publish queue; the lifecycle switch controls guest access, and a saved live setting is the guest-facing setting. ([set live action](../../src/merchant/actions/venue-settings.ts), [live catalog](../../src/merchant/guest-catalog.ts))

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
