# Cloud builds and TestFlight

> **Current architecture:** see the [architecture guide](architecture/README.md) for current guest data, API and Wallet behavior. This document covers the iOS build/TestFlight workflow and dated release observations.

PapuPay can be built, signed and uploaded entirely on GitHub-hosted macOS runners. Local Xcode stays signed out. No signing certificate is installed on the managed development Mac.

## Live venue data — 30 November 2026

The app and App Clip no longer ship an offline demo. Every venue is read from the merchant dashboard through the guest API at `https://papupay.com/api/v/<slug>/…`, so builds need no demo secret. The `PAPUPAY_GUEST_DEMO_BASE64` environment secret is no longer used and can be deleted from the `apple-signing` environment.

## Verified signed upload — 28 October 2026

Version **1.0 (10.1)** was signed, exported and uploaded successfully by [GitHub Actions run 40699740687](https://github.com/Ahmad-Alaziz/PapuPay/actions/runs/40699740687), [job 122855989947](https://github.com/Ahmad-Alaziz/PapuPay/actions/runs/40699740687/job/122855989947), from commit `2e48b255a792b77cdbed3106219133f754693754`. **Apple finished processing 10.1, and the internal tester group (then called PapuPay Demo, now PapuPay Internal) reported Testing.** All four embedded bundle identifiers and versions passed packaging checks; 20 compiled invocation checks passed. That build still contained the Hala Koszyki ordering demo and its Live Activity extensions, which have since been removed: the project now has only the app and the App Clip.

The signed raw App Clip is **11,990,033 bytes (11.990 MB)**, leaving **3,009,967 bytes** under the 15 MB gate. That figure included the Koszyki meal Rive scene, vendor-window images and the Live Activity extension. Apple's thinned size report remains the final distribution measurement.

The dedicated App Manager team API key and distribution key are stored in the four environment secrets below. The `apple-signing` environment allows deployments from `main` only. The certificate and profiles were created successfully and reused by the next run. Local Xcode remains signed out.

## Workflows

Both archive jobs run on GitHub’s `xcode-27` image with Xcode 27.2. Before export, the archive check verifies the iOS device SDK on both the containing app and the embedded App Clip. The deployment target remains iOS 17. [Apple submission requirements](https://developer.apple.com/app-store/submitting/)

- **iOS archive checks** runs on native build inputs changed on `main` or in a pull request, and can be dispatched manually. It archives the app and App Clip without signing, checks bundle IDs/build numbers/embedded products/privacy manifests, and applies the 15 MB raw App Clip size gate.
- **Upload PapuPay to TestFlight** is manually dispatched from `main` only. It uses the `apple-signing` environment, fetches profiles for exactly the two PapuPay identifiers (`com.papupay.app` and `com.papupay.app.Clip`), reuses a dedicated distribution private key, archives, validates packaging and size, exports, and uploads. It does not submit public App Store releases or external beta review.

After Xcode exports the signed IPA, the pinned TestFlight upload action transfers it through the App Store Connect Build Uploads API. Select **Distribute internal** to wait for Apple to process the build, register App Clip test links for the venue given as **clip_venue** (optional), and assign the processed build to **PapuPay Internal**. Linux handles Apple processing and distribution after the macOS upload ends. The distribution step checks that the group is internal and that Apple has marked the build available for internal testing. With the option unchecked, the workflow finishes after uploading. [Upload action](https://github.com/Apple-Actions/upload-testflight-build/tree/665328adbecbc3ad929d3da710696d928b8a7ba9)

For a Sweeto or Café Papaya demo, select **demo_wifi** together with **distribute_internal**. Xcode restricts this build to internal testing. The Wi-Fi preview appears only when the venue enables Wi-Fi and has no network or portal. It shows sample details and never attempts a connection. Leave **demo_wifi** off for any build you plan to release.

If Apple takes longer than the distribution job allows, re-run the failed job or dispatch the workflow with the uploaded number in **existing_build**. Both routes use the original build number and skip the macOS archive. Include **clip_venue** to set its test links when dispatching manually.

The signed and unsigned archives share the SwiftPM download cache on `main`. GitHub retains only JSON packaging summaries as artifacts.

Build numbers are `<workflow run number>.<attempt>`. The app and the embedded App Clip use the same number. The version is 1.0. Only reports are uploaded as GitHub artifacts, with seven-day retention; certificates, API keys and provisioning profiles are excluded.

## One-time credential setup

1. Enable App Store Connect API access for the personal Ahmad Alaziz team. Apple requires the Account Holder to accept API terms; approval may not be immediate.
2. Create a dedicated **team** API key named `PapuPay GitHub Actions`, with **App Manager** access. Individual keys cannot use Apple's provisioning endpoints. Team API keys can access all apps on the personal team; Apple does not support limiting them to PapuPay alone. Do not use an employer's team.
3. Put the following in the GitHub repository's **apple-signing environment secrets**, not source files:

| Secret                             | Value                                                          |
| ---------------------------------- | -------------------------------------------------------------- |
| `APP_STORE_CONNECT_KEY_IDENTIFIER` | Apple key ID                                                   |
| `APP_STORE_CONNECT_ISSUER_ID`      | Personal team's API issuer UUID                                |
| `APP_STORE_CONNECT_PRIVATE_KEY`    | Contents of the downloaded `.p8` key                           |
| `CERTIFICATE_PRIVATE_KEY`          | A dedicated 2048-bit RSA PEM private key, reused across builds |

4. Restrict the environment to the `main` branch. The approved key destination is GitHub encrypted environment secrets; no extra local backup copies are created. Apple permits only one `.p8` download. Never paste keys in chat or commit them.
5. Run **Upload PapuPay to TestFlight**. The open-source Codemagic CLI runs on GitHub's runner and communicates with Apple; no Codemagic account/service is used. The first run creates a distribution certificate and the two profiles if necessary. It never revokes existing certificates. If Apple's certificate quota is full, stop and review the team's existing certificates instead of revoking them automatically.

GitHub encrypts secrets at rest. The signing step removes its temporary keychain and signing files after export. Only that step receives the distribution certificate key and private demo configuration. The upload and Linux distribution steps receive App Store Connect API credentials. Only the macOS signing step receives the distribution private key.

## Test on an iPhone

Testers are the App Store Connect users in the **PapuPay Internal** internal TestFlight group (the workflow finds it by that exact name; renaming it in App Store Connect means renaming `GROUP` in `scripts/ci/distribute-testflight.py` too). Automatic group distribution is off, so each build is assigned by the workflow's **Distribute internal** option or by hand. No external beta group or public invitation link is enabled.

One app build contains the full app and its App Clip. Enable **distribute_internal** or supply **existing_build** and enter a live venue’s slug as **clip_venue** to register the three [guest shortcuts](architecture/02-guest-flows.md#open-a-venue) in TestFlight. An upload alone skips this step. Titles stay under 15 characters. Long venue names are omitted from titles and the URLs always keep the full slug.

| Example Polish title | Invocation URL                        |
| -------------------- | ------------------------------------- |
| Sweeto Start         | https://papupay.com/go/sweeto/table   |
| Sweeto Menu          | https://papupay.com/go/sweeto/menu    |
| Sweeto Karta         | https://papupay.com/go/sweeto/counter |

On the iPhone, install TestFlight and accept the invitation to the personal App Store Connect account. Choose the full app or the Clip, then select an invocation. Apple permits one of the full app and Clip on a device at a time. See the [guest-flow guide](architecture/02-guest-flows.md) for the current product paths to exercise.

App Clip launch inside TestFlight differs from a public Camera QR launch; public domain invocation still needs Apple's released experience. Physical-device visual/performance verification is separate from Apple reporting an installation.

## References

- [GitHub: Apple signing on macOS runners](https://docs.github.com/en/actions/how-tos/deploy/deploy-to-third-party-platforms/sign-xcode-applications)
- [Apple: API keys and provisioning permissions](https://developer.apple.com/documentation/appstoreconnectapi/creating-api-keys-for-app-store-connect-api)
- [Apple: TestFlight App Clip invocations](https://developer.apple.com/help/app-store-connect/test-a-beta-version/test-an-app-clip-experience/)
- [Codemagic CLI: signing files](https://github.com/codemagic-ci-cd/cli-tools/blob/master/docs/app-store-connect/fetch-signing-files.md)
