# GitHub and Vercel

> **Current architecture:** see the [architecture guide](architecture/README.md) for the current deployable system, environment-variable inventory, migration process and Wallet queue behavior. This guide retains project-specific Vercel settings; it does not supersede the architecture guide's live-data and security descriptions.

Source: https://github.com/Ahmad-Alaziz/PapuPay

## Project settings

The repository is connected to the `papupay` project in the existing `ahmadalazizs-projects` Vercel workspace (Hobby). The root `vercel.json` supplies the build settings:

| Setting               | Value                                                                                                 |
| --------------------- | ----------------------------------------------------------------------------------------------------- |
| Production branch     | `main`                                                                                                |
| Root directory        | repository root (`./`)                                                                                |
| Framework             | Next.js                                                                                               |
| Install command       | `npm ci`                                                                                              |
| Build command         | `node scripts/prepare-vercel-assets.mjs && npm run build && node scripts/deploy-guest-schema.mjs`     |
| Output directory      | `.next`                                                                                               |
| Node                  | 24.x                                                                                                  |
| Environment variables | `DATABASE_URL`, `MAILJET_API_KEY`, `MAILJET_SECRET_KEY`, `MAILJET_SENDER_EMAIL`, `CONTACT_RECIPIENTS` |

Pushes to `main` deploy production at https://papupay.com/. Other branches get preview deployments.

Use [project settings](https://vercel.com/ahmadalazizs-projects/papupay) to separate Preview database, storage, email and test credentials from Production before any preview tests. Move the commercial pilot onto a [commercially permitted plan](https://vercel.com/legal/terms). Rehearse the [database upgrade](architecture/08-build-deploy-operate.md#web-deployment-and-migrations) and [Stripe sandbox](billing.md) before release.

## How the site is served

This is a standard Next.js deployment. `src/proxy.ts` sends `/` to `/en`, `/pl` or `/ar` (by the `NEXT_LOCALE` cookie, then `Accept-Language`, else English). The contact form posts to the `/api/contact` route, which sends mail through Mailjet. Set the four variables above for Production (and Preview to test the form there); without them the form answers with a generic error. Recipients are only read on the server. See `README.md` and `.env.example`.

`www.papupay.com` redirects permanently to the same path on `papupay.com`.

## App Clip

`public/.well-known/apple-app-site-association` associates `papupay.com` with the App Clip (`5W4JVD497D.com.papupay.app.Clip`) and lists `/go/*` and `/v/*` for the installed full app. `next.config.ts` serves it as `application/json`. These URLs bypass the marketing locale redirect.

Each venue's printed table, menu and counter links (`/go/<slug>/table|menu|counter`) open its guest app. Next.js handles guest, staff and Wallet requests under `/api/v/<id>`. Set `DATABASE_URL` for the deployment and apply migrations with `npm run db:deploy`. The Counter sends pending Apple Wallet pushes after each response. The daily Vercel retry needs `CRON_SECRET`. [Architecture and Wallet setup](architecture/README.md) · [Database and Wallet setup](venues-and-wallet.md)

The Vercel build copies shared motion assets and Wallet badges into its temporary public directory before packaging. Live menus come from each venue’s dashboard uploads and saved items. The sales demo uses bundled artwork.

Run `npm run test:routes` against a running local build. Set `PAPUPAY_BASE_URL=https://papupay.com` to run the same checks against production.

### Business card demo

The printed cards and marketing QR encode [papupay.com/showcase](https://papupay.com/showcase). This standalone browser page uses [sample data](../src/guest/showcase-data.ts) and local stamp, redemption, rating and feedback simulations. The booking button links to the marketing contact form. Keep this route outside the App Clip and marketing locale redirects.

**Verify the page on a preview deployment first.** The existing Vercel project rule **Business card showcase** redirects the printed address to Sweeto and takes precedence over the local page. Once the new page is deployed, disable that rule and publish the routing change. Verify the printed URL returns HTTP 200 with Café Papaya, no redirect to a live venue, and no requests to `/api/v/` when trying the demo. Check the legacy `/go/cafe-papaya/table` redirect separately.

## Skipped deploys

`ignoreCommand` in `vercel.json` skips a deployment when the latest commit changes nothing outside `apps/ios`, `packages/brand`, `.github` and `docs`, with an exception for the Wallet badges served by the web app. Build scripts and shared Rive runtime changes trigger a web build.

## DNS

Namecheap BasicDNS remains authoritative. Only the original website parking/redirect records were changed:

| Type  | Host | Value                                | TTL    |
| ----- | ---- | ------------------------------------ | ------ |
| A     | @    | 216.198.79.1                         | 30 min |
| CNAME | www  | 2fcb2930e95c2df0.vercel-dns-017.com. | 30 min |

Vercel supplied these values for the existing `papupay` project. Email forwarding and its SPF record were preserved. Vercel manages HTTPS certificates.
