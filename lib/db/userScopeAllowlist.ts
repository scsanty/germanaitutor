// Task 7: SQL on a per-user table that is allowed to run without a user_id filter. Checked by
// lib/db/userScopeGuard.test.ts. `sql` is the WHOLE literal with whitespace collapsed (a template's interpolations
// read `${…}`), and it must match exactly ONE literal of `file`: a second, identical query (for instance a per-user
// query that lost its user filter) fails the test instead of hiding behind the entry (review I-1). '*' exempts a whole
// file; only startup migrations and the Owner-only backup qualify, and no request-time SQL may be added to them.
export type ScopeAllowance = { file: string; sql: string; reason: string };

const SPEECH = 'lib/services/speechClipService.ts';

export const USER_SCOPE_ALLOWLIST: ScopeAllowance[] = [
  {
    file: 'lib/db/schema.ts',
    sql: '*',
    reason: "Startup migrations and table rebuilds act on whole tables before any request (runMigrations), and the startup ending=0 reset clears every user's stale claim. No request-time SQL belongs in this file.",
  },
  {
    file: 'lib/services/backupService.ts',
    sql: '*',
    reason: "Owner-only instance backup and restore: strips every user's speech data from a VACUUM copy, and clears clips after a restore. No request-time SQL belongs in this file.",
  },
  {
    file: 'lib/services/examContentService.ts',
    sql: "SELECT 1 FROM exam_sittings WHERE exam_id = ? AND status IN ('preparing','in_progress','grading') LIMIT 1",
    reason: 'B2 ruling: the bundled-exam refresh waits while any user has a sitting open on the shared exam.',
  },
  {
    file: 'lib/services/examContentService.ts',
    sql: 'SELECT COUNT(*) AS n FROM exam_sittings WHERE exam_id = ?',
    reason: "B2 ruling: the admin exam list counts every user's sittings of a shared exam.",
  },
  {
    file: 'lib/services/placementService.ts',
    sql: 'DELETE FROM placement_session',
    reason: "replaceExam (Content admin): a new shared exam ends every user's run, each served from the old questions (Task 6 ruling).",
  },
  {
    file: SPEECH,
    sql: 'SELECT id, file FROM speech_clips WHERE scope = ?',
    reason: "createSpeechClipMaintenance.deleteScopeForEveryone: a replaced placement exam removes every user's placement recordings.",
  },
  {
    file: SPEECH,
    sql: 'DELETE FROM speech_clips WHERE scope = ?',
    reason: "createSpeechClipMaintenance.deleteScopeForEveryone: a replaced placement exam removes every user's placement recordings.",
  },
  {
    file: SPEECH,
    sql: "scope IN ( SELECT 'teil:' || json_extract(p.value, '$.attemptId') FROM exam_sittings s, json_each(s.parts) p WHERE s.status = 'grading' AND s.finished_at >= ? AND json_extract(p.value, '$.attemptId') IS NOT NULL)",
    reason: 'The age sweep holds clips of every grading sitting; attempt ids are globally unique, so this spans all users correctly.',
  },
  {
    file: SPEECH,
    sql: 'SELECT id, file FROM speech_clips WHERE created_at < ? AND NOT ${…}',
    reason: "createSpeechClipMaintenance.cleanupOlderThan: the worker's 6 h age sweep of every user's clips (S9: stays global).",
  },
  {
    file: SPEECH,
    sql: 'DELETE FROM speech_clips WHERE created_at < ? AND NOT ${…}',
    reason: "createSpeechClipMaintenance.cleanupOlderThan: the worker's 6 h age sweep of every user's clips (S9: stays global).",
  },
  {
    file: SPEECH,
    sql: 'SELECT file FROM speech_clips WHERE file IS NOT NULL',
    reason: "The age sweep's orphan-file pass needs every row's file, or it would delete other users' live recordings.",
  },
  {
    file: 'lib/services/teilSetService.ts',
    sql: 'DELETE FROM teil_seen WHERE set_id = ?',
    reason: "Content admin deletes a shared Teil set; every user's seen row of that set goes with it.",
  },
  {
    file: 'lib/levelExam/sittingSweeper.ts',
    sql: "SELECT id, user_id FROM exam_sittings WHERE status IN ('preparing','in_progress') AND deadline_at <= ? ORDER BY id",
    reason: 'B12 worker sweep: finds due sittings of every user with their user_id, then hands each to a service built for that user.',
  },
  {
    file: 'lib/levelExam/sittingSweeper.ts',
    sql: "SELECT id, user_id FROM exam_sittings WHERE status = 'grading' AND (next_grading_at IS NULL OR next_grading_at <= ?) ORDER BY id",
    reason: 'B12 worker sweep: finds retryable grading sittings of every user, then hands each to a service built for that user.',
  },
  {
    file: 'lib/services/certificateService.ts',
    sql: 'SELECT c.*, u.email AS email FROM certificates c LEFT JOIN "user" u ON u.id = c.user_id ORDER BY c.issued_at DESC, c.id',
    reason: "createCertificateAdmin.listAll: the Owner's admin list of every user's certificates; its only route requires the owner role.",
  },
  {
    file: 'lib/services/certificateService.ts',
    sql: 'SELECT * FROM certificates WHERE id = ?',
    reason: "createCertificateAdmin.getAny: the Owner's PDF of any certificate; its only route requires the owner role.",
  },
  {
    file: 'app/badges/badgeRoutes.ts',
    sql: 'SELECT id, credential_jwt FROM certificates WHERE id = ?',
    reason: 'The public Open Badge verify lookup by certificate UUID (spec: no session); returns only the id and signed credential.',
  },
];
