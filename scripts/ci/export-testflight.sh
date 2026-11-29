#!/usr/bin/env bash
set -euo pipefail
umask 077
if [[ "${GITHUB_ACTIONS:-}" != true || "${RUNNER_ENVIRONMENT:-}" != github-hosted || "${GITHUB_REF:-}" != refs/heads/main ]]; then
  echo "Run this only in the GitHub-hosted main-branch TestFlight workflow." >&2
  exit 2
fi
for name in APP_STORE_CONNECT_KEY_IDENTIFIER APP_STORE_CONNECT_ISSUER_ID APP_STORE_CONNECT_PRIVATE_KEY CERTIFICATE_PRIVATE_KEY; do
  if [[ -z "${!name:-}" ]]; then
    echo "::error::Missing apple-signing environment secret: $name"
    exit 1
  fi
done

signing_dir="$RUNNER_TEMP/papupay-signing"
mkdir -p "$signing_dir/certificates" "$signing_dir/profiles" build/reports
export APP_STORE_CONNECT_DISABLE_JWT_CACHE=true
export APP_STORE_CONNECT_CERTIFICATES_DIRECTORY="$signing_dir/certificates"
export APP_STORE_CONNECT_PROFILES_DIRECTORY="$signing_dir/profiles"
keychain_path="$signing_dir/papupay.keychain-db"
keychain_password="$(openssl rand -hex 32)"
echo "::add-mask::$keychain_password"
demo_resource="apps/ios/Resources/GuestDemo.plist"
if [[ -f "$demo_resource" ]]; then
  cp "$demo_resource" "$signing_dir/GuestDemo.original.plist"
fi

cleanup() {
  if [[ -f "$signing_dir/GuestDemo.original.plist" ]]; then
    cp "$signing_dir/GuestDemo.original.plist" "$demo_resource"
  else
    rm -f "$demo_resource"
  fi
  security delete-keychain "$keychain_path" >/dev/null 2>&1 || true
  rm -rf "$signing_dir"
}
trap cleanup EXIT

# Only this protected TestFlight workflow injects private demo data. The
# committed resource remains disabled and no private values enter build logs.
python3 scripts/ci/prepare-guest-demo.py --refresh-wallet "$demo_resource"
unset PAPUPAY_GUEST_DEMO_BASE64

keychain initialize --path "$keychain_path" --password "$keychain_password"
# Import the existing distribution identity. Xcode manages each target's profiles.
app-store-connect fetch-signing-files com.papupay.app --type IOS_APP_STORE \
  --strict-match-identifier --create \
  --certificates-dir "$signing_dir/certificates" --profiles-dir "$signing_dir/profiles"
keychain add-certificates --path "$keychain_path" \
  --certificate "$signing_dir/certificates/*.p12"
security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$keychain_password" "$keychain_path" >/dev/null
export PAPUPAY_SIGNING_KEY_PATH="$signing_dir/AuthKey_${APP_STORE_CONNECT_KEY_IDENTIFIER}.p8"
printf '%s\n' "$APP_STORE_CONNECT_PRIVATE_KEY" > "$PAPUPAY_SIGNING_KEY_PATH"
python3 - "$signing_dir/export-options.plist" <<'PY_EXPORT'
import plistlib, sys
from pathlib import Path

options = {
    "method": "app-store-connect",
    "destination": "export",
    "signingStyle": "automatic",
    "teamID": "5W4JVD497D",
    "manageAppVersionAndBuildNumber": False,
}
Path(sys.argv[1]).write_bytes(plistlib.dumps(options))
PY_EXPORT

bash scripts/ci/archive-ios.sh signed
xcodebuild -exportArchive -allowProvisioningUpdates \
  -authenticationKeyPath "$PAPUPAY_SIGNING_KEY_PATH" \
  -authenticationKeyID "$APP_STORE_CONNECT_KEY_IDENTIFIER" \
  -authenticationKeyIssuerID "$APP_STORE_CONNECT_ISSUER_ID" \
  -archivePath "$PWD/build/PapuPay.xcarchive" \
  -exportOptionsPlist "$signing_dir/export-options.plist" \
  -exportPath "$PWD/build/export" > build/reports/export.log 2>&1 || {
    tail -n 100 build/reports/export.log
    awk '/^error: / {print "::error title=Xcode export::" $0}' build/reports/export.log
    exit 1
  }
if [[ ! -s build/export/PapuPay.ipa ]]; then
  echo "::error::Xcode did not export build/export/PapuPay.ipa"
  exit 1
fi
