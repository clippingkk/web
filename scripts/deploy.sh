#!/usr/bin/env bash
# Deploy a ClippingKK web release to qcloud-gz with podman.
#
#   scripts/deploy.sh [--dry-run] v5.19.12
#
# Run it from a checkout that has the release tag: on your machine, or through the
# Docker Deployment workflow, which Node.js CI calls once it has pushed a release's
# image. It reads the release's drizzle journal here, then sends itself to the server
# (`ssh qcloud-gz`, or DEPLOY_HOST) and there:
#
#   1. stops, leaving the running version alone, when ck2 has not applied every
#      migration the release brings: back up, run `pnpm db:migrate` by hand
#      (DEPLOY.md), then deploy again. It exits 3;
#   2. pulls the image while the old container still serves;
#   3. stops the running container (stopped, never removed: it is the rollback) and
#      starts the release through the `,run-ck-web` alias in config.fish with its tag
#      swapped, so the run flags and their secrets stay on the server;
#   4. waits for /probe to answer 204, or else stops the new container and starts
#      the old one again;
#   5. moves the alias to the new version.
#
# The container uses the host network, so the old one stops before the new one can
# bind the port: expect a few seconds of 502 while Next.js boots.
#
# --dry-run runs the checks and prints the plan, without pulling or stopping anything.

set -euo pipefail

REPOSITORY=registry.cn-shanghai.aliyuncs.com/annatarhe/clippingkk-web
ALIAS=,run-ck-web
PG_CONTAINER=postgres

say() { printf 'deploy: %s\n' "$*"; }
die() {
  printf 'deploy: %s\n' "$*" >&2
  exit 1
}

usage() {
  cat <<'EOF'
Usage: scripts/deploy.sh [--dry-run] <version>

Deploys registry.cn-shanghai.aliyuncs.com/annatarhe/clippingkk-web:<version>, a
release tag such as v5.19.12, to qcloud-gz. DEPLOY_HOST overrides the ssh host.
EOF
}

# ---------------------------------------------------------------------------
# On your machine or the Actions runner

on_client() {
  local dry_run=0 version=''
  while [ $# -gt 0 ]; do
    case $1 in
      --dry-run) dry_run=1 ;;
      -h | --help)
        usage
        return 0
        ;;
      -*)
        usage >&2
        exit 2
        ;;
      *)
        if [ -n "$version" ]; then
          usage >&2
          exit 2
        fi
        version=$1
        ;;
    esac
    shift
  done
  if [ -z "$version" ]; then
    usage >&2
    exit 2
  fi
  case $version in v*) ;; *) version=v$version ;; esac
  [[ $version =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "the version must look like v5.19.12, not '$version'"

  # The release's migrations as "<when>:<tag>". drizzle applies the ones newer than
  # the newest created_at in drizzle.__drizzle_migrations, and so does this check.
  local root journal migrations entry
  root=$(git -C "$(dirname "${BASH_SOURCE[0]}")" rev-parse --show-toplevel)
  journal=$(git -C "$root" show "$version:drizzle/meta/_journal.json") ||
    die "cannot read drizzle/meta/_journal.json at $version; fetch the tag (git fetch --tags) and try again"
  migrations=$(printf '%s' "$journal" | node -e '
    const { entries } = JSON.parse(require("node:fs").readFileSync(0, "utf8"))
    for (const { when, tag } of entries) console.log(`${when}:${tag}`)')
  for entry in $migrations; do
    [[ $entry =~ ^[0-9]+:[A-Za-z0-9_]+$ ]] || die "unexpected migration in the journal: $entry"
  done

  # This repository is public, and so are its Actions logs: keep production logs out.
  local show_logs=1
  if [ "${GITHUB_ACTIONS:-}" = true ]; then show_logs=0; fi

  # The server's login shell is fish, so start bash by name and feed it this file.
  local status=0
  # shellcheck disable=SC2086 # one argument per migration
  ssh -o BatchMode=yes -o ConnectTimeout=20 -o ServerAliveInterval=15 "${DEPLOY_HOST:-qcloud-gz}" \
    bash -s -- --on-server "$version" "$dry_run" "$show_logs" $migrations <"${BASH_SOURCE[0]}" ||
    status=$?
  if [ "$status" -eq 3 ] && [ "${GITHUB_ACTIONS:-}" = true ]; then
    echo "::error title=Migrations pending::Apply the migrations $version brings to ck2 by hand (DEPLOY.md), then re-run this job."
  fi
  return "$status"
}

# ---------------------------------------------------------------------------
# On qcloud-gz

on_server() {
  exec </dev/null # stdin is the rest of this script: nothing below may read it
  version=$1 dry_run=$2 show_logs=$3
  shift 3
  image=$REPOSITORY:$version
  config=$HOME/.config/fish/config.fish
  env_file=$HOME/sites/ck-web/.env
  current=''
  previous=()

  # Children that outlive this script (conmon, through podman run and podman start)
  # must not inherit fd 9, or the lock would stay held after the deploy.
  exec 9>"${XDG_RUNTIME_DIR:-/tmp}/ck-web-deploy.lock"
  flock -n 9 || die "another deploy is running"

  # The alias is the run spec: memory, hosts, the .env mount, secrets, the port.
  local lines rest alias_tag port=3000 port_re='[[:space:]"'\''=]PORT=([0-9]+)'
  lines=$(grep -E "^[[:space:]]*alias[[:space:]]+$ALIAS[[:space:]=]" "$config" || true)
  [ -n "$lines" ] || die "no $ALIAS alias in $config"
  [ "$(printf '%s\n' "$lines" | wc -l)" -eq 1 ] || die "more than one $ALIAS alias in $config"
  line=$lines
  [[ $line == *"$REPOSITORY:"* ]] || die "the $ALIAS alias does not run $REPOSITORY"
  rest=${line#*"$REPOSITORY:"}
  alias_tag=${rest%%[!A-Za-z0-9._-]*}
  new_line=${line%%"$REPOSITORY:"*}$image${rest#"$alias_tag"}
  if [[ $line =~ $port_re ]]; then port=${BASH_REMATCH[1]}; fi
  probe_url=http://127.0.0.1:$port/probe
  [ -r "$env_file" ] || die "$env_file is missing"

  check_migrations "$@"

  # shellcheck disable=SC2207 # container ids have no spaces
  previous=($(running_containers))
  local running=none
  if [ ${#previous[@]} -gt 0 ]; then running=$(describe "${previous[@]}"); fi
  say "running: $running; $ALIAS is on $alias_tag"

  if [ "$dry_run" = 1 ]; then
    if podman image exists "$image"; then
      say "dry run: $image is already pulled"
    fi
    say "dry run: would pull $image, stop $running, start $version with $ALIAS, wait for $probe_url to answer 204, then move $ALIAS to $version"
    return 0
  fi

  say "pulling $image"
  pull_image || die "could not pull $image; is podman logged in to ${REPOSITORY%%/*}?"

  local id
  for id in ${previous[@]+"${previous[@]}"}; do
    say "stopping $(describe "$id")"
    podman stop --time 30 "$id" >/dev/null || roll_back "could not stop $id"
  done

  say "starting $version"
  current=$(fish --no-config -c "$new_line; $ALIAS" 9>&- | tail -n 1) ||
    roll_back "$ALIAS could not start $image"
  [[ $current =~ ^[0-9a-f]{12,64}$ ]] || roll_back "$ALIAS printed '$current', not a container id"
  wait_healthy "$current" || roll_back "$version did not answer 204 at $probe_url"
  say "$version is healthy: $(describe "$current")"

  if move_alias; then
    say "$ALIAS now runs $version"
  else
    say "warning: could not move $ALIAS to $version; edit $config by hand"
  fi
  if [ ${#previous[@]} -gt 0 ]; then
    say "kept stopped: $(describe "${previous[@]}"); roll back with scripts/deploy.sh $(image_tag "${previous[0]}")"
  fi
}

check_migrations() {
  local url user db applied entry latest=none
  local -a pending=()
  url=$(sed -n 's/^DATABASE_URL=//p' "$env_file" | tail -n 1)
  url=${url#[\"\']}
  url=${url%[\"\']}
  read -r user db <<<"$(python3 -c '
import sys, urllib.parse as u
p = u.urlsplit(sys.argv[1])
print(u.unquote(p.username or "postgres"), p.path.lstrip("/"))' "$url")"
  [ -n "${db:-}" ] || die "cannot read the database name from DATABASE_URL in $env_file"

  applied=$(podman exec "$PG_CONTAINER" psql -XAtq -U "$user" -d "$db" \
    -c 'select coalesce(max(created_at), 0) from drizzle.__drizzle_migrations') ||
    die "cannot read the applied migrations of $db in the $PG_CONTAINER container"
  [[ $applied =~ ^[0-9]+$ ]] || die "unexpected answer from psql: $applied"

  for entry in "$@"; do
    latest=${entry#*:}
    if [ "${entry%%:*}" -gt "$applied" ]; then pending+=("$latest"); fi
  done
  if [ ${#pending[@]} -gt 0 ]; then
    {
      say "$version brings migrations that $db has not applied:"
      printf 'deploy:   %s\n' "${pending[@]}"
      say "nothing was changed. Back up $db, run pnpm db:migrate from a $version checkout (DEPLOY.md), then deploy again."
    } >&2
    exit 3
  fi
  say "$db has every migration $version brings (latest: $latest)"
}

running_containers() {
  podman ps --format '{{.ID}} {{.Image}}' | while read -r id ref; do
    case $ref in "$REPOSITORY":*) echo "$id" ;; esac
  done
}

# "name (tag)" for each container id.
describe() {
  local id name ref out=''
  for id in "$@"; do
    read -r name ref <<<"$(podman inspect --format '{{.Name}} {{.ImageName}}' "$id")"
    out="${out:+$out, }$name (${ref##*:})"
  done
  echo "$out"
}

image_tag() {
  local ref
  ref=$(podman inspect --format '{{.ImageName}}' "$1")
  echo "${ref##*:}"
}

pull_image() {
  local attempt
  for attempt in 1 2 3; do
    if podman pull --quiet "$image" >/dev/null; then return 0; fi
    say "pull attempt $attempt of 3 failed"
    if [ "$attempt" -lt 3 ]; then sleep 5; fi
  done
  return 1
}

# Running, not restarted since we looked, and /probe answers 204 (it answers 503 when
# PostgreSQL or Redis is unreachable or the schema has drifted).
wait_healthy() {
  local id=$1 restarts state i
  restarts=$(podman inspect --format '{{.RestartCount}}' "$id") || return 1
  for ((i = 0; i < 60; i++)); do
    state=$(podman inspect --format '{{.State.Running}} {{.RestartCount}}' "$id") || return 1
    [ "$state" = "true $restarts" ] || return 1
    if curl -fs -o /dev/null --max-time 3 "$probe_url"; then return 0; fi
    sleep 2
  done
  return 1
}

roll_back() {
  printf 'deploy: %s\n' "$*" >&2
  if [ -n "$current" ]; then
    if [ "$show_logs" = 1 ]; then
      podman logs --tail 60 "$current" >&2 || true
    else
      printf 'deploy: its logs stay on the server: podman logs --tail 200 %s\n' "${current:0:12}" >&2
    fi
    podman stop --time 10 "$current" >/dev/null 2>&1 || true
  fi
  [ ${#previous[@]} -gt 0 ] || die "nothing to roll back to: no ck-web container was running"
  local id
  for id in "${previous[@]}"; do
    podman start "$id" >/dev/null 9>&- || true
  done
  if wait_healthy "${previous[0]}"; then
    die "rolled back to $(describe "${previous[@]}")"
  fi
  die "rolled back to $(describe "${previous[@]}"), which is not healthy either"
}

move_alias() {
  python3 - "$config" "$line" "$new_line" <<'PY'
import sys

path, old, new = sys.argv[1:]
with open(path) as f:
    lines = f.read().split("\n")
hits = [i for i, line in enumerate(lines) if line == old]
if len(hits) != 1:
    sys.exit(f"{path} changed during the deploy")
lines[hits[0]] = new
with open(path, "w") as f:
    f.write("\n".join(lines))
PY
}

main() {
  if [ "${1:-}" = --on-server ]; then
    shift
    on_server "$@"
  else
    on_client "$@"
  fi
}

main "$@"
