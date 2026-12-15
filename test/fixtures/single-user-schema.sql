-- Frozen schema of a single-learner database from before Accounts (main after plan 7, bd58eb7), as
-- runMigrations left it. lib/db/userScopeMigration.test.ts migrates it. Never edit: it stands for real old databases.
CREATE TABLE profile (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      display_name TEXT NOT NULL DEFAULT '',
      ui_language TEXT NOT NULL DEFAULT 'en' CHECK (ui_language IN ('en','de')),
      active_track TEXT NOT NULL DEFAULT 'generic' CHECK (active_track IN ('generic','telc','goethe')),
      active_level TEXT NOT NULL DEFAULT 'A1' CHECK (active_level IN ('A1','A2','B1','B2','C1')),
      theme TEXT NOT NULL DEFAULT 'dark' CHECK (theme IN ('dark','light','system')),
      sound_enabled INTEGER NOT NULL DEFAULT 1,
      onboarding_complete INTEGER NOT NULL DEFAULT 0,
      highest_unlocked_level TEXT NOT NULL DEFAULT 'A1' CHECK (highest_unlocked_level IN ('A1','A2','B1','B2','C1')),
      placement_status TEXT NOT NULL DEFAULT 'pending' CHECK (placement_status IN ('pending','skipped','taken')),
      unlock_notice_level TEXT CHECK (unlock_notice_level IN ('A2','B1','B2','C1')),
      onboarding_choices_saved INTEGER NOT NULL DEFAULT 0,
      daily_review_cap INTEGER NOT NULL DEFAULT 50 CHECK (daily_review_cap BETWEEN 1 AND 500),
      new_words_per_day INTEGER NOT NULL DEFAULT 10 CHECK (new_words_per_day BETWEEN 0 AND 50),
      deck_review_cap INTEGER NOT NULL DEFAULT 50 CHECK (deck_review_cap BETWEEN 1 AND 500),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
CREATE TABLE provider_connections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      provider_type TEXT NOT NULL CHECK (provider_type IN ('anthropic','openai','gemini','ollama')),
      label TEXT,
      encrypted_api_key TEXT,
      ollama_host TEXT,
      selected_model TEXT,
      is_active INTEGER NOT NULL DEFAULT 0,
      last_validated_status TEXT NOT NULL DEFAULT 'untested' CHECK (last_validated_status IN ('valid','invalid','failing','untested')),
      last_validated_at TEXT,
      last_error TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
CREATE TABLE provider_usage (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      connection_id INTEGER NOT NULL REFERENCES provider_connections(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      request_count INTEGER NOT NULL DEFAULT 0,
      token_count INTEGER NOT NULL DEFAULT 0,
      UNIQUE(connection_id, date)
    );
CREATE TABLE memory_store (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entity_type TEXT NOT NULL,
      entity_key TEXT NOT NULL,
      value TEXT NOT NULL,
      updated_by_provider TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(entity_type, entity_key)
    );
CREATE TABLE admin_auth (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
CREATE TABLE milestones (
      id TEXT PRIMARY KEY,
      track TEXT NOT NULL CHECK (track IN ('generic','telc','goethe')),
      level TEXT NOT NULL CHECK (level IN ('A1','A2','B1','B2','C1')),
      title TEXT NOT NULL,
      description TEXT,
      difficulty_rank INTEGER CHECK (difficulty_rank IS NULL OR difficulty_rank >= 1),
      title_de TEXT NOT NULL DEFAULT '',
      description_de TEXT
    );
CREATE TABLE lessons (
      id TEXT PRIMARY KEY,
      track TEXT NOT NULL CHECK (track IN ('generic','telc','goethe')),
      source_level TEXT NOT NULL CHECK (source_level IN ('A1','A2','B1','B2','C1')),
      skill TEXT NOT NULL CHECK (skill IN ('grammar','vocabulary','reading','listening','writing','speaking')),
      title TEXT NOT NULL,
      explanation TEXT,
      examples TEXT,
      title_de TEXT NOT NULL DEFAULT '',
      explanation_de TEXT,
      examples_de TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
CREATE TABLE lesson_placements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
      milestone_id TEXT NOT NULL REFERENCES milestones(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(lesson_id)
    );
CREATE TABLE lesson_track_overrides (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
      track TEXT NOT NULL CHECK (track IN ('generic','telc','goethe')),
      explanation TEXT,
      examples TEXT,
      UNIQUE(lesson_id, track)
    );
CREATE TABLE exercises (
      id TEXT PRIMARY KEY,
      lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
      track TEXT CHECK (track IN ('generic','telc','goethe')),
      type TEXT NOT NULL CHECK (type IN ('multiple_choice','fill_blank','flashcard','free_text','passage_questions','matching','cloze','audio_questions','letter','spoken_response')),
      content TEXT NOT NULL
    );
CREATE TABLE lesson_prerequisites (
      lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
      prerequisite_lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
      PRIMARY KEY (lesson_id, prerequisite_lesson_id)
    );
CREATE TABLE lesson_concept_links (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lesson_a_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
      lesson_b_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(lesson_a_id, lesson_b_id),
      CHECK (lesson_a_id < lesson_b_id)
    );
CREATE TABLE curriculum_meta (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      seed_version TEXT NOT NULL DEFAULT '0',
      last_synced_at TEXT
    );
CREATE TABLE placement_questions (
      id TEXT PRIMARY KEY,
      position INTEGER NOT NULL UNIQUE,
      level TEXT NOT NULL CHECK (level IN ('A1','A2','B1','B2','C1')),
      type TEXT NOT NULL CHECK (type IN ('multiple_choice','fill_blank','free_text','spoken')),
      content TEXT NOT NULL
    );
CREATE TABLE placement_exam_meta (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      source TEXT NOT NULL CHECK (source IN ('bundled','uploaded')),
      content_hash TEXT
    );
CREATE TABLE placement_session (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      started_at TEXT NOT NULL,
      next_position INTEGER NOT NULL,
      score REAL NOT NULL,
      mistakes INTEGER NOT NULL,
      answers TEXT NOT NULL,
      -- The question ids served this session, in order (spoken items are left out when the speech service was down
      -- at start). Empty means the whole stored exam.
      served_ids TEXT NOT NULL DEFAULT '[]'
    );
CREATE TABLE placement_best_result (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      score REAL NOT NULL,
      max_score REAL NOT NULL,
      placed_level TEXT NOT NULL CHECK (placed_level IN ('A1','A2','B1','B2','C1')),
      stop_reason TEXT NOT NULL CHECK (stop_reason IN ('beyond_my_knowledge','five_mistakes','finished')),
      taken_at TEXT NOT NULL
    );
CREATE TABLE lesson_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
      lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
      source TEXT NOT NULL CHECK (source IN ('lesson','queue')),
      result TEXT NOT NULL CHECK (result IN ('correct','almost','wrong')),
      answer_text TEXT,
      ai_feedback TEXT,
      answered_at TEXT NOT NULL,
      answered_on TEXT NOT NULL
    );
CREATE TABLE lesson_completions (
      lesson_id TEXT PRIMARY KEY REFERENCES lessons(id) ON DELETE CASCADE,
      completed_at TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'lesson' CHECK (source IN ('lesson','testout'))
    );
CREATE TABLE exercise_srs_state (
      exercise_id TEXT PRIMARY KEY REFERENCES exercises(id) ON DELETE CASCADE,
      repetitions INTEGER NOT NULL DEFAULT 0,
      ease_factor REAL NOT NULL DEFAULT 2.5,
      interval_days REAL NOT NULL DEFAULT 0,
      next_due_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
CREATE TABLE lesson_chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
      exercise_id TEXT REFERENCES exercises(id) ON DELETE SET NULL,
      practice_exercise_id TEXT REFERENCES practice_exercises(id) ON DELETE SET NULL,
      role TEXT NOT NULL CHECK (role IN ('user','assistant')),
      content TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
CREATE TABLE milestone_testouts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      milestone_id TEXT NOT NULL REFERENCES milestones(id) ON DELETE CASCADE,
      status TEXT NOT NULL CHECK (status IN ('in_progress','passed','failed')),
      exercise_ids TEXT NOT NULL,
      answers TEXT NOT NULL DEFAULT '[]',
      score REAL,
      max_score REAL,
      started_at TEXT NOT NULL,
      finished_at TEXT
    );
CREATE TABLE practice_exercises (
      id TEXT PRIMARY KEY,
      lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK (type IN ('multiple_choice','fill_blank','flashcard','free_text','passage_questions','matching','cloze','audio_questions','letter','spoken_response')),
      content TEXT NOT NULL,
      review_status TEXT NOT NULL DEFAULT 'unreviewed' CHECK (review_status IN ('unreviewed','approved','rejected')),
      created_at TEXT NOT NULL,
      reviewed_at TEXT
    );
CREATE TABLE practice_seen (
      practice_exercise_id TEXT PRIMARY KEY REFERENCES practice_exercises(id) ON DELETE CASCADE,
      served_at TEXT NOT NULL
    );
CREATE TABLE freestyle_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mode TEXT NOT NULL CHECK (mode IN ('conversation','grammar_drill','free_reading','free_writing','spoken','exam_practice')),
      level TEXT NOT NULL CHECK (level IN ('A1','A2','B1','B2','C1')),
      setup TEXT NOT NULL DEFAULT '{}',
      started_at TEXT NOT NULL,
      ending INTEGER NOT NULL DEFAULT 0
    );
CREATE TABLE freestyle_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES freestyle_sessions(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('user','assistant')),
      content TEXT NOT NULL,
      extra TEXT,
      created_at TEXT NOT NULL
    );
CREATE TABLE vocabulary_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lemma TEXT NOT NULL,
      lemma_key TEXT NOT NULL UNIQUE,
      part_of_speech TEXT,
      plural TEXT,
      meaning_en TEXT NOT NULL,
      meaning_de TEXT NOT NULL DEFAULT '',
      example TEXT,
      level TEXT CHECK (level IS NULL OR level IN ('A1','A2','B1','B2','C1')),
      source TEXT NOT NULL CHECK (source IN ('starter','lesson','freestyle','manual')),
      source_ref TEXT,
      status TEXT NOT NULL CHECK (status IN ('not_started','learning')),
      introduced_on TEXT,
      created_at TEXT NOT NULL
    );
CREATE TABLE vocabulary_srs_state (
      item_id INTEGER PRIMARY KEY REFERENCES vocabulary_items(id) ON DELETE CASCADE,
      repetitions INTEGER NOT NULL, ease_factor REAL NOT NULL, interval_days REAL NOT NULL,
      next_due_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
CREATE TABLE vocabulary_answers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id INTEGER NOT NULL REFERENCES vocabulary_items(id) ON DELETE CASCADE,
      rating TEXT NOT NULL CHECK (rating IN ('knew','sort_of','didnt_know')),
      answered_on TEXT NOT NULL, answered_at TEXT NOT NULL
    );
CREATE TABLE teil_sets (
      id TEXT PRIMARY KEY,
      format_id TEXT NOT NULL, part_id TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('starter','unreviewed','approved','rejected','reserved')),
      content TEXT NOT NULL,
      created_at TEXT NOT NULL, reviewed_at TEXT,
      exam_id TEXT
    );
CREATE TABLE teil_seen (
      set_id TEXT PRIMARY KEY REFERENCES teil_sets(id) ON DELETE CASCADE,
      seen_at TEXT NOT NULL
    );
CREATE TABLE teil_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      format_id TEXT NOT NULL, part_id TEXT NOT NULL, set_id TEXT,
      kind TEXT NOT NULL CHECK (kind IN ('practice','mock','exam')),
      mock_id TEXT,
      score REAL, max_score REAL, overtime_seconds INTEGER,
      started_at TEXT NOT NULL, finished_at TEXT,
      answers TEXT,
      grading_started_at TEXT, result TEXT
    );
CREATE TABLE teil_bundle_meta (
      format_id TEXT NOT NULL, part_id TEXT NOT NULL, version TEXT NOT NULL,
      PRIMARY KEY (format_id, part_id)
    );
CREATE TABLE app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE audio_jobs (
      hash TEXT PRIMARY KEY,
      transcript TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending','done','failed','uploaded')),
      attempts INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,
      next_try_at TEXT,
      updated_at TEXT NOT NULL
    );
CREATE TABLE admin_notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kind TEXT NOT NULL,
      problem_key TEXT,
      severity TEXT NOT NULL CHECK (severity IN ('problem','info')),
      title TEXT NOT NULL, body TEXT NOT NULL,
      created_at TEXT NOT NULL, resolved_at TEXT, read_at TEXT,
      email_error TEXT
    );
CREATE TABLE error_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source TEXT NOT NULL CHECK (source IN ('lesson','teil','freestyle_chat','freestyle_writing','speaking')),
      category TEXT NOT NULL,
      wrong TEXT NOT NULL, "right" TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
CREATE TABLE speech_clips (
      id TEXT PRIMARY KEY,
      scope TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('student','partner','examiner')),
      file TEXT,
      transcript TEXT,
      words TEXT,
      created_at TEXT NOT NULL
    );
CREATE TABLE exams (
      id TEXT PRIMARY KEY,
      format_id TEXT NOT NULL,
      kind TEXT NOT NULL CHECK (kind IN ('reserved','generated')),
      review_status TEXT NOT NULL CHECK (review_status IN ('approved','unreviewed','rejected')),
      version TEXT NOT NULL DEFAULT '1',
      source TEXT NOT NULL DEFAULT 'bundled' CHECK (source IN ('bundled','uploaded','generated')),
      created_at TEXT NOT NULL
    );
CREATE TABLE exam_sittings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      exam_id TEXT NOT NULL REFERENCES exams(id),
      format_id TEXT NOT NULL,
      block TEXT NOT NULL CHECK (block IN ('written','oral')),
      status TEXT NOT NULL CHECK (status IN ('preparing','in_progress','grading','passed','failed')),
      started_at TEXT NOT NULL, deadline_at TEXT, finished_at TEXT,
      notes TEXT,
      score REAL, max_score REAL, parts TEXT,
      grading_attempts INTEGER NOT NULL DEFAULT 0,
      next_grading_at TEXT
    );
CREATE TABLE level_clearances (
      track TEXT NOT NULL, level TEXT NOT NULL, cleared_at TEXT NOT NULL,
      PRIMARY KEY (track, level)
    );
CREATE TABLE certificates (
      id TEXT PRIMARY KEY,
      level TEXT NOT NULL, holder_name TEXT NOT NULL, issued_at TEXT NOT NULL,
      written_percent REAL NOT NULL, oral_percent REAL NOT NULL,
      credential_jwt TEXT NOT NULL
    );
CREATE INDEX idx_lesson_concept_links_a ON lesson_concept_links(lesson_a_id);
CREATE INDEX idx_lesson_concept_links_b ON lesson_concept_links(lesson_b_id);
CREATE INDEX idx_lesson_attempts_exercise ON lesson_attempts(exercise_id);
CREATE INDEX idx_lesson_attempts_lesson ON lesson_attempts(lesson_id);
CREATE INDEX idx_lesson_chat_lesson ON lesson_chat_messages(lesson_id);
CREATE UNIQUE INDEX idx_testouts_one_open ON milestone_testouts(milestone_id) WHERE status = 'in_progress';
CREATE INDEX idx_practice_exercises_lesson ON practice_exercises(lesson_id);
CREATE UNIQUE INDEX idx_freestyle_one_open ON freestyle_sessions(mode);
CREATE INDEX idx_vocab_answers_day ON vocabulary_answers(answered_on);
CREATE INDEX idx_teil_sets_part ON teil_sets(format_id, part_id);
CREATE UNIQUE INDEX idx_admin_notifications_open ON admin_notifications(problem_key) WHERE resolved_at IS NULL;
CREATE INDEX idx_error_log_created ON error_log(created_at);
CREATE INDEX idx_speech_clips_scope ON speech_clips(scope);
CREATE UNIQUE INDEX idx_exam_sittings_open ON exam_sittings(format_id, block)
      WHERE status IN ('preparing','in_progress','grading');
CREATE INDEX idx_exam_sittings_format ON exam_sittings(format_id, block, status);
CREATE INDEX idx_lesson_chat_messages_practice ON lesson_chat_messages(practice_exercise_id);
CREATE INDEX idx_teil_sets_exam ON teil_sets(exam_id);
