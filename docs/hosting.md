# Hosting NaDoch! on a home server

NaDoch! runs as four Docker Compose services on one machine:

| Service | What it does | Reachable from |
|---|---|---|
| `app` | The Next.js app (image `nadoch-app`, non-root uid 1001) | the tailnet via Tailscale; `127.0.0.1:3000` on the server |
| `speech` | Text-to-speech and transcription sidecar | `app`; `127.0.0.1:5002` on the server |
| `litestream` | Continuous backup of `app.db` to the `nadoch-replica` volume | nothing |
| `tailscale` | HTTPS for the tailnet on `:443`; public badges only on `:8443` (Funnel) | the tailnet, and the internet for `/badges` |

Nothing else is published. In particular, never change the `127.0.0.1:` port bindings to `0.0.0.0`.

## Prerequisites

- A machine that stays on (a Mac or a Linux box; arm64 or amd64) with Docker Engine 24+ and Docker Compose v2.
  Build the images **on that machine** (or with `--platform`), so `better-sqlite3`'s native module matches it.
- About 6 GB of disk for the images (the speech image downloads its models while building) plus your data.
- A Tailscale account, with the server and every learner's device in your tailnet.
- `git` and `openssl`.

## 1. Tailscale setup (once)

In the Tailscale admin console:

1. **DNS:** turn on **MagicDNS**, and under *HTTPS Certificates* click **Enable HTTPS**. Note your tailnet name
   (`<tailnet>.ts.net`, shown on the DNS page).
2. **Funnel policy:** the node needs the `funnel` attribute, or Funnel won't start. In *Access controls*, add
   (or extend) a `nodeAttrs` entry:

   ```json
   "nodeAttrs": [
     { "target": ["autogroup:member"], "attr": ["funnel"] }
   ]
   ```

   (Target a tag instead if you tag the server.)
3. **Auth key:** *Settings → Keys → Generate auth key*. Reusable **off**, Ephemeral **off**. Copy it into `.env`
   as `TS_AUTHKEY` (next step). It is used once to join; the node state lives in the `tailscale-state` volume.
   You can leave `TS_AUTHKEY` empty and use the login link the `tailscale` container prints in its logs instead.

The node joins as `nadoch`, so the app's address is `https://nadoch.<tailnet>.ts.net`.

## 2. `.env`

```sh
git clone <your repo> nadoch && cd nadoch
cp .env.example .env
chmod 600 .env
openssl rand -base64 32   # paste the output as BETTER_AUTH_SECRET
```

| Variable | Required | Value |
|---|---|---|
| `APP_URL` | yes | `https://nadoch.<tailnet>.ts.net` — https, no trailing path. Used for links in emails, the trusted origin, the passkey domain and the Google redirect. Production refuses to run without an https `APP_URL`. |
| `BETTER_AUTH_SECRET` | yes | At least 32 characters (`openssl rand -base64 32`). Changing it signs everyone out. Compose refuses to start the app while it is empty. |
| `TS_AUTHKEY` | for the first join | The auth key from step 1. |
| `TRUSTED_ORIGINS` | no | Extra origins for the auth API, comma separated. Normally empty. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | no | Google sign-in (see below). Both or neither. |
| `SIGNUP_MAX_PER_HOUR`, `SIGNUP_MAX_PER_IP_PER_HOUR`, `VERIFICATION_MAX_PER_HOUR` | no | Limits on open sign-up and verification mail (defaults 30, 5, 60). |

`.env` is git-ignored. Never commit it, and never put secrets in `docker-compose.yml` or the `deploy/` files.

## 3. Moving your existing data (optional, before the first start)

If you used NaDoch! on your Mac before accounts existed, your data is in `~/.germanaitutor`. Copy `app.db`,
`master.key` and `audio/` into the `nadoch-data` volume **before** the app starts for the first time, so that
`/setup` assigns all of it to the Owner account you create there.

```sh
# on the Mac: stop the old app first, so app.db isn't being written
cd ~/.germanaitutor && tar czf ~/nadoch-data.tgz app.db master.key audio
# copy nadoch-data.tgz into the repo folder on the server, then on the server:
docker compose build app
docker compose run --rm --no-deps -u 0 -v "$PWD/nadoch-data.tgz:/in.tgz:ro" --entrypoint sh app \
  -c 'tar xzf /in.tgz -C /data && chown -R 1001:1001 /data && chmod 700 /data && chmod 600 /data/master.key'
rm nadoch-data.tgz
```

`master.key` decrypts the stored AI provider keys, the SMTP password and the badge signing keys. Without it those
are lost (you re-enter the keys, and earlier badges no longer verify).

## 4. First run and `/setup`

```sh
docker compose build app && docker compose build speech   # one at a time (see below)
docker compose up -d
docker compose ps            # app "healthy"; replica-init "exited (0)"
docker compose logs tailscale | tail   # no errors; Serve config loaded
```

Then, from a device in the tailnet, open `https://nadoch.<tailnet>.ts.net/setup` and create the **Owner** account
(the first account; `/setup` refuses once any account exists). Then, as the Owner:

- **Admin → Users:** create invites, or turn on open sign-up.
- **Admin → Settings:** SMTP (below), the AI provider key, the speech service check.
- **Settings → legal texts:** review the privacy notice and fill in the Impressum (both start as placeholders).
- **Admin → Exams → Badge settings:** set the public badge address (see *Public badges* below).

## `APP_URL`

`APP_URL` must be exactly the address people use, `https://nadoch.<tailnet>.ts.net` (no port, no trailing slash).
Sign-in cookies are `Secure`, emailed links are built from it, passkeys are bound to its host name and Google
redirects to it. If you rename the machine or the tailnet, change `APP_URL` and run `docker compose up -d`; existing
passkeys stop working (they belong to the old name) and people sign in with a password and add a new one.

## Google sign-in (optional)

Google sign-in only signs in to an **existing** account with the same verified email; it never creates accounts.

1. Google Cloud console → *APIs & Services → Credentials → Create OAuth client ID* (Web application).
2. **Authorized redirect URI:** `https://nadoch.<tailnet>.ts.net/api/auth/callback/google`
3. Put the client ID and secret into `.env`, then `docker compose up -d`. The button appears on the login page.

## Email (SMTP)

Email is set in the app, not in `.env`: **Admin → Settings → Email (SMTP)** (host, port, TLS, user, password,
sender). The password is stored encrypted with `master.key`. With SMTP set, the app sends verification links,
magic links and admin notifications. Without it, invite sign-ups are treated as verified and magic links are hidden.

## Public badges on `:8443` (Funnel)

Everything is private to the tailnet except Open Badges, which employers and badge platforms must fetch from the
internet. Funnel works per host **and port**, so the setup uses two ports (`deploy/tailscale/serve.json`):

- `:443` — the whole app, tailnet only (no Funnel).
- `:8443` — only the `/badges` handler, proxied to `http://app:3000/badges`, with `AllowFunnel` for `:8443` only.

So the public badge address is **`https://nadoch.<tailnet>.ts.net:8443`**. Enter it in **Admin → Exams → Badge
settings** as the public base URL; badge and verification URLs are built from it.

Defence in depth: Tailscale marks Funnel traffic with `Tailscale-Funnel-Request`, and the app's proxy (`proxy.ts`,
`lib/funnelGuard.ts`) answers 404 to any such request that isn't a plain `/badges/...` path, even an encoded
traversal that got past Funnel's prefix match.

Check from outside the tailnet (e.g. a phone on mobile data with Tailscale off):

```sh
curl -fsS https://nadoch.<tailnet>.ts.net:8443/badges/issuer          # JSON
curl -s -o /dev/null -w '%{http_code}\n' https://nadoch.<tailnet>.ts.net:8443/login   # 404 (not served)
curl -s -o /dev/null -w '%{http_code}\n' https://nadoch.<tailnet>.ts.net/login        # fails: :443 isn't public
```

On the server, `docker compose exec tailscale tailscale serve status` and `... tailscale funnel status` should
show `:443` tailnet-only and `:8443 /badges` with Funnel on.

## Client IPs and rate limits

The rate limiters (Better Auth's sign-in limits and the app's sign-up limits) key on the **rightmost**
`X-Forwarded-For` entry, which is the one Tailscale Serve writes (`lib/auth/clientIp.ts`). A client can't choose
its own bucket by sending `X-Forwarded-For`, `X-Real-IP` or similar headers. This holds only while Tailscale is the
only way in: keep the app's port on `127.0.0.1`, and don't put another proxy in front without revisiting
`lib/auth/clientIp.ts`.

## Backups

**Litestream** (`deploy/litestream.yml`) streams every change to `app.db` into the `nadoch-replica` volume, keeping
a week of snapshots. It does **not** cover:

- `master.key` — back it up yourself, once, somewhere safe and offline (a password manager works). A restore
  without it loses every stored key (AI provider, SMTP, badge signing) and earlier badges stop verifying.
- `audio/` — generated speech; it can be regenerated, but copy it if you want to keep it.

```sh
# copy master.key (and audio/) out of the volume
docker compose cp app:/data/master.key ./master.key.backup && chmod 600 ./master.key.backup
docker compose cp app:/data/audio ./audio-backup
```

The replica lives on the same machine. For an off-site copy, uncomment the S3 replica in `deploy/litestream.yml`
and give the `litestream` service `LITESTREAM_ACCESS_KEY_ID` / `LITESTREAM_SECRET_ACCESS_KEY` from `.env`.

The Owner's **Settings → Backup** export (a zip with the database and `master.key`) is a second, manual
option. After `/api/reset` or a backup import replaces the database file, Litestream starts a new generation;
older generations stay in the replica until retention removes them, so deleted data can linger there for a week.

**Restore** from the replica (the app must be stopped, and `/data/app.db` must not exist):

```sh
docker compose stop app litestream
docker compose run --rm --no-deps -u 0 --entrypoint sh app -c 'mkdir -p /data/old && mv /data/app.db* /data/old/ 2>/dev/null; chown -R 1001:1001 /data'
docker compose run --rm --no-deps litestream restore -o /data/app.db file:///replica/app.db
docker compose up -d
```

(Equivalently `litestream restore -o /data/app.db /replica/app.db`, or with `-config /etc/litestream.yml` and the
database path.) Then put `master.key` back if the volume lost it.

## Updating

```sh
git pull && docker compose up -d --build
```

With less than about 6 GB of memory for Docker (Docker Desktop's default is often 4 GB), build the two images
one at a time instead, or `next build` is killed (exit code 137) while the speech image builds next to it:

```sh
git pull && docker compose build app && docker compose build speech && docker compose up -d
```

Migrations run when the app starts. Read the release notes first; take a backup export before big updates.

## Checking an image without Tailscale

`scripts/smoke.sh` builds the app image and runs it alone in a throwaway Compose project (`nadoch-smoke`, its own
volumes, a generated secret, `APP_URL=https://localhost:3000`), then checks `/setup`, the Owner sign-in, the sign-in
form, `/badges/issuer` and the Funnel guard over `127.0.0.1:3000`, and removes everything. It never reads `.env`.

## Troubleshooting

- **The microphone doesn't work / speaking exercises can't record.** Browsers allow the microphone only on HTTPS
  (or `localhost`). Use `https://nadoch.<tailnet>.ts.net`, not an IP address or `http://`.
- **Speech or listening audio fails.** Check the sidecar: `docker compose ps speech` (healthy?),
  `curl -fsS 127.0.0.1:5002/health` on the server, and **Admin → Settings → Speech service → Check**. The app
  reaches it as `http://speech:5002`; a URL saved in the settings overrides that, so clear it if it points
  elsewhere. The first transcription with the `medium` model downloads it (about 1.5 GB).
- **Passkeys fail ("RP ID" / "origin" errors).** Passkeys are bound to `APP_URL`'s host name. Open the app at exactly
  that address (not `localhost` or an IP), and after a rename register new passkeys.
- **Sign-in fails with "invalid origin".** The page's address doesn't match `APP_URL` (or `TRUSTED_ORIGINS`).
- **The app won't start.** `docker compose logs app`. "BETTER_AUTH_SECRET must be set" or "APP_URL must be set to the
  https address" mean `.env` is incomplete. Compose itself refuses with "required variable ... is missing a value".
- **Funnel doesn't come up.** The node needs the `funnel` attribute (step 1) and HTTPS enabled; check
  `docker compose logs tailscale`.
- **Litestream errors about permissions.** `replica-init` must have run (`docker compose ps -a`); the data and the
  replica belong to uid 1001.
- **A build fails with `exit code: 137` / `Killed`.** Out of memory: build `app` and `speech` one at a time
  (see *Updating*), or give Docker more memory.
- **`127.0.0.1:5002` (or `:3000`) "port is already allocated".** Another copy of the sidecar or app is running on
  the server (e.g. a development one); stop it first.
- **`docker compose build speech` hangs before it starts** on a Mac with Docker Desktop: the credential helper
  (`docker-credential-desktop`) can stall the base-image pull. Run `docker pull python:3.12-slim-bookworm` first,
  then build again.
