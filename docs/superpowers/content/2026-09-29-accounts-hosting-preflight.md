# Pre-flight conflict scan: Accounts & Hosting (plan 8)

Scanned 2026-12-10 against branch `accounts-hosting` at bd58eb7 (main after plan 7). The spec `docs/superpowers/specs/2026-09-29-accounts-hosting-design.md` is the authority. Where this file gives a Ruling, the Ruling wins over the plan text. global-overrides.md still wins over both.

Counts: **B 12 · S 24 · I 16 · N 14**

---

## 1. Blocking findings

### B1. The per-user surface today: tables, keys, and the Task 4 list misses three re-keys
Today's schema has 24 per-user tables. They match the spec list (spec:70-77) one to one: `profile`, `provider_connections`, `provider_usage`, `memory_store`, `lesson_attempts`, `lesson_completions`, `exercise_srs_state`, `lesson_chat_messages`, `milestone_testouts`, `placement_session`, `placement_best_result`, `practice_seen`, `freestyle_sessions`, `freestyle_messages`, `vocabulary_items`, `vocabulary_srs_state`, `vocabulary_answers`, `teil_seen`, `teil_attempts`, `exam_sittings`, `level_clearances`, `certificates`, `speech_clips` and `error_log` (lib/db/schema.ts:334-733).

Plan 7 added no table that the spec missed. But it added keys that Task 4's rebuild list (plan:139-147) leaves out:
- `exam_sittings`: the open-sitting unique index is `(format_id, block)` (schema.ts:720-721). Left as is, a second student can't start an exam while the first has one open.
- `practice_seen`: `practice_exercise_id` is the PRIMARY KEY (schema.ts:567). Plan:28 asks for `(user_id, practice_exercise_id)`, but Task 4 never rebuilds the table.
- `memory_store`: `UNIQUE(entity_type, entity_key)` (schema.ts:383).

**Ruling.**
- Add `user_id` to all 24 tables, except `freestyle_messages`, which is scoped through its session (spec:74 "through the session").
- Rebuild these keys:
  - `profile` → PK `user_id` (schema.ts:335);
  - `lesson_completions` → PK `(user_id, lesson_id)` (517);
  - `exercise_srs_state` → PK `(user_id, exercise_id)` (523);
  - `vocabulary_items` → UNIQUE `(user_id, lemma_key)` (592);
  - `freestyle_sessions` index → `(user_id, mode)` (578);
  - `milestone_testouts` open index → `(user_id, milestone_id)` (553);
  - `teil_seen` → PK `(user_id, set_id)` (628);
  - `level_clearances` → PK `(user_id, track, level)` (725);
  - `placement_session` and `placement_best_result` → PK `user_id` (482, 494);
  - **plus** `practice_seen` → PK `(user_id, practice_exercise_id)`;
  - **plus** `memory_store` → UNIQUE `(user_id, entity_type, entity_key)`;
  - **plus** `idx_exam_sittings_open` → `(user_id, format_id, block) WHERE status IN (...)`.
- Also add `idx_exam_sittings_user ON exam_sittings(user_id, format_id, block, status)`.
- Define the list once as `PER_USER_TABLES` in `lib/db/userScope.ts`. The setup assignment, the NOT NULL step, the export, the deletion test and Task 8 all use that one list.

**Cost if wrong.** Students block each other's exams. The practice "seen" state is shared, so one student's batch hides items from everyone. The cost shows only at runtime with two users.

### B2. Every per-user route and service today, and what the Task 6/7 lists miss
Routes that need `requireUser()` and a `userId` (app/api/**/route.ts):
- **profile and providers:** `profile` (GET, PATCH), `providers` (GET, POST), `providers/[id]` (PATCH, DELETE), `providers/[id]/test`, `providers/[id]/models`, `providers/active` (GET, PUT), `usage`;
- **tutoring:** `tree`, `lessons/[id]`, `lessons/[id]/chat` (GET, POST), `lessons/[id]/complete`, `lessons/[id]/practice`, `attempts`, `dashboard`, `mistakes`, `queue`, `queue/count`, `milestones/[id]/testout` (GET, POST), `milestones/[id]/testout/answer`, `practice/answer`, `unlock-notice`;
- **placement:** GET, `start`, `answer`, `skip`, `stop`;
- **flashcards:** GET, `count`, `words` (GET, POST), `answer`;
- **freestyle:** GET, `topics`, `[mode]/session` (GET, POST), `[mode]/message`, `[mode]/end`, `free_reading/article`;
- **exam practice:** GET, `readiness`, `start`, `submit`, `explain`, `mock/start`, `mock/oral`, `spoken/turn`, `spoken/finish`;
- **level exams (plan 7):** `level-exam/[track]/[level]` (GET, POST), `level-exam/history`, and `level-exam/sittings/[id]` GET plus `begin`, `finish`, `notes`, `part` (POST, PUT), `spoken/turn`, `spoken/finish`;
- **certificates (plan 7):** `certificates` (POST), `certificates/[id]/pdf`, `certificates/[id]/regenerate`;
- **speech:** `speech/transcribe`, `speech/clip/[id]`, `speech/scope` (DELETE).

Plan 7 also left SQL in a route: `app/api/level-exam/history/route.ts:25,41` reads `exam_sittings` and `certificates` directly.

Modules that touch per-user tables but are named in no Task 5-7 list (plan:168,173,177):
- `lib/services/teilSetService.ts` (`teil_seen`, AI at :112);
- `lib/services/teilAttempts.ts` (free functions: `requireAttempt` :39 and `takeGradingLock` :71);
- `lib/services/spokenPartService.ts` (:79-80);
- `lib/services/freeTextGradingService.ts:18` and `lib/services/freestyleAi.ts:24` (AI);
- `lib/services/examContentService.ts:107` (AI generation of exams);
- `lib/deck/lessonCards.ts:34-87` (free functions on `vocabulary_items`);
- `lib/levelExam/clearance.ts:8-22` and `lib/levelExam/examNode.ts:14-27` (free functions on `exam_sittings` and `level_clearances`);
- `lib/services/levelGating.ts:14,72,170` (free functions on `lesson_completions`);
- `lib/services/testOutStatus.ts`;
- `recordMistakes` (lib/services/errorLogService.ts:140).

Plan rule 4 (plan:165) makes `tsc` the guide, but only through the factory `deps`. Free functions with a `db` parameter compile unchanged, so `tsc` won't catch them.

**Ruling.**
- Every exported free function that reads or writes a per-user table gets a **required `userId` parameter right after `db`**.
- Task 6 owns: `levelGating`, `testOutStatus`, `lessonCards`, and `errorLogService`/`recordMistakes`.
- Task 7 owns: `teilSetService`, `teilAttempts`, `spokenPartService`, `freeTextGradingService`, `freestyleAi`, `clearance`, `examNode`, the history route (move its SQL into a service), and the AI deps of `examContentService`.
- `examContentService`'s "exam in use" checks (:156, :208) stay global on purpose. They guard shared content.

**Cost if wrong.** Silent cross-user leaks in exactly the modules plan 7 added. Task 8 then has to find them one at a time.

### B3. Authorization on plan-7 resources: owner checks, and 404 rather than 403
- `certificates/[id]/pdf` (route.ts:11-13) and `regenerate` load by id with no owner check.
- `createCertificateService.get/byLevel/passedPercents/list` (certificateService.ts:69-96) are global.
- `sittings()` (app/api/level-exam/respond.ts:27) builds an unscoped service. Its `getRow(id)` (examSittingService.ts:222) loads any sitting.
- `pickExam` (:362) and the open-sitting checks (:394, :409) are per format, not per user.
- `speech/clip/[id]` (route.ts:14) and `speech/scope` (route.ts:13) act on any clip or scope.
- `assertScopeOpen` checks a `teil:<id>` attempt without checking who owns it (speechClipService.ts:113-122, the `teil:` branch).

**Ruling.**
- Each by-id lookup adds `AND user_id = ?`. Another user's id answers **404 `not_found`**, never 403, so the response doesn't reveal that the row exists.
- `certificateService` gets `{ userId }`. Its admin list becomes `listAll()`, with the holder's email, used only by `app/api/admin/exams/certificates/route.ts:11` (Owner).
- The public `/badges/*` lookups by certificate id (app/badges/badgeRoutes.ts:17-23) stay unscoped. They are public by design and return only `id` and `credential_jwt`.

**Cost if wrong.** One student downloads another's certificate PDF, or answers another's sitting. Plan 7's carry-over (progress.md) makes this binding.

### B4. The new auth layer must sit inside the existing `proxy.ts` Funnel guard, without a static-asset matcher
- `proxy.ts` already exists (proxy.ts:1-7). Plan Task 1 says "Create `proxy.ts`" (plan:68). It has no `config.matcher`, so it runs on every request, `_next/static` included. Next 16 documents that no matcher means every request (node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md:75) and that the proxy runs on the Node.js runtime (proxy.md:255).
- Plan:76 wants "a matcher for all routes except static assets". That would take Funnel requests to excluded paths out of `funnelGuard` (lib/funnelGuard.ts:17-27). One example: `/badges/%2e%2e/_next/...`, which Next normalizes after Tailscale's prefix check.

**Ruling.**
- Modify `proxy.ts`. Don't recreate it, and add no matcher.
- The order is fixed:
  1. `funnelGuard(request, pathname)`. If it returns a response, return that. Unchanged and first.
  2. Refuse any request whose raw path (`new URL(request.url).pathname`) contains `%2e`, `%2f`, `%5c`, a `..` segment or a backslash. Pages get a 404; APIs get a 400 JSON.
  3. Static passthrough by exact prefix: `/_next/`, `/brand/`, `/icons/`, `/favicon.ico`, `/icon.svg`, `/apple-icon.png`, `/manifest.webmanifest`.
  4. Decide the public paths with **strict checks on both the raw and the parsed path**: reuse `isPublicBadgePath` (lib/funnelGuard.ts:10) for `/badges`, exact matches for `/login`, `/signup`, `/setup`, `/verify-email`, `/privacy` and `/impressum`, and a segment-checked `/api/auth/` prefix.
  5. Session-cookie presence through `getSessionCookie`.
- Keep `lib/funnelGuard.test.ts` green and unchanged. `proxy.test.ts` adds:
  - Funnel `/badges/%2e%2e/api/backup/export` → 404;
  - tailnet `/badges/%2e%2e/api/backup/export` with no cookie → refused;
  - `/api/auth/%2e%2e/backup/export` → refused.

**Cost if wrong.** A `startsWith('/badges/')` or `startsWith('/api/auth/')` public check, applied to the unnormalized path, reopens the plan-7 traversal for **tailnet** users. It is reachable without a session: progress.md carry-over, "reachable via /badges/%2e%2e before the guard".

### B5. Instance backup, restore and **reset** have no auth today, and the backup holds the master key
- `app/api/backup/export/route.ts:10-30` streams `app.db` **and `master.key`** (`createBackupStream(getDbPath(), defaultKeyFilePath(), …)`, :19; lib/services/backupService.ts:171-174). It has no auth.
- `import` is also open (route.ts:14: "No auth yet: Accounts adds it").
- `app/api/reset/route.ts:7-17` deletes the database, its WAL files and `master.key`, with no auth. The plan never mentions it.

**Ruling.**
- All three call `await requireRole('owner')` as the first statement, in **Task 5**: it is a security carry-over, so the earliest task that has roles takes it. Task 9 then only hides the UI for non-Owners and adds the 403 tests.
- `/api/reset` stays Owner-only. After a reset there are no users, so the next visit goes to `/setup`. The confirmation text must say every account is deleted.
- The proxy covers these routes too, but the route-level check is required regardless: defence in depth for B4.

**Cost if wrong.** Any invited student downloads the master key, which decrypts every user's API keys and the badge signing key (lib/badges/keys.ts:2-3). Or they wipe the instance.

### B6. Better Auth can't use the shared `getDb()` handle the way plan:73 says
1. **Build.** `getDb()` throws during `next build` (lib/db/client.ts:31-33). A module-level `export const auth = betterAuth({ database: getDb() })` runs when the route module is evaluated at build time.
2. **Async migrations in a sync opener.** `getMigrations()`/`runMigrations()` are async, while `createDbClient` (client.ts:17-26) and every `getDb()` caller are sync.
3. **Shared connection and transactions.** Better Auth's Kysely adapter awaits between statements. With one shared better-sqlite3 handle, any interleaved app write would join an open Better Auth transaction, or a sync `db.transaction()` would throw "cannot start a transaction within a transaction". The app uses sync transactions everywhere: schema.ts:173, keys.ts:69, certificateService.ts:127, practiceService.ts:196.

**Ruling.**
- Create Better Auth's tables (`user`, `session`, `account`, `verification`, `passkey`) with **sync DDL in `createTablesIfMissing`**. Generate it once from the pinned version (`npx @better-auth/cli generate` or `getMigrations(...).compileMigrations()`), and edit it so every child table has `REFERENCES "user"(id) ON DELETE CASCADE`.
- Add a drift test that awaits `getMigrations(options)` on a migrated database and expects no `toBeCreated` or `toBeAdded`.
- `lib/auth/auth.ts` exports `getAuth()`. It is lazy, never runs at import, and is memoized on the current database path, so tests that switch `GAIT_DATA_DIR` and call `closeDb()` get a fresh instance.
- Better Auth gets **its own better-sqlite3 connection** to the same file: WAL, `foreign_keys = ON`, `busy_timeout = 5000`. Never pass the singleton.
- Auth tests use a temp-file database (the existing `GAIT_DATA_DIR` pattern, app/api/admin/badges/route.test.ts:18-21), not `:memory:`.

**Cost if wrong.** `npm run build` fails in Task 1. Or there are intermittent "transaction within a transaction" errors and lost writes under concurrent sign-ins.

### B7. `setupOwner` can't hold `BEGIN IMMEDIATE` across `await auth.api.signUpEmail` (plan:75)
The same root cause as B6.3 applies: an open transaction on a shared connection across an `await` swallows other requests' statements. `signUpEmail` with `requireEmailVerification: true` also tries to send a verification email, and the setup may happen before SMTP exists.

**Ruling.** `setupOwner({ email, password, name })` lives in `lib/auth/setup.ts`, in three steps:
1. Validate, then `await hashPassword(password)` from `better-auth/crypto`, outside any transaction.
2. Run **one sync better-sqlite3 transaction** on the app connection:
   - re-check `SELECT 1 FROM "user"`; if a user exists, throw `SetupDoneError` ("Setup is already done");
   - insert `user` with `emailVerified = 1`;
   - insert an `account` row with `providerId = 'credential'`, `accountId = userId` and the password hash;
   - insert the three `user_roles` rows;
   - from Task 4 on, run `UPDATE <t> SET user_id = ? WHERE user_id IS NULL` over `PER_USER_TABLES`.
3. Sign the Owner in through `auth.api.signInEmail` after the commit.

Two concurrent setups both hash, but only one transaction finds the table empty: Review Focus 2. A failure anywhere inside step 2 rolls back the Owner too (spec:146).

**Cost if wrong.** Two Owners, or a half-assigned database, which is exactly Review Focus 2.

### B8. Moving the existing single-profile data: the two-stage migration, and NOT NULL is never enforced in tests
The plan's design is in Task 4 (plan:148-149): nullable `user_id` now, assignment at setup, then a NOT NULL rebuild "at startup when users exist". It is sound for the real data: the user's `~/.germanaitutor/app.db` holds 24 tables of one learner's rows, all satisfying the old single-user keys, so no re-key can collide. But it has two gaps:
- Test databases never restart, so services that forget `user_id` insert NULL rows unnoticed. The rows are simply invisible to every user.
- The startup step has no rule for leftover NULLs.

**Ruling.**
- **Startup migration** (in `runMigrations`, foreign keys OFF, inside the existing transaction, schema.ts:169-203):
  - add `user_id TEXT REFERENCES "user"(id) ON DELETE CASCADE` with `ALTER TABLE ... ADD COLUMN` where no key changes;
  - rebuild the B1 re-keyed tables with create-copy-drop-rename, keeping `rowid` and the AUTOINCREMENT high-water mark, as in `migrateSpeechClipRoles` (schema.ts:779-797) and `migrateTeilAttemptKindCheck` (:741-769);
  - recreate the dropped indexes;
  - make it idempotent by detecting `user_id` in `sqlite_master.sql`;
  - run `PRAGMA foreign_key_check` after the rebuilds and throw on any violation.
- **Child tables** (`vocabulary_srs_state`, `vocabulary_answers`, `provider_usage`) are backfilled from their parent at the setup assignment: `UPDATE ... SET user_id = (SELECT user_id FROM parent ...)`.
- **The NOT NULL step** runs only when `SELECT COUNT(*) FROM "user" > 0`. Any NULL rows left are first given to the **earliest Owner** (by `user_roles` and `user.createdAt`), with a `console.warn` and the count. Then each table is rebuilt with `NOT NULL`.
- **At the end of Task 7**, `createTablesIfMissing` switches to `user_id TEXT NOT NULL` for fresh databases, once every fixture passes a user. Task 8 adds a test that `pragma table_info(<t>)` gives `notnull = 1` for `user_id` on every `PER_USER_TABLES` entry of a fresh database.
- **Speech data.** `speech_clips` rows and `placement_session` are transient. The backup already strips them (backupService.ts:53-61), but the setup assigns them like everything else. Don't delete them.

**Cost if wrong.** User-less rows written between Task 5 and the merge pass every test and lose data in production. Or the startup step crashes on a stray NULL and the app won't boot.

### B9. Email verification with no SMTP locks invited students out, and Google or magic link bypass invites
- The spec requires email verification (spec:18, 20, 44). SMTP is optional today: `EMAIL_NOT_SET_UP` (lib/services/mailService.ts:120).
- On a fresh home install, an invited student who signs up with a password can never verify, so never signs in.
- Separately, `databaseHooks.user.create.before` (plan:115) fires for Google, magic-link and passkey account creation too, and those flows carry no invite token.

**Ruling** (provisional, see N6/N7).
- **Invite sign-ups.** Signing up through a valid invite marks the email verified when the invite named that email, or when SMTP isn't configured: the Owner chose the channel. Otherwise the verification email is sent.
- **Open sign-up** can only be switched on while SMTP tests OK. The PUT route refuses it otherwise.
- **Account creation** goes through a server route, `POST /api/signup`:
  1. `consumeInvite(token)` atomically: `UPDATE invites SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?`, with `changes === 1`;
  2. then `auth.api.signUpEmail` inside an `AsyncLocalStorage` context `{ signupAllowed: true, inviteId }`;
  3. `user.create.before` refuses unless that context is set or `signup_open` is on;
  4. `user.create.after` sets `invites.used_by` and the invite's roles.
- **Google and magic link don't create accounts:** `magicLink({ disableSignUp: true })` and `socialProviders.google.disableImplicitSignUp = true`. Account linking is on for `trustedProviders: ['google']`, so Google signs in to an existing account with the same verified email.
- A failed sign-up after a consumed invite leaves the invite used. That is acceptable (Review Focus 3 prefers refusal), and the Owner re-invites.

**Cost if wrong.** Invite-only sign-up doesn't work at home, or anyone with a Google account can create a user and bypass invites.

### B10. Task 5's "tsc green" gate contradicts its scope
Task 5 changes `isAiAvailable(db, userId)` and `generateWithActiveProvider(db, request, userId)` (plan:168), and it gives `profileService` a required `userId`. Those have **16 AI call sites** in 12 services (lessonChat, examPractice, freestyleAi, examContent, teilSet, examSitting, testOut, freeTextGrading, progress, deck, letterGrading, spokenPart, practice, freestyle). `createProfileService(` has **29 non-test call sites** across 28 files (services, pages, `app/layout.tsx:31`, `i18n/request.ts:7`). Each task must end with tsc green (plan:181), so Task 5 can't finish without touching most of Task 6 and Task 7's files.

**Ruling.** Split by kind of change, not by domain:
- **Task 5 (plumbing):**
  - change the profile, provider, usage, memory and AI signatures;
  - add a **required `userId` to the deps of every service that calls them**, transitively;
  - make every route call `requireUser()`/`requireRole()` and pass `user.id`;
  - make every page use `requireUserPage()` (S5);
  - update all route tests to mock `@/lib/auth/session`;
  - the profile, provider, AI and admin queries are scoped in Task 5.
- **Tasks 6 and 7 (query scoping):** add `user_id` to every remaining query and insert in their domains, plus the B2 free functions.

This keeps each task's tsc green, and Task 6 and 7 diffs stay reviewable. Task 5 is big but mechanical: budget for it.

**Cost if wrong.** Task 5 either ships red, or runs into Task 6 and 7 without their reviews.

### B11. Installing dependencies through the symlinked `node_modules`
- `node_modules` is a symlink to the main checkout's folder (seen with `ls -la`).
- `better-auth`, `@better-auth/passkey` and `react-markdown` are not installed, and are not in package.json (package.json:11-31).
- The passkey plugin is a separate package: `@better-auth/passkey` exists at the same version train as `better-auth`. Its peers include `better-call`, `@better-fetch/fetch` and `nanostores`.
- `better-auth@1.7.x` declares `vitest` up to `^5`, compatible with vitest 5.0.2, and has no `better-sqlite3` peer. That was checked with `npm view` against the installed better-sqlite3 13.0.3 and next 16.3.6.

**Ruling.**
- Add all three **once, before Task 1**, with exact versions at least about two weeks old, as a matched pair:
  ```
  npm install --package-lock-only better-auth@1.7.28 @better-auth/passkey@1.7.28 react-markdown@10.1.0
  ```
  1.7.28 was published 2026-11-24.
- Report the versions to the controller. The controller installs them into the shared `node_modules` from the main checkout with `npm install --no-save <same specs>`, before Task 1 starts.
- Never run plain `npm install`/`npm ci` in the worktree.
- A later `npm ci` in main (without these in main's lock) would prune them. After the merge, the controller runs `npm ci` in main once.
- Don't add `@better-auth/cli` as a dependency. Use `npx --yes @better-auth/cli@1.7.28 generate` once, in a scratch folder, for the B6 DDL.

**Cost if wrong.** A plain `npm install` in a worktree rewrites the main checkout's tree under every other worktree. Or tests fail to import `better-auth` because no task owns the install.

### B12. BYOK isolation: the global active key, direct AI-ready reads, and the worker
- `setActiveConnection` runs `UPDATE provider_connections SET is_active = 0` with no WHERE (lib/services/providerService.ts:112), so activating one user's key would deactivate everyone's.
- `getActiveConnection` picks any active row (:116-117).
- `examPracticeService.ts:172` and `examSittingService.ts:237` decide "AI ready" by reading `provider_connections WHERE is_active = 1` directly, without `isAiAvailable`.
- The worker runs `createExamSittingService(getDb())`, then `closeDueSittings()` and `retryGrading()`, across all sittings (lib/background/worker.ts:66-70; examSittingService.ts:653-660, 793-814). With a required `userId` it can't construct the service. Without one, it grades with whatever key is found first: Review Focus 5.

**Ruling.**
- Every `provider_connections` query, `setActive` included, gets `AND user_id = ?`.
- Both direct `aiReady` reads are replaced by `isAiAvailable(db, userId)`.
- Split the worker entry points into a user-free module, `lib/levelExam/sittingSweeper.ts`. It selects due or retryable sittings **with their `user_id`**, and for each row builds `createExamSittingService(db, { userId: row.user_id })` and closes or grades that one sitting.
- The service's own `closeIfDue` on read stays per user.
- `recordProviderFailure` (notificationService.ts:203) must not raise the shared admin `provider_errors` problem for a student's key (S11).

**Cost if wrong.** One student's key grades another student's exam, or activating a key turns off everyone else's AI.

---

## 2. Smaller findings

- **S1 `.env` isn't ignored.** `.gitignore` covers `*.key` and `*.db`, but not `.env`. Task 11 creates `.env.example`, and the user will create `.env` with `BETTER_AUTH_SECRET`, `TS_AUTHKEY` and the Google secret. **Ruling:** Task 1 (the first task to read secrets from env) adds `.env`, `.env.*` and `!.env.example` to `.gitignore`.
- **S2 `BETTER_AUTH_SECRET` in development.** The user runs `next dev` locally with no env. **Ruling:** when it's unset and `NODE_ENV !== 'production'`, load or create `auth.key` in the data folder (copy `lib/crypto/sessionSecret.ts:11-20`). In production, throw on first `getAuth()` (not at import, because of the build). Set `telemetry: { enabled: false }` explicitly.
- **S3 `trustedOrigins`.** The user reaches the dev app at both `http://localhost:3000` and a ts.net URL. **Ruling:** `trustedOrigins = [APP_URL, ...(TRUSTED_ORIGINS?.split(',') ?? [])]`. `.env.example` documents it.
- **S4 The setup-status check.** Plan:76 has the proxy fetch its own `/api/auth/setup-status`. Inside Docker, that hairpins through the ts.net name. **Ruling:** the proxy treats `/setup` as public. `app/setup/page.tsx` checks `SELECT 1 FROM "user"` server-side and calls `redirect('/login')`. No self-fetch, no 60 s cache. A setup-status route is unnecessary. `/api/auth/providers` (plan:98) moves to `/api/auth-providers` (public, exact match), so the Better Auth catch-all keeps all of `/api/auth/*`.
- **S5 Pages need a real session check, not just the cookie.** The proxy only checks that the cookie exists (plan:76). An expired cookie reaches the server pages: `app/page.tsx:13`, the dashboard, lesson, exam and others in the B2 page list. **Ruling:** add `requireUserPage()` in `lib/auth/session.ts`. It calls `redirect('/login?next=…')` on null. Every page reading per-user data calls it.
- **S6 The root layout and i18n read the singleton profile.** `app/layout.tsx:31` and `i18n/request.ts:7` render for signed-out pages too. **Ruling:** add `getProfileForRequest()`. It returns the user's profile, or defaults when signed out: the locale from `Accept-Language` (`de`, else `en`) and `theme: 'system'`.
- **S7 The shell on auth pages.** `BARE_ROUTES = ['/onboarding', '/admin/login']` (components/shell/AppShell.tsx:13). It fetches due counts on every navigation (:31-35), which would 401 when signed out. **Ruling:** the bare routes become `/onboarding`, `/login`, `/signup`, `/setup`, `/verify-email`, `/privacy` and `/impressum`. Remove `/admin/login`.
- **S8 Retiring the admin password.** All admin API routes go through `notAdmin()` (app/api/admin/adminResponses.ts:5-7; app/api/admin/exam-practice/respond.ts:10-11) or `isAdminSessionValid()` directly: 18 route files plus 10 admin pages, for example app/admin/settings/page.tsx:9. **Ruling:** replace `notAdmin()` with `adminGuard(role)`. It returns 401 or 403 JSON. Mapping:
  - **Owner:** `settings/smtp` (and `test`), `settings/speech`, `badges`, `exams/certificates`, `users`, `invites`, `legal`, the backup, the reset.
  - **Content admin:** `curriculum/*`, `practice/*`, `exam-practice/*`, `exams`, `exams/[id]`, `exams/[id]/export`, `placement-exam`, `audio/*`.
  - **Either role:** `notifications/*`.
  - **Delete:** `app/api/admin/auth/route.ts`, `app/admin/login`, `components/admin/AdminLogin*`, `lib/auth/adminSession*`, `lib/services/adminAuthService*`, `lib/crypto/sessionSecret*` (if nothing else uses it: today only adminSession and admin/auth do), and the `admin_auth` table (drop it in a migration).
  - The Settings "Content Admin" link (components/settings/SettingsPage.tsx:89-95, 574-577) reads roles from `GET /api/me`.
- **S9 Speech scopes.** Plan:177 would rename scopes `u:<userId>:lesson:<id>`. That breaks `SCOPE_PATTERN` (lib/speech/clips.ts:16) and the client callers, and the spec instead lists `speech_clips` with a `user_id` (spec:77). **Ruling:** add a `user_id` column. Scope strings stay unchanged.
  - Every `speech_clips` query adds `AND user_id = ?`, including `deleteScope` (speechClipService.ts:182-185) and `getClip`.
  - `assertScopeOpen` checks `teil_attempts.user_id`, `placement_session.user_id` and the user's open spoken Freestyle session.
  - `cleanupOlderThan` (:191-203) stays global, run by the worker.
- **S10 Concurrency in `practiceService.serveBatch`** (plan:28; practiceService.ts:162-205). With per-user `practice_seen`, two students sharing an item is correct. The only race left is the same user in two tabs. **Ruling:** serialize `serveBatch` per `(userId, lessonId)` with the existing `serialized()` pattern (examSittingService.ts:187-198). Inside the transaction, `markSeen` already uses `INSERT OR IGNORE`. Add no more.
- **S11 Admin notifications for provider errors.** `recordProviderFailure` raises one shared problem. **Ruling:** the problem key becomes `provider_errors:<userId>`, and it is raised **only for Owner and Content-admin users' keys**. For students, the failure shows in their own UI (the existing `ai_failed` responses).
- **S12 Profile identity.** New users get a profile row lazily (`ensureRow`, profileService.ts:94-96, becomes `INSERT OR IGNORE INTO profile (user_id)`). **Ruling:** `display_name` starts from `user.name` (it is the certificate holder name, certificateService.ts:98). `ui_language` starts from the invite page's locale.
- **S13 Certificates per level.** `byLevel` (certificateService.ts:79) gates "once per level". **Ruling:** add `UNIQUE INDEX idx_certificates_user_level ON certificates(user_id, level)`, and scope `byLevel`, `passedPercents` and `issuable` by user. Deleting an account cascades the certificate, so its public verify URL then answers 404. The privacy text should say so (Task 10 placeholder).
- **S14 What the backup carries.** The instance backup copies the whole database (backupService.ts:65-92), which now includes `session.token` and `verification` values. **Ruling:** strip `session` and `verification` rows in the backup copy, next to the speech strip (backupService.ts:53-61). Keep `user`, `account` and `passkey`.
  - After an **import**, the caller's session is gone. The route returns `{ ok: true, signedOut: true }` and the client goes to `/login`.
  - A pre-Accounts backup has no users, so it leads to `/setup` and then the B7 assignment. Task 9 tests that path.
- **S15 The personal export.** Plan:204 says one JSON per per-user table. **Ruling:** iterate `PER_USER_TABLES`, plus `freestyle_messages` joined through the user's sessions, plus `user` (only `id`, `email`, `name`, `createdAt`) and `user_roles`.
  - **Leave out** `provider_connections.encrypted_api_key` and `session`, `account` and `passkey` secrets.
  - Leave out `speech_clips` audio files. The rows are included.
  - Use `fflate` `zipSync` (fflate is already a dependency, package.json:16).
- **S16 Account deletion.**
  - Better Auth's `deleteUser` endpoint needs a fresh session and its own settings. **Ruling:** `accountService.deleteUser(userId)` runs `DELETE FROM "user" WHERE id = ?` on the app connection with `foreign_keys = ON` (client.ts:23), so it cascades. It removes the speech files of rows with that `user_id` first.
  - It refuses the last Owner, in one sync transaction with the count.
  - `invites.created_by` and `used_by` are `ON DELETE SET NULL`.
  - **Task 3 creates** `lib/services/accountService.ts` with `deleteUser`, because Task 3's user management needs it (plan:122). Task 9 adds the export and the `/api/me` routes.
- **S17 Disabled users.** Plan:115 has a `session.create.before` hook. It blocks new sessions only. **Ruling:** `disable(userId)` also deletes the user's `session` rows. `getCurrentUser()` joins `user_status` and returns null for a disabled user (spec:145). Keep Better Auth's `session.cookieCache` **off**, or revocation lags.
- **S18 "Last sign-in"** for the users table (spec:66). Better Auth has no such column. **Ruling:** use `MAX(session.createdAt)` per user, or "never".
- **S19 Speech URL in Compose.** `DEFAULT_SPEECH_URL = 'http://127.0.0.1:5002'` (lib/speech/speechProvider.ts:42). **Ruling:** `getSpeechUrl` falls back to `process.env.SPEECH_URL` before the default. Compose sets `SPEECH_URL=http://speech:5002`. Keep the speech service's loopback-only host port (docker-compose.yml:4-6), or drop it. Never publish it on 0.0.0.0.
- **S20 Files the Docker image needs.** These are read from `process.cwd()` at runtime and aren't traced into standalone output:
  - `data/` (lib/services/bundledSeeds.ts:15-16, lib/exam/formats.ts:53, examContentService.ts:68, teilSetService.ts:61, the anchors);
  - `lib/certificates/fonts` (lib/certificates/certificateFonts.ts:16);
  - `public/brand` (certificateRoutes.ts:13, badgeRoutes.ts:27).

  **Ruling:** the runtime stage copies `data/`, `public/` and `lib/certificates/fonts/`, at the same relative paths, beside `server.js`. The smoke test checks `/badges/issuer` (it reads the database) as well as `/login`.
- **S21 Building the image.** `better-sqlite3` is native. Prebuilds exist for glibc x64 and arm64, but the image needs `python3 make g++` in the deps stage as a fallback. `package.json` `allowScripts` pins `better-sqlite3@13.0.3` (package.json:53-57). Keep that in step with the lock. The smoke test uses `docker compose up -d --no-deps app` and maps `127.0.0.1:3000:3000` only, so it doesn't build the speech image (it downloads models, speech/Dockerfile:10-18).
- **S22 What Litestream doesn't cover.** Litestream replicates only `app.db`. `master.key` (it decrypts provider keys, SMTP and badge keys; keys.ts:64) and `audio/` aren't covered. **Ruling:** `docs/hosting.md` says to back up `master.key` separately, and that a restore without it loses every stored key and invalidates badge signing (`readStored` throws, keys.ts:37-45). Also note that `/api/reset` and a backup import replace the database file, after which Litestream starts a new generation.
- **S23 Data before `/setup` on the server.** The existing learner data lives on the Mac (`~/.germanaitutor`, client.ts:10). **Ruling:** the guide's "Moving your existing data" section has the user copy `app.db`, `master.key` and `audio/` into the `nadoch-data` volume **before the first start** (`docker compose run --rm -v ...`), then visit `/setup`, which assigns the data (B7).
- **S24 Funnel on 8443.** The plan's split (plan:237, 274) is valid: Funnel allows 443, 8443 and 10000. **Ruling:**
  - In `serve.json`, `${TS_CERT_DOMAIN}:8443` has only the `/badges` handler, proxying to `http://app:3000/badges`, with `AllowFunnel` set for `:8443` only.
  - The guide adds the tailnet-policy `funnel` node attribute (Funnel won't start without it).
  - `public_base_url = https://nadoch.<tailnet>.ts.net:8443`. The badge settings validation accepts ports (app/api/admin/badges/route.ts:29-35).
  - Certificates issued before this have the old base URL inside the signed credential. **Regenerate** keeps the id and re-signs with the current base (certificateService.ts:143-157).

---

## 3. Scan tables

### 3a. Pairs of tasks that share a file or interface

| Pair | Shared file or interface | Conflict | Ruling |
|---|---|---|---|
| T1 / T2 | `lib/auth/auth.ts`, `LoginForm.tsx`, `lib/auth/authClient.ts`, `messages/*` | The T1 test mocks `authClient.signIn.email` (plan:82), but T2 creates `authClient.ts` (plan:93) | T1 creates `lib/auth/authClient.ts` (plain `createAuthClient()`); T2 adds the passkey and magic-link client plugins |
| T1 / T3 | `auth.ts` hooks, `lib/db/schema.ts` | T3 adds `databaseHooks` and `invites`/`user_status` | T1 leaves a `databaseHooks` slot. Every schema change goes into the B6 sync DDL block |
| T1 / T4 | `setupOwner` | T1 creates it in `auth.ts`, and T4 extends it there (plan:134) | It lives in `lib/auth/setup.ts` (B7). T4 adds the `PER_USER_TABLES` UPDATE loop inside the same sync transaction |
| T1 / T5 | `proxy.ts`, `lib/auth/session.ts`, the admin guard, `app/layout.tsx` | T1 adds the user menu; T5 removes the admin password and adds the roles UI | T1 adds `requireRole` and `getCurrentUser`. Admin routes keep `notAdmin()` until T5 swaps in `adminGuard` (S8) |
| T1 / T10 | `AppShell` and the login page footer | T1 adds the user menu, T10 adds footer links | Separate regions; T10 also updates `BARE_ROUTES` (S7) if T1 hasn't |
| T2 / T3 | `app/signup`, `verify-email`, the email sender | Verification on invite sign-ups (B9) | T2 builds the verification mail and `/verify-email`; T3 owns `/api/signup` and the invite rule |
| T3 / T9 | `deleteUser` | "shared with Task 9" (plan:122), but `accountService.ts` is created in T9 (plan:201) | T3 creates `accountService.deleteUser` (S16); T9 extends it |
| T4 / T5-T8 | `PER_USER_TABLES`, the `user_id` columns, fixtures | Fixtures insert SQL without `user_id` (e.g. test/tutoringFixtures.ts:128-140) | Nullable until the end of T7 (B8). Fixtures gain a `userId` parameter domain by domain |
| T5 / T6 / T7 | the profile and AI signatures, used by 28 files | The tsc gate (B10) | T5 does the plumbing for all; T6 and T7 do the query scoping |
| T6 / T7 | `errorLogService` (in the T6 list, plan:173; in the T7 heading, plan:51), dashboard routes (`dashboardService` in T6; the readiness and mistakes routes in T7, plan:177) | Ownership is double-booked | T6 owns `errorLogService`, `recordMistakes`, `dashboardService` and `/api/tutoring/mistakes`. T7 owns `/api/exam-practice/readiness` |
| T5 / T9 | the backup and reset routes | Both make them Owner-only (plan:169, 209) | T5 adds the guards (B5); T9 does the UI and tests |
| T5 / T10 | the Owner route guard | T10's `app/api/admin/legal` | Use T5's `adminGuard('owner')` |
| T7 / T8 | the worker and sittings | T8 needs A's exam sitting and certificate via services | Use `passLevelExam(db, userId, …)`, updated in T7 |
| T8 / T9 | the isolation table | T9 adds `/api/me/export` after T8 | T9 adds its route to the T8 table in the same commit |
| T11 / T12 | `docs/hosting.md` | T12 links from it | T12 appends the link only |
| T11 / T5 | `next.config.js` | T11 adds `output: 'standalone'`; the worktree build needs a temporary `turbopack.root` (overrides) | Commit `output: 'standalone'` only. Never commit `turbopack.root` |

### 3b. Does each task's text agree with itself?

| Task | Consistent? | Problems | Ruling |
|---|---|---|---|
| T1 | No | "Create `proxy.ts`", but it exists (proxy.ts:1-7). `database: getDb()` breaks the build. Async migrations in a sync client. A transaction held across `await`. The setup-status self-fetch. The matcher would skip the Funnel guard | B4, B6, B7, S4 |
| T2 | Mostly | `/api/auth/providers` sits under the Better Auth catch-all. Passkey "Add" is on Profile, but the plugin needs `rpID` from `APP_URL` | S4. In dev, `rpID` = `localhost`, so passkeys work on localhost only |
| T3 | No | "Marks invite used before the account is committed", but Better Auth hooks don't share our transaction | B9 flow (atomic UPDATE, then the AsyncLocalStorage gate) |
| T4 | No | The list omits the `exam_sittings` open index, `practice_seen`'s PK and `memory_store`'s unique, though plan:28 requires `practice_seen`. "Every per-user table the spec lists" is unclear for `freestyle_messages` | B1, B8 |
| T5 | No | The tsc gate (plan:181) against its scope | B10 |
| T6 | Partly | Free functions not covered by the deps rule | B2 |
| T7 | No | The speech scope prefix contradicts spec:77 and `SCOPE_PATTERN`. Seven modules aren't listed. The worker can't build a user-scoped service | B2, B12, S9 |
| T8 | Partly | No `GET /api/certificates` route exists (plan:191, "certificates"). Missing: `flashcards/count`, `level-exam/sittings/[id]`, `milestones/[id]/testout` GET, `providers/active`, `providers/[id]/models`, `speech/clip/[id]`. The mutation list omits `providers/[id]` PATCH/DELETE/test (B can use or delete A's key) and `certificates/[id]/regenerate` | §6 |
| T9 | Yes | — | S14-S16 |
| T10 | Yes | Adds `react-markdown` | B11 |
| T11 | Mostly | Step 2 runs `docker compose up -d app speech`, which builds the speech image with its model downloads. "In CI", but there is no CI (no `.github/`) | S21; `scripts/smoke.sh` stands in for CI |
| T12 | Yes | — | — |

---

## 4. Implementation notes

- **I1 Paths that exist.**
  - The database: `lib/db/client.ts` (`dataDir` :9, `getDbPath` :13, `createDbClient` :17, `getDb` :30, `closeDb` :40) and `lib/db/schema.ts` (`runMigrations` :169-203, `createTablesIfMissing` :332-739).
  - The Funnel guard: `lib/funnelGuard.ts` (+ `.test.ts`).
  - The keys: `lib/crypto/keyfile.ts` (master key), `lib/badges/keys.ts`.
  - Settings and mail: `lib/services/appSettings.ts` (`getSetting`/`setSetting`/`deleteSetting` :4-15) and `lib/services/mailService.ts` (`createMailService(db, deps)` :123, `readSmtpSettings` :38).
  - Notifications: `lib/services/notificationService.ts`.
  - **There is no `lib/auth/session.ts`.** `lib/auth/` holds only `adminSession.ts`.
- **I2 How migrations work today.** One transaction wraps every step, and `foreign_keys` is turned OFF around it, because SQLite ignores the pragma inside a transaction (schema.ts:194-202). Each rebuild step:
  - detects its own state from `sqlite_master.sql`;
  - asserts that foreign keys are off (schema.ts:240-241, 744-745);
  - copies with an explicit column list, keeping `rowid`;
  - recreates its indexes.

  Copy `migrateSpeechClipRoles` (schema.ts:779-797), and the `sqlite_sequence` carry-over from `migrateTeilAttemptKindCheck`.
- **I3 How migrations are tested.** Build the old shape with `new Database(':memory:')`, `runMigrations`, then `DROP` and `CREATE` the legacy DDL and insert rows. Run `runMigrations` again and assert the rows, the indexes and idempotence (the `sql` is unchanged on the third run). Example: lib/db/speechClipRolesMigration.test.ts:17-33. The B8 test does this for all 24 tables in one file.
- **I4 How route tests work today.** They use `// @vitest-environment node` and a real `getDb()` on `GAIT_DATA_DIR = mkdtempSync(...)`, with `closeDb()` in `afterEach` (app/api/admin/badges/route.test.ts:1-30). The admin session is mocked with `vi.mock('@/lib/auth/adminSession', …)` in 19 files.

  New pattern:
  - a `test/session.ts` helper: `mockSignedIn(user)` and `mockSignedOut()`, over `vi.mock('@/lib/auth/session')`;
  - a `test/users.ts` helper: `createTestUser(db, { roles, email? })`, which inserts `user`, `account`, `user_roles`, and a `profile` row;
  - **both are created in Task 1**, because Task 1's `requireRole` test needs a student;
  - 51 test files sit under `app/`. Every route test needs the session mock by the end of Task 5.
- **I5 Route error wrappers.** Each area has a `respond(run)` wrapper: `app/api/{level-exam,exam-practice,freestyle,placement,speech,admin/exams,admin/exam-practice}/respond.ts`. Add `toAuthErrorResponse(err)` mapping to each, so `requireUser()` can throw inside `run`.
- **I6 Service factories.** Route-local factories: `sittings()` (level-exam/respond.ts:27) and `certificates()` (certificateRoutes.ts:8). Turn them into `sittings(userId)` and `certificates(userId)`.
  - Factories with no deps object today need a new signature: `createProfileService(db)` (profileService.ts:93), `createProviderService(db, keyFilePath?)` (providerService.ts:36), `createUsageService(db)` (usageService.ts:7), `createMemoryStore(db)` (memoryStore.ts:29, which has no production caller).
  - Use `createX(db, { userId, ... })`.
- **I7 The worker.** `instrumentation.ts:3-8` starts `startBackgroundWorker(getDb)` (worker.ts:39-78) in Node only, never under Vitest or the build.
  - The exams tick is at worker.ts:66-70. Replace it with the B12 sweeper.
  - The audio, health and content ticks need no user. `runContentCheck` makes no AI calls (lib/background/contentCheck.ts).
- **I8 Better Auth APIs to check against the installed 1.7.28.**
  - `betterAuth` from `better-auth`;
  - `toNextJsHandler` from `better-auth/next-js`;
  - `getSessionCookie` from `better-auth/cookies`;
  - `hashPassword` from `better-auth/crypto`;
  - `getMigrations` from `better-auth/db/migration`. The package exports `./db` and `./db/migration`; check which one holds `getMigrations`;
  - `magicLink` from `better-auth/plugins`;
  - `passkey` from `@better-auth/passkey`, with its client at `@better-auth/passkey/client`;
  - `createAuthClient` from `better-auth/react`.

  Check each path once with `node -e "require.resolve(...)"` after the install. Don't trust plan:73's `better-auth/db` blindly.
- **I9 Better Auth's database shape.** Default tables use camelCase columns (`emailVerified`, `createdAt`, `userId`). The app tables use snake_case `user_id`. Quote `"user"` in SQL.
  - Better Auth ids are TEXT.
  - `user_roles(user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE, role TEXT NOT NULL CHECK (role IN ('owner','content_admin','student')), PRIMARY KEY (user_id, role))`.
- **I10 Session helpers** (spec:50-53).
  - `getCurrentUser()` = `getAuth().api.getSession({ headers: await headers() })`, then the join on `user_roles` and `user_status`.
  - `AuthError(status)`. `requireUser()` → 401; `requireRole(r)` → 401 when signed out, 403 when signed in without the role.
  - Server pages use `requireUserPage()` / `requireRolePage()`, which redirect (S5).
- **I11 Proxy test pattern.** Copy lib/funnelGuard.test.ts: build a `NextRequest` and call `proxy(req)`.
  - A redirect has status 307 and a `location` header.
  - A pass has the `x-middleware-next: 1` header.
  - A 401 is JSON.
- **I12 Settings that are already instance-wide** in `app_settings`: `smtp`, `speech_url`, `whisper_model`, `public_base_url`, `badge_keys`, `content_check`. New keys: `signup_open`, `privacy_md`, `impressum_md`. None of them become per user.
- **I13 Merging.** Tasks 1-7 leave the branch in mixed states: the proxy forces login while the data is still global. **Don't merge before Task 8 is green.** The merge to main is pre-authorized after the plan completes (progress.md).
- **I14 i18n.** Student text goes in en and de, admin text in English (plan:33). The new namespaces `auth`, `signup`, `legal` and `account` go into both catalogs. `messages/catalogs.test.ts` checks key parity.
- **I15 Running tests and builds.** Use `GAIT_DATA_DIR=$(mktemp -d) npx vitest run <files>`, and for the build, the worktree's temporary `turbopack.root` (overrides). Docker is installed (24.0.5) and the daemon is up on this Mac, so Task 11's `docker compose config -q` and `build app` can run locally.
- **I16 Better Auth environment and cookies.** Better Auth reads `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL`. Pass `secret` and `baseURL` explicitly from `APP_URL` (spec:46). Cookies get `__Secure-` on https. `getSessionCookie` handles both names.

---

## 5. Decisions only the user can make

Each has a provisional default, so building can go ahead.

| # | Decision | Provisional default | Build and test without it? |
|---|---|---|---|
| N1 | **SMTP** credentials (for magic links, verification and invite emails) | Use the existing Owner SMTP settings (Settings → SMTP, with its test button). Tests inject a fake mailer through `createMailService` deps | Yes. Real delivery is a manual check by the user |
| N2 | **Google OAuth client** (`GOOGLE_CLIENT_ID`/`SECRET`, redirect `<APP_URL>/api/auth/callback/google`) | Hidden while unset (plan:98). Tests set fake env values and assert that the button and provider appear | Yes. The live sign-in waits for the user |
| N3 | **The Tailscale node** (`TS_AUTHKEY`, the tailnet name, HTTPS and MagicDNS on, the tailnet-policy `funnel` node attribute) | `.env.example` placeholders; `serve.json` uses `${TS_CERT_DOMAIN}` | Files and `docker compose config -q`: yes. `up tailscale`, Funnel and the public badge check wait |
| N4 | **Domain / `APP_URL`** (`https://nadoch.<tailnet>.ts.net`; badges on `:8443`) | `APP_URL=http://localhost:3000` in development; a placeholder in `.env.example` | Yes. Passkeys on the real domain wait |
| N5 | **Impressum and privacy text** (the legal name, address, contact) | Placeholder pages until the Owner fills them in. **No personal data in the repo** | Yes |
| N6 | Email verification for **invite** sign-ups when SMTP is off | Treated as verified (B9) | Yes |
| N7 | Google, magic link and passkey **creating** accounts | They don't: link-only for existing accounts; sign-up through an invite, by password (B9) | Yes |
| N8 | **`BETTER_AUTH_SECRET`** in production | The user generates it (`openssl rand -base64 32`) into `.env`. Development auto-creates `auth.key` (S2) | Yes |
| N9 | **The home-server machine** (this Mac or a Linux box; arm64 or amd64) | Build for the host's architecture. The image is `node:22-slim` (glibc) | Image build: yes, on this Mac. Deployment waits |
| N10 | **Moving the existing data** to the server | Copy `app.db`, `master.key` and `audio/` into the volume before the first start (S23) | Documentation only |
| N11 | Admin notifications for students' **provider errors** | Not raised for students (S11) | Yes |
| N12 | **Litestream target** | A local `/replica` volume. S3 settings stay commented out (spec:119) | Yes. S3 credentials wait for the user, if wanted |
| N13 | Keep **`/api/reset`** (Owner-only) or remove it | Keep it, Owner-only, with "deletes every account" in the confirmation (B5) | Yes |
| N14 | Notifications and audio admin: **Content admin** as well as Owner? | Notifications: either role. Audio: Content admin (S8) | Yes |

**Built and tested entirely with mocks and env placeholders:** Tasks 1, 3, 4, 5, 6, 7, 8, 9, 10 and 12. Task 2 too, with a faked mailer, faked Google env and mocked WebAuthn. Task 11 steps 1-3 too (files, `docker compose config -q`, `docker compose build app`, an app-only loopback smoke test).

**Must wait for the user's real accounts or secrets:**
- the live sending of magic links, verification and invite emails (SMTP, N1);
- a live Google sign-in (OAuth client, N2);
- `docker compose up tailscale`, Funnel on `:8443` and the public badge check (Tailscale auth key, tailnet and Funnel policy, N3/N4);
- passkey registration on the ts.net domain (N4);
- the Impressum content (N5);
- the production `BETTER_AUTH_SECRET` (N8);
- the server deployment and data move (N9/N10).

---

## 6. The plan's test mandates, and tests that would assert nothing

| Task | Mandate | Risk | Ruling |
|---|---|---|---|
| T1 | proxy: `/badges/issuer` → passes; `/privacy` → passes (plan:81) | "Passes" checked as "not a redirect" also passes on a 404 or 500 | Assert `x-middleware-next: 1` and no `location`. Add the three traversal cases from B4, and a Funnel request to `/lesson/x` → 404 (the guard still runs first) |
| T1 | a concurrent `setupOwner` → "Setup is already done" | Two sequential awaits don't test concurrency | Use `Promise.allSettled([setupOwner(a), setupOwner(b)])`. Exactly one fulfils, `SELECT COUNT(*) FROM "user"` = 1, and the Owner has exactly 3 roles |
| T1 | `requireRole('owner')` for a student → 403 | Vacuous if no real student exists | `createTestUser(db, { roles: ['student'] })` with a real session from `signInEmail`, or a mocked `getSession` returning that user |
| T2 | "magic link send is called with the right email and URL" | Calling `sendMagicLink` directly is a tautology | Go through `getAuth().api.signInMagicLink({ body: { email } })`. Assert that the fake mailer got that email and a URL starting with `APP_URL + '/api/auth/magic-link/verify?token='` |
| T2 | "passkey buttons render" | Asserts only the markup | Also assert that a click calls the mocked `authClient.signIn.passkey` and that a rejection shows a `role="alert"` message |
| T3 | "a disabled user's session is refused" | Testing only the `session.create.before` hook misses existing sessions | Sign in, then disable, then show that the **same cookie** gets `getCurrentUser()` → null and a route → 401 (S17) |
| T3 | invite reuse refused | Should cover "even if the first is unverified" (Review Focus 3) | Sign up once and leave it unverified; a second `/api/signup` with the token → refused; and the user count rose by exactly 1 |
| T4 | "every row has the Owner's id" | Vacuous if a table has no seed row | Iterate `PER_USER_TABLES` and assert `COUNT(*) > 0` **before** setup, then `COUNT(*) WHERE user_id IS NOT ?` = 0 after it |
| T4 | "a second startup makes `user_id` NOT NULL" | Checking only the DDL text | Assert `pragma table_info` gives `notnull = 1`, **and** that an insert with `user_id` NULL throws |
| T8 | "assert no A-specific value appears" when B calls (plan:192) | **Vacuous if A's data was never created, or the route errors**: a 500 or `{}` contains no A values either | For each row, call it **as A first** and assert 200 with the A marker present (the positive control). Then as B, assert 200 (or the documented empty status) without the marker. Unique markers per row (e.g. `A-word-7f3e`) |
| T8 | "mutation routes on A's ids as B → 404 or 403" | A 401 from a missing session mock also "fails", for the wrong reason. Partial coverage | Assert exactly 404 (B3). As a control, A gets 2xx. Add `providers/[id]` PATCH/DELETE/test/models, `certificates/[id]/regenerate`, every `level-exam/sittings/[id]/*`, `speech/clip/[id]` and `speech/scope` on A's scope |
| T8 | "every per-user route" | A newly added route escapes the table | The test globs `app/api/**/route.ts` and fails on any route file not listed in either the isolation table or an explicit `SHARED_OR_ADMIN` allowlist |
| T9 | "delete cascades (row counts go to 0)" | 0 → 0 is vacuous | Seed every `PER_USER_TABLES` table for **both** users, and assert counts > 0 first. After deletion, the deleted user has 0 and the other user is unchanged, table by table. Speech files are gone from disk; the other user's remain |
| T9 | "the export has only the user's rows" | Vacuous if the other user has no rows | Seed both, and assert that the zip has one JSON per table, with rows whose `user_id` is the caller and a count equal to the database count. No `encrypted_api_key` anywhere |
| T10 | "raw `<script>` isn't rendered" | `queryByText('<script>')` is null in either case | Assert `container.querySelector('script')` is null, and that no `on*` attribute survives `<img onerror>` |
| T11 | `docker compose config -q` | Passes with unset variables (warnings only) | Run it with a scratch `.env` copied from `.env.example`. The smoke test asserts that `/login` has HTTP 200 and the login form's marker, and that `/badges/issuer` returns JSON |
| BYOK (spec:159) | "another user's key is never used" | Asserting only `isAiAvailable(B) === false` | Also call a B AI route with A's active key present. Assert that the `generate` adapter was not called and the response is `no_provider`. A's `provider_usage` is unchanged |
