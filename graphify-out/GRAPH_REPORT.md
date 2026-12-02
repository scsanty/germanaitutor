# Graph Report - GermanLearner  (2026-12-01)

## Corpus Check
- 605 files · ~1,951,226 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 4109 nodes · 12547 edges · 147 communities (135 shown, 11 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 315 edges (avg confidence: 0.84)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- components/admin (139)
- components/tutoring (110)
- components/freestyle (109)
- components/exam (101)
- app/api (91)
- components/ui (91)
- lib/services (82)
- lib/db (79)
- lib/tutoring (72)
- lib/services (68)
- docs/superpowers (68)
- scripts/extract-wortlisten.ts (63)
- lib/services (61)
- lib/tutoring (59)
- lib/services (58)
- lib/services (57)
- lib/services (55)
- components/speaking (51)
- lib/speaking (51)
- app/api (50)
- app/api (50)
- lib/services (47)
- app/api (47)
- lib/services (45)
- components/ui (44)
- lib/freestyle (44)
- components/shell (43)
- docs/superpowers (43)
- components/freestyle (42)
- docs/superpowers (42)
- components/admin (41)
- lib/curriculum-admin (41)
- lib/services (41)
- lib/services (40)
- lib/services (40)
- speech/audio_core.py (39)
- lib/deck (39)
- lib/speech (38)
- lib/exam (36)
- docs/superpowers (36)
- lib/tutoring (36)
- lib/services (35)
- app/api (35)
- app/api (35)
- lib/services (35)
- lib/services (35)
- lib/writing (34)
- lib/services (34)
- lib/providers (32)
- app/api (31)
- docs/superpowers (31)
- lib/errors (30)
- speech/audio_core.py (30)
- lib/services (30)
- components/providers (29)
- lib/audio (29)
- lib/services (29)
- lib/tasks (28)
- lib/services (26)
- app/api (25)
- lib/services (25)
- package.json (25)
- scripts/audio-content-checks.ts (25)
- lib/services (24)
- lib/background (24)
- speech/test_core.py (24)
- lib/services (23)
- lib/speech (23)
- lib/services (22)
- lib/tutoring (22)
- docs/superpowers (22)
- lib/services (22)
- docs/superpowers (21)
- package.json (21)
- speech/test_core.py (21)
- speech/test_server.py (21)
- components/tutoring (20)
- speech/README.md (20)
- docs/superpowers (20)
- lib/services (20)
- lib/services (20)
- lib/services (19)
- components/settings (19)
- docs/superpowers (19)
- speech/test_core.py (19)
- tsconfig.json (19)
- components/freestyle (18)
- components.json (18)
- lib/tasks (18)
- components/tutoring (17)
- lib/writing (17)
- scripts/merge-teil-sets.ts (17)
- lib/services (16)
- components/freestyle (15)
- package.json (15)
- components/admin (14)
- docs/superpowers (14)
- scripts/merge-lesson-exercises.ts (14)
- components/onboarding (13)
- docs/superpowers (13)
- .agents/skills (12)
- app/page.tsx (12)
- components/tutoring (12)
- components/tutoring (12)
- docs/superpowers (12)
- lib/services (12)
- components/speech (11)
- docs/superpowers (11)
- docs/superpowers (11)
- lib/tutoring (11)
- docs/superpowers (10)
- scripts/build-icons.ts (10)
- components/admin (9)
- components/tutoring (9)
- lib/design (9)
- lib/services (9)
- scripts/merge-teil-sets.test.ts (9)
- speech/test_core.py (9)
- public/icons (8)
- components/admin (8)
- components/admin (8)
- docs/superpowers (8)
- docs/superpowers (8)
- scripts/merge-lesson-exercises.test.ts (8)
- components/admin (7)
- components/onboarding (7)
- docs/superpowers (7)
- speech/test_core.py (7)
- speech/test_core.py (7)
- app/admin (6)
- components/audio (6)
- components/freestyle (6)
- docs/superpowers (6)
- lib/services (6)
- lib/services (6)
- next.config.js (5)
- package.json (5)
- app/manifest.ts (4)
- Kanban.html (4)
- scripts/seed-report.ts (4)
- messages/catalogs.test.ts (4)
- package.json (4)
- scripts/build-logo.ts (3)
- docs/superpowers (2)
- next-env.d.ts (2)
- speech/README.md (1)

## God Nodes (most connected - your core abstractions)
1. `getDb()` - 257 edges
2. `vitest` - 247 edges
3. `cn()` - 133 edges
4. `react` - 110 edges
5. `createDbClient()` - 107 edges
6. `better-sqlite3` - 74 edges
7. `isAdminSessionValid()` - 71 edges
8. `@testing-library/react` - 68 edges
9. `createProfileService()` - 66 edges
10. `CefrLevel` - 65 edges

## Surprising Connections (you probably didn't know these)
- `App icon SVG (D! speech bubble)` --semantically_similar_to--> `PWA icon 512`  [INFERRED] [semantically similar]
  app/icon.svg → public/icons/icon-512.png
- `NaDoch! logo (design source)` --semantically_similar_to--> `NaDoch! logo (public brand asset)`  [INFERRED] [semantically similar]
  docs/design/nadoch-logo.svg → public/brand/nadoch-logo.svg
- `spokenSetup()` --indirect_call--> `words()`  [INFERRED]
  lib/services/attemptService.test.ts → data/writing-anchors/anchors.test.ts
- `AlertDialogMedia()` --calls--> `cn()`  [EXTRACTED]
  components/ui/alert-dialog.tsx → lib/utils.ts
- `AlertDialogOverlay()` --calls--> `cn()`  [EXTRACTED]
  components/ui/alert-dialog.tsx → lib/utils.ts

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

## Communities (147 total, 11 thin omitted)

### Community 0 - "components/admin (139)"
Cohesion: 0.04
Nodes (86): dynamic, dynamic, BTN, FIELD_LABEL, FOCUS, HINT, INPUT, LINK (+78 more)

### Community 1 - "components/tutoring (110)"
Cohesion: 0.06
Nodes (65): Filter, FILTERS, AddWord(), DeckLimits(), Found, LimitField(), WordSearch(), Celebration() (+57 more)

### Community 2 - "components/freestyle (109)"
Cohesion: 0.05
Nodes (80): CardFace(), DeckReview(), Rating, RATINGS, AskAbout(), itemLabel(), ItemsReview(), LetterReview() (+72 more)

### Community 3 - "components/exam (101)"
Cohesion: 0.04
Nodes (69): AudioPlayer(), SEEK_ACTIONS, setSeekHandlers(), RunnerHeader(), answeredCount(), AudioMode, Cloze(), emptyAnswer() (+61 more)

### Community 4 - "app/api (91)"
Cohesion: 0.05
Nodes (51): FlashcardViolationsPage(), { redirectMock, isAdminSessionValidMock, listMock }, AdminLessonPage(), dynamic, AdminTrackLevelPage(), dynamic, PracticeReviewPage(), { mockRedirect, mockIsAdmin } (+43 more)

### Community 5 - "components/ui (91)"
Cohesion: 0.04
Nodes (59): Heatmap(), shade(), SkillProgress(), MilestoneBand(), TestOut(), Connector, isDone(), LessonNode() (+51 more)

### Community 6 - "lib/services (82)"
Cohesion: 0.06
Nodes (69): dynamic, GET(), Ctx, DELETE(), dynamic, PATCH(), POST(), badRequest() (+61 more)

### Community 7 - "lib/db (79)"
Cohesion: 0.06
Nodes (32): dynamic, GET(), seed(), wouldCreateCycle(), createDbClient(), setup(), oldDatabase(), createChatPracticeIndex() (+24 more)

### Community 8 - "lib/tutoring (72)"
Cohesion: 0.06
Nodes (53): dynamic, formatFrom(), GET(), PUT(), FillBlankContent, MultipleChoiceContent, reworded(), setup() (+45 more)

### Community 9 - "lib/services (68)"
Cohesion: 0.06
Nodes (53): dynamic, STATUSES, ExerciseInput, reconcileExercises(), EXERCISE_TYPES, hasInstruction(), instructionProblems(), isNonEmptyString() (+45 more)

### Community 10 - "docs/superpowers (68)"
Cohesion: 0.05
Nodes (68): ActiveProviderBanner translation, aiService (generateWithActiveProvider), Catalog parity test, Curriculum export service, Default placement exam (data/placement-exam.json), delayedResponse test helper, exerciseContentValidation, Admin export downloads (zip) (+60 more)

### Community 11 - "scripts/extract-wortlisten.ts (63)"
Cohesion: 0.07
Nodes (57): drop(), feminineOf(), GOETHE, main(), ONE, OUT_DIR, Parsed, parseGoethe() (+49 more)

### Community 12 - "lib/services (61)"
Cohesion: 0.08
Nodes (40): DDL, LISTENING_EXERCISES, LISTENING_PRACTICE, oldDatabase(), READING_EXERCISES, READING_PRACTICE, WRITING_EXERCISES, WRITING_PRACTICE (+32 more)

### Community 13 - "lib/tutoring (59)"
Cohesion: 0.07
Nodes (39): Placement, PlacedLesson, DIR, files, seeds, createContentText(), ACTIVITY_DAYS, SKILL_ORDER (+31 more)

### Community 14 - "lib/services (58)"
Cohesion: 0.07
Nodes (43): dynamic, GET(), badRequest(), respond(), clipRequest(), provider, RESULT, upload() (+35 more)

### Community 15 - "lib/services (57)"
Cohesion: 0.10
Nodes (55): clock(), ExamFormat, PracticeOverview, activeFormat(), explain(), finish(), insertAttempt(), letterResult() (+47 more)

### Community 16 - "lib/services (55)"
Cohesion: 0.09
Nodes (37): dynamic, GET(), PUT(), dynamic, GET(), DELETE(), PATCH(), POST() (+29 more)

### Community 17 - "components/speaking (51)"
Cohesion: 0.05
Nodes (26): Harness(), push, RESULT, RUN, HOEREN_1, LESEN_1, OVERVIEW, RUN (+18 more)

### Community 18 - "lib/speaking (51)"
Cohesion: 0.08
Nodes (41): ExamPart, SpokenRunView, PARTNER_MAX_TOKENS, RENDER, SPOKEN_GRADING_MAX_TOKENS, SPOKEN_GRADING_TIMEOUT_MS, StoredSpokenGrade, PronunciationEstimate (+33 more)

### Community 19 - "app/api (50)"
Cohesion: 0.10
Nodes (38): adminError(), notAdmin(), readJsonObject(), unauthorized(), dynamic, ownedHash(), POST(), Props (+30 more)

### Community 20 - "app/api (50)"
Cohesion: 0.08
Nodes (32): dynamic, GET(), POST(), addJob(), dynamic, POST(), respondWithPlacementErrors(), dynamic (+24 more)

### Community 21 - "lib/services (47)"
Cohesion: 0.10
Nodes (37): jobStatus(), provider, uploadSpy, dynamic, etagOf(), GET(), matches(), BYTES (+29 more)

### Community 22 - "app/api (47)"
Cohesion: 0.06
Nodes (29): dynamic, GET(), get(), dynamic, GET(), PATCH(), Dashboard(), dynamic (+21 more)

### Community 23 - "lib/services (45)"
Cohesion: 0.09
Nodes (36): dynamic, LinkedLessonOffer, LessonCloneContent, Preferences, Lesson, LessonPrerequisite, FlashcardViolation, ExerciseRow (+28 more)

### Community 24 - "components/ui (44)"
Cohesion: 0.08
Nodes (32): EMPTY_SMTP, errorOf(), JSON_HEADERS, SmtpForm, SmtpSettingsCard(), SpeechInfo, SpeechSettingsCard(), toForm() (+24 more)

### Community 25 - "lib/freestyle (44)"
Cohesion: 0.10
Nodes (36): extractJsonObject(), correction, ARTICLE_WORDS, buildArticlePrompt(), buildConversationPrompt(), buildDrillPrompt(), buildNormalizePrompt(), buildSummaryPrompt() (+28 more)

### Community 26 - "components/shell (43)"
Cohesion: 0.07
Nodes (25): DeckPage(), DECK, play, RUN, ShellState(), Shortcuts(), AppShell(), BadgeCounts (+17 more)

### Community 27 - "docs/superpowers (43)"
Cohesion: 0.10
Nodes (43): Provider adapter interface, Anthropic adapter, Server-side API routes (profile, providers, usage, backup, reset), App shell onboarding gate and provider failure banner, Backup export/import service, BYOK AI provider connections, Core global constraints (local-only, server-side only, four providers), Master key file and AES-256-GCM encryption (+35 more)

### Community 28 - "components/freestyle (42)"
Cohesion: 0.07
Nodes (16): NOTIFICATIONS_CHANGED, HASH, ITEM, ITEMS, SUMMARY, FOUR, OVERVIEW, push (+8 more)

### Community 29 - "docs/superpowers (42)"
Cohesion: 0.07
Nodes (35): Milestone regrouping (15 seeds, 3-4 milestones each), convert-seeds-v2.ts one-off script, gating.ts pure gating rules, lesson_completions source column / milestone_testouts table, migrateToMilestoneOnlyStructure migration, Difficulty-ranked hard-gated milestones, Move to... lesson milestone route, Tutoring Phase 2 practice pool precondition (+27 more)

### Community 30 - "components/admin (41)"
Cohesion: 0.07
Nodes (16): AdminCurriculumPage(), { redirectMock, isAdminSessionValidMock, listTracksMock }, AdminLogin(), goetheStructure, telcStructure, trackStructureResponse, PlacementPicker(), MILESTONES (+8 more)

### Community 31 - "lib/curriculum-admin (41)"
Cohesion: 0.10
Nodes (27): PlacementInput, PlacementMode, resolvePlacement(), setup(), assertPrerequisiteScope(), scopeViolationMessages(), setup(), randomSuffix() (+19 more)

### Community 32 - "lib/services (41)"
Cohesion: 0.08
Nodes (24): filled(), lessonTextProblems(), LessonTexts, milestoneTextProblems(), MilestoneTexts, ok, hasInstructionKey(), DIR (+16 more)

### Community 33 - "lib/services (40)"
Cohesion: 0.08
Nodes (22): dynamic, GET(), dynamic, GET(), applyRepairAndDelete(), computeRepairPreview(), placementLookup(), RepairEdge (+14 more)

### Community 34 - "lib/services (40)"
Cohesion: 0.10
Nodes (33): activateItem(), DeckItemRef, findItemByKey(), insertDeckSrs(), LessonCardInput, lessonCardKey(), lessonCardLemma(), upsertLessonCard() (+25 more)

### Community 35 - "speech/audio_core.py (39)"
Cohesion: 0.07
Nodes (37): Cancelled, Event, Ffmpeg, check_cancelled(), check_pcm(), chime_args(), concat_list(), convert() (+29 more)

### Community 36 - "lib/deck (39)"
Cohesion: 0.12
Nodes (32): lemmaKey(), nounHasArticle(), DroppedEntry, FIELDS, formatWordListFile(), lowerLevels(), mergeWordList(), normalized() (+24 more)

### Community 37 - "lib/speech (38)"
Cohesion: 0.13
Nodes (28): send, SMTP, display(), dynamic, GET(), PUT(), AudioFilter, deleteSetting() (+20 more)

### Community 38 - "lib/exam (36)"
Cohesion: 0.10
Nodes (29): dynamic, ExamPracticeAdminPage(), formatOptions(), ExamPracticeFormatOption, IDS, LEVELS, DIR, files (+21 more)

### Community 39 - "docs/superpowers (36)"
Cohesion: 0.11
Nodes (36): Admin session gate (isAdminSessionValid, JSON 401), Concept-link API routes, ConceptLinkSection and Edit/Clone wiring, Concept-link service, Concept-links connect different tracks at same level only, Milestone/section structure service, wouldCreateCycle cycle detection, Data-preserving schema migration rule (+28 more)

### Community 40 - "lib/tutoring (36)"
Cohesion: 0.10
Nodes (29): branchLayout.ts branch layout, CurriculumTree UI, DependencyDiagram bands, Error codes lesson_locked, testout_unavailable, testout_cooldown, levelGating.ts service, Milestone test-out, TestOutPage UI, testOut.ts test-out rules (+21 more)

### Community 41 - "lib/services (35)"
Cohesion: 0.12
Nodes (25): GET(), dynamic, GET(), dynamic, POST(), post(), selectIntroductions(), createCurriculumService() (+17 more)

### Community 42 - "app/api (35)"
Cohesion: 0.20
Nodes (23): dynamic, POST(), dynamic, POST(), dynamic, POST(), dynamic, GET() (+15 more)

### Community 43 - "app/api (35)"
Cohesion: 0.11
Nodes (26): dynamic, POST(), RATINGS, dynamic, GET(), dynamic, GET(), badRequest() (+18 more)

### Community 44 - "lib/services (35)"
Cohesion: 0.12
Nodes (30): dynamic, GET(), mapError(), POST(), post(), ChatError, ChatErrorKind, createLessonChatService() (+22 more)

### Community 45 - "lib/services (35)"
Cohesion: 0.11
Nodes (30): isAudioFileName(), BackupEnvelope, BackupSizeOptions, BackupTooLargeError, base64Length(), clearSpeech(), createBackupStream(), decodedLength() (+22 more)

### Community 46 - "lib/writing (34)"
Cohesion: 0.11
Nodes (29): DIR, files, FORMAT_ID, DIR(), nonEmpty(), readSpokenAnchors(), SpokenAnchorFile, spokenAnchorProblems() (+21 more)

### Community 47 - "lib/services (34)"
Cohesion: 0.08
Nodes (29): CheckState, CONTENT_CHECK_INTERVAL_MS, ContentCheckDeps, ContentCheckResult, contentIssues(), info(), parseList(), readState() (+21 more)

### Community 48 - "lib/providers (32)"
Cohesion: 0.15
Nodes (15): createAnthropicAdapter(), KNOWN_MODELS, createGeminiAdapter(), createOllamaAdapter(), createOpenAIAdapter(), getAdapter(), FetchLike, GenerateTextParams (+7 more)

### Community 49 - "app/api (31)"
Cohesion: 0.10
Nodes (21): dynamic, GET(), dynamic, GET(), dynamic, GET(), dynamic, GET() (+13 more)

### Community 50 - "docs/superpowers (31)"
Cohesion: 0.08
Nodes (31): Admin practice API routes, Admin practice review page and pool section, attemptService, Batch of 5 exercises served one at a time, Chat load retry, Curriculum export and seed loader practice list, errorCodes (ErrorCode, errorBody), errors message namespace (+23 more)

### Community 51 - "lib/errors (30)"
Cohesion: 0.12
Nodes (22): dynamic, GET(), Item, seed(), TopMistakeItem, trimSnippet(), ErrorCategory, escapeRe() (+14 more)

### Community 52 - "speech/audio_core.py (30)"
Cohesion: 0.10
Nodes (28): exception_handler, get, PiperVoice, post, Request, check_whisper_model(), parse_render_body(), parse_render_request() (+20 more)

### Community 53 - "lib/services (30)"
Cohesion: 0.13
Nodes (26): readFormat(), ErrorSource, recordMistakes(), ExerciseLetterInput, AnchorPart, anchorsOf(), gradeLessonLetter(), gradeLetter() (+18 more)

### Community 54 - "components/providers (29)"
Cohesion: 0.10
Nodes (17): PROFILE, { refreshMock }, DashboardPage(), days, VIEW, PreferencesContext, PreferencesProvider(), save() (+9 more)

### Community 55 - "lib/audio (29)"
Cohesion: 0.12
Nodes (20): AudioGate, audioHashOf(), resolveAudioGate(), audioHash(), FILTERS, ParsedTranscript, parseTranscript(), PAUSE_MS (+12 more)

### Community 56 - "lib/services (29)"
Cohesion: 0.12
Nodes (24): AttemptDeps, reviewOf(), ExerciseGradeOutcome, ExerciseGradingDeps, GradableSpeechClip, gradeExerciseAnswer(), card, fill (+16 more)

### Community 57 - "lib/tasks (28)"
Cohesion: 0.11
Nodes (17): asPassage(), AudioQuestionsAnswer, correctTextAudioQuestions(), evidenceLine(), gradeAudioQuestions(), hashOf(), validateAudioQuestions(), viewAudioQuestions() (+9 more)

### Community 58 - "lib/services (26)"
Cohesion: 0.14
Nodes (22): dynamic, PlacementExamAdminPage(), answerRequest(), PlacementExamAdmin(), upload(), createPlacementService(), answer(), finish() (+14 more)

### Community 59 - "app/api (25)"
Cohesion: 0.19
Nodes (17): dynamic, POST(), dynamic, POST(), dynamic, POST(), dynamic, GET() (+9 more)

### Community 60 - "lib/services (25)"
Cohesion: 0.26
Nodes (25): createFreestyleService(), addMessage(), ask(), askConversation(), end(), grammarTopics(), history(), messagesOf() (+17 more)

### Community 61 - "package.json (25)"
Cohesion: 0.08
Nodes (23): name, private, version, clsx, @fontsource/nunito, jsdom, nodemailer, postcss (+15 more)

### Community 62 - "scripts/audio-content-checks.ts (25)"
Cohesion: 0.12
Nodes (21): AudioCheckOptions, AudioCheckResult, audioContentProblems(), ENGLISH, MARKER_TEXT, MAYBE_PRINTED_AUDIO, maybePrintsAudio(), MULTI_TEXT (+13 more)

### Community 63 - "lib/services (24)"
Cohesion: 0.21
Nodes (20): dynamic, POST(), dynamic, GET(), mapError(), POST(), createTestOutService(), answer() (+12 more)

### Community 64 - "lib/background (24)"
Cohesion: 0.12
Nodes (14): register(), runHealthCheck(), CONTENT_TICK_MS, createTick(), HEALTH_TICK_MS, JOB_TICK_MS, startBackgroundWorker(), started (+6 more)

### Community 65 - "speech/test_core.py (24)"
Cohesion: 0.16
Nodes (13): fake_synth(), ogg_seconds(), opus_head(), Standard-library tests for audio_core: run with `cd speech && python3 -m…, A mono s16 sine tone as WAV bytes, built with ffmpeg so it has the given native…, Run ffmpeg into a real WAV file (a piped WAV has no length in its header) and…, S16: mixed 22.05 kHz and 16 kHz voices must join at the right speed., Decode ogg back to WAV with ffmpeg and measure it with the wave module. (+5 more)

### Community 66 - "lib/services (23)"
Cohesion: 0.19
Nodes (21): dynamic, POST(), dynamic, POST(), AttemptError, createAttemptService(), assertDueInQueue(), assertLessonOpen() (+13 more)

### Community 67 - "lib/speech (23)"
Cohesion: 0.14
Nodes (13): listAudioFiles(), errorText(), MAX_CONVERT_BYTES, MAX_RENDER_BYTES, MAX_TRANSCRIBE_BYTES, parseTranscription(), post(), renderTimeoutMs() (+5 more)

### Community 68 - "lib/services (22)"
Cohesion: 0.16
Nodes (19): dynamic, POST(), dynamic, POST(), batch(), grade(), createPracticeService(), getPracticeLesson() (+11 more)

### Community 69 - "lib/tutoring (22)"
Cohesion: 0.15
Nodes (20): answerTextOf(), submit(), Exercise, ExerciseRow, LETTER_MAX_LENGTH, answerTextFor(), capped(), FLASHCARD_RATINGS (+12 more)

### Community 70 - "docs/superpowers (22)"
Cohesion: 0.10
Nodes (22): CEFR Lesson Content Authoring Prompt, Exercise Type Taxonomy (multiple_choice/fill_blank/flashcard/free_text), /admin/curriculum browse UI, /api/curriculum/* read-only routes, Curriculum + Admin Auth SQLite Schema (9 tables), curriculumService (listTracks/getTrackStructure/getLesson/getExercises), Three-phase AI curriculum generation pipeline (deleted), Rationale: self-generated A1 pilot content rejected, replaced by hand-authored YAML import (+14 more)

### Community 71 - "lib/services (22)"
Cohesion: 0.16
Nodes (10): DeckError, CODE, PracticeErrorKind, STATUS, toPracticeErrorResponse(), GenerationFailure, ApiErrorBody, errorBodyFor() (+2 more)

### Community 72 - "docs/superpowers (21)"
Cohesion: 0.13
Nodes (18): telc B1 coverage matrix, Tested German never translated, Per-lesson en/de toggle, LocalizedText {en,de} domain type, Bilingual Content Implementation Plan, Seed format v3 (German fields), Generalized coverage test, Level inventories per level (+10 more)

### Community 73 - "package.json (21)"
Cohesion: 0.10
Nodes (21): devDependencies, @fontsource/nunito, jsdom, opentype.js, postcss, sharp, tailwindcss, @tailwindcss/postcss (+13 more)

### Community 74 - "speech/test_core.py (21)"
Cohesion: 0.10
Nodes (5): skipIf, BuildGuardsTest, FfmpegArgsTest, skipUnless, VoiceManifestTest

### Community 75 - "speech/test_server.py (21)"
Cohesion: 0.15
Nodes (5): ogg_seconds(), skipUnless, HTTP tests for the sidecar. They need FastAPI, httpx, Piper and the voice…, Render German speech, re-encode it as a browser would record it, and transcribe…, ServerTest

### Community 76 - "components/tutoring (20)"
Cohesion: 0.11
Nodes (10): connectSuccessfully(), { pushMock, refreshMock }, FREE_QUESTION, MC_QUESTION, OUTCOME, EARLIER, renderChat(), REPLY (+2 more)

### Community 77 - "speech/README.md (20)"
Cohesion: 0.11
Nodes (18): speech service (loopback 127.0.0.1:5002), Build, start and check, POST /convert endpoint (ffmpeg to ogg/opus), ffmpeg, GET /health endpoint, Piper German TTS, POST /render endpoint (Piper TTS, filters), Speech sidecar (+10 more)

### Community 78 - "docs/superpowers (20)"
Cohesion: 0.44
Nodes (20): 1. Coverage matrix, 2. New lessons, 3. Concept links added, 4. Notes, Curriculum expansion: review summary, generic A1, generic A2, generic B1 (+12 more)

### Community 79 - "lib/services (20)"
Cohesion: 0.16
Nodes (18): AudioAvailabilityDeps, AiRequest, AiResult, ExamPracticeDeps, LessonChatDeps, LetterGradingDeps, NotificationService, PracticeDeps (+10 more)

### Community 80 - "lib/services (20)"
Cohesion: 0.19
Nodes (14): generateWithActiveProvider(), gradeFreeText(), input, recordProviderFailure(), recordProviderSuccess(), setup(), buildFreeTextGradingPrompt(), filled() (+6 more)

### Community 81 - "lib/services (19)"
Cohesion: 0.20
Nodes (13): dynamic, GET(), one(), dynamic, GET(), createCurriculumExportService(), currentSeedVersion(), exportAll() (+5 more)

### Community 82 - "components/settings (19)"
Cohesion: 0.16
Nodes (12): SettingsPage(), closeAddProvider(), handleAddProvider(), handleDelete(), handleProfileChange(), handleRetest(), handleSaveModel(), handleSetActive() (+4 more)

### Community 83 - "docs/superpowers (19)"
Cohesion: 0.19
Nodes (18): AI JSON helper (lib/ai/json.ts), attemptService / testOutService, lemmaKey (lemma_key dedupe), Deck queue (selectDeckDue, deckRemaining), deckService, extract-wortlisten script, Freestyle hub, freestyleService (+10 more)

### Community 84 - "speech/test_core.py (19)"
Cohesion: 0.13
Nodes (7): decode_for_transcription(), Decode an uploaded recording (any container on the /convert allow-list, file…, Decode an upload to PCM. Like `convert`, it goes through a temp file, not a…, transcribe_args(), The pipeline's ffmpeg calls, recorded without running ffmpeg., RenderCancellationTest, RenderWithFakeFfmpegTest

### Community 85 - "tsconfig.json (19)"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 86 - "components/freestyle (18)"
Cohesion: 0.15
Nodes (12): dynamic, FreestyleModePage(), ExamPractice(), offsetOf(), FreestyleSession(), addMessages(), send(), getJson() (+4 more)

### Community 87 - "components.json (18)"
Cohesion: 0.11
Nodes (17): aliases, components, hooks, lib, ui, utils, iconLibrary, rsc (+9 more)

### Community 88 - "lib/tasks (18)"
Cohesion: 0.15
Nodes (11): FreeTextContent, SpokenResponseContent, ClozeView, Gap, GAP_MODES, nonEmpty(), validateCloze(), viewLetter() (+3 more)

### Community 89 - "components/tutoring (17)"
Cohesion: 0.12
Nodes (6): CARD, FakeRecorder, FILL, FREE, LETTER, MC

### Community 90 - "lib/writing (17)"
Cohesion: 0.19
Nodes (11): taxonomyIds(), ChatMessage, buildLetterGradingPrompt(), filled(), GRADES, MARK_TYPES, parseLetterGrade(), resultFromPercent() (+3 more)

### Community 91 - "scripts/merge-teil-sets.ts (17)"
Cohesion: 0.26
Nodes (16): transcriptHashOf(), bundledAudioHashes(), canonical(), existingSets(), EXPECTED_LISTENING_ITEMS, letterTotals(), letterWarnings(), listeningTotals() (+8 more)

### Community 92 - "lib/services (16)"
Cohesion: 0.14
Nodes (10): PlacementTest(), applyState(), send(), createMemoryStore(), getEntity(), queryEntities(), MemoryEntity, MemoryStore (+2 more)

### Community 93 - "components/freestyle (15)"
Cohesion: 0.19
Nodes (10): ABBREVIATIONS, endsSentence(), SaveState, splitSentences(), TappableGerman(), Token, tokenize(), Popover() (+2 more)

### Community 94 - "package.json (15)"
Cohesion: 0.13
Nodes (15): dependencies, better-sqlite3, class-variance-authority, clsx, fflate, lucide-react, next, next-intl (+7 more)

### Community 95 - "components/admin (14)"
Cohesion: 0.20
Nodes (8): DependencyDiagram(), DiagramEdge, DiagramEntry, DiagramLesson, structure, BranchNode, computeBranchLayout(), layout()

### Community 96 - "docs/superpowers (14)"
Cohesion: 0.16
Nodes (14): Piper TTS sidecar (FastAPI), SpeechProvider adapter, Speaking Module Plan, Estimated pronunciation read-out, speech_clips temporary storage, Spoken Teil server-side turn loop, faster-whisper /transcribe sidecar endpoint, useRecorder hook / tap-to-talk (+6 more)

### Community 97 - "scripts/merge-lesson-exercises.ts (14)"
Cohesion: 0.22
Nodes (13): englishWords(), canonical(), FORM_LESSONS, LETTER_WORDS, main(), mergeLessonExercises(), MergeOptions, MergeResult (+5 more)

### Community 98 - "components/onboarding (13)"
Cohesion: 0.22
Nodes (8): Logo(), MARKUP, LOGO_SVG, DOT_STEPS, JSON_HEADERS, PROVIDER_TYPES, Step, WizardCard()

### Community 99 - "docs/superpowers (13)"
Cohesion: 0.22
Nodes (12): NaDoch! PDF certificates, examSittingService, Gated formal level exam, Open Badge 3.0 credentials, Level Exams Plan, unlockService exam condition, Admin notifications and SMTP email, audio_jobs queue worker (+4 more)

### Community 100 - ".agents/skills (12)"
Cohesion: 0.21
Nodes (12): anthropics/skills, ComposioHQ/awesome-claude-skills, Find Skills (skill), Microsoft (official source), npx skills add <package>, npx skills find [query] [--owner <owner>], npx skills init, npx skills update (+4 more)

### Community 101 - "app/page.tsx (12)"
Cohesion: 0.18
Nodes (6): dynamic, Home(), { mockRedirect, mockGetProfile }, ActiveProviderBanner(), HomeScreen(), TREE

### Community 103 - "components/tutoring (12)"
Cohesion: 0.20
Nodes (8): push, Q1, Q2, RESULT, TestOutPage(), loadState(), startOrResume(), base()

### Community 104 - "docs/superpowers (12)"
Cohesion: 0.30
Nodes (12): Double submit idempotence, Exam practice admin authoring, ExamFormat (formats.ts, formatProblems), 15 exam formats data, examPracticeService, Freestyle exam practice screen, Lesson pass rule (80/50), Reading Module and Teil Engine Implementation Plan (+4 more)

### Community 105 - "lib/services (12)"
Cohesion: 0.20
Nodes (10): cases, Coverage, Exercise, inventories, InventoryItem, KIND_PREFIX, read(), readText() (+2 more)

### Community 106 - "components/speech (11)"
Cohesion: 0.18
Nodes (5): FakeRecorder, RESULT, trackStop, MAX_SECONDS, SPEECH_LIMIT_SECONDS

### Community 107 - "docs/superpowers (11)"
Cohesion: 0.33
Nodes (10): Bank cloze ambiguity fixes in final review, Coverage matrix per track+level (inventory items and exam parts), Known issues and follow-ups, 354 new bilingual lessons, Levels A1-C1 (14 track+levels, telc B1 excluded), Concept-link rules (same level, identical item set, same skill, one new, no partials), Cross-track concept links (133 kept of 203 candidates), Release note: milestones re-lock for existing learners (+2 more)

### Community 108 - "docs/superpowers (11)"
Cohesion: 0.33
Nodes (11): Task types: passage_questions, matching, cloze, Reading module design spec, Admin Teil set review and editor, Attempts and readiness card, Decisions 2026-09-29, Exam formats as data (15 track+levels), Freestyle exam practice and full mock, Timed runner with overtime marking (+3 more)

### Community 109 - "lib/tutoring (11)"
Cohesion: 0.29
Nodes (9): AudioReveal, ExerciseView, revealFor(), PracticeBatch, PracticeGradeOutcome, TestOutResult, TestOutReviewItem, TestOutRun (+1 more)

### Community 110 - "docs/superpowers (10)"
Cohesion: 0.33
Nodes (8): Estimated pronunciation score, spoken_response lesson type, Tap-to-talk recording, faster-whisper transcription sidecar, Writing error log, Letter task type, AI rubric grading with anchors, Typing helpers

### Community 111 - "scripts/build-icons.ts (10)"
Cohesion: 0.22
Nodes (9): opentype.js, sharp, d, font, fontBytes, fontPath, iconSvg(), main() (+1 more)

### Community 112 - "components/admin (9)"
Cohesion: 0.22
Nodes (3): NoResizeObserver, SPEECH, STORED

### Community 113 - "components/tutoring (9)"
Cohesion: 0.28
Nodes (8): QueuePage(), moveOn(), next(), skip(), OUTCOME, push, QUEUE, stubFetch()

### Community 114 - "lib/design (9)"
Cohesion: 0.31
Nodes (6): channel(), contrastRatio(), luminance(), css, PAIRS, THEMES

### Community 115 - "lib/services (9)"
Cohesion: 0.42
Nodes (8): createPracticeAdminService(), editContent(), getRow(), list(), promote(), setStatus(), PracticeAdminError, rowToItem()

### Community 116 - "scripts/merge-teil-sets.test.ts (9)"
Cohesion: 0.22
Nodes (4): EXPECTED_LETTER_SETS, EXPECTED_SPOKEN_SETS, NUM, REAL

### Community 118 - "public/icons (8)"
Cohesion: 0.39
Nodes (8): Apple touch icon (D! bubble), App icon SVG (D! speech bubble), NaDoch! logo (design source), NaDoch! logo (public brand asset), NaDoch! brand identity: blue-teal bubble with orange exclamation, PWA icon 192, PWA icon 512, PWA maskable icon 512

### Community 119 - "components/admin (8)"
Cohesion: 0.25
Nodes (4): FORMATS, POOL, SET, STARTER

### Community 120 - "components/admin (8)"
Cohesion: 0.50
Nodes (7): errorOf(), TrackLevelStructure(), createMilestone(), deleteMilestone(), load(), moveLesson(), saveMilestone()

### Community 121 - "docs/superpowers (8)"
Cohesion: 0.25
Nodes (8): A1 links (22), A2 links (16), B1 links (24), B2 links (32), C1 links (39), Concept links, Known issues / follow-ups, Overview

### Community 122 - "docs/superpowers (8)"
Cohesion: 0.25
Nodes (8): /api/admin/auth route, adminAuthService (password hash/verify, session tokens), AdminLogin component, isAdminSessionValid / requireAdminSession, loadOrCreateSessionSecret, Password-only admin authentication addendum to Core, Freestyle practice mode (scored, excluded from concept-mastery tracking), memory_store generic structured memory table

### Community 123 - "scripts/merge-lesson-exercises.test.ts (8)"
Cohesion: 0.32
Nodes (4): exercisesOf(), passage, seed(), seedPath()

### Community 124 - "components/admin (7)"
Cohesion: 0.43
Nodes (4): activeHref(), AdminNav(), ITEMS, useUnread()

### Community 125 - "components/onboarding (7)"
Cohesion: 0.38
Nodes (5): OnboardingWizard(), finishOnboarding(), handleConnectAndTest(), loadModels(), skipPlacement()

### Community 126 - "docs/superpowers (7)"
Cohesion: 0.33
Nodes (7): Better Auth, BYOK per user, Data rights and legal pages, Docker Compose + Tailscale + Litestream deployment, Table-driven isolation test, Per-user data migration (user_id), Accounts & Hosting Plan

### Community 129 - "app/admin (6)"
Cohesion: 0.33
Nodes (3): dynamic, NotificationsAdmin(), when()

### Community 130 - "components/audio (6)"
Cohesion: 0.53
Nodes (4): evidenceSpans(), Span, TRANSCRIPT, TranscriptReveal()

### Community 132 - "docs/superpowers (6)"
Cohesion: 0.53
Nodes (5): Better Auth accounts, Per-user BYOK keys, Launch checklist, SQLite + Litestream hosting, Tailscale access

### Community 133 - "lib/services (6)"
Cohesion: 0.33
Nodes (3): NormalizeOutcome, FIXTURES, setup()

### Community 134 - "lib/services (6)"
Cohesion: 0.40
Nodes (5): MAX_SETUP_VALUE_LENGTH, conversationReply, setup(), spokenSetup(), summaryReply

### Community 135 - "next.config.js (5)"
Cohesion: 0.40
Nodes (3): createNextIntlPlugin, nextConfig, withNextIntl

### Community 136 - "package.json (5)"
Cohesion: 0.40
Nodes (5): scripts, build, dev, start, test

### Community 138 - "Kanban.html (4)"
Cohesion: 0.50
Nodes (4): Kanban project board, Done column, Not started column, Ready to build column

### Community 139 - "scripts/seed-report.ts (4)"
Cohesion: 0.50
Nodes (3): file(), dir, wanted

### Community 141 - "package.json (4)"
Cohesion: 0.50
Nodes (4): allowScripts, better-sqlite3@13.0.3, esbuild@0.28.2, fsevents@2.3.3

## Ambiguous Edges - Review These
- `BYOK provider adapter interface (Anthropic/OpenAI/Gemini/Ollama)` → `germanaitutor (project README)`  [AMBIGUOUS]
  README.md · relation: references
- `TRACKS / isTrack in levels.ts` → `en/de message catalogs parity`  [AMBIGUOUS]
  docs/superpowers/plans/2026-09-24-tutoring-phase1b-teaching-loop.md · relation: semantically_similar_to

## Knowledge Gaps
- **803 isolated node(s):** `StructureEntry`, `StructureLesson`, `Phase`, `WordResult`, `UnlockService` (+798 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1267 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **11 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **What is the exact relationship between `BYOK provider adapter interface (Anthropic/OpenAI/Gemini/Ollama)` and `germanaitutor (project README)`?**
  _Edge tagged AMBIGUOUS (relation: references) - confidence is low._
- **What is the exact relationship between `TRACKS / isTrack in levels.ts` and `en/de message catalogs parity`?**
  _Edge tagged AMBIGUOUS (relation: semantically_similar_to) - confidence is low._
- **Why does `vitest` connect `components/admin (41)` to `components/admin (139)`, `components/freestyle (109)`, `components/exam (101)`, `app/api (91)`, `lib/services (82)`, `lib/db (79)`, `lib/tutoring (72)`, `lib/services (68)`, `lib/services (61)`, `lib/tutoring (59)`, `lib/services (58)`, `lib/services (55)`, `components/speaking (51)`, `lib/speaking (51)`, `app/api (50)`, `app/api (50)`, `lib/services (47)`, `app/api (47)`, `lib/services (45)`, `lib/freestyle (44)`, `components/shell (43)`, `components/freestyle (42)`, `lib/curriculum-admin (41)`, `lib/services (41)`, `lib/services (40)`, `lib/services (40)`, `lib/deck (39)`, `lib/speech (38)`, `lib/exam (36)`, `lib/tutoring (36)`, `lib/services (35)`, `app/api (35)`, `app/api (35)`, `lib/services (35)`, `lib/services (35)`, `lib/writing (34)`, `lib/providers (32)`, `app/api (31)`, `lib/errors (30)`, `lib/services (30)`, `components/providers (29)`, `lib/audio (29)`, `lib/services (29)`, `app/api (25)`, `package.json (25)`, `scripts/audio-content-checks.ts (25)`, `lib/services (24)`, `lib/background (24)`, `lib/speech (23)`, `lib/tutoring (22)`, `lib/services (22)`, `components/tutoring (20)`, `lib/services (20)`, `lib/services (20)`, `lib/services (19)`, `components/freestyle (18)`, `lib/tasks (18)`, `components/tutoring (17)`, `lib/writing (17)`, `components/admin (14)`, `components/onboarding (13)`, `app/page.tsx (12)`, `components/tutoring (12)`, `components/tutoring (12)`, `lib/services (12)`, `components/speech (11)`, `components/admin (9)`, `components/tutoring (9)`, `lib/design (9)`, `scripts/merge-teil-sets.test.ts (9)`, `components/admin (8)`, `scripts/merge-lesson-exercises.test.ts (8)`, `components/audio (6)`, `components/freestyle (6)`, `lib/services (6)`, `lib/services (6)`, `app/manifest.ts (4)`, `messages/catalogs.test.ts (4)`?**
  _High betweenness centrality (0.192) - this node is a cross-community bridge._
- **What connects `StructureEntry`, `StructureLesson`, `Phase` to the rest of the system?**
  _803 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `components/admin (139)` be split into smaller, more focused modules?**
  _Cohesion score 0.04233135230945678 - nodes in this community are weakly interconnected._
- **Should `components/tutoring (110)` be split into smaller, more focused modules?**
  _Cohesion score 0.05788156797331109 - nodes in this community are weakly interconnected._
- **Should `components/freestyle (109)` be split into smaller, more focused modules?**
  _Cohesion score 0.046381243628950054 - nodes in this community are weakly interconnected._