// Task 7: SQL on a per-user table that is allowed to run without a user_id filter. Checked by
// lib/db/userScopeGuard.test.ts. `match` is a substring of the SQL literal ('*' = every literal in the file).
// Keep this list small; every entry needs a reason a reviewer can check. An entry nothing matches fails the test.
export type ScopeAllowance = { file: string; match: string; reason: string };

export const USER_SCOPE_ALLOWLIST: ScopeAllowance[] = [
  {
    file: 'lib/db/schema.ts',
    match: '*',
    reason: 'Startup migrations and table rebuilds act on whole tables, before any request (runMigrations); the startup ending=0 reset clears every user\'s stale claim.',
  },
  {
    file: 'lib/services/backupService.ts',
    match: '*',
    reason: 'Instance backup/restore (Owner only): strips every user\'s speech data from a copy of the whole database, and clears clips after a restore.',
  },
  {
    file: 'lib/services/examContentService.ts',
    match: 'FROM exam_sittings WHERE exam_id = ?',
    reason: 'B2 ruling: the "exam in use" checks guard shared exam content, so they count every user\'s sittings on purpose.',
  },
  {
    file: 'lib/services/placementService.ts',
    match: 'DELETE FROM placement_session',
    reason: 'replaceExam (Content admin): a new shared exam ends every user\'s run, each served from the old questions (Task 6 ruling).',
  },
  {
    file: 'lib/services/speechClipService.ts',
    match: 'FROM speech_clips WHERE scope = ?',
    reason: 'createSpeechClipMaintenance.deleteScopeForEveryone: a replaced placement exam removes every user\'s placement recordings.',
  },
  {
    file: 'lib/services/speechClipService.ts',
    match: 'FROM speech_clips WHERE created_at < ?',
    reason: 'createSpeechClipMaintenance.cleanupOlderThan: the worker\'s 6 h age sweep of every user\'s clips (S9: stays global).',
  },
  {
    file: 'lib/services/speechClipService.ts',
    match: "SELECT 'teil:' || json_extract",
    reason: 'The age sweep holds clips of every grading sitting; attempt ids are globally unique, so this spans all users correctly.',
  },
  {
    file: 'lib/services/speechClipService.ts',
    match: 'SELECT file FROM speech_clips WHERE file IS NOT NULL',
    reason: 'The age sweep\'s orphan-file pass needs every row\'s file, or it would delete other users\' live recordings.',
  },
  {
    file: 'lib/services/teilSetService.ts',
    match: 'DELETE FROM teil_seen WHERE set_id = ?',
    reason: 'Content admin deletes a shared Teil set; every user\'s seen row of that set goes with it.',
  },
  {
    file: 'lib/levelExam/sittingSweeper.ts',
    match: 'SELECT id, user_id FROM exam_sittings',
    reason: 'B12 worker sweep: finds due or retryable sittings of every user with their user_id, then hands each to a service built for that user.',
  },
  {
    file: 'lib/services/certificateService.ts',
    match: 'FROM certificates c LEFT JOIN "user" u',
    reason: 'createCertificateAdmin.listAll: the Owner\'s admin list of every user\'s certificates; its only route requires the owner role.',
  },
  {
    file: 'lib/services/certificateService.ts',
    match: 'SELECT * FROM certificates WHERE id = ?',
    reason: 'createCertificateAdmin.getAny: the Owner\'s PDF of any certificate; its only route requires the owner role.',
  },
  {
    file: 'app/badges/badgeRoutes.ts',
    match: 'SELECT id, credential_jwt FROM certificates WHERE id = ?',
    reason: 'The public Open Badge verify lookup by certificate UUID (spec: no session); returns only the id and signed credential.',
  },
];
