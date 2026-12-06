#!/usr/bin/env bash
# Checks the preview image the way prod-2 runs it, through the pr-preview
# add-on's smoke library, with Wordhold's settings from personal-infra's
# infra/hosts/prod-2/previews.nix.
set -euo pipefail

# shellcheck source=.github/pr-preview-smoke/lib.sh
source .github/pr-preview-smoke/lib.sh

owner_time_zone=Europe/Berlin
# The GitHub account previews allow, which the sample data's administrator
# signs in with.
allowed_github_account=157214705

test "$(docker image inspect "$PR_PREVIEW_APP_IMAGE" --format '{{.Config.User}}')" = 65532:65532

# The repair command must reach its argument check from the built output.
repair_status=0
repair_output=$(pr_preview_one_shot 60s -- bun run --cwd apps/web practice:repair:production 2>&1) ||
  repair_status=$?
printf '%s\n' "$repair_output"
test "$repair_status" -eq 1
[[ "$repair_output" == *"Usage: bun run practice:repair [--apply] <card UUID> ..."* ]]

pr_preview_migrate_and_seed --env=WORDHOLD_OWNER_TIME_ZONE="$owner_time_zone" -- \
  bun run --cwd packages/db db:migrate:production

# The health check reads none of the settings that only signed-in pages need,
# so a preview without one of them would pass it and then fail the start page
# of whoever signs in. The check therefore signs in as the sample
# administrator: it writes a session for that account into the database, sends
# its token as the `wordhold` command does, and requires the start page to
# answer for that person.
session_token=$(od --address-radix=n --format=x1 --read-bytes=32 /dev/urandom | tr -d " \n")
pr_preview_one_shot 60s \
  --env=SESSION_TOKEN="$session_token" \
  --env=GITHUB_ACCOUNT="$allowed_github_account" \
  -- bun --eval "$(
    cat <<'EOF'
import { makePostgresConnection } from './packages/db/src/postgres-connection.ts';
const { env } = process;
const sql = makePostgresConnection(env.DATABASE_URL);
const sessions = await sql`
  insert into session (id, token, user_id, expires_at, created_at, updated_at)
  select gen_random_uuid()::text, ${env.SESSION_TOKEN}, user_id,
    now() + interval '1 hour', now(), now()
  from account where provider_id = 'github' and account_id = ${env.GITHUB_ACCOUNT}
  returning user_id`;
await sql.end();
if (sessions.length !== 1) {
  console.error(`The sample data holds ${sessions.length} administrator accounts to sign in with, not 1.`);
  process.exit(1);
}
EOF
  )"

# prod-2 mounts a writable data directory and sets these variables, with its
# own credentials where these are inert placeholders. It also sets
# HTTPS_PROXY to the proxy through which sign-in reaches GitHub, which this
# check doesn't use.
pr_preview_start_app 768m \
  '--tmpfs=/var/lib/wordhold:rw,noexec,nosuid,nodev,size=64m' \
  --env=AUTH_SECRET=0000000000000000000000000000000000000000000000000000000000000000 \
  --env=GITHUB_CLIENT_ID=preview-inert \
  --env=GITHUB_CLIENT_SECRET=preview-inert \
  --env=WORDHOLD_PUBLIC_URL="$PR_PREVIEW_URL" \
  --env=WORDHOLD_DATA_DIR=/var/lib/wordhold \
  --env=WORDHOLD_OWNER_TIME_ZONE="$owner_time_zone" \
  --env=GITHUB_ALLOWED_USER_ID="$allowed_github_account" \
  --env=ANTHROPIC_API_KEY=preview-disabled \
  --env=AWS_REGION=eu-central-1 \
  --env=AWS_ACCESS_KEY_ID=preview-disabled \
  --env=AWS_SECRET_ACCESS_KEY=preview-disabled
pr_preview_wait_healthy
if [ "$(jq -r .status <<<"$pr_preview_health_response" 2>/dev/null)" != ok ]; then
  pr_preview_fail "The preview app answered /api/health without status ok"
fi

start_page=$(mktemp)
start_page_status=$(curl --silent --max-time 30 --output "$start_page" --write-out '%{http_code}' \
  --header "Authorization: Bearer $session_token" "$pr_preview_app_url/") || true
if [ "$start_page_status" != 200 ]; then
  head --bytes=2000 "$start_page" || true
  echo
  pr_preview_fail "The preview app answered the signed-in start page with status $start_page_status; its log below names the cause"
fi
# The sample administrator's name, from the sample data.
if ! grep --quiet --fixed-strings 'Robin Beispiel' "$start_page"; then
  pr_preview_fail "The preview app answered the start page without signing in the sample administrator"
fi
