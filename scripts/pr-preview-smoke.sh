#!/usr/bin/env bash
# The smoke hook of the standards pr-preview add-on, configured in
# .github/pr-preview.json. It checks the preview image the way the preview host
# runs it: as an unprivileged UID the image doesn't name, with a read-only root
# and no capabilities. The host runs migrations and the seed on every redeploy,
# so both run twice here.
set -euo pipefail

: "${PR_PREVIEW_APP_IMAGE:?}" "${PR_PREVIEW_MIGRATION_IMAGE:?}" "${PR_PREVIEW_DATABASE_URL:?}"

# The host's first preview UID and GID. The host overrides the image's user,
# so every file the app reads must be readable by any UID.
preview_user=200000:200000
owner_time_zone=Europe/Berlin
port=3100
hardening=(
  --user="$preview_user"
  --read-only
  '--tmpfs=/tmp:rw,noexec,nosuid,nodev,size=64m'
  --cap-drop=ALL
  --security-opt=no-new-privileges
  --env=HOME=/tmp
)

test "$(docker image inspect "$PR_PREVIEW_APP_IMAGE" --format '{{.Config.User}}')" = 65532:65532

# The repair command must reach its argument check from the built output.
repair_status=0
repair_output=$(docker run --rm --network=none "${hardening[@]}" "$PR_PREVIEW_APP_IMAGE" \
  bun run --cwd apps/web practice:repair:production 2>&1) || repair_status=$?
printf '%s\n' "$repair_output"
test "$repair_status" -eq 1
[[ "$repair_output" == *"Usage: bun run practice:repair [--apply] <card UUID> ..."* ]]

# The host gives migrations and the seed only the database and the owner's
# time zone, so they get nothing more here.
for _ in 1 2; do
  docker run --rm --network=host "${hardening[@]}" \
    --env=DATABASE_URL="$PR_PREVIEW_DATABASE_URL" \
    --env=WORDHOLD_OWNER_TIME_ZONE="$owner_time_zone" \
    "$PR_PREVIEW_MIGRATION_IMAGE" \
    bun run --cwd packages/db db:migrate:production
done
for _ in 1 2; do
  docker run --rm --network=host "${hardening[@]}" \
    --env=DATABASE_URL="$PR_PREVIEW_DATABASE_URL" \
    --env=WORDHOLD_OWNER_TIME_ZONE="$owner_time_zone" \
    "$PR_PREVIEW_MIGRATION_IMAGE" \
    bun run db:seed:preview
done

container=pr-preview-smoke
trap 'docker rm --force "$container" >/dev/null 2>&1 || true' EXIT
# The host mounts a writable data directory and sets the variables below; the
# credentials are inert placeholders.
docker run --detach --name="$container" --network=host "${hardening[@]}" \
  --tmpfs=/var/lib/wordhold:rw,noexec,nosuid,nodev,size=64m \
  --env=NODE_ENV=production \
  --env=PORT="$port" \
  --env=DATABASE_URL="$PR_PREVIEW_DATABASE_URL" \
  --env=WORDHOLD_PUBLIC_URL="$PR_PREVIEW_URL" \
  --env=WORDHOLD_DATA_DIR=/var/lib/wordhold \
  --env=WORDHOLD_OWNER_TIME_ZONE="$owner_time_zone" \
  --env=AUTH_SECRET=0000000000000000000000000000000000000000000000000000000000000000 \
  --env=GITHUB_CLIENT_ID=preview-inert \
  --env=GITHUB_CLIENT_SECRET=preview-inert \
  --env=GITHUB_ALLOWED_USER_ID=1 \
  --env=AWS_REGION=eu-central-1 \
  --env=AWS_ACCESS_KEY_ID=preview-disabled \
  --env=AWS_SECRET_ACCESS_KEY=preview-disabled \
  "$PR_PREVIEW_APP_IMAGE" >/dev/null

response=
for _ in $(seq 1 120); do
  if response=$(curl --fail --silent --show-error "http://127.0.0.1:$port/api/health" 2>/dev/null); then
    break
  fi
  if [ "$(docker inspect "$container" --format '{{.State.Running}}')" != true ]; then
    break
  fi
  sleep 0.25
done
if [ "$(jq -r .status <<<"$response" 2>/dev/null)" != ok ]; then
  echo "::error::The preview app didn't report a healthy status within 30 seconds"
  docker logs "$container" || true
  exit 1
fi
