# Launch checklist

Two parts: the six items from the Accounts & hosting design for **going public on a cloud host**, then the
**launch-time items** that need you (live secrets, live checks, your own text). Tick each one only after its check
passes. The step-by-step deploy is in [hosting.md](hosting.md); this page does not repeat it.

## Part 1: going public (the spec's six items)

1. **Wortlisten copyright.** Get permission for the starter word lists, or replace them with NaDoch-drafted ones.
   - Check: run `git grep -l '"source": "official"' data/wortlisten`. It lists the six files that carry official
     exam-body material: `goethe/a1.json`, `goethe/a2.json`, `goethe/b1.json`, `telc/a1.json`, `telc/a2.json`,
     `telc/b1.json` (the `generic/` and `shared/` lists are `"source": "nadoch"` or NaDoch-drafted). For each file,
     confirm you hold written permission from the Goethe-Institut or telc to publish it (kept with your
     records), or that you replaced its content with NaDoch-drafted words and changed its `"source"` to `"nadoch"`.
     The command should then list only files you hold permission for.
2. **Cloud target.** Choose the host. Adapt Compose: replace the `tailscale` service with a reverse proxy and TLS,
   and point Litestream at object storage.
   - Check: `docker compose config` shows no `tailscale` service; `curl -I https://<your-domain>/` returns HTTPS
     with a valid certificate; `litestream.yml` names a bucket and a restore from it works
     (see Backups in [hosting.md](hosting.md)).
3. **Passkeys are bound to the domain.** After the move to a new domain, existing passkeys stop working. Password,
   magic link and Google keep working.
   - Check: sign in on the new domain with a password, add a passkey on your Profile page (the passkey card), sign out, and sign
     in with that passkey. Tell users to add a new passkey.
4. **Google redirect and `APP_URL`.** Set `APP_URL` to the public URL and add `<APP_URL>/api/auth/callback/google`
   to the Google OAuth client's authorized redirect URIs.
   - Check: a Google sign-in from the new URL completes; verification and magic-link emails contain links on
     the new domain.
5. **Badge URLs.** Keep the old ts.net badge paths redirecting (or reissue the badges), and update
   the public badge address in Admin -> Exams -> Badge settings.
   - Check: an old badge URL redirects to the new one; `curl https://<new-domain>/badges/issuer` returns JSON.
6. **Privacy text, sign-up, SMTP limits.** Review the privacy text for public users, turn on open sign-up if you
   want it, and check your SMTP provider's sending limits (the app caps open sign-ups at `SIGNUP_MAX_PER_HOUR`, default 30,
   verification mail at `VERIFICATION_MAX_PER_HOUR`, default 60, and sign-ups per address at 5 an hour, but your
   provider's own limit still applies).
   - Check: Admin -> Users shows the Open sign-up switch in the state you intend; a test sign-up gets its email; the
     provider's quota covers your expected sign-ups.

## Part 2: launch-time items for the Owner

Home-server launch first, then the items that matter more once the app is public.

| # | Item | How to check it is done |
|---|---|---|
| 1 | **SMTP and live email delivery** (Admin -> Settings -> Email (SMTP)) | Save the settings, use the test email, and confirm it arrives. Invite someone: the invite email arrives. To test notification mail, use the test email button, or look at the Notifications page; do not break a live AI key. |
| 2 | **Google OAuth and a live sign-in** (see "Google sign-in" in [hosting.md](hosting.md)) | The Google button shows on the sign-in page (it stays hidden while unset), and a Google sign-in for an existing verified account lands in the app. A Google address with no account is refused. |
| 3 | **Passkeys on the ts.net domain** | On the real ts.net URL, register a passkey, sign out, sign in with it. A passkey made on localhost will not work there. |
| 4 | **Tailscale node, tags and Funnel** (hosting.md section 1) | `docker compose exec tailscale tailscale status` shows the node with the tag you set; `tailscale funnel status` lists only port 8443; from a phone off the tailnet, `https://nadoch.<tailnet>.ts.net:8443/badges/issuer` returns JSON and `https://nadoch.<tailnet>.ts.net/` does not load. |
| 5 | **Live `X-Forwarded-For` check** ("Client IPs and rate limits") | Run the check in that section from outside the tailnet: repeated sign-in failures from one address are rate-limited, and a spoofed `X-Forwarded-For` header does not give a fresh allowance. |
| 6 | **`BETTER_AUTH_SECRET`** | Set in `.env` to a long random value you generated (for example `openssl rand -base64 32`), not committed, not the dev value. After a restart you are still signed in. |
| 7 | **`APP_URL`** | Set to the exact public `https://` address, no trailing slash needed. A verification email's link opens on that address. |
| 8 | **Moving the existing data** (hosting.md section 3) | `/setup` refuses a wrong setup code and accepts the one from `docker compose logs app \| grep "Setup code"` (or `docker compose exec app cat /data/setup-code`); afterwards `/data/setup-code` is gone. After `/setup`, your old progress, decks and certificates show under the Owner account. Row counts in the new `app.db` match the old one. |
| 9 | **`master.key` copies in `~/nadoch-keys`** | `ls -l ~/nadoch-keys` shows a dated `master.key.<date>` with mode 600, kept outside the repo clone. Copy again after every backup import. Check it pairs with the data: after a restore test, the saved AI key and SMTP password still decrypt. |
| 10 | **Fill in the Impressum, review the privacy text** | On the Owner's own Settings page, Legal texts card: the Impressum has your real name, address and contact, with no placeholder left. The privacy text names every processor you use: the AI provider, the SMTP provider and Google if enabled. It also states the backup retention and the stored session IP and user agent. |
| 11 | **Stop `listening-speech-1` on this Mac** | `docker ps` on the Mac no longer lists `listening-speech-1`, so port 5002 is free before the compose stack runs here. |
| 12 | **Build the images one at a time on small Docker hosts** | `docker compose build app`, then `docker compose build speech`, each finishing alone. `docker compose images` lists both, and the host did not run out of memory (about 3.8 GiB is needed). |
| 13 | **Listening audio and speech recordings** | Listening audio is one shared cache keyed by content hash, not per user: as a student, play a listening lesson; it plays, and its file is `/data/audio/<hash>.ogg`, the same file for every user. Speech recordings are per user: record an answer in a speech exercise and replay it during the feedback. Open that clip's `/api/speech/clip/<id>` address while signed in as a second user: it answers 404. |
| 14 | **Backup retention** ("Backups") | Litestream keeps a week (168 hours) of generations in `nadoch-replica`. A restore test (the section's restore command) gives a working `app.db`, and the privacy text says the continuous backup holds everything, sign-in sessions included, and deleted data can remain there for that week. After every reset or backup import you ran `docker compose restart litestream` (Litestream does not notice the replaced file by itself), and `docker compose logs --tail 20 litestream` then shows new `wal segment written` lines. |
| 15 | **Certificate PDF with a Cyrillic name** | Make a user whose display name is Cyrillic (for example "Иван Петров"). Open that user's certificate PDF in Chrome, Safari and Firefox: the name renders, with no empty boxes. |

## Last look

- Sign out, then open the public address in a private window: you see the sign-in page and nothing else.
- Open `/admin` as a student account: refused.
- Run one deploy-and-update cycle ("Updating" in [hosting.md](hosting.md)) and confirm you stay signed in.
