import type Database from 'better-sqlite3';
import { strToU8, zipSync, type Zippable } from 'fflate';
import { PER_USER_TABLES, type PerUserTable } from '../db/userScope';

// Task 9 (spec: Data rights; preflight S15): the personal export, GET /api/me/export. A zip with one `<table>.json` per
// PER_USER_TABLES table (the user's rows, every column as stored), `freestyle_messages.json` (the messages of their
// Freestyle sessions), `user.json` (id, email, name, createdAt), `user_roles.json`, and `README.txt` in English and
// German. Left out on purpose: the encrypted API keys, and Better Auth's session, account (password hash, OAuth
// tokens), passkey and verification rows. Speech clip rows are included; their audio files are not (they are
// temporary, removed within hours).
// Columns never exported, per table. Any new secret column must be added here (personalExport.test.ts checks the
// seeded secrets of every table stay out).
const LEFT_OUT: Partial<Record<PerUserTable, string[]>> = { provider_connections: ['encrypted_api_key'] };

const DESCRIBE: Record<PerUserTable, [en: string, de: string]> = {
  profile: ['your profile and settings', 'dein Profil und deine Einstellungen'],
  provider_connections: ['your AI provider connections (without the API keys)', 'deine KI-Anbieter (ohne die API-Schlüssel)'],
  provider_usage: ['requests and tokens per day and provider', 'Anfragen und Tokens pro Tag und Anbieter'],
  memory_store: ["what the tutor remembers about you", 'was sich der Tutor über dich merkt'],
  lesson_attempts: ['your answers in lessons and practice', 'deine Antworten in Lektionen und Übungen'],
  lesson_completions: ['the lessons you completed', 'deine abgeschlossenen Lektionen'],
  exercise_srs_state: ['your review schedule for exercises', 'dein Wiederholungsplan für Übungen'],
  lesson_chat_messages: ['your lesson chats with the tutor', 'deine Lektions-Chats mit dem Tutor'],
  milestone_testouts: ['your milestone test-outs', 'deine Meilenstein-Einstufungen'],
  placement_session: ['a placement test in progress', 'ein laufender Einstufungstest'],
  placement_best_result: ['your best placement result', 'dein bestes Einstufungsergebnis'],
  practice_seen: ['practice items you were shown', 'Übungsaufgaben, die dir gezeigt wurden'],
  freestyle_sessions: ['your Freestyle sessions', 'deine Freestyle-Sitzungen'],
  vocabulary_items: ['the words in your deck', 'die Wörter in deinem Kartenstapel'],
  vocabulary_srs_state: ['your review schedule for words', 'dein Wiederholungsplan für Wörter'],
  vocabulary_answers: ['your answers to word cards', 'deine Antworten auf Wortkarten'],
  teil_seen: ['exam practice sets you were shown', 'Prüfungsübungen, die dir gezeigt wurden'],
  teil_attempts: ['your exam practice attempts and results', 'deine Prüfungsübungen und Ergebnisse'],
  exam_sittings: ['your level exam sittings', 'deine Niveauprüfungen'],
  level_clearances: ['the levels you cleared', 'die Niveaus, die du bestanden hast'],
  certificates: ['your certificates', 'deine Zertifikate'],
  speech_clips: ['recording transcripts (the audio is not included)', 'Transkripte deiner Aufnahmen (ohne die Audiodateien)'],
  error_log: ['your error log', 'dein Fehlerprotokoll'],
};
const EXTRA: [file: string, en: string, de: string][] = [
  ['freestyle_messages.json', 'the messages of your Freestyle sessions', 'die Nachrichten deiner Freestyle-Sitzungen'],
  ['user.json', 'your account: id, email, name, created', 'dein Konto: ID, E-Mail, Name, erstellt'],
  ['user_roles.json', 'your roles', 'deine Rollen'],
];

function readme(): string {
  const files: [string, string, string][] = [...PER_USER_TABLES.map((t) => [`${t}.json`, ...DESCRIBE[t]] as [string, string, string]), ...EXTRA];
  const list = (i: 1 | 2) => files.map((f) => `  ${f[0]}: ${f[i]}`).join('\n');
  return [
    'Your data from NaDoch!',
    '',
    'Each .json file holds a list of rows of one database table, with the columns as the app stores them. Dates are',
    'ISO 8601 (UTC). Some columns hold JSON as text. Not included: your API keys, your password, sign-in sessions and',
    'passkeys, and recording audio files (recordings are deleted within hours).',
    '',
    list(1),
    '',
    '---',
    '',
    'Deine Daten aus NaDoch!',
    '',
    'Jede .json-Datei enthält eine Liste der Zeilen einer Datenbanktabelle, mit den Spalten, wie die App sie speichert.',
    'Datumsangaben sind ISO 8601 (UTC). Manche Spalten enthalten JSON als Text. Nicht enthalten: deine API-Schlüssel,',
    'dein Passwort, Anmeldesitzungen und Passkeys sowie Audiodateien von Aufnahmen (Aufnahmen werden nach wenigen',
    'Stunden gelöscht).',
    '',
    list(2),
    '',
  ].join('\n');
}

const json = (value: unknown) => strToU8(JSON.stringify(value, null, 2));

export function exportUserData(db: Database.Database, userId: string): Uint8Array {
  const zip: Zippable = {};
  db.transaction(() => {
    for (const table of PER_USER_TABLES) {
      const rows = db.prepare(`SELECT * FROM ${table} WHERE user_id = ? ORDER BY rowid`).all(userId) as Record<string, unknown>[];
      const drop = LEFT_OUT[table] ?? [];
      zip[`${table}.json`] = json(rows.map((row) => Object.fromEntries(Object.entries(row).filter(([k]) => !drop.includes(k)))));
    }
    zip['freestyle_messages.json'] = json(
      db.prepare('SELECT m.* FROM freestyle_messages m JOIN freestyle_sessions s ON s.id = m.session_id WHERE s.user_id = ? ORDER BY m.id').all(userId),
    );
    zip['user.json'] = json(db.prepare('SELECT id, email, name, createdAt FROM "user" WHERE id = ?').get(userId) ?? null);
    zip['user_roles.json'] = json(db.prepare('SELECT user_id, role FROM user_roles WHERE user_id = ? ORDER BY role').all(userId));
  })();
  zip['README.txt'] = strToU8(readme());
  return zipSync(zip);
}
