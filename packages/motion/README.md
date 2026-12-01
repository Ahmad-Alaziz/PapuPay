# PapuPay motion library

Each project keeps its editable design alongside a `runtime/` directory containing the approved files used by customers and staff. Public web URLs point to those files using repository-relative symbolic links. Native targets reference the same `.riv` files by their existing bundle names. The browser and App Clip therefore share the exported animation without maintaining copies of the same binary.

| Project            | Runtime URL                                                                         | Rive contract                                                                              |
| ------------------ | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| PapuPay launch     | `/assets/papupay-arrival.webp` (one-shot first paint); native `papupay-arrival.riv` | `PapuPay`, `Arrival`. The 53-frame timeline animates the outlined brand letters and fruit. |
| Shared guest stamp | `/assets/guest-feedback.riv`                                                        | `LoyaltySeal`, `Feedback`; static fallback `/assets/guest-loyalty-seal.webp`               |
| Wallet pocket      | `/assets/wallet-pocket.riv`                                                         | `Pocket`, `Preview` or `Handoff`; static fallback `/assets/wallet-pocket-still.svg`        |

Every venue uses the same motion: the shared guest stamp on the web and the PapuPay launch animation in the app.

## Publishing

Edit a project's `scene.rml` or editable `.rev` file, verify the actual rendered states in Rive, then export the reviewed runtime into that project's `runtime/` directory. CLI `build/` directories remain temporary. Public URL aliases and native resource references update when the canonical file is replaced. Do not put another copy of the runtime in a client directory.

For Reduced Motion, runtime loading and failure, use a settled frame rendered from the same animation.

`runtime/rive.wasm` is the MIT-licensed `@rive-app/canvas` 2.45.1 runtime shipped locally at `/assets/rive.wasm`. When updating the Rive web dependency, verify or replace this vendored WASM with the corresponding resolved package file.

The legacy Hala food and order-journey projects, where present in older demo checkouts, follow the same layout.
