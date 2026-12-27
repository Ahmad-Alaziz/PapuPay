import { existsSync } from "node:fs";
import { createGoogleWalletSigner } from "../src/guest-api/google-wallet.ts";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const signer = createGoogleWalletSigner(process.env);
const problems = signer.configurationProblems();
if (problems.length) {
  console.error("Missing or invalid Google Wallet settings", problems.join(", "));
  process.exitCode = 1;
} else if (process.argv.includes("--online")) {
  const status = await signer.checkAccess();
  console.log("Google Wallet read-only access check", status);
  if (status !== "connected") process.exitCode = 1;
} else {
  console.log(
    "Local signing configuration looks valid. Run npm run wallet:check -- --online to verify issuer access. Confirm publishing separately in Google Pay & Wallet Console.",
  );
}
