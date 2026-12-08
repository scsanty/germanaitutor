# Level exams pre-flight review (2026-12-02)

Plan: `docs/superpowers/plans/2026-09-29-level-exams.md` (10 tasks, written 2026-09-29). Spec (binding): `docs/superpowers/specs/2026-09-29-level-exams-design.md`. Checked against `level-exams` @ ca65fb8 (main after Reading, Listening, Writing, Speaking, 1b and 6b; curriculum seeds at seedVersion 28). Accounts is **not** built: the app is still single-profile (`profile.id = 1`, `lib/db/schema.ts:332-334`), so nothing here needs a user column.

The rulings below bind implementers. Where a ruling and the plan text disagree, the ruling wins; `global-overrides.md` wins over both on git, tests and work size.

---

## 1. Blocking findings

### B1 — Lessons alone would still unlock levels: the plan misses a caller and names the hook two ways
`checkLevelFinishedAfterCompletion(level)` (`lib/services/unlockService.ts:38-45`) raises the next level when any track's lessons are finished. Task 4 adds a new `checkLevelCleared` and rewires only `attemptService` (`attemptService.ts:223`) and `testOutService` (`testOutService.ts:262`). But the tree GET also calls the old function on **every read** (`app/api/tutoring/tree/route.ts:16`). If that call is left in place, any tree view unlocks the next level on lessons alone, which is exactly what the spec removes. The plan also gives two signatures: Task 3 says `checkLevelCleared(track, level)`, and Task 4 says `checkLevelCleared(level)`.

**Ruling:**
- Keep the spec's name. Change `checkLevelFinishedAfterCompletion(level)` **in place** (signature unchanged). For each track in `TRACKS`: if `progress.isLevelFinished(track, level) && examPassed(track, level)`, then `INSERT OR IGNORE INTO level_clearances`. If any track is cleared (now or earlier, i.e. a `level_clearances` row exists for that level), call `raiseUnlockedLevel(next, { notify: true })`. Do **not** add a second function.
- `examPassed(track, level)` is true when `exam_sittings` has a `passed` sitting for **both** blocks with `format_id = formatId(track, level)`. Put it in `lib/levelExam/clearance.ts` as a plain DB helper, so `unlockService` doesn't import `examSittingService` (that would be a cycle, because `examSittingService` calls unlock).
- All four existing callers inherit the new rule unchanged: `attemptService.ts:223`, `testOutService.ts:262`, `tree/route.ts:16` and the new exam-pass call. `placementService.ts:356` (`raiseUnlockedLevel` after placement) stays as it is: the spec leaves placement unlocks unchanged.
- `examSittingService` calls `checkLevelFinishedAfterCompletion(format.level)` after a block becomes `passed`.
- Update the existing tests that assume lessons alone unlock: `unlockService.test.ts:66-77`, `attemptService.test.ts:197-204` and `:447`, and `app/api/tutoring/routes.test.ts:47-57`. Each one first calls `passLevelExam(db, track, level)` (in `test/tutoringFixtures.ts`). That helper inserts an `exams` row (FKs are ON, `lib/db/client.ts:23`) and one passed sitting per block.
- **Cost if wrong:** none in practice. A separate function would leave the tree route on the old rule.

### B2 — The practice submit and finish paths can't score exam parts
The plan has Task 3 "extract `scorePart(attempt, answers)`" from `examPracticeService` and reuse it. The real code doesn't fit that shape, for three reasons:
- **Hard expiry.** `submit` refuses any attempt older than `ABANDONED_MS` = 3 h (`examPracticeService.ts:415`, `teilAttempts.ts:25`). Spoken `turn` and `finish` refuse it too (`spokenPartService.ts:115`, `:143`, `:193`). Written blocks run up to 200 min (`telc-c1`) and 180 min (`goethe-c1`). Exam parts are created when opened. And the plan allows background grading retries after the deadline. An auto-submit or a retry past 3 h would throw "This attempt has expired".
- **Empty spoken part.** Spoken `finish` throws `bad_request` when the student said nothing (`spokenPartService.ts:196`). The spec says an unanswered part scores 0.
- **No generic scorer.** Spoken grading is a conversation (`open`/`turn`/`finish`, `spokenPartService.ts:131-296`), not a function of `(attempt, answers)`.

**Ruling:**
- Create `lib/services/partScoring.ts` with:
  - `scoreObjective(set, part, answer)`: returns `{ score, maxScore, review }`. It moves `reviewOf` and the score line out of `examPracticeService.ts:296-303` and `:426-428`, and both services call it.
  - `gradeLetterPart(db, { format, part, set, answer }, deps)`: the body of `submitLetter`'s grading (`:366-407`), **without** the expiry check and the HTTP-oriented refusals. It returns the grade, or throws `PracticeError('ai_failed')`. An empty text uses `emptyLetterGrade` (`:60`) and makes no AI call.
- `examPracticeService.submit` keeps its own expiry check, and only practice uses it. Exam attempts **never** go through `submit`.
- Spoken parts:
  - Add `finish(attemptId, { allowExpired?: boolean; allowEmpty?: boolean })` options to `spokenPartService`. The exam passes both.
  - `allowEmpty` writes a zero grade with no AI call. Use an `emptySpokenGrade(rubric)` that mirrors `emptyLetterGrade`.
  - The exam's deadline replaces `ABANDONED_MS`: the exam's own `deadline_at` and 2 h checks gate answers.
- **Cost if wrong:** small. These are internal seams, and practice behaviour is unchanged (pin it with the existing `examPracticeService.test.ts` and `spokenPartService.test.ts`).

### B3 — The pass rule ignores Goethe's modules (spec: "Goethe per its modules")
The plan's global constraint is "each block's `passRatio`, applied to that block's points". The format files have only `written`/`oral` blocks with `passRatio: 0.6` (`lib/exam/formats.ts:29-35`, all 15 `data/exam-formats/*.json`). But Goethe B1–C1 are modular, and the data already says so: per skill, each module sums to 100.
- `goethe-b1`: lesen 20+20+23.33+23.33+13.34, hören 33.33+16.67+23.33+26.67, schreiben 40+40+20, sprechen 28+40+32.
- `goethe-b2` and `goethe-c1`: the same pattern.

A written block at 60% overall could hide a failed Lesen module, which the real exam fails.

**Ruling:**
- Add an optional `passBy?: 'block' | 'skill'` to `ExamBlock` (default `'block'`).
- Set `"passBy": "skill"` on the **written** block of `goethe-b1`, `goethe-b2` and `goethe-c1`. Their oral blocks are a single module, so `'block'` and `'skill'` agree.
- Change the rule's signature to `blockResult(parts: { skill; score; maxScore }[], block: { passRatio; passBy? })`:
  - With `'skill'`, the block passes when **every** skill group's `score >= passRatio * maxScore` (with a 1e-6 tolerance for the .33/.67 points).
  - `percent` stays the whole block's rounded percent.
  - Add `modules: { skill; percent; passed }[]` for the result page.
- Keep the plan's two test cases, and add a `'skill'` case where the block total is ≥ 60% but one module is < 60% → `passed: false`.
- Extend `formatProblems` to accept `passBy` only as `'block' | 'skill'`.
- Goethe A1/A2 and telc A1/A2 stay per block (see N1).
- **Cost if wrong:** Goethe B1–C1 passes become stricter than the plan's. That matches the spec and the real exam.

### B4 — A `page.tsx` verify page can't be served through the Funnel
Task 8 creates `app/badges/verify/[id]/page.tsx`. Every page renders inside the root layout (`app/layout.tsx:29-46`). That layout:
- reads the profile from the DB;
- loads `next/font`;
- wraps the page in `AppShell` (the student's navigation);
- needs `/_next/static/*` for its CSS and JS.

The spec's Funnel command exposes **only** `/badges` (`tailscale funnel --set-path /badges …`). A public visitor would get an unstyled page. Its scripts would 404, and the private app's shell would show around it.

**Ruling:**
- The verify page is a **route handler**, `app/badges/verify/[id]/route.ts`. It returns a self-contained `text/html; charset=utf-8` document:
  - inline `<style>` and no `<script>`;
  - the logo inlined from `LOGO_SVG` (`components/brand/logoSvg.generated.ts`);
  - every interpolated value HTML-escaped;
  - `Cache-Control: no-store`;
  - a `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; img-src data:` header.
- It shows "Valid" with the holder, level, date and the "mock exam" notice. It shows "Not valid" for a bad signature, a tampered `?jwt=`, or an unknown id. It never throws a 500.
- The same applies to every `/badges/*` response: JSON, the JWT or a PNG, with no page component.
- Route tests call the handlers directly, without a session, as the plan says.
- **Cost if wrong:** none. A route handler also works locally.

### B5 — Generated exam sets would leak into practice
Task 2 stores a generated exam as `generated`/`unreviewed`, but it doesn't say which `teil_sets.status` its sets get. If they get `'unreviewed'` (the pool's status), practice serves them: `USABLE = ('starter','approved','unreviewed')` (`lib/services/teilSetService.ts:44`). Freestyle would then show formal exam content, and the practice review screen would approve or reject the sets apart from their exam. The spec says exam content is never served in practice.

**Ruling:**
- **Every** exam set, reserved or generated, is stored with `teil_sets.status = 'reserved'` and `exam_id` set.
- The exam's own review lives only on `exams.review_status` (`approved` / `unreviewed` / `rejected`), and Task 9's admin changes it there. Rejecting an exam leaves its sets `reserved`, so they're never served anywhere; selection skips rejected exams.
- Generated set ids are `<examId>__<partId>`, the same as reserved ones.
- **Cost if wrong:** generated exam sets never enrich the practice pool. The spec's "built from the pool" is read as "in the pool pattern", because the Exam Selection section says one AI call per part.

### B6 — Reserved exam audio would never play
The audio route serves a hash only when an `audio_jobs` row exists for it (`audioService.ts:197-201`: `if (!job …) return null` → 503 `audio_unavailable`). And the start-up sweep skips reserved sets (`audioService.ts:253`: `status NOT IN ('reserved','rejected')`). The plan's loader (Task 2) doesn't enqueue audio. So every reserved listening part would answer 503, even with the speech service up. Task 10 Step 4 ("confirm the worker renders all exam audio") would find nothing queued.

**Ruling:**
- `examContentService.loadBundled`, `uploadExam` and `generateExam` call `createAudioService(db).enqueueFromContent(set.taskType, set.content)` for every set, as `teilSetService.ts:116` does.
- Change the sweep query to `status <> 'rejected'`, so reserved sets are swept too. Add a case to `audioService.test.ts`.
- The written block's readiness gate checks the **chosen exam's** listening sets: `hasAudio(audioHashOf(...))` for each, or `isSpeechUp`. It does **not** use `teilSets.hasUsableSet`, which only looks at practice statuses.
- **Cost if wrong:** none.

### B7 — Task 7's PDF text test can't pass, and Helvetica can't print every name
The plan says to check that "the content stream contains the strings, uncompressed via `useObjectStreams: false`". But `useObjectStreams` only controls object streams. pdf-lib still Flate-compresses page content streams. And with a standard font, it writes text as **hex strings** (`<4E61446F6368…> Tj`), so no plain-text search finds "NaDoch". Separately, `StandardFonts.Helvetica` is WinAnsi: `drawText` throws on a display name with any character outside WinAnsi (for example "Łukasz", or Cyrillic).

**Ruling:**
- Split out a pure function, `certificateText(cert, verifyUrl): { title; holder; level; date; scores; notice; verifyLine }`. The spec's "certificate text fields" pure test asserts its strings:
  - the level and the name;
  - "NaDoch! mock exam — not an official telc or Goethe certificate";
  - the verify URL.
- The PDF test asserts:
  - the bytes start with `%PDF`;
  - `PDFDocument.load` gives 1 page, sized A4 landscape (`[841.89, 595.28]` ± 0.5);
  - `getTitle()` equals the certificate title (set with `setTitle`);
  - `getSubject()` contains the verification id.
- Fonts: embed Nunito with `@pdf-lib/fontkit`, from `node_modules/@fontsource/nunito/files/nunito-latin-{600,800}-normal.woff` (fontkit reads WOFF). Read the file at runtime with a `turbopackIgnore` path, or copy it to `lib/certificates/fonts/` by script.
  - Note: the `latin-ext` files hold **only** the extended range, not ASCII, so they can't be the only font.
  - Before drawing, the holder name is NFD-normalised. A character the font lacks first loses its combining marks, and is then replaced by `?`, so `drawText` never throws.
  - Add `@pdf-lib/fontkit` to the dependencies (see B8).
- **Cost if wrong:** one more small dependency. Without it, a non-Latin name fails issuing.

### B8 — New dependencies vs. the symlinked `node_modules`
`node_modules` in this worktree is a symlink to the main checkout's (`ls -la node_modules`). Task 7 adds `pdf-lib`, `qrcode` and `@types/qrcode`, and Task 8 adds `jose` (plus `@pdf-lib/fontkit`, B7). A plain `npm install <pkg>` here writes through the symlink into main's tree, or replaces the symlink, while main's `package.json` doesn't list the packages. Main's next `npm ci` or `npm install` then prunes them.

**Ruling:**
- In the worktree, edit `package.json` and the lockfile with `npm install --package-lock-only pdf-lib@^1.17.1 qrcode@^1.5.4 jose@^6 @pdf-lib/fontkit@^1.1.1` and `npm install --package-lock-only -D @types/qrcode@^1.5.5`. These don't touch `node_modules`.
- Make the packages resolvable by running `npm install --no-save <same specs>` **in the main checkout**. This adds them to the shared `node_modules` without changing main's manifest.
- After the merge, main's `npm install` makes the state real.
- Report the exact versions installed.
- **Cost if wrong:** none. Doing it naively can break the main checkout's dependencies until a reinstall.

### B9 — The plan's node states drop the spec's `cooldown` state, and its test pins the wrong one
The spec's node table has five states: `locked` / `open` / `in_progress` / `cooldown` (with the retry time) / `passed`. The plan's `ExamNodeState` has no `cooldown`. Its Task 1 test expects `{ status: 'open' }` when written is passed and oral failed 2 h ago. In that case nothing can be started, which is the spec's `cooldown`. The union also has no place for a `preparing` or `grading` sitting.

**Ruling:**
- `ExamNodeState` has five members:
  - `{ status: 'locked' }`
  - `{ status: 'open'; blocks: BlockState[] }`: at least one unpassed block can start now.
  - `{ status: 'in_progress'; block; sittingId; phase: 'preparing' | 'in_progress' | 'grading' }`: any sitting in one of those statuses. `grading` shows "Your results are being prepared".
  - `{ status: 'cooldown'; blocks: BlockState[]; retryAt: string }`: no unpassed block can start, and at least one is cooling. `retryAt` is the earliest one.
  - `{ status: 'passed'; blocks: BlockState[] }`
- `BlockState = { block; passed; retryAt: string | null }`, with blocks always in the order `written`, `oral`.
- Change the plan's 4th test expectation to `{ status: 'cooldown', retryAt: '2026-09-30T10:00:00.000Z', blocks: [...] }`. Add cases for:
  - `open` with one block cooling while the other is startable;
  - `grading` → `in_progress` with `phase: 'grading'`.
- A `retryAt` in the past counts as startable.
- Reuse `cooldownEndsAt` (`lib/tutoring/testOut.ts:64-66`): generalise it to `cooldownEndsAt(finishedAt, hours = TESTOUT_COOLDOWN_HOURS)`, and don't write a second 24 h helper.
- **Cost if wrong:** UI copy only.

---

## 2. Smaller findings

- **S1 — Task 2's `ExamFile` type and validator.**
  - The plan types parts as `TeilSetContent | SpokenPartContent` and calls for "the spoken validator for spoken parts". A spoken set **is** a `TeilSetContent` with `taskType: 'spoken'`, and `teilSetProblems` already validates it (`lib/exam/teilSets.ts:51-67`).
  - `buildTeilSetPrompt` already writes spoken sets (`teilSets.ts:80-101`); there is no separate "spoken prompt builder".
  - **Ruling:** `parts: Record<string, TeilSetContent>`. `examFileProblems` checks:
    - `examId` matches `^<formatId>__x\d+$` for bundled files, and the file name;
    - `formatId` equals the folder, and `readFormat` knows it;
    - there are no unknown or missing parts, each named;
    - every part passes `teilSetProblems(set, part)`;
    - every `audio_questions` set passes `audioContentProblems` (`scripts/audio-content-checks.ts`, as `curriculumCoverage.test.ts` does).
- **S2 — Exam file versions and admin uploads.**
  - `teil_bundle_meta` is keyed by `(format_id, part_id)` (`schema.ts:638-641`), so it can't hold a per-exam version. Using it would clash with the practice bundles.
  - **Ruling:** add `version TEXT NOT NULL DEFAULT '1'` and `source TEXT NOT NULL DEFAULT 'bundled' CHECK (source IN ('bundled','uploaded','generated'))` to `exams`.
  - `loadBundled` updates an exam only when the file's version differs **and** `source = 'bundled'`, so an admin's replacement is never overwritten. It inserts a missing exam with `kind 'reserved'`, `review_status 'approved'`.
  - `uploadExam` sets `source 'uploaded'`.
  - When an exam already has sittings, the admin page warns: "N sittings used this exam; their reviews will show the new text". The upload is still allowed.
- **S3 — Teil attempt kind migration.**
  - `migrateExerciseTypeCheck` (`schema.ts:223-259`) is hard-wired to `CHECK (type IN …)`, the two exercise tables, and their child FK checks. Generalising it is risky.
  - **Ruling:** write `migrateTeilAttemptKindCheck(db)` following the `migratePlacementQuestionTypeCheck` pattern (`schema.ts:719-738`):
    - return when the SQL already includes `'exam'`;
    - otherwise create-copy-drop-rename, copying the column list from `PRAGMA table_info` (the columns `answers`, `grading_started_at` and `result` were added later by `migrateTeilAttemptColumns`, `:749-754`);
    - keep `rowid`/`id`, so speech scopes `teil:<id>` stay valid.
  - Also change the fresh `CREATE TABLE` at `schema.ts:631` to `('practice','mock','exam')`, and `AttemptRow.kind` (`teilAttempts.ts:12`).
  - Add `teil_sets.exam_id` with a `PRAGMA table_info` guard, and add `exam_id` to the fresh `CREATE` at `:616-622`.
  - Register both migrations in `runMigrations` (`:169-191`) **after** `migrateTeilAttemptColumns`.
  - Commit with explicit paths (override), not `git add lib`.
- **S4 — Two tabs (Review Focus 3).** Enforce it in the database with `CREATE UNIQUE INDEX idx_exam_sittings_open ON exam_sittings(format_id, block) WHERE status IN ('preparing','in_progress','grading')`, the same pattern as `idx_freestyle_one_open` (`schema.ts:576`). `start` catches the constraint error and returns the running sitting. A `grading` sitting refuses a new start with code `exam_in_progress`.
- **S5 — Error codes.**
  - Add to `ErrorCode` (`lib/tutoring/errorCodes.ts:3-30`), each with en/de `errors.*` text: `exam_locked`, `exam_cooldown` (params `retryAt`, kind `bad_request` as the plan says), `exam_passed`, `exam_in_progress`, `exam_deadline_passed`, `exam_generation_failed`.
  - Reuse `audio_unavailable`, `speech_unavailable` and `no_provider`.
  - Errors are an `ExamError(message, kind, code?, params?)` + `toExamErrorResponse`, like `practiceError.ts`, and the routes have their own `respond()`.
- **S6 — The AI provider is part of readiness.** A letter or spoken part can't be graded without an active provider. A sitting started without one would sit in `grading`, retry 5 times, and email the admin.
  - **Ruling:** `start` also refuses with `no_provider` when no `provider_connections.is_active = 1` row exists (`examPracticeService.ts:183`): for written (every format has a letter part) and for oral.
  - This adds to the spec's "can't start" list without contradicting it.
- **S7 — Background grading.** `closeIfDue` runs on reads. It must not make AI calls inside a GET.
  - **Ruling:** `closeIfDue`:
    - scores the objective parts synchronously (`scoreObjective`);
    - stores the letter drafts;
    - sets `status = 'grading'` with a guarded `UPDATE … WHERE status IN ('in_progress','preparing')`, and returns.
  - Letter and spoken grading run in `gradeSitting(id)`. It is fired once, not awaited, after the transition, and also called by the worker tick.
  - Each part grades under `takeGradingLock` (`teilAttempts.ts:71`). The sitting result is written by a guarded `UPDATE … WHERE status = 'grading'`.
  - Retry back-off: 1, 5, 15, 30 and 60 min, via `grading_attempts` plus a new `next_grading_at` column. After the 5th failure, `raise('exam_grading_failed', 'exam_grading:<id>', …)`; add the kind to `NotificationKind` (`notificationService.ts:12`). It is a problem kind, so it is emailed.
  - The schedule finishes well inside the 6 h clip lifetime (`CLIP_MAX_AGE_HOURS`, `worker.ts:55`), which spoken grading needs.
- **S8 — Drafts, and unanswered matching items.**
  - Drafts (`PUT …/part { attemptId, draft }`) are stored in `teil_attempts.answers` while `finished_at IS NULL`, the same column spoken parts use for their open conversation (`spokenPartService.ts:125`). They are parsed with `parseTaskAnswer`, and an invalid draft is refused with 400.
  - The client must send `-1` for an unanswered **matching** item, never `null`. `null` means "none" and is **right** for `allowNone` items (`lib/tasks/matching.ts:40`, `:44-46`), so a null draft would score untouched items as correct.
  - Passage, cloze and audio parts use `null` for unanswered.
  - Auto-submit takes a missing draft as all-unanswered (0 points, `answers` stays null), and an empty letter as `emptyLetterGrade`.
- **S9 — Oral timeline (left open by the plan).**
  - Add `prepMinutes: number` (required, ≥ 0) to `ExamBlock` for the oral block. The values are in N2.
  - `formatProblems` requires it on oral blocks and refuses it on written ones.
  - Add a `data/exam-formats/formats.test.ts` case. Task 3 changes all 15 format files, which aren't curriculum seeds, so there's **no seedVersion bump**.
  - States:
    - `preparing`: `deadline_at = start + prepMinutes`. `begin`, or reading the sitting past that deadline, moves it to `in_progress`.
    - `in_progress`: `deadline_at = started_at + 2 h` (the spec's expiry).
  - `prepMinutes = 0` starts the sitting directly in `in_progress`.
  - Each spoken part keeps its soft timer, `part.minutes` (as `SpokenPartRunner` does today). At the 2 h expiry, open parts are finished with `allowEmpty` (B2).
- **S10 — Spoken resume vs. clip cleanup.**
  - `SpokenPartRunner` deletes its clips on unmount (`components/speaking/SpokenPartRunner.tsx:58`, `components/speech/useScopeCleanup.ts:15-24`). Leaving an oral sitting mid-way and resuming it (spec) would hit "This conversation has expired" (`spokenPartService.ts:91`).
  - The runner also posts to `/api/exam-practice/spoken/turn|finish` (`SpokenPartRunner.tsx:90`, `:119`).
  - **Ruling:**
    - Add props `keepClips?: boolean` (it skips `useScopeCleanup`'s delete) and `endpoints?: { turn: string; finish: string }`.
    - The exam uses `/api/level-exam/sittings/[id]/spoken/turn|finish`. Those routes check the deadline, then call `spokenPartService.turn/finish` with the exam options.
    - The sitting service deletes each part's `teil:<attemptId>` scope once the block is graded (spec retention).
    - If a resumed part's clips are gone, the part is restarted with `spoken.discard` + `spoken.open`.
- **S11 — Listening replays across part navigation.** `AudioPlayer` keeps its play count in component state (`components/audio/AudioPlayer.tsx:33-41`). `WrittenSitting` lets the student go to Previous and Next, which remounts the player and resets the count.
  - **Ruling:** keep every part mounted and hide the inactive ones, or lift the play counts into `WrittenSitting`, keyed by part id.
  - Resume after a reload may reset the counts. That's acceptable: the spec puts anti-cheating out of scope.
- **S12 — Generation at start is slow.** telc B1 has 12 parts, which would be 12 sequential AI calls inside one POST.
  - **Ruling:**
    - `generateExam(formatId)` runs the per-part calls with a concurrency of 3.
    - It validates each reply with `parseTeilSetReply`, and retries a failed part once.
    - It writes nothing unless **all** parts succeed, in one transaction. Otherwise it throws `exam_generation_failed`.
    - On success it sends one `info('pool_items', 'New exam to review', …)`.
  - The client shows a "Preparing your exam…" state. Use `delayedResponse` in the tests.
- **S13 — Focus points need a "since" window, and the Dashboard mapping isn't shared.**
  - `errorLogService.topMistakes(limit)` is fixed to the last 30 days (`lib/services/errorLogService.ts:24`, `:41-60`).
  - **Ruling:** add `topMistakes(limit, since?: Date)`. Move the item mapping in `app/api/tutoring/mistakes/route.ts` (lesson link, drill topic) into `errorLogService.topMistakeItems({ since, track, level, language })`, used by both the route and the block result (Section 7).
- **S14 — Task 7 file list and regeneration.**
  - Task 7 must also modify `lib/services/examSittingService.ts` (to call `issueIfEligible` after a `generic` block pass) and `components/profile/ProfilePage.tsx` (the regenerate action). Neither is listed.
  - The spec's "can be regenerated from Profile" has no route anywhere. Add `POST /api/certificates/[id]/regenerate`, and `POST /api/certificates` `{ level }` (issue when eligible but missing).
  - `certificates.credential_jwt` is `NOT NULL`, so a signing failure leaves **no** row. Profile then lists the passed NaDoch level with an "Issue certificate" button.
  - `regenerate(id)` updates `holder_name` and **re-signs** `credential_jwt` with the same id: the name is inside the signed credential.
  - The PDF is rendered per request from the stored row, so a "PDF failure" needs no stored state.
- **S15 — Certificate logo.**
  - The source of truth is `public/brand/nadoch-logo.svg` (`scripts/build-logo.ts:9`; memory: use the SVG exactly). Don't use `docs/design/nadoch-logo.svg`, which differs.
  - Its text uses Nunito through a Google Fonts `@import` (`nadoch-logo.svg:27`) that `sharp` can't fetch. That covers 3 `<text>` elements, with `tspan`s at weights 600 and 800 (`:140-147`), letter-spacing, and `text-anchor="middle"`.
  - **Ruling:** in `scripts/build-icons.ts`, replace each `<text>` with paths from `opentype.js`, using the `@fontsource/nunito` latin WOFF files for weights 600, 800 and 900, as `build-icons.ts:10-13` does. Centre on the summed advance width and apply the letter-spacing per glyph. Write `public/brand/logo-certificate.png` at 1200 px wide. Commit the PNG.
  - Keep `nadoch-logo.svg` itself unchanged.
- **S16 — Badge image.** "A baked PNG badge to download" has no base image anywhere.
  - **Ruling:** `build-icons.ts` also writes `public/brand/badge.png` (512×512): the icon bubble (`iconSvg(0)`, `build-icons.ts:15-33`).
  - `bakePng` bakes into a copy, read at runtime through a `turbopackIgnore` path.
  - One image serves every level, and the level is in the credential (N5).
- **S17 — OB 3.0 required fields.** The plan's `buildCredential` lacks two fields required on the credential: `id` and `name`.
  - **Ruling:** add:
    - `id: <baseUrl>/badges/credentials/<id>`;
    - `name: 'NaDoch! Sprachnachweis <level>'`;
    - `credentialSubject.achievement.achievementType` is optional, so leave it out.
  - JWT: header `{ alg: 'EdDSA', typ: 'vc+jwt', kid }`. Payload = the credential object plus `iss` (the issuer id), `jti` (the credential id) and `nbf` (`issuedAt` in seconds).
  - `kid` = `<baseUrl>/badges/issuer#key-<n>`, the same id that appears in the issuer profile's `verificationMethod` list (current and previous public JWKs).
  - Verification takes the key by `kid`, then tries every known key.
- **S18 — The Funnel "saved port" doesn't exist.** No port setting exists anywhere (the app runs on 3000; the only port in `docker-compose.yml` is the sidecar's 5002).
  - **Ruling:** the admin page shows the spec's fixed command verbatim. The Task 9 test asserts that string. Drop "with the saved port".
- **S19 — The exam page's track and level.**
  - The NaDoch invitation links to an arbitrary `/exam/generic/<level>`, so the page and API work for **any** track+level, not only the profile's active one.
  - URL form: `/exam/<track>/<LEVEL>` with the uppercase `CefrLevel` (`B1`), validated with `isTrack` and `LEVELS` (`lib/tutoring/levels.ts:3`, `:29-35`). 404 otherwise.
  - Gating uses `loadLevelGating(db, track, level)` (`lib/services/levelGating.ts:72`). "Milestones complete" means every ranked milestone's state is `complete`, and a level with no ranked milestones is locked.
- **S20 — The tree node and the import cycle.** `progressService` can't import `unlockService` or `examSittingService` (see the comment at `tree/route.ts:14-15`).
  - **Ruling:** put `loadExamNode(db, track, level, gating, now)` in `lib/levelExam/examNode.ts`. It reads `exam_sittings` and `level_clearances` directly and calls `examNodeState`.
  - `getTree` (`progressService.ts:63-121`) adds `exam`.
  - `CurriculumTree` (`lib/tutoring/progressTypes.ts:35-39`) gains `exam: ExamNodeState`. Update the tree mocks in `components/home/HomeScreen.test.tsx`.
- **S21 — Task order for Profile.** Task 6 runs before Tasks 7 and 8. Its tests insert `certificates` rows directly, and its links point at routes that come later (`/api/certificates/<id>/pdf`, `/badges/verify/<id>`). That's fine; don't stub the routes. The regenerate UI belongs to Task 7 (S14).
- **S22 — Key storage in tests.** `getIssuerKeys(db, deps?: { keyFilePath?: string })` uses `loadOrCreateMasterKey(keyFilePath)` (`lib/crypto/keyfile.ts:11`) and `encrypt`/`decrypt` (`lib/crypto/encrypt.ts:5`, `:13`), with the path injected the way `providerService.ts:37` and `mailService.ts:96` do. Tests use a temp key path, never `~/.germanaitutor`.
- **S23 — The `jsdom` environment.** `vitest.config.ts:8` defaults every test to `jsdom`. There, `jose` resolves its browser build and hits cross-realm `Uint8Array` checks. Every badge, certificate, sitting and route test file starts with `// @vitest-environment node`, as `examPracticeService.test.ts` and `worker.test.ts` do.

---

## 3. Scan tables

### (a) Pairs of tasks that share a file or an interface

| Tasks | Producer → consumer | Finding |
|---|---|---|
| 1 → 2 | `exams`, `teil_sets.exam_id` → the loader, upload and generation | `exams` needs `version` and `source` (S2). Every exam set is `reserved` (B5) |
| 1 → 3 | `blockResult`, `chooseExam` → the sitting service | `blockResult` takes skills and `passBy` (B3). `chooseExam` sorts by id (the plan's test relies on it), and the caller passes the ids already sat **for that block** |
| 1 → 3 | `exam_sittings` (+ `grading_attempts`) → retries and the open-sitting index | Add `next_grading_at` (S7) and the partial unique index (S4) |
| 1 → 4 | `examNodeState` → the tree node | `cooldown` state, `phase` (B9). Loaded through `lib/levelExam/examNode.ts` (S20) |
| 1 → 5 | `focusPoints` → `BlockResult` | The mistakes come from `topMistakeItems({ since })` (S13) |
| 1 → 7/8 | `certificates.credential_jwt NOT NULL` → issuing | A signing failure means no row; Profile offers "Issue" (S14) |
| 2 → 3 | `generateExam`, the reserved sets, their audio → selection and readiness | Audio enqueued, and readiness checks the chosen exam's sets (B6). Concurrent generation (S12) |
| 2 → 9 | `list`, `setReview`, `exportExam`, `uploadExam` → admin routes | Review on `exams.review_status` only (B5). Upload keeps `source` (S2) |
| 2 → 10 | `examFileProblems`, the file shape, the merge script → content | Validator per S1. `scripts/merge-exams.ts` (I15) |
| 3 ↔ examPracticeService | `partScoring.ts` | Objective and letter helpers only, with no expiry inside (B2) |
| 3 ↔ spokenPartService | `finish` options | `allowExpired`, `allowEmpty` (B2). Exam endpoints (S10) |
| 3 → 4 | a block pass → `checkLevelFinishedAfterCompletion(level)` | One function, changed in place (B1) |
| 4 ↔ attempt, test-out, tree route | the completion hook | The tree route is a fourth caller the plan missed (B1) |
| 3 → 5 | the sitting routes and views, the draft PUT → the sitting UI | Matching drafts use -1 (S8). Oral timeline (S9). Replays (S11) |
| 5 ↔ Speaking | `SpokenPartRunner` | `keepClips` and `endpoints` props (S10) |
| 3 → 6 | sittings → history | OK. History lists every sitting, any kind of exam |
| 3 → 7 | a NaDoch pass → `issueIfEligible` | `examSittingService` isn't in Task 7's file list (S14) |
| 6 ↔ 7/8 | certificate links, regenerate | The links point at later routes (S21). Regenerate route (S14) |
| 7 → 8 | `signCredential`, injected; `certificateService` modified by 8 | Re-sign on regenerate (S14). `kid` (S17) |
| 7 → 8 | `scripts/build-icons.ts` outputs | The logo PNG (S15) and the badge PNG (S16) both come from Task 7's script change |
| 8 → 9 | `getIssuerKeys`, `rotateIssuerKey`, `public_base_url` → admin badge settings | Fingerprint = SHA-256 of the canonical public JWK. Fixed Funnel command (S18) |
| 7/8 ↔ package.json | new deps | Installed per B8 |

### (b) Does each task agree with itself?

| Task | Finding |
|---|---|
| 1 | Partly. The node-state test contradicts the spec (B9). The "generalised CHECK helper" doesn't fit the helper (S3). It needs a migration test from an **old** table with rows (Section 7). `git add lib` breaks the override |
| 2 | Partly. The `ExamFile` union and the "spoken validator" are wrong (S1). It doesn't say which set status generated exams get (B5). No audio enqueue (B6). No exam version store (S2). The `pickForPractice` test passes before any code is written (Section 7) |
| 3 | No. `scorePart(attempt, answers)` can't cover spoken parts, and the practice paths expire at 3 h (B2). `checkLevelCleared(track, level)` vs. Task 4's `(level)` (B1). It changes the format JSON and `ExamBlock` (`prepMinutes`) and `NotificationKind`, which aren't in its file list (S9, S7) |
| 4 | No. Its file list misses `app/api/tutoring/tree/route.ts` (B1). A fixture needs an `exams` row because FKs are on (B1). Watch the import cycle (S20) |
| 5 | Mostly. Reusing the speaking runner needs new props (S10). Replays reset on navigation (S11). The 20-min prep text is format-specific: show `prepMinutes` (S9) |
| 6 | OK, with S21 |
| 7 | No. The PDF test can't pass (B7). Files are missing (S14). Wrong logo source path (S15). Deps (B8) |
| 8 | No. A `page.tsx` verify page (B4). Credential fields (S17). `jose` under `jsdom` (S23). `npm run build` needs the override's `turbopack.root` |
| 9 | Partly. "Saved port" (S18). Otherwise consistent with Task 2 |
| 10 | Partly. The distinctness test is near-vacuous (Section 7). The audio count check depends on B6. "Commit per track" means 10 exams, about 8–10k lines, per commit (Section 6) |

---

## 4. Implementation notes for implementers

- **I1 — Navigation.** Start with `graphify query`/`explain`. Useful symbols:
  - `createExamPracticeService`, `submitLetter`, `emptyLetterGrade`;
  - `createSpokenPartService` (`finish`, `discard`), `takeGradingLock`;
  - `createTeilSetService.loadBundled`;
  - `createUnlockService`, `loadLevelGating`, `getTree`;
  - `createErrorLogService`, `startBackgroundWorker`.

  The graph misses route-to-service calls: it didn't show `tree/route.ts:16`. Confirm callers with `grep -rn` before you change a function's behaviour.
- **I2 — Schema and migrations** (`lib/db/schema.ts`):
  - New tables go in `createTablesIfMissing` (`:330`, the big `db.exec` that ends at `:690`).
  - Column additions use a `PRAGMA table_info` guard (pattern at `:749-754`). CHECK changes use create-copy-drop-rename (`:719-738`).
  - `runMigrations` (`:169-201`) runs everything in one transaction with FKs OFF. The client turns FKs ON (`lib/db/client.ts:23`).
  - Tests use `createDbClient(':memory:')` and see `lib/db/*Migration.test.ts` for the old-table pattern.
- **I3 — Formats and sets:**
  - `readFormat`, `formatId(track, level)`, `FORMAT_ID` (`lib/exam/formats.ts:52-62`);
  - `teilSetProblems` (`lib/exam/teilSets.ts:51`), `buildTeilSetPrompt`/`parseTeilSetReply` (`:80-113`).
  - Runtime file reads carry `/*turbopackIgnore: true*/` (see `formats.ts:49`, `teilSetService.ts:60`). The exam folder is `join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'exams')`, and tests inject `examsDir`.
- **I4 — Attempt plumbing:**
  - `teilAttempts.ts`: `requireAttempt`, `setOf`, `round2`, `takeGradingLock`, `isGrading`, `GRADING_LOCK_MS`;
  - `viewTask(type, content, playable)` for part views (`examPracticeService.ts:151`);
  - `audioHashOf` + `hasAudio`, and `isSpeechUp(db)`, for readiness;
  - `gradeLetter(db, {...}, { generate, now })` (`letterGradingService.ts`) logs letter mistakes to the error log as `'teil'`.

  The exam's `insertAttempt` writes `kind 'exam'` and `mock_id NULL`, so `allowedMinutes` uses `part.minutes`. Overtime is irrelevant for exam parts; store 0.
- **I5 — Errors and routes:**
  - The error class follows `lib/services/practiceError.ts`, and routes use a local `respond()`, as in `app/api/exam-practice/respond.ts`.
  - Next 16 dynamic params are a Promise: `type Ctx = { params: Promise<{ id: string }> }` (`app/api/admin/exam-practice/[id]/route.ts`). Every route has `export const dynamic = 'force-dynamic'`.
  - Admin routes start with `if (await notAdmin()) return unauthorized();` (`app/api/admin/adminResponses.ts`), and admin errors are English `{ error }`.
- **I6 — Unlocking:**
  - `unlockService.ts:15-45`, with `nextLevel`, `TRACKS` and `LEVELS` from `lib/tutoring/levels.ts`;
  - `isLevelFinished` (`progressService.ts:124-129`) counts concept-link coverage;
  - the unlock notice flow is `profile.unlock_notice_level` → `HomeNotices`, unchanged.
- **I7 — The tree:** `getTree` builds only the active track+level (`progressService.ts:63-121`). `CurriculumTree.tsx` fetches `/api/tutoring/tree`. The node links to `/exam/<track>/<LEVEL>`.
- **I8 — The worker:** `lib/background/worker.ts`. Add an `exams` tick with `createTick` (`:20-33`) on `JOB_TICK_MS`. It runs `closeDueSittings()` (written deadlines, oral prep and the 2 h expiry) and `retryGrading()`. `worker.test.ts` is a node-environment test with the timers faked.
- **I9 — Notifications:**
  - `createNotificationService(db).raise(kind, problemKey, title, body)` (`notificationService.ts:104`): a problem kind, emailed, one open row per key. Resolve it once the sitting grades.
  - `info('pool_items', …)` (`:139`) for a generated exam.
- **I10 — Settings and crypto:** `getSetting`/`setSetting` (`lib/services/appSettings.ts`). Keys: `badge_keys` (JSON, as in the plan) and `public_base_url`. `encrypt(plaintext, key)` and `decrypt(payload, key)` (`lib/crypto/encrypt.ts`). Back-ups already carry `app_settings` and the master key, so no backup change is needed.
- **I11 — Client:**
  - Reuse these:
    - `TaskInputs`;
    - `AudioPlayer({ hash, available, mode: 'exam', replays })`;
    - `LetterTaskInput({ content, value, onChange, timed: true })`;
    - `SpokenPartRunner` (S10);
    - `useCountdown(startedAt, minutes, clockOffsetMs)` (`components/exam/useCountdown.ts`);
    - `RunnerHeader`, `LetterResult`, `SpokenResult`, `TopMistakesCard` (link pattern);
    - `Alert`, `useApiErrorText`.
  - German text inputs use `GermanTextarea`.
  - The tests use `renderWithIntl` and `delayedResponse` (`test/`), and new components go in `components/a11y.test.tsx` (axe).
- **I12 — Admin UI:** add `{ href: '/admin/exams', label: 'Exams' }` to `ITEMS` in `components/admin/AdminNav.tsx:12-18`. Copy `components/admin/ExamPracticeAdmin.tsx` for the upload and download (YAML through the `yaml` package) and the status badges. The admin side is English.
- **I13 — Tests and commands:**
  - Targeted: `GAIT_DATA_DIR=$(mktemp -d) npx vitest run <paths>`.
  - Full: `GAIT_DATA_DIR=$(mktemp -d) caffeinate -is npx vitest run --maxWorkers=4`.
  - Types: `npx tsc --noEmit`.
  - The plan's bare `npm test` means the full command above.
  - `npm run build` only with the override's temporary `turbopack.root`, reverted before committing.
  - Server-side test files: `// @vitest-environment node` (S23).
- **I14 — Seeds:** exam files and format files aren't curriculum seeds, so there's **no** seedVersion bump unless a task touches `data/curriculum-seed/*`. Exam loading goes in `loadBundledSeeds` (`lib/services/bundledSeeds.ts:12-16`), after `loadBundled()`, so reset (`app/api/reset/route.ts`) and backup import reload it.
- **I15 — The content pipeline:**
  - Copy `scripts/merge-teil-sets.ts`. Add `scripts/merge-exams.ts` (+ test) in Task 2:
    - input: `<workDir>/<formatId>/<examId>/<partId>.json`, each one `TeilSetContent`;
    - output: `data/exams/<formatId>/<examId>.json` `{ examId, formatId, version, parts }`.
  - It validates with `examFileProblems` and `audioContentProblems`. It bumps `version` when the content changes, refuses a transcript, passage or situation shared with any practice set or other exam (normalised), and prints the English-word and TTS warnings.
  - Never hand-edit merged exam files.
- **I16 — Pass maths:** points are fractional (Goethe .33/.67). Compare `score >= passRatio * maxScore - 1e-6`, and round `percent` only for display.
- **I17 — Cooldown:** reuse `cooldownEndsAt` (`lib/tutoring/testOut.ts:64-66`), generalised with an `hours` argument (B9).

---

## 5. Decisions only the user can make

- **N1 — Pass rule for telc A1/A2 and Goethe A1/A2.** The real Start Deutsch 1 and Goethe A1/A2 are scored overall, not per block. The spec has separate written and oral sittings.
  - **Default:** per block, 60% each, as for telc B1+ (the spec's telc rule). Goethe B1–C1 per module (B3).
- **N2 — Oral preparation minutes (`prepMinutes`).**
  - **Default:**

    | Format | Prep |
    |---|---|
    | telc B1 / B2 / C1 | 20 / 20 / 20 |
    | Goethe B1 / B2 / C1 | 15 / 15 / 15 |
    | telc and Goethe A1/A2 | 0 |
    | NaDoch A1/A2 | 0 |
    | NaDoch B1–C1 | 15 |

  The implementer cites the Modellsatz page for each value in the commit message.
- **N3 — A1/A2 oral rubric (open from Speaking).** An all-"B" answer scores 50% on the A–C scales, against an oral passRatio of 0.6. In a formal exam, that decides passes.
  - **Default:** leave the rubrics as they are. Flag it again in the Task 3 report.
- **N4 — Spot-checking 30 reserved exams (about 25k lines).**
  - **Default:** execution doesn't wait. Each format's commit is listed for the user's spot check in the final report, and corrections come afterwards through uploads or a new file version.
- **N5 — Badge image.**
  - **Default:** one 512 px badge for every level, the app's speech-bubble icon (S16). A per-level design is deferred.
- **N6 — Certificate wording and name fallback.**
  - **Default:** the spec's text verbatim. "NaDoch! learner" when the display name is empty. German text on the PDF and the verify page, with English in small print below.

---

## 6. Task 10 volume estimate

Measured from the bundled practice sets, average set size × parts per format, as stored (pretty-printed JSON):

| Format | Lines per exam |
|---|---|
| generic A1/A2/B1/B2/C1 | 454 / 476 / 523 / 597 / 651 |
| goethe A1/A2/B1/B2/C1 | 780 / 919 / 1,210 / 1,032 / 1,075 |
| telc A1/A2/B1/B2/C1 | 768 / 798 / 1,003 / 999 / 1,339 |

- **30 exams ≈ 25,200 lines, about 1.4 MB.** Task 2 writes `telc-b1__x1` (≈ 1,000 lines). Task 10 writes the other **29 (≈ 24,200 lines)**.
- At ≤ 150 lines per tool call, that's about **165–175 writes**. One subagent can't finish that in one run without stalling.

**Recommendation:**
- Run Task 10 as **29 sequential batches, one exam per subagent**, in the order telc → Goethe → NaDoch.
- Each batch writes one draft file per part into the scratch work dir (`<W>/exam-drafts/<formatId>/<examId>/<partId>.json`). That's 7–15 files of ≤ 150 lines each; split a long passage part over two writes. It then runs `npx tsx scripts/merge-exams.ts <workDir> --format <formatId>` and `GAIT_DATA_DIR=$(mktemp -d) npx vitest run data/exams`.
- Sizes:
  - The largest batches (telc-c1 ≈ 1,340 lines; goethe-b1 ≈ 1,210) are about 9–10 writes.
  - The smallest (generic-a1) are about 4.
  - If telc-c1 or a Goethe B1/C1 batch stalls, split it into a written half and an oral half.
- Commit after each format's x2, so there are 15 small commits (`content: reserved <formatId> level exams`) instead of 3 large per-track ones.
- Brief each batch with:
  - the format's parts (ids, task types, item counts, `wordTarget`, `choices`, rubric criteria order for the explanations);
  - the telc-b1 x1 file as the model;
  - the first line of each practice set's passage, transcript or situation for that part, so the exam material is new.
- Step 4 (audio counts) runs once at the end, after B6 is in.

---

## 7. The plan's test mandates

**Would assert nothing, or can't run:**
- **Task 7, the PDF text check.** It can't pass: the text is in Flate-compressed hex strings (B7). Replace it with the `certificateText` and PDF-structure tests.
- **Task 10, "no set text identical to a practice starter set".** This is close to vacuous: newly written text is never byte-identical, so it can't catch a near-copy. Replace it with:
  - **normalised overlap:** compare passages, transcripts (speaker tags stripped), letter situations and spoken situations, lower-cased with whitespace and punctuation collapsed. Fail when the first 80 normalised characters match another set, or when the word-trigram Jaccard similarity is ≥ 0.5. Check against every practice set of the same format and the other exam of that format;
  - `audioContentProblems` is empty for every exam transcript;
  - every exam has exactly the format's part ids (from `examFileProblems`).
- **Task 2, "Reading's `pickForPractice` never returns them".** This already holds today (`USABLE`, `teilSetService.ts:44`), so it won't fail first. Keep it as a regression guard, and add the meaningful one: a **generated** exam's sets are also never picked (B5).
- **Task 1, "`teil_attempts.kind` accepts 'exam'".** On a fresh `:memory:` DB, this tests only the new `CREATE`. It must also build the **old** table (`kind IN ('practice','mock')`) with rows, plus the later columns, run `runMigrations`, then assert the rows, their ids and the new CHECK. The same applies to `teil_sets.exam_id`.
- **Task 9, "Funnel command shown with the saved port".** It asserts a setting that doesn't exist (S18).

**Verbatim duplication to avoid:**
- **Objective scoring and letter grading.** Copying `examPracticeService.ts:296-303` / `:426-428` and `submitLetter` (`:357-408`) into `examSittingService` would duplicate them. Use `partScoring.ts` (B2).
- **24 h cooldown maths.** Reuse `cooldownEndsAt` (I17).
- **The top-mistakes mapping.** Lesson link and drill topic, from `app/api/tutoring/mistakes/route.ts`, belong in `errorLogService.topMistakeItems` (S13), shared by both callers.
- **The spoken "empty grade".** Build it next to `emptyLetterGrade` as one shared helper (lowest grade per criterion), not a copy.
- **HTML escaping.** The verify route needs one tiny `escapeHtml`. Grep first; if one exists, reuse it.
