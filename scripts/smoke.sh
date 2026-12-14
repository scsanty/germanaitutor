#!/usr/bin/env bash
# Smoke test of the app image (plan 8 Task 11; stands in for CI, preflight S21). Builds the app image and runs it
# alone (no speech, Litestream or Tailscale) in a throwaway Compose project with throwaway volumes and a generated
# secret, then checks setup, sign-in and the public badge route over the loopback port. Touches neither .env nor
# the real nadoch volumes. KEEP=1 leaves the containers running; SKIP_BUILD=1 reuses the built image.
# The brief's Step 2 runs `up -d app speech`; by default only the app runs here (the speech image downloads its
# models and takes minutes). SPEECH=1 also builds and starts the sidecar and checks the app reaches it. Run it on a
# test machine: it rebuilds the shared nadoch-app image and needs 127.0.0.1:3000 (and with SPEECH=1, :5002) free.
set -euo pipefail
cd "$(dirname "$0")/.."

PROJECT=nadoch-smoke
BASE=http://127.0.0.1:3000
ORIGIN=https://localhost:3000
WORK=$(mktemp -d)
ENV_FILE="$WORK/smoke.env"
# The example file with a generated secret and a loopback APP_URL; nothing real.
{
  grep -v -E '^(APP_URL|BETTER_AUTH_SECRET)=' .env.example
  echo "APP_URL=$ORIGIN"
  echo "BETTER_AUTH_SECRET=$(openssl rand -base64 32)"
} >"$ENV_FILE"
dc() { docker compose -p "$PROJECT" --env-file "$ENV_FILE" "$@"; }
cleanup() {
  if [ "${KEEP:-0}" != 1 ]; then dc down -v --remove-orphans >/dev/null 2>&1 || true; fi
  rm -rf "$WORK"
}
trap cleanup EXIT
fail() { echo "SMOKE FAIL: $*" >&2; dc logs --tail 40 app >&2 || true; exit 1; }
pass() { echo "ok - $*"; }

dc config -q && pass "docker compose config"
[ "${SKIP_BUILD:-0}" = 1 ] || dc build app
if [ "${SPEECH:-0}" = 1 ]; then
  [ "${SKIP_BUILD:-0}" = 1 ] || dc build speech # after the app, not beside it: parallel builds can run out of memory
  dc up -d --no-build app speech
else
  dc up -d --no-deps app
fi

for _ in $(seq 1 60); do
  [ "$(docker inspect -f '{{.State.Health.Status}}' "$(dc ps -q app)")" = healthy ] && break
  sleep 2
done
[ "$(docker inspect -f '{{.State.Health.Status}}' "$(dc ps -q app)")" = healthy ] || fail "app never became healthy"
pass "app healthy"

[ "$(dc exec -T app id -u)" = 1001 ] || fail "app runs as root"
pass "app runs as uid 1001"

code=$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "$BASE/login")
case "$code" in 307*/setup*) pass "fresh install: /login -> /setup";; *) fail "/login before setup gave $code";; esac
# Fetch to a file, then grep: with pipefail, `curl | grep -q` fails at random when grep exits early (SIGPIPE).
curl -fsS -o "$WORK/setup.html" "$BASE/setup" && grep -q '<html' "$WORK/setup.html" || fail "/setup is not HTML"
pass "/setup returns HTML"

json() { curl -sS -D "$WORK/h" -o "$WORK/b" -w '%{http_code}' -H 'content-type: application/json' -H "origin: $ORIGIN" "$@"; }
cookie() { grep -i '^set-cookie:' "$WORK/h" | sed -E 's/^[Ss]et-[Cc]ookie: ([^;]*).*/\1/' | tr -d '\r' | paste -sd ';' -; }
# Final review I1: setup needs the one-time code from the log or /data/setup-code (mode 0600).
SETUP_CODE=$(dc exec -T app cat /data/setup-code | tr -d '\r\n')
[ -n "$SETUP_CODE" ] || fail "no /data/setup-code"
dc logs app | grep -q "Setup code: $SETUP_CODE" || fail "the setup code is not in the app log"
[ "$(dc exec -T app stat -c %a /data/setup-code)" = 600 ] || fail "/data/setup-code is not mode 600"
pass "the setup code is in the log and in /data/setup-code (600)"
WRONG='{"setupCode":"AAAA-AAAA-AAAA-AAAA","email":"owner@example.com","password":"smoke test password 1","name":"Smoke Owner"}'
[ "$(json -X POST "$BASE/api/setup" --data "$WRONG")" = 403 ] || fail "setup with a wrong code was not refused"
pass "setup refuses a wrong code"
OWNER='{"setupCode":"'"$SETUP_CODE"'","email":"owner@example.com","password":"smoke test password 1","name":"Smoke Owner"}'

[ "$(json -X POST "$BASE/api/setup" --data "$OWNER")" = 200 ] || fail "setup: $(cat "$WORK/b")"
grep -q '"signedIn":true' "$WORK/b" || fail "setup did not sign in: $(cat "$WORK/b")"
pass "POST /api/setup creates the Owner and signs in"
[ "$(curl -s -o "$WORK/me" -w '%{http_code}' -H "cookie: $(cookie)" "$BASE/api/me")" = 200 ] || fail "/api/me with the setup cookie"
grep -q '"owner"' "$WORK/me" || fail "/api/me roles: $(cat "$WORK/me")"
pass "the setup session is the Owner"

[ "$(json -X POST "$BASE/api/setup" --data "$OWNER")" = 409 ] || fail "second setup was not refused"
pass "setup refuses once a user exists"

[ "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/me")" = 401 ] || fail "/api/me without a session"
pass "/api/me needs a session"
curl -fsS -o "$WORK/login.html" "$BASE/login" && grep -qi 'autocomplete="current-password"' "$WORK/login.html" || fail "/login has no sign-in form"
pass "/login returns the sign-in form"

SIGNIN='{"email":"owner@example.com","password":"smoke test password 1"}'
[ "$(json -X POST "$BASE/api/auth/sign-in/email" --data "$SIGNIN")" = 200 ] || fail "sign-in: $(cat "$WORK/b")"
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "cookie: $(cookie)" "$BASE/api/me")" = 200 ] || fail "/api/me with the sign-in cookie"
pass "password sign-in works"
[ "$(json -X POST "$BASE/api/auth/sign-in/email" --data '{"email":"owner@example.com","password":"wrong password 123"}')" = 401 ] ||
  fail "a wrong password was not refused"
pass "a wrong password is refused"

curl -fsS -D "$WORK/bh" -o "$WORK/issuer" "$BASE/badges/issuer" || fail "/badges/issuer"
grep -qi '^content-type: application/.*json' "$WORK/bh" || fail "/badges/issuer is not JSON"
pass "/badges/issuer returns JSON"

code=$(curl -s -o /dev/null -w '%{http_code}' -H 'Tailscale-Funnel-Request: ?1' "$BASE/badges/%2e%2e/api/backup/export")
[ "$code" = 404 ] || fail "Funnel traversal gave $code"
code=$(curl -s -o /dev/null -w '%{http_code}' -H 'Tailscale-Funnel-Request: ?1' "$BASE/login")
[ "$code" = 404 ] || fail "Funnel /login gave $code"
pass "the Funnel guard refuses non-badge paths"

if [ "${SPEECH:-0}" = 1 ]; then
  for _ in $(seq 1 60); do
    dc exec -T app node -e "fetch('http://speech:5002/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" && break
    sleep 3
  done
  dc exec -T app node -e "fetch('http://speech:5002/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" ||
    fail "the app can't reach the speech service"
  pass "the app reaches the speech service"
fi

echo "SMOKE PASS"
