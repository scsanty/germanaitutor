# Graph Report - GermanLearner  (2026-12-15)

## Corpus Check
- 1278 files · ~2,337,813 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 5613 nodes · 18649 edges · 195 communities (179 shown, 15 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 426 edges (avg confidence: 0.84)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `226c070f`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- button.tsx
- react
- ExerciseCard.tsx
- PlacementTest
- teilSetService.ts
- cn
- adminGuard
- better-sqlite3
- levels.ts
- exerciseGrading.ts
- Tutoring Phase 1B Teaching Loop Plan
- extract-wortlisten.ts
- tutoringFixtures.ts
- lessonDeleteService.ts
- speechClipService.ts
- PracticeError
- closeDb
- speaking.test.tsx
- spokenPartService.ts
- speechProvider.ts
- level-exam/routes.test.ts
- audioService.ts
- createProfileService
- CefrLevel
- db
- freestyleService.ts
- AppShell.tsx
- App-wide Design Pass Implementation Plan
- vitest
- gating.ts pure gating rules
- DependencyDiagram.tsx
- curriculumStructureService.ts
- curriculumSeedLoader.ts
- client.ts
- testOutStatus.ts
- audio_core.py
- merge-exams.ts
- auth.ts
- signupHarness.ts
- Curriculum Admin Management (Phase 1) Implementation Plan
- examSittingService.ts
- errorBody
- guardUser
- deckService.ts
- lessonChatService.ts
- backupService.ts
- formats.ts
- createNotificationService
- providers/types.ts
- getDb
- practiceService
- createErrorLogService
- SpeechError
- levelExam.test.tsx
- renderWithIntl.tsx
- createPlacementService
- setupCode.ts
- examPracticeService.test.ts
- signup.ts
- freestyle/routes.test.ts
- createDbClient
- package.json
- audio-content-checks.ts
- createTestOutService
- keys.ts
- test_core.py
- attemptService.ts
- localSpeechProvider.ts
- practiceService.ts
- testOutService.ts
- Curriculum + Admin Auth SQLite Schema (9 tables)
- ReadingTaskFields.tsx
- Bilingual Content Implementation Plan
- devDependencies
- FfmpegArgsTest
- ServerTest
- TeilReview.tsx
- README.md
- Curriculum expansion: review summary
- examPracticeService.ts
- credentials/[id]/route.ts
- curriculumExportService.test.ts
- SettingsPage
- Freestyle and Vocabulary Deck Implementation Plan
- .ffmpeg
- compilerOptions
- legalService.ts
- components.json
- LocalizedText
- renderWithIntl
- errorLogService.ts
- merge-teil-sets.ts
- memoryStore.ts
- lessonAdminService.ts
- dependencies
- levelGating.ts
- Speaking Module Plan
- merge-lesson-exercises.ts
- verifyPage.ts
- letterGradingService.ts
- Find Skills (skill)
- ActiveProviderBanner.test.tsx
- LessonPage
- TestOutPage.test.tsx
- Reading Module and Teil Engine Implementation Plan
- curriculumCoverage.test.ts
- speech.test.tsx
- 2026-09-29-curriculum-expansion.md
- Shared Teil engine
- users/routes.test.ts
- 2026-09-29-speaking-design.md
- certificatePdf.ts
- SystemSettingsAdmin.test.tsx
- badgeRoutes.ts
- themeTokens.test.ts
- practiceAdminService.ts
- merge-teil-sets.test.ts
- RequestBodyTest
- NaDoch! brand identity: blue-teal bubble with orange exclamation
- ExamPracticeAdmin.test.tsx
- TrackLevelStructure
- Concept links
- adminAuthService (password hash/verify, session tokens)
- merge-lesson-exercises.test.ts
- userAdminService.ts
- OnboardingWizard
- Accounts & Hosting Plan
- ParseRenderRequestTest
- TranscribeHelpersTest
- admin/audio/routes.test.ts
- certificateService.ts
- useApiErrorText
- 2026-09-29-accounts-hosting-design.md
- curriculumSeedLoader.test.ts
- 1. Blocking findings
- next.config.js
- createDeckService
- placementService.ts
- Kanban project board
- TaskInputs.tsx
- accountService.test.ts
- AudioActions
- build-logo.ts
- Flashcards only in vocabulary lessons rule
- next-env.d.ts
- audio_core.py unit tests without Docker
- createCurriculumService
- placementService.test.ts
- 2026-09-29-curriculum-expansion-rulings.md
- createCertificateService
- buildPlacementService
- proxy.ts
- userScopeMigration.ts
- api/isolation.test.ts
- TrackLevelStructure.tsx
- catalogs.test.ts
- 2026-09-29-level-exams-rulings.md
- 1. Blocking findings
- world.ts
- Hosting NaDoch! on a home server
- mailService.ts
- passkey.test.ts
- InviteDialog.tsx
- auth.test.tsx
- createProgressService
- examSittingService.test.ts
- casesExam.ts
- worker.ts
- createAudioService
- userScopeGuard.test.ts
- routeGuards.test.ts
- UsersAdmin.test.tsx
- 2026-09-24-tutoring-section-design.md
- speechAvailability.ts
- build-icons.ts
- api/audio/[hash]/route.ts
- userScopeMigration.test.ts
- examContentService.test.ts
- FinishSignupForm.test.tsx
- clientIp.test.ts
- duplicateRows.ts
- SpeechProvider
- new/page.tsx
- QueuePage.test.tsx
- exerciseTypesMigration.test.ts
- AdminNav.tsx
- SignupForm.test.tsx
- 2026-09-29-design-pass-design.md
- smoke.sh
- teilSetService.test.ts
- scripts
- allowScripts
- MultipleChoiceFields
- 2026-09-29-accounts-hosting-rulings.md

## God Nodes (most connected - your core abstractions)
1. `getDb()` - 396 edges
2. `vitest` - 319 edges
3. `cn()` - 159 edges
4. `guardUser()` - 147 edges
5. `react` - 141 edges
6. `createDbClient()` - 134 edges
7. `CefrLevel` - 117 edges
8. `testUser` - 116 edges
9. `better-sqlite3` - 110 edges
10. `createProfileService()` - 100 edges

## Surprising Connections (you probably didn't know these)
- `spokenSetup()` --indirect_call--> `words()`  [INFERRED]
  lib/services/attemptService.test.ts → data/writing-anchors/anchors.test.ts
- `App icon SVG (D! speech bubble)` --semantically_similar_to--> `PWA icon 512`  [INFERRED] [semantically similar]
  app/icon.svg → public/icons/icon-512.png
- `NaDoch! logo (design source)` --semantically_similar_to--> `NaDoch! logo (public brand asset)`  [INFERRED] [semantically similar]
  docs/design/nadoch-logo.svg → public/brand/nadoch-logo.svg
- `jobStatus()` --calls--> `getDb()`  [EXTRACTED]
  app/api/admin/audio/routes.test.ts → lib/db/client.ts
- `seedMilestone()` --calls--> `getDb()`  [EXTRACTED]
  app/api/admin/curriculum/lessons/route.test.ts → lib/db/client.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Admin authentication flow (password auth addendum)** — docs_superpowers_plans_2026_09_20_cefr_frameworks_session_secret, docs_superpowers_plans_2026_09_20_cefr_frameworks_admin_auth_service, docs_superpowers_plans_2026_09_20_cefr_frameworks_admin_session_helper, docs_superpowers_plans_2026_09_20_cefr_frameworks_admin_auth_api_route, docs_superpowers_plans_2026_09_20_cefr_frameworks_admin_login_component [EXTRACTED 1.00]
- **Coded API errors to translated client text** — docs_superpowers_plans_2026_09_29_tutoring_phase2_practice_pool_error_codes, docs_superpowers_plans_2026_09_29_tutoring_phase2_practice_pool_errors_catalog, docs_superpowers_plans_2026_09_29_tutoring_phase2_practice_pool_use_api_error_text [EXTRACTED 1.00]
- **Provider adapters implementing common interface** — docs_superpowers_plans_2026_09_20_core_platform_anthropic, docs_superpowers_plans_2026_09_20_core_platform_openai, docs_superpowers_plans_2026_09_20_core_platform_gemini, docs_superpowers_plans_2026_09_20_core_platform_ollama, docs_superpowers_plans_2026_09_20_core_platform_adapter_iface [EXTRACTED 1.00]
- **Curriculum content query and browse pipeline** — docs_superpowers_plans_2026_09_20_cefr_frameworks_curriculum_schema, docs_superpowers_plans_2026_09_20_cefr_frameworks_curriculum_service, docs_superpowers_plans_2026_09_20_cefr_frameworks_curriculum_api_routes, docs_superpowers_plans_2026_09_20_cefr_frameworks_admin_curriculum_browse_ui, docs_superpowers_plans_2026_09_20_cefr_frameworks_seed_loader [EXTRACTED 1.00]
- **Focus mode: layout, shortcuts, sound, celebration** — docs_superpowers_plans_2026_09_29_design_pass_focus, docs_superpowers_plans_2026_09_29_design_pass_shortcuts, docs_superpowers_plans_2026_09_29_design_pass_sound, docs_superpowers_plans_2026_09_29_design_pass_celebration [EXTRACTED 1.00]
- **Lesson delete flow with dependency repair** — docs_superpowers_plans_2026_09_22_curriculum_admin_management_dependency_repair, docs_superpowers_plans_2026_09_22_curriculum_admin_management_lesson_delete_service, docs_superpowers_plans_2026_09_22_curriculum_admin_management_lesson_api_routes, docs_superpowers_plans_2026_09_22_curriculum_admin_management_delete_lesson_wizard [EXTRACTED 1.00]
- **Lesson create/edit flow** — docs_superpowers_plans_2026_09_22_curriculum_admin_management_lesson_editor_form, docs_superpowers_plans_2026_09_22_curriculum_admin_management_lesson_api_routes, docs_superpowers_plans_2026_09_22_curriculum_admin_management_lesson_admin_service, docs_superpowers_plans_2026_09_22_curriculum_admin_management_cycle_detection, docs_superpowers_plans_2026_09_22_curriculum_admin_management_placement_resolver, docs_superpowers_plans_2026_09_22_curriculum_admin_management_exercise_reconciliation [EXTRACTED 1.00]
- **Admin tooling** — docs_superpowers_plans_2026_09_24_tutoring_phase1a_levels_placement_admin_flashcard_violations, docs_superpowers_plans_2026_09_24_tutoring_phase1a_levels_placement_admin_export_downloads, docs_superpowers_plans_2026_09_24_tutoring_phase1a_levels_placement_admin_placement_exam_admin [EXTRACTED 1.00]
- **Level unlock model** — docs_superpowers_plans_2026_09_24_tutoring_phase1a_levels_placement_admin_levels_helpers, docs_superpowers_plans_2026_09_24_tutoring_phase1a_levels_placement_admin_profile_service, docs_superpowers_plans_2026_09_24_tutoring_phase1a_levels_placement_admin_unlock_service, docs_superpowers_plans_2026_09_24_tutoring_phase1a_levels_placement_admin_level_lock [EXTRACTED 1.00]
- **Placement test flow** — docs_superpowers_plans_2026_09_24_tutoring_phase1a_levels_placement_admin_placement_service, docs_superpowers_plans_2026_09_24_tutoring_phase1a_levels_placement_admin_placement_scoring, docs_superpowers_plans_2026_09_24_tutoring_phase1a_levels_placement_admin_placement_exam_format, docs_superpowers_plans_2026_09_24_tutoring_phase1a_levels_placement_admin_placement_api_routes, docs_superpowers_plans_2026_09_24_tutoring_phase1a_levels_placement_admin_placement_test_component [EXTRACTED 1.00]
- **Progress tables** — docs_superpowers_plans_2026_09_24_tutoring_phase1b_teaching_loop_lesson_attempts, docs_superpowers_plans_2026_09_24_tutoring_phase1b_teaching_loop_lesson_completions, docs_superpowers_plans_2026_09_24_tutoring_phase1b_teaching_loop_exercise_srs_state, docs_superpowers_plans_2026_09_24_tutoring_phase1b_teaching_loop_lesson_chat_messages [EXTRACTED 1.00]
- **Skill discovery workflow (leaderboard check, CLI search, quality verification)** — _agents_skills_find_skills_skill_skills_sh_leaderboard, _agents_skills_find_skills_skill_npx_skills_find, _agents_skills_find_skills_skill_quality_verification [EXTRACTED 1.00]
- **Speech sidecar endpoints** — speech_readme_render, speech_readme_transcribe, speech_readme_convert, speech_readme_health [EXTRACTED 1.00]
- **Teaching loop DB services** — docs_superpowers_plans_2026_09_24_tutoring_phase1b_teaching_loop_progressservice, docs_superpowers_plans_2026_09_24_tutoring_phase1b_teaching_loop_attemptservice, docs_superpowers_plans_2026_09_24_tutoring_phase1b_teaching_loop_lessonchatservice [EXTRACTED 1.00]
- **Teaching loop client components** — docs_superpowers_plans_2026_09_24_tutoring_phase1b_teaching_loop_exercise_card, docs_superpowers_plans_2026_09_24_tutoring_phase1b_teaching_loop_lesson_chat_panel, docs_superpowers_plans_2026_09_24_tutoring_phase1b_teaching_loop_lesson_page, docs_superpowers_plans_2026_09_24_tutoring_phase1b_teaching_loop_curriculum_tree, docs_superpowers_plans_2026_09_24_tutoring_phase1b_teaching_loop_queue_page [EXTRACTED 1.00]
- **AI-graded skill modules** — docs_superpowers_plans_2026_09_29_writing_lettergradingservice, docs_superpowers_plans_2026_09_29_speaking_plan, docs_superpowers_plans_2026_09_29_listening_plan [INFERRED 0.75]
- **Curriculum structuring flow** — docs_superpowers_specs_2026_09_29_curriculum_restructure_design_ranked_milestones, docs_superpowers_content_2026_09_29_milestone_regrouping_regrouping, docs_superpowers_specs_2026_09_29_bilingual_content_design_bilingual_model [INFERRED 0.75]
- **App icon set (same D! bubble mark)** — app_apple_icon, app_icon, public_icons_icon_192, public_icons_icon_512, public_icons_icon_maskable_512 [INFERRED 0.85]
- **Pure rules consumed by server gating** — docs_superpowers_plans_2026_09_29_curriculum_restructure_gating, docs_superpowers_plans_2026_09_29_curriculum_restructure_branch_layout, docs_superpowers_plans_2026_09_29_curriculum_restructure_testout_rules, docs_superpowers_plans_2026_09_29_curriculum_restructure_level_gating [INFERRED 0.85]
- **Curriculum coverage to concept links** — docs_superpowers_content_2026_09_29_curriculum_expansion_coverage, docs_superpowers_content_2026_09_29_curriculum_expansion_linkrules, docs_superpowers_content_2026_09_29_curriculum_expansion_links, docs_superpowers_content_2026_09_29_curriculum_expansion_issues [INFERRED 0.85]
- **Token foundation: theme.css, Tailwind, contrast test** — docs_superpowers_plans_2026_09_29_design_pass_tokens, docs_superpowers_plans_2026_09_29_design_pass_tailwind, docs_superpowers_plans_2026_09_29_design_pass_contrast, docs_superpowers_plans_2026_09_29_design_pass_theme [INFERRED 0.85]
- **Deck introduction and queue logic** — docs_superpowers_plans_2026_09_29_freestyle_deck_lemmakey, docs_superpowers_plans_2026_09_29_freestyle_selectintroductions, docs_superpowers_plans_2026_09_29_freestyle_deck_queue, docs_superpowers_plans_2026_09_29_freestyle_deckservice [INFERRED 0.85]
- **Practice batch serve and grade flow** — docs_superpowers_plans_2026_09_29_tutoring_phase2_practice_pool_practice_service, docs_superpowers_plans_2026_09_29_tutoring_phase2_practice_pool_practice_types, docs_superpowers_plans_2026_09_29_tutoring_phase2_practice_pool_practice_generation, docs_superpowers_plans_2026_09_29_tutoring_phase2_practice_pool_exercise_grading, docs_superpowers_plans_2026_09_29_tutoring_phase2_practice_pool_practice_routes, docs_superpowers_plans_2026_09_29_tutoring_phase2_practice_pool_practice_run [INFERRED 0.85]
- **Reading exam engine** — docs_superpowers_plans_2026_09_29_reading_exam_format, docs_superpowers_plans_2026_09_29_reading_task_types, docs_superpowers_plans_2026_09_29_reading_teilsetservice, docs_superpowers_plans_2026_09_29_reading_exampracticeservice, docs_superpowers_plans_2026_09_29_reading_timed_runner [INFERRED 0.85]
- **Skills CLI command surface (find / add / update / init)** — _agents_skills_find_skills_skill_skills_cli, _agents_skills_find_skills_skill_npx_skills_find, _agents_skills_find_skills_skill_npx_skills_add, _agents_skills_find_skills_skill_npx_skills_update, _agents_skills_find_skills_skill_npx_skills_init [INFERRED 0.85]
- **Speech sidecar stack (TTS, STT, provider)** — docs_superpowers_plans_2026_09_29_listening_piper_sidecar, docs_superpowers_plans_2026_09_29_speaking_transcribe, docs_superpowers_plans_2026_09_29_listening_speechprovider [INFERRED 0.85]
- **Test-out flow** — docs_superpowers_plans_2026_09_29_curriculum_restructure_testout_rules, lib_services_testoutservice, lib_services_testoutstatus, docs_superpowers_plans_2026_09_29_curriculum_restructure_testout_page [INFERRED 0.85]

## Communities (195 total, 15 thin omitted)

### Community 0 - "button.tsx"
Cohesion: 0.03
Nodes (126): dynamic, AdminLessonPage(), dynamic, dynamic, AdminTrackLevelPage(), dynamic, ExamPracticeAdminPage(), formatOptions() (+118 more)

### Community 1 - "react"
Cohesion: 0.06
Nodes (48): AuthCard(), Problem, PASSKEY_ONLY, Message, OtherSignIn(), Passkey, PasskeyCard(), ResendVerification() (+40 more)

### Community 2 - "ExerciseCard.tsx"
Cohesion: 0.05
Nodes (85): CardFace(), DeckReview(), Rating, RATINGS, DeckLimits(), WordSearch(), answeredCount(), Celebration() (+77 more)

### Community 3 - "PlacementTest"
Cohesion: 0.40
Nodes (3): PlacementTest(), applyState(), send()

### Community 4 - "teilSetService.ts"
Cohesion: 0.06
Nodes (68): DIR, ROOT, FORMAT_ID, readFormat(), buildTeilSetPrompt(), BundledSetFile, letterSetProblems(), parseTeilSetReply() (+60 more)

### Community 5 - "cn"
Cohesion: 0.04
Nodes (78): AudioPlayer(), SEEK_ACTIONS, setSeekHandlers(), UserMenu(), Heatmap(), shade(), FocusLayout(), DISC (+70 more)

### Community 6 - "adminGuard"
Cohesion: 0.05
Nodes (57): FlashcardViolationsPage(), { redirectMock, listMock }, AdminCurriculumPage(), { redirectMock, listTracksMock }, { mockRedirect }, dynamic, GET(), dynamic (+49 more)

### Community 7 - "better-sqlite3"
Cohesion: 0.08
Nodes (25): createAuthTables(), addAttempt(), oldDatabase(), createChatPracticeIndex(), createTablesIfMissing(), EXERCISE_TYPES, migrateBilingualColumns(), migrateChatPracticeColumn() (+17 more)

### Community 8 - "levels.ts"
Cohesion: 0.17
Nodes (16): selectIntroductions(), DIR, seeds, isLevelUnlocked(), raiseUnlockedLevel(), loadDefaultExam(), higherLevel(), isAtOrBelow() (+8 more)

### Community 9 - "exerciseGrading.ts"
Cohesion: 0.10
Nodes (29): FillBlankContent, MultipleChoiceContent, AttemptDeps, ExerciseGradeOutcome, ExerciseGradingDeps, GradableSpeechClip, gradeExerciseAnswer(), card (+21 more)

### Community 10 - "Tutoring Phase 1B Teaching Loop Plan"
Cohesion: 0.05
Nodes (68): ActiveProviderBanner translation, aiService (generateWithActiveProvider), Catalog parity test, Curriculum export service, Default placement exam (data/placement-exam.json), delayedResponse test helper, exerciseContentValidation, Admin export downloads (zip) (+60 more)

### Community 11 - "extract-wortlisten.ts"
Cohesion: 0.07
Nodes (57): drop(), feminineOf(), GOETHE, main(), ONE, OUT_DIR, Parsed, parseGoethe() (+49 more)

### Community 12 - "tutoringFixtures.ts"
Cohesion: 0.08
Nodes (40): oldDatabase(), setup(), GradeFreeText, GradeLetter, knew, letterContent, letterGrade(), letterSetup() (+32 more)

### Community 13 - "lessonDeleteService.ts"
Cohesion: 0.11
Nodes (17): applyRepairAndDelete(), computeRepairPreview(), Placement, placementLookup(), RepairEdge, RepairPreview, assertPrerequisiteScope(), PlacedLesson (+9 more)

### Community 14 - "speechClipService.ts"
Cohesion: 0.10
Nodes (25): ClipRow, CODE, createSpeechClipMaintenance(), createSpeechClipService(), assertScopeOpen(), insert(), removeFile(), store() (+17 more)

### Community 15 - "PracticeError"
Cohesion: 0.12
Nodes (37): activeFormat(), insertAttempt(), listeningRunnable(), mockParts(), overview(), pick(), readiness(), requireSpeech() (+29 more)

### Community 16 - "closeDb"
Cohesion: 0.08
Nodes (43): addSessionAndVerification(), rawArchive(), sha(), dynamic, GET(), POST(), addJob(), GET() (+35 more)

### Community 17 - "speaking.test.tsx"
Cohesion: 0.04
Nodes (39): FUNNEL_COMMAND, JSON_HEADERS, KEY1, KEY2, UNSET, ExamsAdminFormat, FORMATS, GEN (+31 more)

### Community 18 - "spokenPartService.ts"
Cohesion: 0.07
Nodes (42): ExamPart, ItemReview, MockRun, OralMockRun, ReadinessView, SpokenRunView, SpokenState, SpokenTurnView (+34 more)

### Community 19 - "speechProvider.ts"
Cohesion: 0.09
Nodes (48): adminError(), readJsonObject(), dynamic, GET(), normalisedBaseUrl(), POST(), PUT(), settings() (+40 more)

### Community 20 - "level-exam/routes.test.ts"
Cohesion: 0.17
Nodes (32): dynamic, POST(), badRequest(), isId(), readBody(), respond(), SittingCtx, sittingIdOf() (+24 more)

### Community 21 - "audioService.ts"
Cohesion: 0.18
Nodes (16): audioDir(), audioPath(), deleteAudio(), hasAudio(), listAudioFiles(), readAudio(), writeAudio(), AudioService (+8 more)

### Community 22 - "createProfileService"
Cohesion: 0.03
Nodes (82): dynamic, GET(), PATCH(), dynamic, GET(), Item, seed(), issueB1() (+74 more)

### Community 23 - "CefrLevel"
Cohesion: 0.08
Nodes (45): dynamic, LinkedLessonOffer, LessonEditorInitialValues, SetupData, Lesson, LessonPrerequisite, LessonTrackOverride, Milestone (+37 more)

### Community 24 - "db"
Cohesion: 0.11
Nodes (60): db(), clock(), ExamError, loadExamNode(), milestonesComplete(), nadochOpenedByOtherTrack(), sittingSummaries(), explain() (+52 more)

### Community 25 - "freestyleService.ts"
Cohesion: 0.08
Nodes (61): extractJsonObject(), correction, ARTICLE_WORDS, buildArticlePrompt(), buildConversationPrompt(), buildDrillPrompt(), buildNormalizePrompt(), buildSummaryPrompt() (+53 more)

### Community 26 - "AppShell.tsx"
Cohesion: 0.05
Nodes (36): dynamic, inter, metadata, nunito, viewport, manifest(), ShellUser, DeckPage() (+28 more)

### Community 27 - "App-wide Design Pass Implementation Plan"
Cohesion: 0.10
Nodes (43): Provider adapter interface, Anthropic adapter, Server-side API routes (profile, providers, usage, backup, reset), App shell onboarding gate and provider failure banner, Backup export/import service, BYOK AI provider connections, Core global constraints (local-only, server-side only, four providers), Master key file and AES-256-GCM encryption (+35 more)

### Community 28 - "vitest"
Cohesion: 0.05
Nodes (27): NOTIFICATIONS_CHANGED, HASH, goetheStructure, telcStructure, ITEM, STRUCTURE, ITEMS, MESSAGES (+19 more)

### Community 29 - "gating.ts pure gating rules"
Cohesion: 0.11
Nodes (19): convert-seeds-v2.ts one-off script, gating.ts pure gating rules, lesson_completions source column / milestone_testouts table, migrateToMilestoneOnlyStructure migration, Difficulty-ranked hard-gated milestones, Move to... lesson milestone route, Tutoring Phase 2 practice pool precondition, Curriculum Restructure Implementation Plan (+11 more)

### Community 30 - "DependencyDiagram.tsx"
Cohesion: 0.20
Nodes (8): DependencyDiagram(), DiagramEdge, DiagramEntry, DiagramLesson, structure, BranchNode, computeBranchLayout(), layout()

### Community 31 - "curriculumStructureService.ts"
Cohesion: 0.14
Nodes (22): PlacementMode, resolvePlacement(), randomSuffix(), ensureUnsortedExists(), unsortedMilestoneId(), MilestoneTexts, getTrackStructure(), rowToMilestone() (+14 more)

### Community 32 - "curriculumSeedLoader.ts"
Cohesion: 0.09
Nodes (27): CheckState, CONTENT_CHECK_INTERVAL_MS, ContentCheckDeps, ContentCheckResult, contentIssues(), info(), parseList(), readState() (+19 more)

### Community 33 - "client.ts"
Cohesion: 0.07
Nodes (33): dynamic, GET(), one(), dynamic, GET(), DELETE(), dynamic, dynamic (+25 more)

### Community 34 - "testOutStatus.ts"
Cohesion: 0.13
Nodes (20): branchLayout.ts branch layout, CurriculumTree UI, DependencyDiagram bands, audioReady(), eligibleCandidates(), testOutStatusFor(), TreeMilestone, cooldownEndsAt() (+12 more)

### Community 35 - "audio_core.py"
Cohesion: 0.07
Nodes (37): Cancelled, Event, Ffmpeg, check_cancelled(), check_pcm(), chime_args(), concat_list(), convert() (+29 more)

### Community 36 - "merge-exams.ts"
Cohesion: 0.15
Nodes (19): canonical(), examTexts(), listDirs(), listJson(), main(), mergeExams(), MergeExamsOptions, normalize() (+11 more)

### Community 37 - "auth.ts"
Cohesion: 0.06
Nodes (56): dynamic, GET(), POST(), dynamic, GET(), appUrl(), isProduction(), Auth (+48 more)

### Community 38 - "signupHarness.ts"
Cohesion: 0.07
Nodes (58): dynamic, POST(), STATUS, BEN, post(), inviteError(), signUp(), SignupError (+50 more)

### Community 39 - "Curriculum Admin Management (Phase 1) Implementation Plan"
Cohesion: 0.11
Nodes (36): Admin session gate (isAdminSessionValid, JSON 401), Concept-link API routes, ConceptLinkSection and Edit/Clone wiring, Concept-link service, Concept-links connect different tracks at same level only, Milestone/section structure service, wouldCreateCycle cycle detection, Data-preserving schema migration rule (+28 more)

### Community 40 - "examSittingService.ts"
Cohesion: 0.06
Nodes (41): ExamBlock, BLOCK_ORDER, BlockId, blockResult, chooseExam(), EXAM_COOLDOWN_HOURS, ExamCandidate, FOCUS_MISTAKES (+33 more)

### Community 41 - "errorBody"
Cohesion: 0.07
Nodes (40): dynamic, GET(), dynamic, GET(), CertificateCtx, certificates(), readLogoPng(), dynamic (+32 more)

### Community 42 - "guardUser"
Cohesion: 0.09
Nodes (44): dynamic, POST(), dynamic, POST(), dynamic, POST(), dynamic, GET() (+36 more)

### Community 43 - "deckService.ts"
Cohesion: 0.09
Nodes (42): deckRemaining(), selectDeckDue(), lemmaKey(), nounHasArticle(), DroppedEntry, FIELDS, formatWordListFile(), lowerLevels() (+34 more)

### Community 44 - "lessonChatService.ts"
Cohesion: 0.13
Nodes (27): Exercise, ChatMessage, ExerciseRow, ChatError, ChatErrorKind, createLessonChatService(), exerciseContext(), getThread() (+19 more)

### Community 45 - "backupService.ts"
Cohesion: 0.11
Nodes (31): isAudioFileName(), BackupEnvelope, BackupSizeOptions, BackupTooLargeError, base64Length(), clearSpeech(), createBackupStream(), decodedLength() (+23 more)

### Community 46 - "formats.ts"
Cohesion: 0.06
Nodes (56): IDS, LEVELS, DIR, files, DIR, files, words(), DIR() (+48 more)

### Community 47 - "createNotificationService"
Cohesion: 0.07
Nodes (31): generateWithActiveProvider(), request, input, UserMailer, AdminNotification, countIn(), createNotificationService(), email() (+23 more)

### Community 48 - "providers/types.ts"
Cohesion: 0.15
Nodes (15): createAnthropicAdapter(), KNOWN_MODELS, createGeminiAdapter(), createOllamaAdapter(), createOpenAIAdapter(), getAdapter(), FetchLike, GenerateTextParams (+7 more)

### Community 49 - "getDb"
Cohesion: 0.07
Nodes (38): DELETE(), dynamic, GET(), PATCH(), dynamic, POST(), attemptRow(), dynamic (+30 more)

### Community 50 - "practiceService"
Cohesion: 0.08
Nodes (31): Admin practice API routes, Admin practice review page and pool section, attemptService, Batch of 5 exercises served one at a time, Chat load retry, Curriculum export and seed loader practice list, errorCodes (ErrorCode, errorBody), errors message namespace (+23 more)

### Community 51 - "createErrorLogService"
Cohesion: 0.67
Nodes (6): createErrorLogService(), anyLessonFor(), bestLesson(), lessonFor(), topMistakeItems(), topMistakes()

### Community 52 - "SpeechError"
Cohesion: 0.10
Nodes (28): exception_handler, get, PiperVoice, post, Request, check_whisper_model(), parse_render_body(), parse_render_request() (+20 more)

### Community 53 - "levelExam.test.tsx"
Cohesion: 0.13
Nodes (23): failed(), Handler, page(), { pushMock }, routes(), stubFetch(), at(), blockState() (+15 more)

### Community 54 - "renderWithIntl.tsx"
Cohesion: 0.10
Nodes (19): PROFILE, { refreshMock }, DashboardPage(), days, VIEW, Preferences, PreferencesContext, PreferencesProvider() (+11 more)

### Community 55 - "createPlacementService"
Cohesion: 0.12
Nodes (24): dynamic, PlacementExamAdminPage(), dynamic, formatFrom(), GET(), PUT(), put(), dynamic (+16 more)

### Community 56 - "setupCode.ts"
Cohesion: 0.07
Nodes (49): dynamic, POST(), post(), exportArchive(), fileCode(), importArchive(), OWNER, setup() (+41 more)

### Community 57 - "examPracticeService.test.ts"
Cohesion: 0.12
Nodes (17): AudioGate, audioHashOf(), resolveAudioGate(), audioHash(), FILTERS, parseTranscript(), PAUSE_MS, RENDERER_VERSION (+9 more)

### Community 58 - "signup.ts"
Cohesion: 0.08
Nodes (38): dynamic, POST(), createPendingAccount(), finishPendingAccount(), Role, ROLES, completePendingSignup(), createTrusted() (+30 more)

### Community 59 - "freestyle/routes.test.ts"
Cohesion: 0.16
Nodes (20): dynamic, POST(), dynamic, POST(), dynamic, POST(), dynamic, GET() (+12 more)

### Community 60 - "createDbClient"
Cohesion: 0.05
Nodes (35): seed(), setup(), createDbClient(), setup(), addConnection(), setup(), realDb(), setup() (+27 more)

### Community 61 - "package.json"
Cohesion: 0.08
Nodes (24): name, private, version, @better-auth/passkey, clsx, @fontsource/nunito, jsdom, postcss (+16 more)

### Community 62 - "audio-content-checks.ts"
Cohesion: 0.12
Nodes (18): AudioCheckOptions, AudioCheckResult, audioContentProblems(), ENGLISH, MARKER_TEXT, MAYBE_PRINTED_AUDIO, MULTI_TEXT, normalize() (+10 more)

### Community 63 - "createTestOutService"
Cohesion: 0.41
Nodes (14): createTestOutService(), answer(), context(), currentStatus(), finish(), getExercise(), openAttempt(), pruned() (+6 more)

### Community 64 - "keys.ts"
Cohesion: 0.17
Nodes (21): input, getIssuerKeys(), IssuerKeys, newKey(), publicIssuerKeys(), publicOnly(), readStored(), rotateIssuerKey() (+13 more)

### Community 65 - "test_core.py"
Cohesion: 0.16
Nodes (13): fake_synth(), ogg_seconds(), opus_head(), Standard-library tests for audio_core: run with `cd speech && python3 -m…, A mono s16 sine tone as WAV bytes, built with ffmpeg so it has the given native…, Run ffmpeg into a real WAV file (a piped WAV has no length in its header) and…, S16: mixed 22.05 kHz and 16 kHz voices must join at the right speed., Decode ogg back to WAV with ffmpeg and measure it with the wave module. (+5 more)

### Community 66 - "attemptService.ts"
Cohesion: 0.11
Nodes (34): LessonCardInput, vocabularyCardContent(), AttemptError, AttemptErrorKind, AttemptService, createAttemptService(), assertDueInQueue(), assertLessonOpen() (+26 more)

### Community 67 - "localSpeechProvider.ts"
Cohesion: 0.14
Nodes (16): AudioFilter, createLocalSpeechProvider(), errorText(), MAX_CONVERT_BYTES, MAX_RENDER_BYTES, MAX_TRANSCRIBE_BYTES, parseTranscription(), post() (+8 more)

### Community 68 - "practiceService.ts"
Cohesion: 0.12
Nodes (19): DeckError, createPracticeService(), getPracticeLesson(), gradeAnswer(), rowToExercise(), serveBatch(), serveBatchNow(), DEFAULT_CODE (+11 more)

### Community 69 - "testOutService.ts"
Cohesion: 0.12
Nodes (28): ExerciseCardProps, Shown, Error codes lesson_locked, testout_unavailable, testout_cooldown, levelGating.ts service, Milestone test-out, TestOutPage UI, testOut.ts test-out rules, ParsedTranscript (+20 more)

### Community 70 - "Curriculum + Admin Auth SQLite Schema (9 tables)"
Cohesion: 0.10
Nodes (22): CEFR Lesson Content Authoring Prompt, Exercise Type Taxonomy (multiple_choice/fill_blank/flashcard/free_text), /admin/curriculum browse UI, /api/curriculum/* read-only routes, Curriculum + Admin Auth SQLite Schema (9 tables), curriculumService (listTracks/getTrackStructure/getLesson/getExercises), Three-phase AI curriculum generation pipeline (deleted), Rationale: self-generated A1 pilot content rejected, replaced by hand-authored YAML import (+14 more)

### Community 71 - "ReadingTaskFields.tsx"
Cohesion: 0.08
Nodes (30): AudioQuestionsFields(), Question, blankGap(), ChoiceQuestion, ClozeFields(), ClozeGap, GapMode, letterOf() (+22 more)

### Community 72 - "Bilingual Content Implementation Plan"
Cohesion: 0.13
Nodes (18): telc B1 coverage matrix, Tested German never translated, Per-lesson en/de toggle, LocalizedText {en,de} domain type, Bilingual Content Implementation Plan, Seed format v3 (German fields), Generalized coverage test, Level inventories per level (+10 more)

### Community 73 - "devDependencies"
Cohesion: 0.09
Nodes (22): devDependencies, @fontsource/nunito, jsdom, opentype.js, postcss, sharp, tailwindcss, @tailwindcss/postcss (+14 more)

### Community 74 - "FfmpegArgsTest"
Cohesion: 0.10
Nodes (5): skipIf, BuildGuardsTest, FfmpegArgsTest, skipUnless, VoiceManifestTest

### Community 75 - "ServerTest"
Cohesion: 0.15
Nodes (5): ogg_seconds(), skipUnless, HTTP tests for the sidecar. They need FastAPI, httpx, Piper and the voice…, Render German speech, re-encode it as a browser would record it, and transcribe…, ServerTest

### Community 76 - "TeilReview.tsx"
Cohesion: 0.09
Nodes (23): evidenceSpans(), Span, TRANSCRIPT, TranscriptReveal(), AskAbout(), itemLabel(), ItemsReview(), LetterReview() (+15 more)

### Community 77 - "README.md"
Cohesion: 0.11
Nodes (18): speech service (loopback 127.0.0.1:5002), Build, start and check, POST /convert endpoint (ffmpeg to ogg/opus), ffmpeg, GET /health endpoint, Piper German TTS, POST /render endpoint (Piper TTS, filters), Speech sidecar (+10 more)

### Community 78 - "Curriculum expansion: review summary"
Cohesion: 0.44
Nodes (20): 1. Coverage matrix, 2. New lessons, 3. Concept links added, 4. Notes, Curriculum expansion: review summary, generic A1, generic A2, generic B1 (+12 more)

### Community 79 - "examPracticeService.ts"
Cohesion: 0.08
Nodes (46): AudioAvailabilityDeps, ExamFormat, PracticeOverview, CODE, ExamErrorKind, STATUS, toExamErrorResponse(), AiRequest (+38 more)

### Community 80 - "credentials/[id]/route.ts"
Cohesion: 0.22
Nodes (12): publicHeaders(), readBadgePng(), Ctx, dynamic, GET(), bakePng(), Chunk, chunks() (+4 more)

### Community 81 - "curriculumExportService.test.ts"
Cohesion: 0.31
Nodes (7): createCurriculumExportService(), currentSeedVersion(), exportAll(), exportTrackLevel(), CurriculumExportError, seedFileName(), REPO_SEED_DIR

### Community 82 - "SettingsPage"
Cohesion: 0.18
Nodes (14): SettingsPage(), cancelRestore(), closeAddProvider(), handleAddProvider(), handleDelete(), handleImport(), handleProfileChange(), handleRetest() (+6 more)

### Community 83 - "Freestyle and Vocabulary Deck Implementation Plan"
Cohesion: 0.19
Nodes (18): AI JSON helper (lib/ai/json.ts), attemptService / testOutService, lemmaKey (lemma_key dedupe), Deck queue (selectDeckDue, deckRemaining), deckService, extract-wortlisten script, Freestyle hub, freestyleService (+10 more)

### Community 84 - ".ffmpeg"
Cohesion: 0.13
Nodes (7): decode_for_transcription(), Decode an uploaded recording (any container on the /convert allow-list, file…, Decode an upload to PCM. Like `convert`, it goes through a temp file, not a…, transcribe_args(), The pipeline's ffmpeg calls, recorded without running ffmpeg., RenderCancellationTest, RenderWithFakeFfmpegTest

### Community 85 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 86 - "legalService.ts"
Cohesion: 0.13
Nodes (24): dynamic, GET(), PUT(), put(), dynamic, ImpressumPage(), dynamic, PrivacyPage() (+16 more)

### Community 87 - "components.json"
Cohesion: 0.11
Nodes (17): aliases, components, hooks, lib, ui, utils, iconLibrary, rsc (+9 more)

### Community 88 - "LocalizedText"
Cohesion: 0.05
Nodes (70): GRADE, TWO_TASKS, FlashcardContent, FreeTextContent, isNeverReviewedType(), LessonConceptLink, LessonPlacement, NEVER_REVIEWED_SQL (+62 more)

### Community 89 - "renderWithIntl"
Cohesion: 0.05
Nodes (21): client, KEY, VerifyEmail(), HomeIntro(), connectSuccessfully(), { pushMock, refreshMock }, PROFILE, { refreshMock } (+13 more)

### Community 90 - "errorLogService.ts"
Cohesion: 0.11
Nodes (24): trimSnippet(), ErrorCategory, escapeRe(), IDS, keywordMatches(), keywordRes, normalizeCategory(), TAXONOMY (+16 more)

### Community 91 - "merge-teil-sets.ts"
Cohesion: 0.26
Nodes (16): transcriptHashOf(), bundledAudioHashes(), canonical(), existingSets(), EXPECTED_LISTENING_ITEMS, letterTotals(), letterWarnings(), listeningTotals() (+8 more)

### Community 92 - "memoryStore.ts"
Cohesion: 0.24
Nodes (7): createMemoryStore(), getEntity(), queryEntities(), MemoryEntity, MemoryStore, Row, rowToEntity()

### Community 93 - "lessonAdminService.ts"
Cohesion: 0.12
Nodes (23): wouldCreateCycle(), ExerciseInput, reconcileExercises(), PlacementInput, EXERCISE_TYPES, hasInstruction(), instructionProblems(), isNonEmptyString() (+15 more)

### Community 94 - "dependencies"
Cohesion: 0.09
Nodes (22): dependencies, better-auth, @better-auth/passkey, better-sqlite3, class-variance-authority, clsx, fflate, jose (+14 more)

### Community 95 - "levelGating.ts"
Cohesion: 0.10
Nodes (27): DIR, files, seeds, GatingMilestone, lessonLock, LevelGating, loadDoneState(), loadLevelGating() (+19 more)

### Community 96 - "Speaking Module Plan"
Cohesion: 0.10
Nodes (26): NaDoch! PDF certificates, examSittingService, Gated formal level exam, Open Badge 3.0 credentials, Level Exams Plan, unlockService exam condition, Admin notifications and SMTP email, audio_jobs queue worker (+18 more)

### Community 97 - "merge-lesson-exercises.ts"
Cohesion: 0.25
Nodes (13): englishWords(), maybePrintsAudio(), printsAudio(), strings(), canonical(), main(), mergeLessonExercises(), MergeOptions (+5 more)

### Community 98 - "verifyPage.ts"
Cohesion: 0.17
Nodes (19): isCertificateId(), storedCredential(), Ctx, dynamic, GET(), html(), LOGO_SVG, credentialId() (+11 more)

### Community 99 - "letterGradingService.ts"
Cohesion: 0.11
Nodes (26): taxonomyIds(), ErrorSource, generateParsed(), AnchorPart, anchorsOf(), gradeLessonLetter(), gradeLetter(), lastLetterPart() (+18 more)

### Community 100 - "Find Skills (skill)"
Cohesion: 0.21
Nodes (12): anthropics/skills, ComposioHQ/awesome-claude-skills, Find Skills (skill), Microsoft (official source), npx skills add <package>, npx skills find [query] [--owner <owner>], npx skills init, npx skills update (+4 more)

### Community 103 - "TestOutPage.test.tsx"
Cohesion: 0.20
Nodes (8): push, Q1, Q2, RESULT, TestOutPage(), loadState(), startOrResume(), base()

### Community 104 - "Reading Module and Teil Engine Implementation Plan"
Cohesion: 0.35
Nodes (11): Double submit idempotence, Exam practice admin authoring, ExamFormat (formats.ts, formatProblems), 15 exam formats data, examPracticeService, Freestyle exam practice screen, Reading Module and Teil Engine Implementation Plan, Readiness (last 5 attempts vs 60%) (+3 more)

### Community 105 - "curriculumCoverage.test.ts"
Cohesion: 0.16
Nodes (12): cases, Coverage, Exercise, inventories, InventoryItem, KIND_PREFIX, read(), readText() (+4 more)

### Community 106 - "speech.test.tsx"
Cohesion: 0.18
Nodes (5): FakeRecorder, RESULT, trackStop, MAX_SECONDS, SPEECH_LIMIT_SECONDS

### Community 107 - "2026-09-29-curriculum-expansion.md"
Cohesion: 0.33
Nodes (10): Bank cloze ambiguity fixes in final review, Coverage matrix per track+level (inventory items and exam parts), Known issues and follow-ups, 354 new bilingual lessons, Levels A1-C1 (14 track+levels, telc B1 excluded), Concept-link rules (same level, identical item set, same skill, one new, no partials), Cross-track concept links (133 kept of 203 candidates), Release note: milestones re-lock for existing learners (+2 more)

### Community 108 - "Shared Teil engine"
Cohesion: 0.29
Nodes (12): Lesson pass rule (80/50), Task types: passage_questions, matching, cloze, Reading module design spec, Admin Teil set review and editor, Attempts and readiness card, Decisions 2026-09-29, Exam formats as data (15 track+levels), Freestyle exam practice and full mock (+4 more)

### Community 109 - "users/routes.test.ts"
Cohesion: 0.16
Nodes (22): Ctx, DELETE(), dynamic, dynamic, GET(), POST(), asOwner(), NO_STORE (+14 more)

### Community 110 - "2026-09-29-speaking-design.md"
Cohesion: 0.33
Nodes (8): Estimated pronunciation score, spoken_response lesson type, Tap-to-talk recording, faster-whisper transcription sidecar, Writing error log, Letter task type, AI rubric grading with anchors, Typing helpers

### Community 111 - "certificatePdf.ts"
Cohesion: 0.10
Nodes (23): createFontSet(), Face, faces, FONT_DIR, fontFile(), Run, Subset, SUBSETS (+15 more)

### Community 112 - "SystemSettingsAdmin.test.tsx"
Cohesion: 0.22
Nodes (3): NoResizeObserver, SPEECH, STORED

### Community 113 - "badgeRoutes.ts"
Cohesion: 0.21
Nodes (13): Ctx, dynamic, GET(), baseUrl(), json(), NO_STORE, notFound(), dynamic (+5 more)

### Community 114 - "themeTokens.test.ts"
Cohesion: 0.31
Nodes (6): channel(), contrastRatio(), luminance(), css, PAIRS, THEMES

### Community 115 - "practiceAdminService.ts"
Cohesion: 0.12
Nodes (27): ExerciseFormEntry, hasInstructionKey(), ExerciseContent, ExerciseType, flashcardRuleViolation(), createPracticeAdminService(), editContent(), getRow() (+19 more)

### Community 116 - "merge-teil-sets.test.ts"
Cohesion: 0.22
Nodes (4): EXPECTED_LETTER_SETS, EXPECTED_SPOKEN_SETS, NUM, REAL

### Community 118 - "NaDoch! brand identity: blue-teal bubble with orange exclamation"
Cohesion: 0.39
Nodes (8): Apple touch icon (D! bubble), App icon SVG (D! speech bubble), NaDoch! logo (design source), NaDoch! logo (public brand asset), NaDoch! brand identity: blue-teal bubble with orange exclamation, PWA icon 192, PWA icon 512, PWA maskable icon 512

### Community 119 - "ExamPracticeAdmin.test.tsx"
Cohesion: 0.25
Nodes (4): FORMATS, POOL, SET, STARTER

### Community 120 - "TrackLevelStructure"
Cohesion: 0.50
Nodes (7): errorOf(), TrackLevelStructure(), createMilestone(), deleteMilestone(), load(), moveLesson(), saveMilestone()

### Community 121 - "Concept links"
Cohesion: 0.25
Nodes (8): A1 links (22), A2 links (16), B1 links (24), B2 links (32), C1 links (39), Concept links, Known issues / follow-ups, Overview

### Community 122 - "adminAuthService (password hash/verify, session tokens)"
Cohesion: 0.25
Nodes (8): /api/admin/auth route, adminAuthService (password hash/verify, session tokens), AdminLogin component, isAdminSessionValid / requireAdminSession, loadOrCreateSessionSecret, Password-only admin authentication addendum to Core, Freestyle practice mode (scored, excluded from concept-mastery tracking), memory_store generic structured memory table

### Community 123 - "merge-lesson-exercises.test.ts"
Cohesion: 0.24
Nodes (7): save(), draft(), exercisesOf(), passage, run(), seed(), seedPath()

### Community 124 - "userAdminService.ts"
Cohesion: 0.16
Nodes (24): DELETE(), dynamic, GET(), json(), NO_STORE, del(), isRole(), deleteUser() (+16 more)

### Community 125 - "OnboardingWizard"
Cohesion: 0.38
Nodes (5): OnboardingWizard(), finishOnboarding(), handleConnectAndTest(), loadModels(), skipPlacement()

### Community 126 - "Accounts & Hosting Plan"
Cohesion: 0.33
Nodes (7): Better Auth, BYOK per user, Data rights and legal pages, Docker Compose + Tailscale + Litestream deployment, Table-driven isolation test, Per-user data migration (user_id), Accounts & Hosting Plan

### Community 129 - "admin/audio/routes.test.ts"
Cohesion: 0.12
Nodes (18): dynamic, ownedHash(), POST(), Props, PUT(), dynamic, POST(), jobStatus() (+10 more)

### Community 130 - "certificateService.ts"
Cohesion: 0.10
Nodes (29): Achievement, achievementId(), buildAchievement(), buildCredential(), CONTEXTS, fullKid(), issuerId(), issuerProfile() (+21 more)

### Community 131 - "useApiErrorText"
Cohesion: 0.05
Nodes (48): AddWord(), LimitField(), ChatThread(), Props, EndSession(), FreestyleHub(), ICONS, NEEDS_AI() (+40 more)

### Community 132 - "2026-09-29-accounts-hosting-design.md"
Cohesion: 0.53
Nodes (5): Better Auth accounts, Per-user BYOK keys, Launch checklist, SQLite + Litestream hosting, Tailscale access

### Community 134 - "1. Blocking findings"
Cohesion: 0.10
Nodes (19): 1. Blocking findings, 2. Smaller findings, 3. Scan tables, 4. Implementation notes for implementers, 5. Decisions only the user can make, 6. Task 10 volume estimate, 7. The plan's test mandates, (a) Pairs of tasks that share a file or an interface (+11 more)

### Community 135 - "next.config.js"
Cohesion: 0.40
Nodes (3): createNextIntlPlugin, nextConfig, withNextIntl

### Community 136 - "createDeckService"
Cohesion: 0.14
Nodes (27): migrateFlashcardReviewsToDeck(), activate(), activateItem(), DeckItemRef, DeckOwner, findItem(), findItemByKey(), insertDeckSrs() (+19 more)

### Community 137 - "placementService.ts"
Cohesion: 0.18
Nodes (15): BestRow, DEFAULT_CODE, PlacementErrorKind, PlacementExamSource, PlacementService, SessionRow, PlacementQuestionType, PlacementStopReason (+7 more)

### Community 138 - "Kanban project board"
Cohesion: 0.50
Nodes (4): Kanban project board, Done column, Not started column, Ready to build column

### Community 139 - "TaskInputs.tsx"
Cohesion: 0.06
Nodes (56): RunnerHeader(), AudioMode, Cloze(), emptyAnswer(), letterOf(), Matching(), Props, TaskInputs() (+48 more)

### Community 140 - "accountService.test.ts"
Cohesion: 0.13
Nodes (20): PER_USER_TABLES, PerUserTable, db(), SEEDED, twoUsers(), DESCRIBE, exportUserData(), EXTRA (+12 more)

### Community 141 - "AudioActions"
Cohesion: 0.21
Nodes (11): AudioActions(), regenerate(), run(), upload(), describe(), errorOf(), PlacementExamAdmin(), upload() (+3 more)

### Community 147 - "createCurriculumService"
Cohesion: 0.22
Nodes (5): createCurriculumService(), getExercises(), getLesson(), rowToExercise(), rowToLesson()

### Community 148 - "placementService.test.ts"
Cohesion: 0.36
Nodes (8): reworded(), QuestionRow, answerInOrder(), twoUsers(), PlacementQuestion, rightAnswer(), smallPlacementExam(), wrongAnswer()

### Community 150 - "createCertificateService"
Cohesion: 0.21
Nodes (17): dynamic, examHistory, ExamHistoryCertificate, ExamHistorySitting, getAny(), listAll(), createCertificateService(), byLevel() (+9 more)

### Community 151 - "buildPlacementService"
Cohesion: 0.14
Nodes (26): buildPlacementService(), answer(), finish(), getBestResult(), getExam(), getSession(), gradeAnswer(), isBetterResult() (+18 more)

### Community 152 - "proxy.ts"
Cohesion: 0.15
Nodes (19): FUNNEL_HEADER, funnelGuard(), isPublicBadgePath(), hasDotSegment(), isApi(), isAuthApiPath(), isPublic(), isStatic() (+11 more)

### Community 153 - "userScopeMigration.ts"
Cohesion: 0.19
Nodes (21): assignUnownedRows(), FRESH_USER_ID_COLUMN, PARENTS, USER_ID_COLUMN, checkForeignKeys(), dropSingletonId(), earliestOwner(), enforceUserIdNotNull() (+13 more)

### Community 154 - "api/isolation.test.ts"
Cohesion: 0.11
Nodes (19): FILES, USER_CASES, CallResult, callRoute(), exportedMethods(), Handler, loadRoute(), METHODS (+11 more)

### Community 155 - "TrackLevelStructure.tsx"
Cohesion: 0.18
Nodes (16): StructureEntry, StructureLesson, Phase, SummaryList(), WordResult, AlertDialog(), AlertDialogAction(), AlertDialogCancel() (+8 more)

### Community 158 - "1. Blocking findings"
Cohesion: 0.09
Nodes (21): 1. Blocking findings, 2. Smaller findings, 3. Scan tables, 3a. Pairs of tasks that share a file or interface, 3b. Does each task's text agree with itself?, 4. Implementation notes, 5. Decisions only the user can make, 6. The plan's test mandates, and tests that would assert nothing (+13 more)

### Community 159 - "world.ts"
Cohesion: 0.20
Nodes (16): Method, RouteCall, Ids, queueAiReply(), MARKERS, actAs(), SignedInUser, signUpAndSignIn() (+8 more)

### Community 160 - "Hosting NaDoch! on a home server"
Cohesion: 0.10
Nodes (19): 1. Tailscale setup (once), 2. `.env`, 3. Moving your existing data (optional, before the first start), 4. First run and `/setup`, `APP_URL`, Backups, Checking an image without Tailscale, Client IPs and rate limits (+11 more)

### Community 161 - "mailService.ts"
Cohesion: 0.17
Nodes (16): dynamic, VerifyEmailPage(), VerifyState, clearSmtpSettings(), isAddress(), isEmailSetUp(), readSmtpSettings(), readSmtpSettingsForDisplay() (+8 more)

### Community 162 - "passkey.test.ts"
Cohesion: 0.19
Nodes (13): call(), header(), Jar, keep(), register(), sessionEmail(), signedIn(), signInWith() (+5 more)

### Community 163 - "InviteDialog.tsx"
Cohesion: 0.14
Nodes (10): Created, EXTRA_ROLES, InviteDialog(), Dialog(), DialogContent(), DialogDescription(), DialogFooter(), DialogHeader() (+2 more)

### Community 164 - "auth.test.tsx"
Cohesion: 0.12
Nodes (14): fill(), fillAll(), getSession, refresh, replace, signInEmail, ALL, client (+6 more)

### Community 165 - "createProgressService"
Cohesion: 0.18
Nodes (12): examPassed(), isClearedInAnyTrack(), recordClearance(), twoUsers(), createContentText(), createDashboardService(), setup(), createProgressService() (+4 more)

### Community 166 - "examSittingService.test.ts"
Cohesion: 0.18
Nodes (13): closeDueSittings(), DueRow, forEachOwned(), retryGrading(), serviceOf(), SweepDeps, ExamSittingService, ANCHORS (+5 more)

### Community 167 - "casesExam.ts"
Cohesion: 0.16
Nodes (14): ACCOUNT_CASES, ben, ben, conversation, EXAM_CASES, matching, OGG, sit() (+6 more)

### Community 168 - "worker.ts"
Cohesion: 0.18
Nodes (11): register(), runHealthCheck(), CONTENT_TICK_MS, createTick(), HEALTH_TICK_MS, JOB_TICK_MS, startBackgroundWorker(), started (+3 more)

### Community 169 - "createAudioService"
Cohesion: 0.26
Nodes (12): isAudioHash(), createAudioService(), enqueueFromContent(), getOrRender(), markDone(), markFailed(), processPending(), regenerate() (+4 more)

### Community 170 - "userScopeGuard.test.ts"
Cohesion: 0.18
Nodes (11): ScopeAllowance, USER_SCOPE_ALLOWLIST, entryLabel(), evaluate(), Literal, normalize(), ROOT, scoped() (+3 more)

### Community 171 - "routeGuards.test.ts"
Cohesion: 0.15
Nodes (8): EITHER_ADMIN, FILES, Handler, METHODS, OWNER, PARAMS, PUBLIC, ROOT

### Community 172 - "UsersAdmin.test.tsx"
Cohesion: 0.14
Nodes (7): PAGES, PUBLIC, ROOT, calls, INVITE, OWNER, SAM

### Community 173 - "2026-09-24-tutoring-section-design.md"
Cohesion: 0.24
Nodes (10): Milestone regrouping (15 seeds, 3-4 milestones each), Freestyle mode outline, Lesson chat and Ask AI, Level unlocking (global hard lock), Placement test, SM-2 spaced repetition and Daily Queue, Tutoring teaching loop (lesson, exercises, grading), Branching tree layout (+2 more)

### Community 174 - "speechAvailability.ts"
Cohesion: 0.23
Nodes (8): createSpeechAvailability(), isUp(), record(), HEALTH_MEMO_MS, KEY, sharedSpeechAvailability(), SpeechAvailability, setup()

### Community 175 - "build-icons.ts"
Cohesion: 0.22
Nodes (12): opentype.js, sharp, d, font, iconSvg(), main(), nunito(), outline() (+4 more)

### Community 176 - "api/audio/[hash]/route.ts"
Cohesion: 0.27
Nodes (9): dynamic, etagOf(), GET(), matches(), BYTES, get(), HASH, statAudio() (+1 more)

### Community 177 - "userScopeMigration.test.ts"
Cohesion: 0.23
Nodes (7): SINGLETON_ID_DROPPED, finalKeys(), KEYS, keyShape(), sequences(), Snapshot, snapshotRows()

### Community 178 - "examContentService.test.ts"
Cohesion: 0.20
Nodes (8): allPartIds, dirs, examsDir(), REAL_DIR, replyByPart(), setup(), tempDir(), X1

### Community 179 - "FinishSignupForm.test.tsx"
Cohesion: 0.20
Nodes (4): dynamic, FinishSignupForm(), fetchMock, replace

### Community 180 - "clientIp.test.ts"
Cohesion: 0.31
Nodes (7): AUTH_IP_OPTIONS, CLIENT_IP_HEADER, clientIp(), isLoopback(), normalise(), signInFrom(), TRUSTED_PROXIES

### Community 181 - "duplicateRows.ts"
Cohesion: 0.42
Nodes (9): findTwin(), pkColumns(), q(), Reference, referencesTo(), removeDuplicateRows(), removeRow(), Row (+1 more)

### Community 182 - "SpeechProvider"
Cohesion: 0.20
Nodes (6): AudioServiceDeps, SpeechClipDeps, SpeechAvailabilityOptions, SpeechProvider, OGG, provider

### Community 183 - "new/page.tsx"
Cohesion: 0.22
Nodes (3): LessonCloneContent, LessonEditorForm(), trackStructureResponse

### Community 184 - "QueuePage.test.tsx"
Cohesion: 0.28
Nodes (8): QueuePage(), moveOn(), next(), skip(), OUTCOME, push, QUEUE, stubFetch()

### Community 185 - "exerciseTypesMigration.test.ts"
Cohesion: 0.22
Nodes (7): DDL, LISTENING_EXERCISES, LISTENING_PRACTICE, READING_EXERCISES, READING_PRACTICE, WRITING_EXERCISES, WRITING_PRACTICE

### Community 186 - "AdminNav.tsx"
Cohesion: 0.32
Nodes (7): activeHref(), AdminNav(), CONTENT, EITHER, ITEMS, OWNER, useUnread()

### Community 187 - "SignupForm.test.tsx"
Cohesion: 0.29
Nodes (5): fetchMock, fill(), fillAll(), refresh, replace

### Community 188 - "2026-09-29-design-pass-design.md"
Cohesion: 0.36
Nodes (6): NaDoch! brand and logo, Installable PWA, Theme tokens, Thumb-zone shell and navigation, NaDoch! certificate and Open Badge, Gated level exams

### Community 189 - "smoke.sh"
Cohesion: 0.43
Nodes (5): cleanup(), dc(), fail(), pass(), smoke.sh script

### Community 190 - "teilSetService.test.ts"
Cohesion: 0.33
Nodes (6): FIXTURE_SETS, fixtureDir(), fixtureDirs, setup(), starter, STARTER_ID

### Community 191 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, build, dev, start, start:prod, test

### Community 192 - "allowScripts"
Cohesion: 0.50
Nodes (4): allowScripts, better-sqlite3@13.0.3, esbuild@0.28.2, fsevents@2.3.3

## Ambiguous Edges - Review These
- `TRACKS / isTrack in levels.ts` → `en/de message catalogs parity`  [AMBIGUOUS]
  docs/superpowers/plans/2026-09-24-tutoring-phase1b-teaching-loop.md · relation: semantically_similar_to
- `BYOK provider adapter interface (Anthropic/OpenAI/Gemini/Ollama)` → `germanaitutor (project README)`  [AMBIGUOUS]
  README.md · relation: references

## Knowledge Gaps
- **1151 isolated node(s):** `dynamic`, `{ redirectMock, listMock }`, `dynamic`, `dynamic`, `{ redirectMock, listTracksMock }` (+1146 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1706 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **15 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **What is the exact relationship between `TRACKS / isTrack in levels.ts` and `en/de message catalogs parity`?**
  _Edge tagged AMBIGUOUS (relation: semantically_similar_to) - confidence is low._
- **What is the exact relationship between `BYOK provider adapter interface (Anthropic/OpenAI/Gemini/Ollama)` and `germanaitutor (project README)`?**
  _Edge tagged AMBIGUOUS (relation: references) - confidence is low._
- **Why does `vitest` connect `vitest` to `button.tsx`, `ExerciseCard.tsx`, `teilSetService.ts`, `adminGuard`, `better-sqlite3`, `levels.ts`, `exerciseGrading.ts`, `tutoringFixtures.ts`, `lessonDeleteService.ts`, `closeDb`, `speaking.test.tsx`, `spokenPartService.ts`, `speechProvider.ts`, `level-exam/routes.test.ts`, `audioService.ts`, `createProfileService`, `freestyleService.ts`, `AppShell.tsx`, `DependencyDiagram.tsx`, `curriculumStructureService.ts`, `curriculumSeedLoader.ts`, `client.ts`, `testOutStatus.ts`, `merge-exams.ts`, `auth.ts`, `signupHarness.ts`, `examSittingService.ts`, `errorBody`, `guardUser`, `deckService.ts`, `lessonChatService.ts`, `backupService.ts`, `formats.ts`, `createNotificationService`, `providers/types.ts`, `getDb`, `levelExam.test.tsx`, `renderWithIntl.tsx`, `createPlacementService`, `setupCode.ts`, `examPracticeService.test.ts`, `signup.ts`, `freestyle/routes.test.ts`, `createDbClient`, `package.json`, `audio-content-checks.ts`, `keys.ts`, `attemptService.ts`, `localSpeechProvider.ts`, `practiceService.ts`, `ReadingTaskFields.tsx`, `TeilReview.tsx`, `examPracticeService.ts`, `curriculumExportService.test.ts`, `legalService.ts`, `LocalizedText`, `renderWithIntl`, `errorLogService.ts`, `lessonAdminService.ts`, `levelGating.ts`, `verifyPage.ts`, `letterGradingService.ts`, `ActiveProviderBanner.test.tsx`, `LessonPage`, `TestOutPage.test.tsx`, `curriculumCoverage.test.ts`, `speech.test.tsx`, `users/routes.test.ts`, `SystemSettingsAdmin.test.tsx`, `themeTokens.test.ts`, `practiceAdminService.ts`, `merge-teil-sets.test.ts`, `ExamPracticeAdmin.test.tsx`, `merge-lesson-exercises.test.ts`, `userAdminService.ts`, `admin/audio/routes.test.ts`, `certificateService.ts`, `curriculumSeedLoader.test.ts`, `createDeckService`, `placementService.ts`, `TaskInputs.tsx`, `accountService.test.ts`, `createCurriculumService`, `placementService.test.ts`, `buildPlacementService`, `proxy.ts`, `userScopeMigration.ts`, `api/isolation.test.ts`, `catalogs.test.ts`, `mailService.ts`, `passkey.test.ts`, `auth.test.tsx`, `createProgressService`, `examSittingService.test.ts`, `worker.ts`, `userScopeGuard.test.ts`, `routeGuards.test.ts`, `UsersAdmin.test.tsx`, `speechAvailability.ts`, `api/audio/[hash]/route.ts`, `userScopeMigration.test.ts`, `examContentService.test.ts`, `FinishSignupForm.test.tsx`, `clientIp.test.ts`, `new/page.tsx`, `QueuePage.test.tsx`, `exerciseTypesMigration.test.ts`, `SignupForm.test.tsx`, `teilSetService.test.ts`?**
  _High betweenness centrality (0.187) - this node is a cross-community bridge._
- **Why does `better-sqlite3` connect `better-sqlite3` to `admin/audio/routes.test.ts`, `certificateService.ts`, `ExerciseCard.tsx`, `teilSetService.ts`, `createDeckService`, `placementService.ts`, `accountService.test.ts`, `lessonDeleteService.ts`, `speechClipService.ts`, `tutoringFixtures.ts`, `closeDb`, `spokenPartService.ts`, `speechProvider.ts`, `audioService.ts`, `createProfileService`, `createCertificateService`, `CefrLevel`, `userScopeMigration.ts`, `freestyleService.ts`, `curriculumStructureService.ts`, `curriculumSeedLoader.ts`, `client.ts`, `mailService.ts`, `testOutStatus.ts`, `world.ts`, `auth.ts`, `createProgressService`, `examSittingService.test.ts`, `worker.ts`, `examSittingService.ts`, `deckService.ts`, `lessonChatService.ts`, `backupService.ts`, `speechAvailability.ts`, `createNotificationService`, `userScopeMigration.test.ts`, `duplicateRows.ts`, `setupCode.ts`, `exerciseTypesMigration.test.ts`, `examPracticeService.test.ts`, `signup.ts`, `createDbClient`, `package.json`, `keys.ts`, `attemptService.ts`, `practiceService.ts`, `testOutService.ts`, `examPracticeService.ts`, `legalService.ts`, `errorLogService.ts`, `memoryStore.ts`, `lessonAdminService.ts`, `levelGating.ts`, `letterGradingService.ts`, `practiceAdminService.ts`, `userAdminService.ts`?**
  _High betweenness centrality (0.079) - this node is a cross-community bridge._
- **Why does `getDb()` connect `getDb` to `button.tsx`, `admin/audio/routes.test.ts`, `adminGuard`, `accountService.test.ts`, `closeDb`, `speechProvider.ts`, `level-exam/routes.test.ts`, `createCertificateService`, `createProfileService`, `db`, `api/isolation.test.ts`, `AppShell.tsx`, `world.ts`, `client.ts`, `mailService.ts`, `passkey.test.ts`, `auth.ts`, `signupHarness.ts`, `errorBody`, `guardUser`, `api/audio/[hash]/route.ts`, `clientIp.test.ts`, `createPlacementService`, `setupCode.ts`, `signup.ts`, `freestyle/routes.test.ts`, `createDbClient`, `legalService.ts`, `verifyPage.ts`, `users/routes.test.ts`, `badgeRoutes.ts`, `userAdminService.ts`?**
  _High betweenness centrality (0.074) - this node is a cross-community bridge._
- **What connects `dynamic`, `{ redirectMock, listMock }`, `dynamic` to the rest of the system?**
  _1151 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `button.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.027795768566493954 - nodes in this community are weakly interconnected._