# Venue configuration and Wallet passes

> **Current architecture:** [the architecture guide](architecture/README.md) supersedes this document for live venue/API behavior, Counter and card rules, Apple PassKit routes, notification retries, recovery, security and operations.

Venues are set up in the merchant dashboard (`/dashboard`, see [merchant dashboard](merchant-dashboard.md)). Once a venue is switched to live, the guest API at `/api/v/<slug>/…` serves its name, address, logos, banner, theme, menu PDFs, Google review link, Wi-Fi and loyalty programme from the dashboard's tables, and every save there reaches guests on the next request. Each venue has its own guest cookie.

No venue is built in: every venue is set up in the dashboard and only `LIVE` venues are served. Guests get one of two designs:

- **Sweeto** (slug `sweeto`) keeps its own look from before the dashboard: the Matylda cake cover with its sauce animation, Sweeto's palette and type, the paper stamp card, the dessert menu and an illustrated Wallet pass. Where Sweeto's dashboard leaves a field empty (logo, cover photo, address, map link, review link, menu PDF), the guest API fills it with Sweeto's bundled artwork and details ([venues.ts](../src/guest-api/venues.ts)); whatever the dashboard sets always wins.
- **Every other venue** gets the standard design, filled from its dashboard settings (name, logo, cover photo, address, menu PDFs, Wi-Fi, review link, loyalty goal). Its palette and type are fixed: the dashboard's theme colours and font aren't applied to this design.

The `theme.font` setting accepts `bricolage`, `dm-sans`, `manrope`, `serif` or `system`, with language-appropriate fallbacks. Photos and logos may use local assets or HTTPS URLs. Keep the full product inside the source frame: the homepage fits the entire image instead of cropping it. Each motion preset includes matching animated colors and reduced-motion stills. Additional custom motion palettes need corresponding Rive instance colors and fallback artwork.

## PostgreSQL

Cards, stamps, Wallet passes and recovery links live in the dashboard's database (Prisma, `prisma/migrations`), next to the venues; see "Cards, stamps and the Counter" in [merchant dashboard](merchant-dashboard.md). Set `DATABASE_URL` and `DIRECT_URL` and run `npm run db:deploy`. Staff stamp cards at the dashboard's Counter with their own accounts.

When the database is unreachable, guest requests return a retryable `503`. Hosted on Vercel, recovery limits key off Vercel's client IP header. For other hosting, set `PAPUPAY_TRUSTED_CLIENT_IP_HEADER` only when your reverse proxy overwrites that header and is the only public path to Next.js.

## Apple Wallet

Configure the Pass Type ID, Apple Developer team and server signing credentials as environment variables. Run the server with OpenSSL on its `PATH`.

| Environment variable               | Value                                                                               |
| ---------------------------------- | ----------------------------------------------------------------------------------- |
| `PAPUPAY_WALLET_PASS_TYPE_ID`      | Registered Pass Type ID such as `pass.com.example.loyalty`                          |
| `PAPUPAY_WALLET_TEAM_ID`           | Ten-character Apple Developer team ID                                               |
| `PAPUPAY_WALLET_P12_PATH`          | Private server path to the exported Pass Type ID certificate and private key        |
| `PAPUPAY_WALLET_P12_BASE64`        | Base64-encoded P12 for hosts that supply secrets through environment variables      |
| `PAPUPAY_WALLET_P12_PASSWORD`      | Password for the P12 export                                                         |
| `PAPUPAY_WALLET_WWDR_PATH`         | Official Apple WWDR G4 intermediate certificate in PEM or DER format                |
| `PAPUPAY_WALLET_WWDR_BASE64`       | Base64-encoded WWDR G4 certificate for environment-based deployments                |
| `PAPUPAY_WALLET_ORIGIN`            | Origin for the link back to the browser card, default `https://papupay.com`         |
| `PAPUPAY_WALLET_OPENSSL`           | Optional path to a specific OpenSSL executable                                      |
| `PAPUPAY_WALLET_WEBSERVICE_ORIGIN` | Optional public HTTPS origin serving the Wallet update protocol                     |
| `PAPUPAY_WALLET_RECOVERY_ORIGIN`   | Optional public HTTPS origin serving the card recovery page                         |
| `PAPUPAY_RECOVERY_SECRET`          | Optional persistent recovery signing secret generated from at least 32 random bytes |

Keep the P12, its password and recovery secret outside source control. Restart the service after changing signing credentials. The service checks the certificate against the configured type and team, the private key and Apple’s official WWDR G4 intermediate before it offers a download. Add to Wallet downloads a store card with the same QR alias as the browser card. Without an update origin, the installed card shows the stamp count at download. The original pass continues to work at checkout. A fresh download uses the same serial number and replaces the saved copy. [Apple certificate setup](https://developer.apple.com/help/account/capabilities/create-wallet-identifiers-and-certificates) · [Apple WWDR certificate list](https://www.apple.com/certificateauthority/) · [Apple pass format](https://developer.apple.com/documentation/walletpasses/building-a-pass)

Without qualifying credentials the app can preview a card. It serves a `.pkpass` only after it can sign it with the configured Pass Type ID key. Apple Wallet installation still requires a device check with the actual developer certificate. [Apple pass distribution](https://developer.apple.com/documentation/walletpasses/distributing-and-updating-a-pass)

The App Clip uses Apple's native Wallet control. The website keeps a text link to the signed pass. An authorized Apple Developer account representative can download Apple’s approved badge artwork and add the unmodified localized SVGs as `apple-en.svg`, `apple-pl.svg` and `apple-ru.svg` under `public/assets/wallet/`. The web build detects these files and shows the matching badge when the Apple pass is available on an Apple device. [Apple badge guidelines and license](https://developer.apple.com/wallet/add-to-apple-wallet-guidelines/)

## Google Wallet

In the Google Wallet Business Console, authorize a Google Cloud service account for the issuer and publish an approved Loyalty Class for each participating venue. Use its venue name, pass artwork and terms. [Issuer onboarding](https://developers.google.com/wallet/retail/loyalty-cards/getting-started/issuer-onboarding) · [Loyalty Class format](https://developers.google.com/wallet/reference/rest/v1/loyaltyclass)

| Environment variable                         | Purpose                                                                                                                                              |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PAPUPAY_GOOGLE_WALLET_SERVICE_ACCOUNT_PATH` | Path to the private service account JSON key on the server                                                                                           |
| `PAPUPAY_GOOGLE_WALLET_SERVICE_ACCOUNT_JSON` | Service account JSON supplied as an environment secret                                                                                               |
| `PAPUPAY_GOOGLE_WALLET_ISSUER_ID`            | PapuPay's Google Wallet issuer ID (numbers only). Each venue's loyalty class is created and kept up to date automatically; nothing is set per venue. |
| `PAPUPAY_GOOGLE_WALLET_ORIGIN`               | Optional HTTPS web origin for signed links. Defaults to `https://papupay.com`.                                                                       |

Keep the service account key outside source control and restart the Node service after changing credentials. The Wallet status reports Google availability separately from Apple based on the local configuration. An authenticated card owner can request a signed Google save link with `POST /api/v/<id>/loyalty/google-wallet`. The pass has a stable object ID and carries the existing checkout QR code and membership number. Staff see the live balance when they scan it at the Counter. Guests check stamp balances in PapuPay. [Google save-link flow](https://developers.google.com/wallet/retail/loyalty-cards/web)

The App Clip and web open Google’s save flow so the guest can choose a Google account. On Android the web checkout offers Google Wallet first. Apple devices get the Apple action first and can choose Google Wallet on the Wallet page when both are available. Save the pass with an authorized account, then use an Android device to show the pass QR at the counter.

## Finding a saved card at the counter

A venue can set `walletLocation` to its public entrance coordinates (for example `{"latitude":52.2297,"longitude":21.0122}`). No venue has a built-in pin.

Both values must be JSON numbers. Latitude ranges from −90 to 90 and longitude from −180 to 180. Set `walletLocation` to `null` to turn off nearby suggestions on newly issued passes. An invalid pin also omits location relevance.

Apple Wallet can surface the saved card on the Lock Screen when the guest is nearby. Google Wallet can show a nearby notification if its notification and precise background location settings allow it. The operating system chooses when to surface the card. PapuPay provides the merchant’s coordinates. The guest’s location stays with their Wallet provider. Staff record the visit by scanning the QR at the dashboard's Counter. [Apple Wallet relevance](https://developer.apple.com/documentation/walletpasses/showing-a-pass-on-the-lock-screen) · [Google Wallet nearby notifications](https://developers.google.com/wallet/retail/loyalty-cards/use-cases/trigger-push-notifications)

The pin is included in newly signed Apple passes and new Google Wallet objects after the venue service is updated. An existing Apple pass receives it on a subsequent signed update or download. An existing Google object needs an issuer update. Verify nearby presentation on a physical device at the venue.

## Live Wallet updates

Set `PAPUPAY_WALLET_WEBSERVICE_ORIGIN` after the Next.js endpoint is reachable there by HTTPS. A new download includes that venue’s `/api/v/<slug>/wallet` base URL and an authentication token generated for the pass. Apple Wallet registers the device with this route. A stamp, reward or correction updates the pass revision and queues a notification in the same transaction (a database trigger). Right after the Counter's response, the server drains due notifications through production APNs (`pushWalletUpdates`), and the device fetches the signed replacement from Next.js. A failed push is eligible for retry with a later drain; there is no separate scheduled worker in the repository, so retry timing depends on another Counter-triggered drain. Invalid tokens are removed. Stamps that only expire don't trigger an update. [Apple pass update service](https://developer.apple.com/documentation/walletpasses/adding-a-web-service-to-update-passes)

A pass downloaded before updates were enabled must be downloaded once more to register. Verify installation, successful registration and a change in Wallet after a real stamp on an iPhone. Automated tests verify the HTTP protocol, durable queue, authentication and APNs request shape with a test transport. They do not send notifications to real devices.

## Recover a card into another browser

Set `PAPUPAY_RECOVERY_SECRET` and `PAPUPAY_WALLET_RECOVERY_ORIGIN` to include a restoration link in new passes. Keep the secret stable across restarts and separate from the Wallet signing password. On iOS 27, the membership action immediately below the pass opens the link. On earlier iPhones, open the pass, tap the More button, choose Pass Details, then tap **Open my card**. Both the installed app and the website open the card directly. A device with a different membership asks which card to keep. A fresh session restores the original checkout code and current stamp balance. [Apple Wallet featured actions](https://developer.apple.com/videos/play/wwdc2026/209/)

The recovery token travels in the URL fragment. The app sends it in a POST to Next.js on the PapuPay origin. It is independent of the checkout QR and Apple’s update token. Possession of a valid recovery link grants access to the card. It expires after one year and the authenticated card owner can revoke it with `POST /api/v/<id>/loyalty/restore/revoke`. Revoking a link leaves existing sessions active. Recovery links are stored with the card in the dashboard's database.
