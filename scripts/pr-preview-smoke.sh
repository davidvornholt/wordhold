#!/usr/bin/env bash
# Checks the preview image the way prod-2 runs it (personal-infra's
# infra/modules/pr-previews): as an unprivileged UID the image doesn't name,
# with a read-only root, no capabilities and prod-2's limits, against a
# database the app owns without superuser rights. prod-2 migrates and seeds on
# every redeploy, and the next migration runs against seeded rows, so
# migrations and the seed run twice, in that order.
set -euo pipefail

: "${PR_PREVIEW_APP_IMAGE:?}" "${PR_PREVIEW_MIGRATION_IMAGE:?}" "${PR_PREVIEW_DATABASE_URL:?}" "${PR_PREVIEW_URL:?}"

# prod-2's first preview UID and GID. The host overrides the image's user, so
# every file the app reads must be readable by any UID.
preview_user=200000:200000
owner_time_zone=Europe/Berlin
container_port=3000
health_seconds=60
# The scratch database listens on the runner's 127.0.0.1:5432. The app
# container gets its own network, as on prod-2, and reaches it through the
# Docker host gateway.
owner_url=postgresql://wordhold_preview:wordhold_preview@127.0.0.1:5432/wordhold_preview
app_owner_url=postgresql://wordhold_preview:wordhold_preview@host.docker.internal:5432/wordhold_preview
hardening=(
  --user="$preview_user"
  --read-only
  '--tmpfs=/tmp:rw,noexec,nosuid,nodev,size=64m'
  --cap-drop=ALL
  --security-opt=no-new-privileges
  --pids-limit=128
  --env=HOME=/tmp
)
# prod-2 runs migrations and the seed with these limits and gives them only the
# database and the owner's time zone.
one_shot=(
  docker run --rm --network=host "${hardening[@]}"
  --memory=384m --cpus=0.5
  --env=DATABASE_URL="$owner_url"
  --env=WORDHOLD_OWNER_TIME_ZONE="$owner_time_zone"
  "$PR_PREVIEW_MIGRATION_IMAGE"
)

test "$(docker image inspect "$PR_PREVIEW_APP_IMAGE" --format '{{.Config.User}}')" = 65532:65532

# The repair command must reach its argument check from the built output.
repair_status=0
repair_output=$(docker run --rm --network=none "${hardening[@]}" "$PR_PREVIEW_APP_IMAGE" \
  bun run --cwd apps/web practice:repair:production 2>&1) || repair_status=$?
printf '%s\n' "$repair_output"
test "$repair_status" -eq 1
[[ "$repair_output" == *"Usage: bun run practice:repair [--apply] <card UUID> ..."* ]]

# prod-2 creates a login role that can't create roles and a database it owns,
# and its PostgreSQL ends statements and idle transactions after 60 seconds.
setup=$(cat <<'JS'
const sql = new Bun.SQL(process.env.ADMIN_URL);
await sql.unsafe(`CREATE ROLE wordhold_preview LOGIN PASSWORD 'wordhold_preview'
  NOSUPERUSER NOCREATEDB NOCREATEROLE CONNECTION LIMIT 8`);
await sql.unsafe(`ALTER ROLE wordhold_preview SET statement_timeout = '60s'`);
await sql.unsafe(`ALTER ROLE wordhold_preview SET idle_in_transaction_session_timeout = '60s'`);
await sql.unsafe(`CREATE DATABASE wordhold_preview OWNER wordhold_preview`);
await sql.close();
JS
)
docker run --rm --network=host "${hardening[@]}" --env=ADMIN_URL="$PR_PREVIEW_DATABASE_URL" \
  "$PR_PREVIEW_APP_IMAGE" bun -e "$setup"

for _ in 1 2; do
  timeout --kill-after=15s 300s "${one_shot[@]}" bun run --cwd packages/db db:migrate:production
  timeout --kill-after=15s 120s "${one_shot[@]}" bun run db:seed:preview
done

container=pr-preview-smoke
fail() {
  echo "::error::$1"
  docker logs "$container" || true
  exit 1
}
trap 'docker rm --force "$container" >/dev/null 2>&1 || true' EXIT
# prod-2 mounts a writable data directory and sets these variables, with its
# own credentials where these are inert placeholders.
docker run --detach --name="$container" "${hardening[@]}" \
  --add-host=host.docker.internal:host-gateway \
  --publish="127.0.0.1::$container_port" \
  --memory=768m --cpus=0.75 \
  '--tmpfs=/var/lib/wordhold:rw,noexec,nosuid,nodev,size=64m' \
  --env=NODE_ENV=production \
  --env=PORT="$container_port" \
  --env=DATABASE_URL="$app_owner_url" \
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
# A container that already stopped has no published port.
address=$(docker port "$container" "$container_port/tcp" 2>/dev/null | head -n 1) || true
if [[ ! "$address" =~ ^127\.0\.0\.1:[0-9]+$ ]]; then
  fail "The preview app stopped before it reported a healthy status"
fi

deadline=$((SECONDS + health_seconds))
while :; do
  remaining=$((deadline - SECONDS))
  if [ "$remaining" -le 0 ]; then
    fail "The preview app didn't report a healthy status within $health_seconds seconds"
  fi
  if response=$(curl --fail --silent --show-error --max-time "$((remaining < 5 ? remaining : 5))" \
    "http://$address/api/health" 2>/dev/null) && [ "$(jq -r .status <<<"$response" 2>/dev/null)" = ok ]; then
    break
  fi
  if [ "$(docker inspect "$container" --format '{{.State.Running}}')" != true ]; then
    fail "The preview app stopped before it reported a healthy status"
  fi
  sleep 0.5
done
