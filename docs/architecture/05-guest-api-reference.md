# 05 — Guest API reference

The guest API is the server interface shared by the web app, iOS app and App Clip. A live venue is addressed as `/api/v/<slug>/…`; the server strips the venue prefix before dispatch and reads live settings/card state from the database. ([route handler](../../src/app/api/%5B...venue%5D/route.ts), [dispatcher](../../src/guest-api/api.ts), [catalog](../../src/merchant/guest-catalog.ts))

All JSON responses use `Cache-Control: no-store`. Non-GET/HEAD methods require a valid request origin; an invalid origin returns `403 invalid_origin`. Unknown venue/resource/route returns 404. The handler also returns typed `ApiError` status/message pairs and otherwise logs a non-sensitive error identifier before returning a generic server error. ([response and dispatcher](../../src/guest-api/api.ts))

## Venue and loyalty endpoints

`Guest session` means the per-venue `papupay_<slug>_card` cookie. Every request names its venue in the path; there is no unscoped `/api/...` alias. ([dispatcher](../../src/guest-api/api.ts))

| Method and path (after `/api/v/<slug>`) | Auth | Request → response | Errors / limit | Client |
| --- | --- | --- | --- | --- |
| `GET /venue` | None | No body → venue identity/details, safe Wi-Fi settings, optional menu URLs, review URL and current loyalty programme. | `404 venue_not_found`; no explicit rate limit. | Web, iOS, Clip. ([handler](../../src/guest-api/api.ts), [web client](../../src/guest/api.ts), [iOS client](../../apps/ios/Shared/VenueGuestAPI.swift)) |
| `GET /venue/wifi` | None | No body → `{ wifi: settings + password }` or `{ wifi: null }`. | `404 venue_not_found`; no explicit rate limit. | Web, iOS, Clip. ([handler](../../src/guest-api/api.ts)) |
| `GET /test` | None | No body → `{ enabled: false }`. | `404 venue_not_found`; test checkout is disabled. | Legacy client compatibility. ([handler](../../src/guest-api/api.ts)) |
| `POST /venue/review-click` | None; valid origin | No body → `204`; counts only when a review link is configured. | `403 invalid_origin`; no explicit rate limit. | Web, iOS, Clip. ([handler](../../src/guest-api/api.ts)) |
| `GET /loyalty/card` | Optional guest session | No body → `{ card: GuestCard \| null }`. | Unknown/expired session yields null card; no explicit limit. | Web, iOS, Clip. ([handler](../../src/guest-api/api.ts)) |
| `POST /loyalty/card` | Optional guest session | No body → existing card (`200`) or creates one (`201`), returns `{ card }` and sets HttpOnly cookie. | No explicit card-creation rate limit is implemented. | Web, iOS, Clip. ([handler](../../src/guest-api/api.ts), [store](../../src/merchant/cards/store.ts)) |
| `GET /loyalty/wallet` | Optional guest session | No body → status (`ready`, `requires_card`, `unconfigured`), pass URL, update/recovery flags and optional Google status. | `404 venue_not_found`; no explicit limit. | Web, iOS, Clip. ([handler](../../src/guest-api/api.ts)) |
| `GET` or `HEAD /loyalty/apple-wallet.pkpass` | Guest session | No body → signed `application/vnd.apple.pkpass`; HEAD returns headers only. | `401 card_required`; `503 wallet_unconfigured`. | Web, iOS, Clip. ([handler](../../src/guest-api/api.ts), [issuer](../../src/guest-api/wallet.ts)) |
| `POST /loyalty/google-wallet` | Guest session | No body → `{ url }` signed Google Wallet save link. | `401 card_required`; `503 wallet_unconfigured`. | Web, iOS, Clip. ([handler](../../src/guest-api/api.ts), [signer](../../src/guest-api/google-wallet.ts)) |
| `POST /loyalty/restore/preview` | Signed recovery token in JSON `{ token }` | → `{ code, stamps, goal, name }`. | `400` malformed body; `401 invalid_restore`; `429 too_many_attempts`; `503 recovery_unavailable`. 12 invalid attempts per 15 minutes per hashed client/venue. | Web, iOS, Clip. ([handler](../../src/guest-api/api.ts), [recovery](../../src/guest-api/wallet-recovery.ts)) |
| `POST /loyalty/restore` | Signed recovery token in JSON `{ token, expectedCurrentCode? }` | → `{ card }`, sets new guest cookie; expected-current mismatch returns 409. | `401 invalid_restore`; `409 membership_changed`; `429 too_many_attempts`; `503 recovery_unavailable`. | Web, iOS, Clip. ([handler](../../src/guest-api/api.ts), [recovery UI](../../src/guest/RestoreCard.tsx)) |
| `POST /loyalty/restore/revoke` | Guest session | No body → `204`; revokes future recovery use, not existing sessions. | `401 card_required`; `503 recovery_unavailable`. | Web, iOS. ([handler](../../src/guest-api/api.ts), [recovery](../../src/guest-api/wallet-recovery.ts)) |

The `GuestCard` shape is assembled by the card store and the response helpers; the API does not expose a guest email/account. ([types](../../src/guest-api/types.ts), [card store](../../src/merchant/cards/store.ts))

## Apple PassKit web service

These routes are prefixed by `/api/v/<slug>/wallet/v1`. The issued pass advertises `/api/v/<slug>/wallet` as its service URL; Apple appends `/v1/...`. Routes require the configured pass type and the matching `Authorization: ApplePass <token>` where noted. ([protocol](../../src/guest-api/wallet-protocol.ts), [issuer](../../src/guest-api/wallet.ts))

| Method and path | Auth | Request → response | Errors | Client |
| --- | --- | --- | --- | --- |
| `POST /log` | None (body discarded) | Diagnostic body is cancelled → `200`; body is not logged. | `404 not_found` if route unavailable. | Apple Wallet. ([protocol](../../src/guest-api/wallet-protocol.ts)) |
| `GET /devices/{deviceLibraryIdentifier}/registrations/{passTypeIdentifier}?passesUpdatedSince={tag}` | None | → `200 { serialNumbers, lastUpdated }` or `204` if unchanged. | `400 invalid_request` for malformed update tag; `404 not_found` for invalid device/pass type. | Apple Wallet. ([protocol](../../src/guest-api/wallet-protocol.ts)) |
| `POST /devices/{deviceLibraryIdentifier}/registrations/{passTypeIdentifier}/{serialNumber}` | ApplePass token for pass | JSON `{ pushToken }` → `201` new registration or `200` existing. | `400 invalid_request`; `401 unauthorized`; `404 not_found`. | Apple Wallet. ([protocol](../../src/guest-api/wallet-protocol.ts)) |
| `DELETE /devices/{deviceLibraryIdentifier}/registrations/{passTypeIdentifier}/{serialNumber}` | ApplePass token for pass | No body → `200`; unregisters the device/pass relation. | `401 unauthorized`; `404 not_found`. | Apple Wallet. ([protocol](../../src/guest-api/wallet-protocol.ts)) |
| `GET` or `HEAD /passes/{passTypeIdentifier}/{serialNumber}` | ApplePass token for pass | → signed replacement pass, or `304` when ETag/Last-Modified matches. | `401 unauthorized`; `404 not_found`; `503 wallet_unconfigured`. | Apple Wallet. ([protocol](../../src/guest-api/wallet-protocol.ts)) |

The web service requires an enabled Apple issuer and HTTPS update origin. Pass authentication is compared in constant time; successful and empty protocol responses are marked no-store. ([protocol](../../src/guest-api/wallet-protocol.ts), [issuer config](../../src/guest-api/wallet.ts))

## Error behavior and limits

The JSON API uses `{ error: "..." }` for typed failures. Common statuses are `400 invalid_request`, `401 card_required` or `invalid_restore`, `403 invalid_origin`, `404 venue_not_found`/`not_found`, `409 membership_changed`, `429 too_many_attempts`, `503` for unavailable issuer/recovery, and generic `500`. Specific validation is route dependent. ([API error types](../../src/guest-api/api-error.ts), [dispatcher](../../src/guest-api/api.ts))

The API derives client IP only from a trusted ingress header (Vercel's forwarded header or a configured self-hosted header); absent/untrusted identity shares the fallback bucket. Recovery rate-limits invalid tokens by venue and hashed client key. There is no general/global rate limiting for venue reads or card creation. ([dispatcher](../../src/guest-api/api.ts), [recovery](../../src/guest-api/wallet-recovery.ts))
