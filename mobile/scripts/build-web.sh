#!/usr/bin/env sh
# Builds the browser app into dist/ (upload dist/ as-is, including .htaccess).
# Kept out of package.json "scripts" on purpose: that block is part of the native fingerprint
# (runtimeVersion policy "fingerprint"), and a new entry there would cut installed apps off from OTA updates.
#
# Usage, from mobile/:  sh scripts/build-web.sh
# Takes EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY from the environment. The API and web
# URLs are set here (override with JARIYA_WEB_API / JARIYA_WEB_ORIGIN) so a LAN address in .env, which
# Expo would otherwise read, never reaches the public bundle.
set -eu
cd "$(dirname "$0")/.."
export EXPO_PUBLIC_API_BASE_URL="${JARIYA_WEB_API:-https://jariya-api.alameenfoundation.org}"
export EXPO_PUBLIC_WEB_URL="${JARIYA_WEB_ORIGIN:-https://jariya.alameenfoundation.org}"
: "${EXPO_PUBLIC_SUPABASE_URL:?set EXPO_PUBLIC_SUPABASE_URL}"
: "${EXPO_PUBLIC_SUPABASE_ANON_KEY:?set EXPO_PUBLIC_SUPABASE_ANON_KEY}"
npx expo export -p web --clear
node scripts/early-fetch-web.mjs
node scripts/check-web-dist.mjs
