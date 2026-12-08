# Graph Report - GermanLearner  (2026-12-08)

## Corpus Check
- 1133 files · ~2,243,603 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 4752 nodes · 15349 edges · 158 communities (145 shown, 12 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 413 edges (avg confidence: 0.84)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `7a6bb535`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- ExamPracticeAdmin.tsx
- react
- localizedText.ts
- ExerciseCard.tsx
- isAdminSessionValid
- cn
- teilSetService.ts
- client.ts
- placementExamFormat.ts
- taskTypes.ts
- Tutoring Phase 1B Teaching Loop Plan
- extract-wortlisten.ts
- tutoringFixtures.ts
- lessonDeleteService.ts
- speechClipService.ts
- examPracticeService.ts
- closeDb
- writing.test.tsx
- LocalizedText
- getDb
- errorBody
- audioService.ts
- createProfileService
- CefrLevel
- db
- freestyleService.ts
- app/layout.tsx
- App-wide Design Pass Implementation Plan
- delayedResponse
- 2026-09-24-tutoring-section-design.md
- vitest
- curriculumStructureService.ts
- curriculumSeedLoader.ts
- createConceptLinkService
- testOutService.ts
- audio_core.py
- teilSets.ts
- TaskInputs.tsx
- exam-practice/page.tsx
- Curriculum Admin Management (Phase 1) Implementation Plan
- examSittingService.ts
- levels.ts
- api/exam-practice/routes.test.ts
- deckService.ts
- lessonChatService.ts
- backupService.ts
- formats.ts
- createNotificationService
- providers/types.ts
- tutoring/routes.test.ts
- practiceService
- createErrorLogService
- SpeechError
- a11y.test.tsx
- renderWithIntl.tsx
- placement/routes.test.ts
- attemptService.ts
- audioQuestions.ts
- createPlacementService
- freestyle/routes.test.ts
- createFreestyleService
- package.json
- audio-content-checks.ts
- createTestOutService
- speechProvider.ts
- test_core.py
- createAttemptService
- speechAvailability.ts
- ErrorCode
- practiceService.ts
- Curriculum + Admin Auth SQLite Schema (9 tables)
- GermanTextarea.tsx
- Bilingual Content Implementation Plan
- devDependencies
- FfmpegArgsTest
- ServerTest
- TranscriptReveal.tsx
- README.md
- Curriculum expansion: review summary
- examContentService.ts
- badges/routes.test.ts
- export/routes.test.ts
- SettingsPage
- Freestyle and Vocabulary Deck Implementation Plan
- .ffmpeg
- compilerOptions
- [mode]/page.tsx
- components.json
- lessonAnswers.ts
- renderWithIntl
- letterGrading.ts
- merge-teil-sets.ts
- memoryStore.ts
- adminSession.ts
- dependencies
- better-sqlite3
- Speaking Module Plan
- merge-lesson-exercises.ts
- badgeRoutes.ts
- Listening Module Plan
- Find Skills (skill)
- app/page.tsx
- LessonPage
- TestOutPage.test.tsx
- Reading Module and Teil Engine Implementation Plan
- curriculumCoverage.test.ts
- speech.test.tsx
- 2026-09-29-curriculum-expansion.md
- Shared Teil engine
- aiService.ts
- 2026-09-29-speaking-design.md
- certificatePdf.ts
- SystemSettingsAdmin.test.tsx
- credential.ts
- themeTokens.test.ts
- admin/practice/routes.test.ts
- merge-teil-sets.test.ts
- RequestBodyTest
- NaDoch! brand identity: blue-teal bubble with orange exclamation
- ExamPracticeAdmin.test.tsx
- TrackLevelStructure
- Concept links
- adminAuthService (password hash/verify, session tokens)
- merge-lesson-exercises.test.ts
- createUnlockService
- OnboardingWizard
- Accounts & Hosting Plan
- ParseRenderRequestTest
- TranscribeHelpersTest
- admin/audio/[hash]/route.ts
- certificateService.ts
- FreestyleSession.tsx
- 2026-09-29-accounts-hosting-design.md
- curriculumSeedLoader.test.ts
- 1. Blocking findings
- next.config.js
- speaking.test.tsx
- placementService.ts
- Kanban project board
- WrittenSitting.tsx
- placement/page.tsx
- placement-exam/page.tsx
- build-logo.ts
- Flashcards only in vocabulary lessons rule
- next-env.d.ts
- audio_core.py unit tests without Docker
- createCurriculumService
- placementService.test.ts
- 2026-09-29-curriculum-expansion-rulings.md
- createCertificateService
- placementScoring.ts
- funnelGuard.test.ts
- flashcard-violations/route.ts
- notifications/page.tsx
- practice-review/page.tsx
- catalogs.test.ts
- 2026-09-29-level-exams-rulings.md

## God Nodes (most connected - your core abstractions)
1. `getDb()` - 293 edges
2. `vitest` - 268 edges
3. `cn()` - 157 edges
4. `react` - 127 edges
5. `CefrLevel` - 117 edges
6. `createDbClient()` - 116 edges
7. `createProfileService()` - 91 edges
8. `better-sqlite3` - 85 edges
9. `isAdminSessionValid()` - 81 edges
10. `LocalizedText` - 81 edges

## Surprising Connections (you probably didn't know these)
- `App icon SVG (D! speech bubble)` --semantically_similar_to--> `PWA icon 512`  [INFERRED] [semantically similar]
  app/icon.svg → public/icons/icon-512.png
- `NaDoch! logo (design source)` --semantically_similar_to--> `NaDoch! logo (public brand asset)`  [INFERRED] [semantically similar]
  docs/design/nadoch-logo.svg → public/brand/nadoch-logo.svg
- `NotificationsAdminPage()` --calls--> `isAdminSessionValid()`  [EXTRACTED]
  app/admin/notifications/page.tsx → lib/auth/adminSession.ts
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

## Communities (158 total, 12 thin omitted)

### Community 0 - "ExamPracticeAdmin.tsx"
Cohesion: 0.04
Nodes (105): dynamic, dynamic, dynamic, ExamsAdminPage(), BTN, FIELD_LABEL, FOCUS, HINT (+97 more)

### Community 1 - "react"
Cohesion: 0.06
Nodes (57): ExamHistoryCertificate, Filter, FILTERS, SEEK_ACTIONS, Logo(), MARKUP, DeckReview(), Rating (+49 more)

### Community 2 - "localizedText.ts"
Cohesion: 0.06
Nodes (62): itemLabel(), ItemsReview(), LetterReview(), percentOf(), TeilReview(), useCopyToFreestyle(), copy(), AssistantMessage (+54 more)

### Community 3 - "ExerciseCard.tsx"
Cohesion: 0.04
Nodes (62): CardFace(), LimitField(), answeredCount(), emptyAnswer(), TaskInputs(), AskAbout(), Tab, TeilRunner() (+54 more)

### Community 4 - "isAdminSessionValid"
Cohesion: 0.12
Nodes (21): AdminLessonPage(), dynamic, AdminTrackLevelPage(), dynamic, SystemSettingsAdminPage(), dynamic, PATCH(), patch() (+13 more)

### Community 5 - "cn"
Cohesion: 0.03
Nodes (77): activeHref(), AdminNav(), ITEMS, useUnread(), StructureEntry, StructureLesson, Heatmap(), shade() (+69 more)

### Community 6 - "teilSetService.ts"
Cohesion: 0.08
Nodes (57): dynamic, GET(), Ctx, DELETE(), dynamic, PATCH(), POST(), badRequest() (+49 more)

### Community 7 - "client.ts"
Cohesion: 0.05
Nodes (29): register(), seed(), setup(), createDbClient(), setup(), oldDatabase(), createChatPracticeIndex(), createTablesIfMissing() (+21 more)

### Community 8 - "placementExamFormat.ts"
Cohesion: 0.17
Nodes (15): dynamic, formatFrom(), GET(), PUT(), put(), DIR, seeds, loadDefaultExam() (+7 more)

### Community 9 - "taskTypes.ts"
Cohesion: 0.24
Nodes (12): reviewOf(), answerTexts(), cloze, matching, passage, correctTexts(), gradeTask(), itemCount() (+4 more)

### Community 10 - "Tutoring Phase 1B Teaching Loop Plan"
Cohesion: 0.05
Nodes (68): ActiveProviderBanner translation, aiService (generateWithActiveProvider), Catalog parity test, Curriculum export service, Default placement exam (data/placement-exam.json), delayedResponse test helper, exerciseContentValidation, Admin export downloads (zip) (+60 more)

### Community 11 - "extract-wortlisten.ts"
Cohesion: 0.07
Nodes (57): drop(), feminineOf(), GOETHE, main(), ONE, OUT_DIR, Parsed, parseGoethe() (+49 more)

### Community 12 - "tutoringFixtures.ts"
Cohesion: 0.07
Nodes (43): words(), DDL, LISTENING_EXERCISES, LISTENING_PRACTICE, oldDatabase(), READING_EXERCISES, READING_PRACTICE, WRITING_EXERCISES (+35 more)

### Community 13 - "lessonDeleteService.ts"
Cohesion: 0.10
Nodes (17): dynamic, GET(), DELETE(), dynamic, POST(), seedMilestone(), applyRepairAndDelete(), computeRepairPreview() (+9 more)

### Community 14 - "speechClipService.ts"
Cohesion: 0.07
Nodes (47): dynamic, GET(), badRequest(), respond(), clipRequest(), provider, RESULT, upload() (+39 more)

### Community 15 - "examPracticeService.ts"
Cohesion: 0.09
Nodes (61): MockRun, OralMockRun, createExamPracticeService(), activeFormat(), explain(), finish(), insertAttempt(), letterResult() (+53 more)

### Community 16 - "closeDb"
Cohesion: 0.07
Nodes (50): dynamic, GET(), POST(), addJob(), dynamic, POST(), dynamic, GET() (+42 more)

### Community 17 - "writing.test.tsx"
Cohesion: 0.05
Nodes (30): FUNNEL_COMMAND, JSON_HEADERS, KEY1, KEY2, UNSET, ExamsAdminFormat, FORMATS, GEN (+22 more)

### Community 18 - "LocalizedText"
Cohesion: 0.07
Nodes (57): ExamFormat, ExamPart, ItemReview, PracticeOverview, PracticeResult, ReadinessView, SpokenRunView, SpokenState (+49 more)

### Community 19 - "getDb"
Cohesion: 0.13
Nodes (37): adminError(), notAdmin(), readJsonObject(), unauthorized(), POST(), dynamic, POST(), POST() (+29 more)

### Community 20 - "errorBody"
Cohesion: 0.11
Nodes (42): CertificateCtx, certificates(), readLogoPng(), dynamic, GET(), dynamic, POST(), dynamic (+34 more)

### Community 21 - "audioService.ts"
Cohesion: 0.08
Nodes (40): jobStatus(), provider, uploadSpy, dynamic, etagOf(), GET(), matches(), BYTES (+32 more)

### Community 22 - "createProfileService"
Cohesion: 0.05
Nodes (39): dynamic, GET(), PATCH(), Dashboard(), dynamic, ExamPage(), { mockRedirect, mockNotFound, mockGetProfile }, dynamic (+31 more)

### Community 23 - "CefrLevel"
Cohesion: 0.06
Nodes (65): dynamic, dynamic, ExamHistorySitting, dynamic, Props, LinkedLessonOffer, ExerciseFormEntry, LessonCloneContent (+57 more)

### Community 24 - "db"
Cohesion: 0.14
Nodes (48): db(), clock(), ExamError, examSetId(), alreadySubmitted(), audioUnavailable(), createExamSittingService(), begin() (+40 more)

### Community 25 - "freestyleService.ts"
Cohesion: 0.11
Nodes (33): extractJsonObject(), correction, ARTICLE_WORDS, buildConversationPrompt(), buildNormalizePrompt(), buildSummaryPrompt(), buildWritingPrompt(), Built (+25 more)

### Community 26 - "app/layout.tsx"
Cohesion: 0.07
Nodes (27): dynamic, inter, metadata, nunito, RootLayout(), viewport, manifest(), ShellState() (+19 more)

### Community 27 - "App-wide Design Pass Implementation Plan"
Cohesion: 0.10
Nodes (43): Provider adapter interface, Anthropic adapter, Server-side API routes (profile, providers, usage, backup, reset), App shell onboarding gate and provider failure banner, Backup export/import service, BYOK AI provider connections, Core global constraints (local-only, server-side only, four providers), Master key file and AES-256-GCM encryption (+35 more)

### Community 28 - "delayedResponse"
Cohesion: 0.05
Nodes (23): NOTIFICATIONS_CHANGED, HASH, ITEM, DashboardPage(), days, VIEW, ITEMS, SUMMARY (+15 more)

### Community 29 - "2026-09-24-tutoring-section-design.md"
Cohesion: 0.07
Nodes (35): Milestone regrouping (15 seeds, 3-4 milestones each), convert-seeds-v2.ts one-off script, gating.ts pure gating rules, lesson_completions source column / milestone_testouts table, migrateToMilestoneOnlyStructure migration, Difficulty-ranked hard-gated milestones, Move to... lesson milestone route, Tutoring Phase 2 practice pool precondition (+27 more)

### Community 30 - "vitest"
Cohesion: 0.06
Nodes (18): AdminCurriculumPage(), { redirectMock, isAdminSessionValidMock, listTracksMock }, AdminLogin(), goetheStructure, telcStructure, structure, trackStructureResponse, MILESTONES (+10 more)

### Community 31 - "curriculumStructureService.ts"
Cohesion: 0.06
Nodes (45): DependencyDiagram(), DiagramEdge, DiagramEntry, DiagramLesson, wouldCreateCycle(), Placement, reconcileExercises(), PlacementMode (+37 more)

### Community 32 - "curriculumSeedLoader.ts"
Cohesion: 0.07
Nodes (38): CheckState, CONTENT_CHECK_INTERVAL_MS, ContentCheckDeps, ContentCheckResult, contentIssues(), parseList(), filled(), lessonTextProblems() (+30 more)

### Community 33 - "createConceptLinkService"
Cohesion: 0.20
Nodes (11): DELETE(), dynamic, dynamic, POST(), LessonConceptLink, canonicalPair(), ConceptLinkService, createConceptLinkService() (+3 more)

### Community 34 - "testOutService.ts"
Cohesion: 0.06
Nodes (36): dynamic, GET(), dynamic, GET(), branchLayout.ts branch layout, CurriculumTree UI, DependencyDiagram bands, Error codes lesson_locked, testout_unavailable, testout_cooldown (+28 more)

### Community 35 - "audio_core.py"
Cohesion: 0.07
Nodes (37): Cancelled, Event, Ffmpeg, check_cancelled(), check_pcm(), chime_args(), concat_list(), convert() (+29 more)

### Community 36 - "teilSets.ts"
Cohesion: 0.09
Nodes (31): DIR, ROOT, BundledSetFile, SHAPE, TeilSetContent, part, set, bundledIdPattern() (+23 more)

### Community 37 - "TaskInputs.tsx"
Cohesion: 0.08
Nodes (14): AudioPlayer(), setSeekHandlers(), AudioMode, Cloze(), letterOf(), Matching(), Props, TaskPane (+6 more)

### Community 38 - "exam-practice/page.tsx"
Cohesion: 0.28
Nodes (7): dynamic, ExamPracticeAdminPage(), formatOptions(), errorOf(), ExamPracticeAdmin(), act(), upload()

### Community 39 - "Curriculum Admin Management (Phase 1) Implementation Plan"
Cohesion: 0.11
Nodes (36): Admin session gate (isAdminSessionValid, JSON 401), Concept-link API routes, ConceptLinkSection and Edit/Clone wiring, Concept-link service, Concept-links connect different tracks at same level only, Milestone/section structure service, wouldCreateCycle cycle detection, Data-preserving schema migration rule (+28 more)

### Community 40 - "examSittingService.ts"
Cohesion: 0.07
Nodes (39): ExamBlock, BLOCK_ORDER, BlockId, blockResult, chooseExam(), EXAM_COOLDOWN_HOURS, ExamCandidate, FOCUS_MISTAKES (+31 more)

### Community 41 - "levels.ts"
Cohesion: 0.19
Nodes (17): dynamic, dynamic, GET(), STATUSES, dynamic, GET(), selectIntroductions(), PracticeReviewStatus (+9 more)

### Community 42 - "api/exam-practice/routes.test.ts"
Cohesion: 0.19
Nodes (22): dynamic, POST(), dynamic, POST(), dynamic, POST(), dynamic, GET() (+14 more)

### Community 43 - "deckService.ts"
Cohesion: 0.05
Nodes (71): dynamic, POST(), RATINGS, dynamic, GET(), dynamic, GET(), badRequest() (+63 more)

### Community 44 - "lessonChatService.ts"
Cohesion: 0.15
Nodes (22): dynamic, GET(), mapError(), POST(), post(), ChatError, ChatErrorKind, createLessonChatService() (+14 more)

### Community 45 - "backupService.ts"
Cohesion: 0.11
Nodes (30): isAudioFileName(), BackupEnvelope, BackupSizeOptions, BackupTooLargeError, base64Length(), clearSpeech(), createBackupStream(), decodedLength() (+22 more)

### Community 46 - "formats.ts"
Cohesion: 0.06
Nodes (71): IDS, LEVELS, DIR, files, DIR, files, DIR(), FORMAT_ID (+63 more)

### Community 47 - "createNotificationService"
Cohesion: 0.06
Nodes (47): info(), readState(), runContentCheck(), runHealthCheck(), CONTENT_TICK_MS, createTick(), HEALTH_TICK_MS, JOB_TICK_MS (+39 more)

### Community 48 - "providers/types.ts"
Cohesion: 0.10
Nodes (23): createAnthropicAdapter(), KNOWN_MODELS, createGeminiAdapter(), createOllamaAdapter(), createOpenAIAdapter(), getAdapter(), ChatMessage, FetchLike (+15 more)

### Community 49 - "tutoring/routes.test.ts"
Cohesion: 0.14
Nodes (17): dynamic, POST(), dynamic, POST(), dynamic, POST(), dynamic, GET() (+9 more)

### Community 50 - "practiceService"
Cohesion: 0.08
Nodes (31): Admin practice API routes, Admin practice review page and pool section, attemptService, Batch of 5 exercises served one at a time, Chat load retry, Curriculum export and seed loader practice list, errorCodes (ErrorCode, errorBody), errors message namespace (+23 more)

### Community 51 - "createErrorLogService"
Cohesion: 0.27
Nodes (10): dynamic, GET(), Item, seed(), createErrorLogService(), anyLessonFor(), bestLesson(), lessonFor() (+2 more)

### Community 52 - "SpeechError"
Cohesion: 0.10
Nodes (28): exception_handler, get, PiperVoice, post, Request, check_whisper_model(), parse_render_body(), parse_render_request() (+20 more)

### Community 53 - "a11y.test.tsx"
Cohesion: 0.12
Nodes (24): PROFILE, { refreshMock }, RUN, failed(), Handler, { pushMock }, at(), blockState() (+16 more)

### Community 54 - "renderWithIntl.tsx"
Cohesion: 0.10
Nodes (16): FREE_QUESTION, MC_QUESTION, OUTCOME, Preferences, PreferencesContext, PreferencesProvider(), save(), Probe() (+8 more)

### Community 55 - "placement/routes.test.ts"
Cohesion: 0.20
Nodes (11): dynamic, POST(), respondWithPlacementErrors(), dynamic, GET(), answerRequest(), dynamic, POST() (+3 more)

### Community 56 - "attemptService.ts"
Cohesion: 0.12
Nodes (26): isNeverReviewedType(), NEVER_REVIEWED_SQL, AttemptDeps, AttemptErrorKind, AttemptService, DEFAULT_CODE, SrsRow, STATUS_FOR (+18 more)

### Community 57 - "audioQuestions.ts"
Cohesion: 0.09
Nodes (30): audioHash(), FILTERS, ParsedTranscript, parseTranscript(), PAUSE_MS, RENDERER_VERSION, VOICES, AdminAudioStatus (+22 more)

### Community 58 - "createPlacementService"
Cohesion: 0.20
Nodes (18): createPlacementService(), answer(), finish(), getBestResult(), getExam(), getSession(), gradeAnswer(), isBetterResult() (+10 more)

### Community 59 - "freestyle/routes.test.ts"
Cohesion: 0.16
Nodes (20): dynamic, POST(), dynamic, POST(), dynamic, POST(), dynamic, GET() (+12 more)

### Community 60 - "createFreestyleService"
Cohesion: 0.17
Nodes (32): buildArticlePrompt(), buildDrillPrompt(), createFreestyleService(), addMessage(), ask(), askConversation(), end(), grammarTopics() (+24 more)

### Community 61 - "package.json"
Cohesion: 0.05
Nodes (35): allowScripts, better-sqlite3@13.0.3, esbuild@0.28.2, fsevents@2.3.3, name, private, scripts, build (+27 more)

### Community 62 - "audio-content-checks.ts"
Cohesion: 0.12
Nodes (21): AudioCheckOptions, AudioCheckResult, audioContentProblems(), ENGLISH, MARKER_TEXT, MAYBE_PRINTED_AUDIO, maybePrintsAudio(), MULTI_TEXT (+13 more)

### Community 63 - "createTestOutService"
Cohesion: 0.21
Nodes (20): dynamic, POST(), dynamic, GET(), mapError(), POST(), createTestOutService(), answer() (+12 more)

### Community 64 - "speechProvider.ts"
Cohesion: 0.12
Nodes (36): dynamic, GET(), normalisedBaseUrl(), PUT(), settings(), json(), settings(), send (+28 more)

### Community 65 - "test_core.py"
Cohesion: 0.16
Nodes (13): fake_synth(), ogg_seconds(), opus_head(), Standard-library tests for audio_core: run with `cd speech && python3 -m…, A mono s16 sine tone as WAV bytes, built with ffmpeg so it has the given native…, Run ffmpeg into a real WAV file (a piped WAV has no length in its header) and…, S16: mixed 22.05 kHz and 16 kHz voices must join at the right speed., Decode ogg back to WAV with ffmpeg and measure it with the wave module. (+5 more)

### Community 66 - "createAttemptService"
Cohesion: 0.17
Nodes (25): migrateFlashcardReviewsToDeck(), DeckItemRef, findItemByKey(), LessonCardInput, lessonCardKey(), lessonCardLemma(), upsertLessonCard(), vocabularyCardContent() (+17 more)

### Community 67 - "speechAvailability.ts"
Cohesion: 0.10
Nodes (22): createLocalSpeechProvider(), errorText(), MAX_CONVERT_BYTES, MAX_RENDER_BYTES, MAX_TRANSCRIBE_BYTES, parseTranscription(), post(), renderTimeoutMs() (+14 more)

### Community 68 - "ErrorCode"
Cohesion: 0.15
Nodes (13): CODE, ExamErrorKind, STATUS, toExamErrorResponse(), CODE, PracticeErrorKind, STATUS, toPracticeErrorResponse() (+5 more)

### Community 69 - "practiceService.ts"
Cohesion: 0.08
Nodes (40): ExerciseCardProps, Shown, createPracticeService(), generateMissing(), getPracticeLesson(), gradeAnswer(), rowToExercise(), serveBatch() (+32 more)

### Community 70 - "Curriculum + Admin Auth SQLite Schema (9 tables)"
Cohesion: 0.10
Nodes (22): CEFR Lesson Content Authoring Prompt, Exercise Type Taxonomy (multiple_choice/fill_blank/flashcard/free_text), /admin/curriculum browse UI, /api/curriculum/* read-only routes, Curriculum + Admin Auth SQLite Schema (9 tables), curriculumService (listTracks/getTrackStructure/getLesson/getExercises), Three-phase AI curriculum generation pipeline (deleted), Rationale: self-generated A1 pilot content rejected, replaced by hand-authored YAML import (+14 more)

### Community 71 - "GermanTextarea.tsx"
Cohesion: 0.14
Nodes (16): GermanTextarea(), Props, GermanTextInput(), Props, mergeRefs(), Field, insertAtCaret(), LETTERS (+8 more)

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

### Community 76 - "TranscriptReveal.tsx"
Cohesion: 0.53
Nodes (4): evidenceSpans(), Span, TRANSCRIPT, TranscriptReveal()

### Community 77 - "README.md"
Cohesion: 0.11
Nodes (18): speech service (loopback 127.0.0.1:5002), Build, start and check, POST /convert endpoint (ffmpeg to ogg/opus), ffmpeg, GET /health endpoint, Piper German TTS, POST /render endpoint (Piper TTS, filters), Speech sidecar (+10 more)

### Community 78 - "Curriculum expansion: review summary"
Cohesion: 0.44
Nodes (20): 1. Coverage matrix, 2. New lessons, 3. Concept links added, 4. Notes, Curriculum expansion: review summary, generic A1, generic A2, generic B1 (+12 more)

### Community 79 - "examContentService.ts"
Cohesion: 0.05
Nodes (54): seed(), AiRequest, AiResult, CODE_FOR, createExamContentService(), exportExam(), generateExam(), loadBundled() (+46 more)

### Community 80 - "badges/routes.test.ts"
Cohesion: 0.13
Nodes (17): notFound(), readBadgePng(), Ctx, dynamic, GET(), dynamic, GET(), dynamic (+9 more)

### Community 81 - "export/routes.test.ts"
Cohesion: 0.30
Nodes (10): dynamic, GET(), one(), GET(), createCurriculumExportService(), currentSeedVersion(), exportAll(), exportTrackLevel() (+2 more)

### Community 82 - "SettingsPage"
Cohesion: 0.16
Nodes (12): SettingsPage(), closeAddProvider(), handleAddProvider(), handleDelete(), handleProfileChange(), handleRetest(), handleSaveModel(), handleSetActive() (+4 more)

### Community 83 - "Freestyle and Vocabulary Deck Implementation Plan"
Cohesion: 0.19
Nodes (18): AI JSON helper (lib/ai/json.ts), attemptService / testOutService, lemmaKey (lemma_key dedupe), Deck queue (selectDeckDue, deckRemaining), deckService, extract-wortlisten script, Freestyle hub, freestyleService (+10 more)

### Community 84 - ".ffmpeg"
Cohesion: 0.13
Nodes (7): decode_for_transcription(), Decode an uploaded recording (any container on the /convert allow-list, file…, Decode an upload to PCM. Like `convert`, it goes through a temp file, not a…, transcribe_args(), The pipeline's ffmpeg calls, recorded without running ffmpeg., RenderCancellationTest, RenderWithFakeFfmpegTest

### Community 85 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 86 - "[mode]/page.tsx"
Cohesion: 0.43
Nodes (5): dynamic, FreestyleModePage(), parseInitialTopic(), isFreestyleMode(), isModeEnabled()

### Community 87 - "components.json"
Cohesion: 0.11
Nodes (17): aliases, components, hooks, lib, ui, utils, iconLibrary, rsc (+9 more)

### Community 88 - "lessonAnswers.ts"
Cohesion: 0.06
Nodes (51): Exercise, FillBlankContent, FlashcardContent, FreeTextContent, MultipleChoiceContent, SpokenResponseContent, ExerciseRow, ExerciseRow (+43 more)

### Community 89 - "renderWithIntl"
Cohesion: 0.07
Nodes (18): DECK, play, renderPage(), page(), connectSuccessfully(), { pushMock, refreshMock }, CARD, FakeRecorder (+10 more)

### Community 90 - "letterGrading.ts"
Cohesion: 0.10
Nodes (24): trimSnippet(), ErrorCategory, escapeRe(), IDS, keywordMatches(), keywordRes, normalizeCategory(), TAXONOMY (+16 more)

### Community 91 - "merge-teil-sets.ts"
Cohesion: 0.22
Nodes (18): letterSetProblems(), teilSetProblems(), transcriptHashOf(), bundledAudioHashes(), canonical(), existingSets(), EXPECTED_LISTENING_ITEMS, letterTotals() (+10 more)

### Community 92 - "memoryStore.ts"
Cohesion: 0.24
Nodes (7): createMemoryStore(), getEntity(), queryEntities(), MemoryEntity, MemoryStore, Row, rowToEntity()

### Community 93 - "adminSession.ts"
Cohesion: 0.16
Nodes (10): DELETE(), dynamic, GET(), POST(), cookieStore, ADMIN_SESSION_COOKIE, cookieStore, loadOrCreateSessionSecret() (+2 more)

### Community 94 - "dependencies"
Cohesion: 0.11
Nodes (19): dependencies, better-sqlite3, class-variance-authority, clsx, fflate, jose, lucide-react, next (+11 more)

### Community 95 - "better-sqlite3"
Cohesion: 0.06
Nodes (57): dynamic, GET(), AudioAvailabilityDeps, AudioGate, audioHashOf(), resolveAudioGate(), localized(), loadExamNode() (+49 more)

### Community 96 - "Speaking Module Plan"
Cohesion: 0.16
Nodes (14): Piper TTS sidecar (FastAPI), SpeechProvider adapter, Speaking Module Plan, Estimated pronunciation read-out, speech_clips temporary storage, Spoken Teil server-side turn loop, faster-whisper /transcribe sidecar endpoint, useRecorder hook / tap-to-talk (+6 more)

### Community 97 - "merge-lesson-exercises.ts"
Cohesion: 0.27
Nodes (11): englishWords(), canonical(), main(), mergeLessonExercises(), MergeOptions, MergeResult, NEW_TYPES, serialize() (+3 more)

### Community 98 - "badgeRoutes.ts"
Cohesion: 0.16
Nodes (21): isCertificateId(), NO_STORE, publicHeaders(), storedCredential(), Ctx, dynamic, GET(), html() (+13 more)

### Community 99 - "Listening Module Plan"
Cohesion: 0.22
Nodes (12): NaDoch! PDF certificates, examSittingService, Gated formal level exam, Open Badge 3.0 credentials, Level Exams Plan, unlockService exam condition, Admin notifications and SMTP email, audio_jobs queue worker (+4 more)

### Community 100 - "Find Skills (skill)"
Cohesion: 0.21
Nodes (12): anthropics/skills, ComposioHQ/awesome-claude-skills, Find Skills (skill), Microsoft (official source), npx skills add <package>, npx skills find [query] [--owner <owner>], npx skills init, npx skills update (+4 more)

### Community 101 - "app/page.tsx"
Cohesion: 0.18
Nodes (7): dynamic, Home(), { mockRedirect, mockGetProfile }, ActiveProviderBanner(), HomeIntro(), HomeScreen(), TREE

### Community 103 - "TestOutPage.test.tsx"
Cohesion: 0.20
Nodes (8): push, Q1, Q2, RESULT, TestOutPage(), loadState(), startOrResume(), base()

### Community 104 - "Reading Module and Teil Engine Implementation Plan"
Cohesion: 0.30
Nodes (12): Double submit idempotence, Exam practice admin authoring, ExamFormat (formats.ts, formatProblems), 15 exam formats data, examPracticeService, Freestyle exam practice screen, Lesson pass rule (80/50), Reading Module and Teil Engine Implementation Plan (+4 more)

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
Cohesion: 0.33
Nodes (11): Task types: passage_questions, matching, cloze, Reading module design spec, Admin Teil set review and editor, Attempts and readiness card, Decisions 2026-09-29, Exam formats as data (15 track+levels), Freestyle exam practice and full mock, Timed runner with overtime marking (+3 more)

### Community 109 - "aiService.ts"
Cohesion: 0.20
Nodes (7): dynamic, GET(), generateWithActiveProvider(), recordProviderFailure(), recordProviderSuccess(), createUsageService(), UsageService

### Community 110 - "2026-09-29-speaking-design.md"
Cohesion: 0.33
Nodes (8): Estimated pronunciation score, spoken_response lesson type, Tap-to-talk recording, faster-whisper transcription sidecar, Writing error log, Letter task type, AI rubric grading with anchors, Typing helpers

### Community 111 - "certificatePdf.ts"
Cohesion: 0.08
Nodes (33): createFontSet(), Face, faces, FONT_DIR, fontFile(), Run, Subset, SUBSETS (+25 more)

### Community 112 - "SystemSettingsAdmin.test.tsx"
Cohesion: 0.22
Nodes (3): NoResizeObserver, SPEECH, STORED

### Community 113 - "credential.ts"
Cohesion: 0.16
Nodes (19): Ctx, dynamic, GET(), baseUrl(), json(), dynamic, GET(), Achievement (+11 more)

### Community 114 - "themeTokens.test.ts"
Cohesion: 0.31
Nodes (6): channel(), contrastRatio(), luminance(), css, PAIRS, THEMES

### Community 115 - "admin/practice/routes.test.ts"
Cohesion: 0.22
Nodes (12): dynamic, POST(), dynamic, PATCH(), createPracticeAdminService(), editContent(), getRow(), list() (+4 more)

### Community 116 - "merge-teil-sets.test.ts"
Cohesion: 0.22
Nodes (4): EXPECTED_LETTER_SETS, EXPECTED_SPOKEN_SETS, NUM, REAL

### Community 118 - "NaDoch! brand identity: blue-teal bubble with orange exclamation"
Cohesion: 0.39
Nodes (8): Apple touch icon (D! bubble), App icon SVG (D! speech bubble), NaDoch! logo (design source), NaDoch! logo (public brand asset), NaDoch! brand identity: blue-teal bubble with orange exclamation, PWA icon 192, PWA icon 512, PWA maskable icon 512

### Community 119 - "ExamPracticeAdmin.test.tsx"
Cohesion: 0.22
Nodes (5): ExamPracticeFormatOption, FORMATS, POOL, SET, STARTER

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
Cohesion: 0.32
Nodes (4): exercisesOf(), passage, seed(), seedPath()

### Community 124 - "createUnlockService"
Cohesion: 0.19
Nodes (8): dynamic, GET(), dynamic, POST(), post(), createUnlockService(), isLevelUnlocked(), setup()

### Community 125 - "OnboardingWizard"
Cohesion: 0.38
Nodes (5): OnboardingWizard(), finishOnboarding(), handleConnectAndTest(), loadModels(), skipPlacement()

### Community 126 - "Accounts & Hosting Plan"
Cohesion: 0.33
Nodes (7): Better Auth, BYOK per user, Data rights and legal pages, Docker Compose + Tailscale + Litestream deployment, Table-driven isolation test, Per-user data migration (user_id), Accounts & Hosting Plan

### Community 129 - "admin/audio/[hash]/route.ts"
Cohesion: 0.24
Nodes (8): dynamic, ownedHash(), Props, PUT(), MAX_UPLOAD_BYTES, declaresMoreThan(), readCappedBody(), isUnreachableError()

### Community 130 - "certificateService.ts"
Cohesion: 0.15
Nodes (18): Bilingual, Certificate, certificateText, certificateTitle(), dateIn(), FALLBACK_HOLDER, holderNameOf(), MOCK_NOTICE (+10 more)

### Community 131 - "FreestyleSession.tsx"
Cohesion: 0.08
Nodes (22): ChatThread(), EndSession(), Overview, FreestyleSession(), addMessages(), send(), getJson(), LoadError (+14 more)

### Community 132 - "2026-09-29-accounts-hosting-design.md"
Cohesion: 0.53
Nodes (5): Better Auth accounts, Per-user BYOK keys, Launch checklist, SQLite + Litestream hosting, Tailscale access

### Community 134 - "1. Blocking findings"
Cohesion: 0.10
Nodes (19): 1. Blocking findings, 2. Smaller findings, 3. Scan tables, 4. Implementation notes for implementers, 5. Decisions only the user can make, 6. Task 10 volume estimate, 7. The plan's test mandates, (a) Pairs of tasks that share a file or an interface (+11 more)

### Community 135 - "next.config.js"
Cohesion: 0.40
Nodes (3): createNextIntlPlugin, nextConfig, withNextIntl

### Community 136 - "speaking.test.tsx"
Cohesion: 0.11
Nodes (11): FakeRecorder, GRADE, INTRO, PARTNER, renderRunner(), RESULT, RUBRIC, RUN (+3 more)

### Community 137 - "placementService.ts"
Cohesion: 0.18
Nodes (16): BestRow, DEFAULT_CODE, PlacementErrorKind, PlacementExamSource, PlacementService, SessionRow, PlacementQuestionType, PlacementStopReason (+8 more)

### Community 138 - "Kanban project board"
Cohesion: 0.50
Nodes (4): Kanban project board, Done column, Not started column, Ready to build column

### Community 139 - "WrittenSitting.tsx"
Cohesion: 0.08
Nodes (50): RunnerHeader(), TeilRunnerProps, formatClock(), read(), useCountdown(), ApiOutcome, callApi(), codeOf() (+42 more)

### Community 140 - "placement/page.tsx"
Cohesion: 0.38
Nodes (4): dynamic, Placement(), { mockRedirect, mockGetProfile }, PlacementPage()

### Community 141 - "placement-exam/page.tsx"
Cohesion: 0.16
Nodes (13): dynamic, PlacementExamAdminPage(), AudioActions(), regenerate(), run(), upload(), describe(), errorOf() (+5 more)

### Community 147 - "createCurriculumService"
Cohesion: 0.20
Nodes (9): dynamic, GET(), dynamic, GET(), createCurriculumService(), getExercises(), getLesson(), rowToExercise() (+1 more)

### Community 148 - "placementService.test.ts"
Cohesion: 0.27
Nodes (8): reworded(), setup(), QuestionRow, answerInOrder(), PlacementQuestion, rightAnswer(), smallPlacementExam(), wrongAnswer()

### Community 150 - "createCertificateService"
Cohesion: 0.36
Nodes (12): GET(), createCertificateService(), byLevel(), get(), issuable(), issueIfEligible(), list(), passedPercents() (+4 more)

### Community 151 - "placementScoring.ts"
Cohesion: 0.29
Nodes (9): LEVEL_POINTS, MAX_MISTAKES, maxScore(), PASS_SHARE, placedLevel(), placementThresholds(), pointsFor(), servedExam() (+1 more)

### Community 152 - "funnelGuard.test.ts"
Cohesion: 0.38
Nodes (4): FUNNEL_HEADER, funnelGuard(), isPublicBadgePath(), proxy()

### Community 153 - "flashcard-violations/route.ts"
Cohesion: 0.28
Nodes (5): FlashcardViolationsPage(), { redirectMock, isAdminSessionValidMock, listMock }, dynamic, GET(), createCurriculumAuditService()

### Community 154 - "notifications/page.tsx"
Cohesion: 0.33
Nodes (4): dynamic, NotificationsAdminPage(), NotificationsAdmin(), when()

### Community 155 - "practice-review/page.tsx"
Cohesion: 0.50
Nodes (3): dynamic, PracticeReviewPage(), { mockRedirect, mockIsAdmin }

## Ambiguous Edges - Review These
- `TRACKS / isTrack in levels.ts` → `en/de message catalogs parity`  [AMBIGUOUS]
  docs/superpowers/plans/2026-09-24-tutoring-phase1b-teaching-loop.md · relation: semantically_similar_to
- `BYOK provider adapter interface (Anthropic/OpenAI/Gemini/Ollama)` → `germanaitutor (project README)`  [AMBIGUOUS]
  README.md · relation: references

## Knowledge Gaps
- **941 isolated node(s):** `dynamic`, `{ redirectMock, isAdminSessionValidMock, listMock }`, `dynamic`, `dynamic`, `{ redirectMock, isAdminSessionValidMock, listTracksMock }` (+936 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1439 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **12 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **What is the exact relationship between `TRACKS / isTrack in levels.ts` and `en/de message catalogs parity`?**
  _Edge tagged AMBIGUOUS (relation: semantically_similar_to) - confidence is low._
- **What is the exact relationship between `BYOK provider adapter interface (Anthropic/OpenAI/Gemini/Ollama)` and `germanaitutor (project README)`?**
  _Edge tagged AMBIGUOUS (relation: references) - confidence is low._
- **Why does `vitest` connect `vitest` to `localizedText.ts`, `ExerciseCard.tsx`, `isAdminSessionValid`, `teilSetService.ts`, `client.ts`, `placementExamFormat.ts`, `taskTypes.ts`, `tutoringFixtures.ts`, `lessonDeleteService.ts`, `speechClipService.ts`, `examPracticeService.ts`, `closeDb`, `writing.test.tsx`, `LocalizedText`, `getDb`, `errorBody`, `audioService.ts`, `createProfileService`, `freestyleService.ts`, `app/layout.tsx`, `delayedResponse`, `curriculumStructureService.ts`, `curriculumSeedLoader.ts`, `createConceptLinkService`, `testOutService.ts`, `teilSets.ts`, `examSittingService.ts`, `levels.ts`, `api/exam-practice/routes.test.ts`, `deckService.ts`, `lessonChatService.ts`, `backupService.ts`, `formats.ts`, `createNotificationService`, `providers/types.ts`, `tutoring/routes.test.ts`, `createErrorLogService`, `a11y.test.tsx`, `renderWithIntl.tsx`, `placement/routes.test.ts`, `attemptService.ts`, `audioQuestions.ts`, `freestyle/routes.test.ts`, `createFreestyleService`, `package.json`, `audio-content-checks.ts`, `createTestOutService`, `speechProvider.ts`, `createAttemptService`, `speechAvailability.ts`, `practiceService.ts`, `GermanTextarea.tsx`, `TranscriptReveal.tsx`, `examContentService.ts`, `badges/routes.test.ts`, `export/routes.test.ts`, `[mode]/page.tsx`, `lessonAnswers.ts`, `renderWithIntl`, `letterGrading.ts`, `memoryStore.ts`, `adminSession.ts`, `better-sqlite3`, `badgeRoutes.ts`, `app/page.tsx`, `LessonPage`, `TestOutPage.test.tsx`, `curriculumCoverage.test.ts`, `speech.test.tsx`, `aiService.ts`, `SystemSettingsAdmin.test.tsx`, `themeTokens.test.ts`, `admin/practice/routes.test.ts`, `merge-teil-sets.test.ts`, `ExamPracticeAdmin.test.tsx`, `merge-lesson-exercises.test.ts`, `createUnlockService`, `admin/audio/[hash]/route.ts`, `certificateService.ts`, `curriculumSeedLoader.test.ts`, `speaking.test.tsx`, `placementService.ts`, `WrittenSitting.tsx`, `placement/page.tsx`, `createCurriculumService`, `placementService.test.ts`, `placementScoring.ts`, `funnelGuard.test.ts`, `flashcard-violations/route.ts`, `practice-review/page.tsx`, `catalogs.test.ts`?**
  _High betweenness centrality (0.201) - this node is a cross-community bridge._
- **Why does `better-sqlite3` connect `better-sqlite3` to `certificateService.ts`, `teilSetService.ts`, `client.ts`, `placementService.ts`, `tutoringFixtures.ts`, `lessonDeleteService.ts`, `speechClipService.ts`, `examPracticeService.ts`, `closeDb`, `LocalizedText`, `audioService.ts`, `CefrLevel`, `freestyleService.ts`, `curriculumStructureService.ts`, `curriculumSeedLoader.ts`, `createConceptLinkService`, `testOutService.ts`, `examSittingService.ts`, `deckService.ts`, `lessonChatService.ts`, `backupService.ts`, `formats.ts`, `createNotificationService`, `attemptService.ts`, `audioQuestions.ts`, `package.json`, `speechProvider.ts`, `createAttemptService`, `speechAvailability.ts`, `practiceService.ts`, `examContentService.ts`, `letterGrading.ts`, `memoryStore.ts`, `adminSession.ts`, `aiService.ts`, `credential.ts`, `createUnlockService`?**
  _High betweenness centrality (0.052) - this node is a cross-community bridge._
- **Why does `getDb()` connect `getDb` to `ExamPracticeAdmin.tsx`, `admin/audio/[hash]/route.ts`, `isAdminSessionValid`, `teilSetService.ts`, `client.ts`, `placementExamFormat.ts`, `tutoringFixtures.ts`, `placement-exam/page.tsx`, `lessonDeleteService.ts`, `speechClipService.ts`, `closeDb`, `placement/page.tsx`, `createCurriculumService`, `errorBody`, `audioService.ts`, `createCertificateService`, `CefrLevel`, `createProfileService`, `flashcard-violations/route.ts`, `db`, `app/layout.tsx`, `vitest`, `createConceptLinkService`, `testOutService.ts`, `levels.ts`, `api/exam-practice/routes.test.ts`, `deckService.ts`, `lessonChatService.ts`, `tutoring/routes.test.ts`, `createErrorLogService`, `placement/routes.test.ts`, `freestyle/routes.test.ts`, `createTestOutService`, `speechProvider.ts`, `examContentService.ts`, `badges/routes.test.ts`, `export/routes.test.ts`, `[mode]/page.tsx`, `adminSession.ts`, `better-sqlite3`, `badgeRoutes.ts`, `app/page.tsx`, `aiService.ts`, `credential.ts`, `admin/practice/routes.test.ts`, `createUnlockService`?**
  _High betweenness centrality (0.049) - this node is a cross-community bridge._
- **What connects `dynamic`, `{ redirectMock, isAdminSessionValidMock, listMock }`, `dynamic` to the rest of the system?**
  _941 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `ExamPracticeAdmin.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.03579192546583851 - nodes in this community are weakly interconnected._