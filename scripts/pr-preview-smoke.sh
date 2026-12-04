#!/usr/bin/env bash
# Checks the preview image the way prod-2 runs it, through the pr-preview
# add-on's smoke library, with Wordhold's settings from personal-infra's
# infra/hosts/prod-2/previews.nix.
set -euo pipefail

# shellcheck source=.github/pr-preview-smoke/lib.sh
source .github/pr-preview-smoke/lib.sh

owner_time_zone=Europe/Berlin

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

# prod-2 mounts a writable data directory and sets these variables, with its
# own credentials where these are inert placeholders.
pr_preview_start_app 768m \
  '--tmpfs=/var/lib/wordhold:rw,noexec,nosuid,nodev,size=64m' \
  --env=WORDHOLD_PUBLIC_URL="$PR_PREVIEW_URL" \
  --env=WORDHOLD_DATA_DIR=/var/lib/wordhold \
  --env=WORDHOLD_OWNER_TIME_ZONE="$owner_time_zone" \
  --env=AUTH_SECRET=0000000000000000000000000000000000000000000000000000000000000000 \
  --env=GITHUB_CLIENT_ID=preview-inert \
  --env=GITHUB_CLIENT_SECRET=preview-inert \
  --env=GITHUB_ALLOWED_USER_ID=1 \
  --env=AWS_REGION=eu-central-1 \
  --env=AWS_ACCESS_KEY_ID=preview-disabled \
  --env=AWS_SECRET_ACCESS_KEY=preview-disabled
pr_preview_wait_healthy
if [ "$(jq -r .status <<<"$pr_preview_health_response" 2>/dev/null)" != ok ]; then
  pr_preview_fail "The preview app answered /api/health without status ok"
fi
