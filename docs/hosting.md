# Hosting NaDoch! on a home server

NaDoch! runs as four Docker Compose services on one machine:

| Service | What it does | Reachable from |
|---|---|---|
| `app` | The Next.js app (image `nadoch-app`, non-root uid 1001) | the tailnet via Tailscale; `127.0.0.1:3000` on the server |
| `speech` | Text-to-speech and transcription sidecar | `app`; `127.0.0.1:5002` on the server |
| `litestream` | Continuous backup of `app.db` to the `nadoch-replica` volume | nothing |
| `tailscale` | HTTPS for the tailnet on `:443`; public badges only on `:8443` (Funnel) | the tailnet, and the internet for `/badges` |

Nothing else is published. In particular, never change the `127.0.0.1:` port bindings to `0.0.0.0`.

Before opening the app to other people, work through the [launch checklist](launch-checklist.md).

## Prerequisites

- A machine that stays on (a Mac or a Linux box; arm64 or amd64) with Docker Compose v2. On **Linux use Docker
  Engine 28 or newer** (or a host firewall): older engines let a LAN neighbour reach a container's bridge address
  even when the port is published on `127.0.0.1` only. Docker Desktop on macOS is not affected.
  Build the images **on that machine** (or with `--platform`), so `better-sqlite3`'s native module matches it.
- About 6 GB of disk for the images (the speech image downloads its models while building) plus your data.
- A Tailscale account, with the server and every learner's device in your tailnet.
- `git` and `openssl`.

## 1. Tailscale setup (once)

In the Tailscale admin console:

1. **DNS:** turn on **MagicDNS**, and under *HTTPS Certificates* click **Enable HTTPS**. Note your tailnet name
   (`<tailnet>.ts.net`, shown on the DNS page).
2. **Funnel policy, for the server only:** Funnel won't start without the `funnel` node attribute. Give it to a
   tag that only the server carries, not to every member (or each learner's device could open its own Funnel).
   In *Access controls*:

   ```json
   "tagOwners": { "tag:nadoch": ["autogroup:admin"] },
   "nodeAttrs": [
     { "target": ["tag:nadoch"], "attr": ["funnel"] }
   ]
   ```
3. **Auth key:** *Settings → Keys → Generate auth key*, with **Tags: `tag:nadoch`**, Ephemeral **off**, and
   **Pre-approved** on if device approval is enabled. Copy it into `.env` as `TS_AUTHKEY` (next step).
   - The key is used only for the **first** join. Compose sets `TS_AUTH_ONCE=true`, and the node's identity is kept
     in the `tailscale-state` volume, so later starts (reboots, `up -d --build`) log in from that state, not from
     the key. Keep that volume: deleting it (`docker compose down -v`) means joining again with a fresh key.
   - A one-off (non-reusable) key is fine, but **clear `TS_AUTHKEY` from `.env` after the first join** so a
     consumed key isn't retried if the state is ever lost; a reusable key works too but is a standing credential,
     so clear it as well once the node is up.
   - Alternatively, leave `TS_AUTHKEY` empty and open the login link the `tailscale` container prints in its logs.
     A node logged in that way is **untagged**, so it lacks the `funnel` attribute and Funnel won't start. Then
     add the tag: *Machines → nadoch → … → Edit ACL tags → `tag:nadoch`* (this also turns off key expiry), or run
     `docker compose exec tailscale tailscale up --advertise-tags=tag:nadoch` as a tag owner.
4. **Key expiry:** once the node has joined, open *Machines → nadoch → … → Disable key expiry*. Otherwise the node
   key expires (after 180 days by default) and the server drops off the tailnet. (Tagged nodes have expiry off by
   default; check anyway.)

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
| `TS_AUTHKEY` | for the first join | The auth key from step 1. Clear it after the node has joined. |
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
cd ~/.germanaitutor && sqlite3 app.db 'PRAGMA wal_checkpoint(TRUNCATE);'   # fold any WAL into app.db
tar czf ~/nadoch-data.tgz app.db $(ls app.db-wal 2>/dev/null) master.key audio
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
(the first account; `/setup` refuses once any account exists).

`/setup` asks for a one-time **setup code**, so that nobody else in the tailnet can claim the Owner account while no
account exists. The app makes a new code whenever no account exists: on the first start, after a reset, and after
importing a backup that has no accounts. It prints the code once to its log and saves it in the volume as
`/data/setup-code` (mode 600). Get it with either of:

```sh
docker compose logs app | grep "Setup code"     # use the newest line
docker compose exec app cat /data/setup-code
```

The code works once: a successful setup deletes it. A reset or an import replaces it, so an older code never works
again. After 5 wrong codes from one device (30 in all) `/setup` refuses every code for 15 minutes.

Then, as the Owner:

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

**The same configuration with the CLI.** `serve.json` is applied by the container (`TS_SERVE_CONFIG`) at every
start, and it takes precedence: CLI changes are replaced on the next restart. Use these commands only to inspect
or repair a running node, or if you run Tailscale on the host instead of in Compose (there, use
`http://127.0.0.1:3000` as the target). Inside the container:

```sh
docker compose exec tailscale tailscale serve --bg --https=443 http://app:3000                         # tailnet only
docker compose exec tailscale tailscale funnel --bg --https=8443 --set-path=/badges http://app:3000/badges  # public
docker compose exec tailscale tailscale serve status    # :443 → app:3000 (tailnet); :8443 /badges (Funnel)
```

Never run `tailscale funnel` for `:443` or for `/`: that would publish the whole app.

## Client IPs and rate limits

The rate limiters (Better Auth's sign-in limits and the app's sign-up limits) key on the **rightmost**
`X-Forwarded-For` entry, which is the one Tailscale Serve writes (`lib/auth/clientIp.ts`). A client can't choose
its own bucket by sending `X-Forwarded-For`, `X-Real-IP` or similar headers. This holds only while Tailscale is the
only way in: keep the app's port on `127.0.0.1`, and don't put another proxy in front without revisiting
`lib/auth/clientIp.ts`.

**Launch check (do this once, after the first sign-in over the tailnet).** It confirms that Tailscale Serve
passes the real device address, which the limiters depend on:

```sh
docker compose exec app node -e "const D=require('better-sqlite3');const d=new D('/data/app.db',{readonly:true});console.log(d.prepare('SELECT ipAddress, createdAt FROM session ORDER BY createdAt DESC LIMIT 3').all())"
```

The newest row must show the signing-in device's Tailscale address (`100.x.y.z`, as listed under *Machines*, or
its `fd7a:115c:a1e0:…` IPv6 address). If it shows `127.0.0.1`, a `172.x`/`192.168.x` Docker address, an empty
value or the server's own `100.x` address, the limiters are keying everyone into one bucket: **stop opening
sign-up to anyone**, and revisit `lib/auth/clientIp.ts` (and `AUTH_IP_OPTIONS`) against what Serve actually sends
before going on. Optionally, from outside the tailnet, `curl -H 'X-Forwarded-For: 1.2.3.4'
https://nadoch.<tailnet>.ts.net:8443/badges/issuer` should still return JSON (Funnel and the app ignore the
client's header).

## Backups

**Litestream** (`deploy/litestream.yml`) streams every change to `app.db` into the `nadoch-replica` volume, keeping
a week of snapshots. It does **not** cover:

- `master.key` — back it up yourself, somewhere safe and offline (a password manager works). A restore without
  the **matching** key loses every stored key (AI provider, SMTP, badge signing) and earlier badges stop
  verifying. The file only exists once something has been encrypted: copy it after the first save of an AI
  provider key, the SMTP settings or the badge keys. **Copy it again after every backup import** (Settings →
  Backup → import), because the import replaces it with the key from the archive.
- `audio/` — generated speech; it can be regenerated, but copy it if you want to keep it.

```sh
# copy master.key (and audio/) out of the volume
# keep the copies OUTSIDE the repo clone, never inside it
mkdir -p ~/nadoch-keys && chmod 700 ~/nadoch-keys
docker compose cp app:/data/master.key ~/nadoch-keys/master.key.$(date +%Y-%m-%d) && chmod 600 ~/nadoch-keys/master.key.*
docker compose cp app:/data/audio ./audio-backup
```

Keep every dated copy in `~/nadoch-keys/` (and offline); don't overwrite older ones, and never put them in the
repo folder.

**After a reset or a backup import, restart Litestream:**

```sh
docker compose restart litestream
```

Both replace `app.db` while Litestream has the old file open. Until it restarts, Litestream may keep copying the old,
deleted file, or snapshot the new one while the app is writing to it, so the replica can't be trusted. Do the
restart right after the reset or import finishes, then check `docker compose logs --tail 20 litestream` shows new
`wal segment written` lines.

**Pairing a database with its key.** Each Litestream *generation* is one continuous history of `app.db`. The restart
after a reset or backup import starts a new one. List them with:

```sh
docker compose run --rm --no-deps litestream generations -config /etc/litestream.yml /data/app.db
```

A generation (and any point in time inside it, `restore -timestamp …`) needs the `master.key` that was current
during that time: the newest dated copy from **before** the generation's start if no import happened in between,
or the copy you made right after the import that started it. Restoring an older generation with today's key, or
today's database with an older key, loses the stored keys.

The replica lives on the same machine. For an off-site copy, uncomment the S3 replica in `deploy/litestream.yml`
and give the `litestream` service `LITESTREAM_ACCESS_KEY_ID` / `LITESTREAM_SECRET_ACCESS_KEY` from `.env`.

The Owner's **Settings → Backup** export (a zip with the database and `master.key`) is a second, manual
option. After `/api/reset` or a backup import replaces the database file, restart Litestream (above); it then
starts a new generation. Older generations stay in the replica until retention removes them (168 hours), so deleted
data, including deleted accounts and their sign-in sessions, can linger there for a week.

**Restore** from the replica (the app must be stopped, and `/data/app.db` must not exist):

```sh
docker compose stop app litestream
docker compose run --rm --no-deps -u 0 --entrypoint sh app -c 'mkdir -p /data/old && mv /data/app.db* /data/old/ 2>/dev/null; chown -R 1001:1001 /data'
docker compose run --rm --no-deps litestream restore -o /data/app.db file:///replica/app.db
docker compose up -d
```

(Equivalently `litestream restore -o /data/app.db /replica/app.db`, or with `-config /etc/litestream.yml` and the
database path.) Then put the **matching** `master.key` back if the volume lost it or you restored an older
generation (`docker compose cp ~/nadoch-keys/master.key.<date> app:/data/master.key`, then `docker compose restart app`).
If the restored database has no account, `/setup` asks for a new setup code (see *First run and `/setup`*).

Once you've checked the restored app works, delete the copy the restore moved aside: it may still hold data
(including deleted accounts) that you no longer want kept.

```sh
docker compose run --rm --no-deps -u 0 --entrypoint rm app -rf /data/old
```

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

`scripts/smoke.sh` is for a test machine, not the live server: it rebuilds the shared `nadoch-app` image (the next
`up` there would use it) and needs port 3000 free. It builds the app image and runs it alone (no speech service;
`SPEECH=1` also builds and starts the sidecar) in a throwaway Compose project (`nadoch-smoke`, its own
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
- **Is everything still running?** `litestream` and `tailscale` have no healthchecks; look at
  `docker compose logs --tail 20 litestream` (recent `wal segment written` lines) and
  `docker compose exec tailscale tailscale status` (the node is online, not "logged out").
- **Litestream errors about permissions.** `replica-init` must have run (`docker compose ps -a`); the data and the
  replica belong to uid 1001.
- **A build fails with `exit code: 137` / `Killed`.** Out of memory: build `app` and `speech` one at a time
  (see *Updating*), or give Docker more memory.
- **`127.0.0.1:5002` (or `:3000`) "port is already allocated".** Another copy of the sidecar or app is running on
  the server (e.g. a development one); stop it first.
- **`docker compose build speech` hangs before it starts** on a Mac with Docker Desktop: the credential helper
  (`docker-credential-desktop`) can stall the base-image pull. Run `docker pull python:3.12-slim-bookworm` first,
  then build again.
