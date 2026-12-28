# Venue subscriptions

Owners open **Billing** under the location they want to pay for. PapuPay uses [Stripe Checkout and Billing](https://docs.stripe.com/billing/subscriptions/build-subscriptions?payment-ui=checkout&platform=web&ui=stripe-hosted) directly. Each location has one Stripe Customer. Guests, staff and managers cannot subscribe. A PapuPay administrator visiting a merchant has read-only access. The `demo` venue is free. Physical NFC orders are quoted separately.

## Set up a sandbox

1. Use a [separate PapuPay Stripe account](https://docs.stripe.com/get-started/account/multiple-accounts) and its sandbox. Keep SudokuBattles credentials, webhook and merchant-of-record settings separate. Use a disposable migrated database for development and a dedicated test database for preview. Keep live credentials out of both.
2. Create one software subscription product with two recurring, licensed, per-unit prices. Set **79.00 PLN every month** and **790.00 PLN every year**, both tax-exclusive. Use a single currency with no quantity transformations or additional trial. The server checks each price against [the published offer](../src/content/pricing.ts).
3. Configure [Stripe Tax](https://docs.stripe.com/tax/registering) for the seller and product. Checkout collects an address and [requires business tax details where supported](https://docs.stripe.com/tax/checkout/tax-ids). Check both the company name and Polish NIP on a test invoice. Verify the VAT result with a Polish accountant. PapuPay does not submit invoices to [KSeF](https://ksef.podatki.gov.pl/etapy-wdrozenia-ksef/). Confirm seller eligibility, invoicing and tax procedures before charging anyone.
4. Save a dedicated [customer portal configuration](https://docs.stripe.com/customer-management/integrate-customer-portal) with invoice history, payment method updates and cancellation at period end. Keep quantity changes and plan changes off. Enable cards for subscriptions. Verify [recurring BLIK](https://docs.stripe.com/payments/blik/recurring-payments) access separately before promising it.
5. For a deployed test, send account-level [snapshot webhooks](https://docs.stripe.com/webhooks) to the HTTPS preview origin at `/api/stripe/webhook`. Use the API version matching the installed Stripe SDK. Subscribe to `checkout.session.completed`, `invoice.paid`, `invoice.payment_failed` and `customer.subscription.{created,updated,deleted,paused,resumed}`. Locally, run `stripe listen --forward-to localhost:3000/api/stripe/webhook` in the sandbox and use the listener’s own signing secret.
6. Set `NEXT_PUBLIC_SITE_URL` to the exact origin. Copy these server-only settings from the same sandbox into `.env.local` or the preview environment and restart the app. Never commit secrets.

| Setting                                       | Value                                                             |
| --------------------------------------------- | ----------------------------------------------------------------- |
| `STRIPE_SECRET_KEY`                           | Sandbox restricted key (`rk_test_`) or secret key (`sk_test_`)    |
| `STRIPE_WEBHOOK_SECRET`                       | Endpoint or local listener signing secret beginning with `whsec_` |
| `STRIPE_PRICE_MONTHLY`, `STRIPE_PRICE_ANNUAL` | The two distinct `price_` IDs                                     |
| `STRIPE_PORTAL_CONFIGURATION`                 | The dedicated `bpc_` ID                                           |

Prefer a [restricted key](https://docs.stripe.com/keys) for the application. It needs to read prices and subscriptions, create customers, create and expire Checkout sessions and create customer portal sessions. Check those operations in the sandbox before creating the equivalent live key. Keep account setup and tax configuration permissions separate.

## Rehearse without live charges

- Run `npx vitest run src/merchant/billing` with `PAPUPAY_CARDS_TEST_DATABASE_URL` pointed at a disposable migrated database. These checks mock Stripe.
- As a test owner, publish a location. Confirm the page shows **Stripe test mode**. Open a monthly checkout, back out, switch to annual and verify the amounts, company, invoice address, NIP and first charge date. Complete only with [Stripe test data](https://docs.stripe.com/testing).
- Confirm one subscription and the portal link appear after the signed webhook. The return URL alone grants nothing. Resend the event, try a failed renewal, update the payment method and cancel from the portal. Confirm the status also changes in the admin view. No automatic suspension runs in this pilot.
- Only a production Vercel deployment with an HTTPS origin accepts live keys. Production rejects sandbox keys. Repeat setup separately with approved live settings after review. Missing settings disable checkout.

## Timing

The [migration](../prisma/migrations/20261227211500_venue_billing/migration.sql) starts a 30-day trial for existing live locations. New locations start on first publication. Republishing never restarts it. No Stripe charge occurs without an owner completing Checkout. During an active trial the backend passes the remaining time. Near the end it rounds up to whole days if Stripe’s minimum absolute trial end would be too close. The exact first charge date appears at checkout. An expired trial gets no extra days. A failed payment marked `past_due` shows a seven-day grace period from the first observed failure. Unpublishing does not cancel a subscription. Owners keep portal access for existing subscriptions.
