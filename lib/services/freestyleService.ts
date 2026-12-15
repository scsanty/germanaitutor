import type Database from 'better-sqlite3';
import type { CefrLevel } from '../types';
import { FREESTYLE_MODES, isModeEnabled, type FreestyleMode } from '../freestyle/modes';
import { SCENARIOS } from '../freestyle/scenarios';
import { buildArticlePrompt, buildConversationPrompt, buildDrillPrompt, buildSummaryPrompt, buildWritingPrompt } from '../freestyle/prompts';
import { parseArticleReply, parseConversationReply, parseDrillReply, parseSummaryReply, parseWritingReply } from '../freestyle/replies';
import type { SessionMessage, SessionSummary, SessionView } from '../freestyle/sessionViews';
import { errorBodyFor, type ApiErrorBody, type ErrorCode, type ErrorParams } from '../tutoring/errorCodes';
import { isAtOrBelow, isCefrLevel, levelsUpTo } from '../tutoring/levels';
import { generateWithActiveProvider, isAiAvailable, type AiRequest, type AiResult } from './aiService';
import { generateParsed } from './freestyleAi';
import { recordMistakes } from './errorLogService';
import { createProfileService } from './profileService';
import { createContentText } from './contentText';
import { loadLevelGating } from './levelGating';
import { createSpeechClipService } from './speechClipService';
import { PARTNER_VOICES } from '../speaking/voices';
import { getSpeechProvider, type SpeechProvider } from '../speech/speechProvider';
import { isSpeechUp } from '../speech/speechAvailability';

// Spec: Freestyle never writes to lesson attempts, completions, exercise reviews or anything the
// tree reads. It touches only freestyle_sessions and freestyle_messages; End deletes both, and the
// summary is returned once and never stored.

export type FreestyleErrorKind = 'not_found' | 'bad_request' | 'locked' | 'busy' | 'ai_failed' | 'unavailable';
const STATUS: Record<FreestyleErrorKind, number> = { not_found: 404, bad_request: 400, locked: 403, busy: 409, ai_failed: 502, unavailable: 503 };
// S10: `busy` means the session is ending: a second End, or a turn or new article while an End
// runs. It maps to session_ending.
const CODE: Record<FreestyleErrorKind, ErrorCode> = {
  not_found: 'not_found',
  bad_request: 'bad_request',
  locked: 'level_locked',
  busy: 'session_ending',
  ai_failed: 'ai_failed',
  unavailable: 'speech_unavailable',
};

export class FreestyleError extends Error {
  readonly code: ErrorCode;
  constructor(message: string, readonly kind: FreestyleErrorKind, code?: ErrorCode, readonly params?: ErrorParams) {
    super(message);
    this.code = code ?? CODE[kind];
  }
}

export function toFreestyleErrorResponse(err: unknown): { status: number; body: ApiErrorBody } | null {
  if (!(err instanceof FreestyleError)) return null;
  return { status: STATUS[err.kind], body: errorBodyFor(err) };
}

interface SessionRow {
  id: number;
  mode: FreestyleMode;
  level: CefrLevel;
  setup: string;
  ending: number;
}

const isPlainObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const nonEmpty = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;

// The setup keys each mode accepts (the brief's setup shapes); `article` is written by the server.
const SETUP_KEYS: Partial<Record<FreestyleMode, readonly string[]>> = {
  conversation: ['scenarioId', 'topic'],
  spoken: ['scenarioId', 'topic'],
  grammar_drill: ['topic'],
  free_reading: ['topic'],
  free_writing: ['prompt'],
};
export const MAX_SETUP_VALUE_LENGTH = 200;
// Including the current message, the history sent to the AI stays within the prompts' 20-message window.
const HISTORY_LIMIT = 19;
// Only Anthropic applies the cap (see GenerateTextParams.maxTokens), where it counts the reply alone.
const WRITING_MAX_TOKENS = 8192;

export function createFreestyleService(
  db: Database.Database,
  deps: {
    // Task 5: the signed-in user (their profile and AI key; Task 7 scopes the session rows).
    userId: string;
    generate?: (request: AiRequest) => Promise<AiResult>;
    now?: () => Date;
    // Spoken conversation: the speech service (tests inject fakes), the clip folder and the availability check.
    provider?: SpeechProvider;
    clipsDir?: string;
    speechUp?: () => Promise<boolean>;
  }
) {
  const generate = deps.generate ?? ((request: AiRequest) => generateWithActiveProvider(db, request, deps.userId));
  const now = deps.now ?? (() => new Date());
  const profiles = createProfileService(db, { userId: deps.userId });
  const speechUp = deps.speechUp ?? (() => isSpeechUp(db));
  const clips = createSpeechClipService(db, { userId: deps.userId, provider: deps.provider, dir: deps.clipsDir, now });

  // Task 7: the user's own session of the mode; messages are reached only through it (they have no user_id).
  function row(mode: FreestyleMode): SessionRow | undefined {
    return db.prepare('SELECT id, mode, level, setup, ending FROM freestyle_sessions WHERE user_id = ? AND mode = ?').get(deps.userId, mode) as
      | SessionRow
      | undefined;
  }

  function messagesOf(sessionId: number): SessionMessage[] {
    return (
      db
        .prepare(
          `SELECT m.id, m.role, m.content, m.extra FROM freestyle_messages m JOIN freestyle_sessions s ON s.id = m.session_id AND s.user_id = ?
           WHERE m.session_id = ? ORDER BY m.id`
        )
        .all(deps.userId, sessionId) as {
        id: number;
        role: 'user' | 'assistant';
        content: string;
        extra: string | null;
      }[]
    ).map((m) => ({ ...m, extra: m.extra ? JSON.parse(m.extra) : null }));
  }

  // A spoken session can outlive its reply clips (the worker deletes clips after 6 h). Such a reply is shown as
  // text only: `expired` hides its play button without the "Audio unavailable" note of a failed render.
  function withExpiredClips(messages: SessionMessage[]): SessionMessage[] {
    const live = db.prepare('SELECT 1 FROM speech_clips WHERE id = ? AND user_id = ? AND file IS NOT NULL');
    return messages.map((m) => {
      const clipId = m.extra?.clipId;
      if (m.role !== 'assistant' || m.extra?.audio !== true || typeof clipId !== 'string' || live.get(clipId, deps.userId)) return m;
      return { ...m, extra: { ...m.extra, audio: false, expired: true } };
    });
  }

  function view(r: SessionRow): SessionView {
    const messages = messagesOf(r.id);
    return { mode: r.mode, level: r.level, setup: JSON.parse(r.setup), messages: r.mode === 'spoken' ? withExpiredClips(messages) : messages };
  }

  function addMessage(sessionId: number, role: 'user' | 'assistant', content: string, extra: unknown = null): SessionMessage {
    // Written only into the user's own session (Task 7).
    const { lastInsertRowid, changes } = db
      .prepare(
        `INSERT INTO freestyle_messages (session_id, role, content, extra, created_at)
         SELECT id, ?, ?, ?, ? FROM freestyle_sessions WHERE id = ? AND user_id = ?`
      )
      .run(role, content, extra === null ? null : JSON.stringify(extra), now().toISOString(), sessionId, deps.userId);
    if (changes === 0) throw new FreestyleError('No open session for this mode', 'not_found');
    return { id: Number(lastInsertRowid), role, content, extra: extra as Record<string, unknown> | null };
  }

  async function ask<T>(request: AiRequest, parse: (text: string) => T | null): Promise<T> {
    const result = await generateParsed(generate, request, parse);
    if (!result.ok) throw new FreestyleError(result.error, 'ai_failed', result.code, result.params);
    return result.value;
  }

  function requireMode(mode: FreestyleMode): void {
    if (!isModeEnabled(mode)) throw new FreestyleError(`Unknown mode: ${mode}`, 'not_found');
  }

  // S12: exam practice runs timed Teile on its own routes; it never has a session.
  function requireSessionMode(mode: FreestyleMode): void {
    requireMode(mode);
    if (mode === 'exam_practice') throw new FreestyleError('Exam practice has no sessions', 'bad_request');
  }

  function requireSession(mode: FreestyleMode): SessionRow {
    requireSessionMode(mode);
    const r = row(mode);
    if (!r) throw new FreestyleError('No open session for this mode', 'not_found');
    return r;
  }

  // The session can be ended while an AI call is running; nothing is written to a session that is gone.
  function stillOpen(r: SessionRow): void {
    const current = row(r.mode);
    if (!current || current.id !== r.id) throw new FreestyleError('No open session for this mode', 'not_found');
    if (current.ending) throw new FreestyleError('This session is already ending', 'busy');
  }

  // Some providers reject a conversation that opens with the assistant. The opener or first drill
  // question carries context, so it stays, behind a synthetic learner turn. The window is trimmed
  // here so the prompts' own slice(-20) keeps that first learner turn.
  function history(sessionId: number): { role: 'user' | 'assistant'; content: string }[] {
    const recent = messagesOf(sessionId)
      .slice(-HISTORY_LIMIT)
      .map((m) => ({ role: m.role, content: m.content }));
    return recent[0]?.role === 'assistant' ? [{ role: 'user', content: 'Start.' }, ...recent] : recent;
  }

  function validateSetup(mode: FreestyleMode, level: CefrLevel, setup: unknown): Record<string, unknown> {
    if (!isPlainObject(setup)) throw new FreestyleError('setup must be an object', 'bad_request');
    const allowed = SETUP_KEYS[mode] ?? [];
    for (const [key, value] of Object.entries(setup)) {
      if (!allowed.includes(key)) throw new FreestyleError(`Unknown setup field: ${key}`, 'bad_request');
      if (typeof value !== 'string' || value.length > MAX_SETUP_VALUE_LENGTH) {
        throw new FreestyleError(`setup.${key} must be a string of at most ${MAX_SETUP_VALUE_LENGTH} characters`, 'bad_request');
      }
    }
    if ((mode === 'conversation' || mode === 'spoken') && setup.scenarioId !== undefined) {
      const scenario = SCENARIOS.find((s) => s.id === setup.scenarioId);
      if (!scenario) throw new FreestyleError('Unknown scenario', 'bad_request');
      if (scenario.level !== level) throw new FreestyleError(`Scenario ${scenario.id} is not a ${level} scenario`, 'bad_request');
    }
    if ((mode === 'grammar_drill' || mode === 'free_reading') && !nonEmpty(setup.topic)) throw new FreestyleError('Choose a topic', 'bad_request');
    return { ...setup };
  }

  function overview() {
    return {
      modes: FREESTYLE_MODES.filter((m) => m.enabled).map((m) => ({ mode: m.mode, enabled: true, open: m.mode !== 'exam_practice' && !!row(m.mode) })),
      aiAvailable: isAiAvailable(db, deps.userId),
      levels: levelsUpTo(profiles.getProfile().highestUnlockedLevel),
      // Spec: setup defaults to the active level.
      activeLevel: profiles.getProfile().activeLevel,
    };
  }

  function session(mode: FreestyleMode): SessionView | null {
    requireMode(mode);
    const r = row(mode);
    return r ? view(r) : null;
  }

  async function start(mode: FreestyleMode, input: { level: CefrLevel; setup: Record<string, unknown> }): Promise<SessionView> {
    requireSessionMode(mode);
    // S27: a value that isn't a level is a bad request; a real level above the ceiling is locked.
    if (!isCefrLevel(input.level)) throw new FreestyleError(`Not a level: ${String(input.level)}`, 'bad_request');
    const setup = validateSetup(mode, input.level, input.setup);
    const open = row(mode);
    // A session that is ending can't be resumed; its End is still deciding whether it stays.
    if (open?.ending) throw new FreestyleError('This session is already ending', 'busy');
    if (open) return view(open);
    if (!isAtOrBelow(input.level, profiles.getProfile().highestUnlockedLevel)) {
      throw new FreestyleError(`Level ${input.level} is locked`, 'locked', 'level_locked', { level: input.level });
    }
    // A spoken session records and transcribes, so it needs the speech service to be created (not to be resumed).
    if (mode === 'spoken' && !(await speechUp())) throw new FreestyleError("The speech service isn't available right now", 'unavailable');
    let first: string | null = null;
    if ((mode === 'conversation' || mode === 'spoken') && setup.scenarioId !== undefined) {
      first = SCENARIOS.find((s) => s.id === setup.scenarioId)!.opener;
    }
    if (mode === 'grammar_drill') {
      first = (await ask(buildDrillPrompt({ level: input.level, topic: String(setup.topic), history: [], answer: null }), parseDrillReply)).next;
    }
    if (mode === 'free_reading') {
      setup.article = await ask(buildArticlePrompt({ level: input.level, topic: String(setup.topic) }), parseArticleReply);
    }
    // A concurrent start may have opened the mode while the AI ran; that one wins and is resumed.
    const raced = row(mode);
    if (raced?.ending) throw new FreestyleError('This session is already ending', 'busy');
    if (raced) return view(raced);
    const created = db.transaction(() => {
      const { lastInsertRowid } = db
        .prepare('INSERT INTO freestyle_sessions (user_id, mode, level, setup, started_at) VALUES (?, ?, ?, ?, ?)')
        .run(deps.userId, mode, input.level, JSON.stringify(setup), now().toISOString());
      if (first) addMessage(Number(lastInsertRowid), 'assistant', first);
    });
    created();
    return view(row(mode)!);
  }

  // One conversation exchange, shared by the typed and the spoken conversation so they can't drift.
  function askConversation(r: SessionRow, setup: Record<string, unknown>, text: string) {
    const scenario = SCENARIOS.find((s) => s.id === setup.scenarioId);
    const topic = nonEmpty(setup.topic) ? setup.topic : null;
    return ask(buildConversationPrompt({ level: r.level, scenario: scenario?.title.de ?? null, topic, history: history(r.id), message: text }), parseConversationReply);
  }

  // The student's message is stored only after the AI answered, so a failure leaves the thread clean.
  async function turn(mode: FreestyleMode, input: string | { clipId: string }): Promise<SessionMessage[]> {
    const r = requireSession(mode);
    if (mode === 'spoken') return spokenTurn(r, input);
    const text = input;
    if (typeof text !== 'string' || !nonEmpty(text)) throw new FreestyleError('Write something first', 'bad_request');
    if (r.ending) throw new FreestyleError('This session is already ending', 'busy');
    const setup = JSON.parse(r.setup) as Record<string, unknown>;
    const save = (userExtra: unknown, reply: string, replyExtra: unknown = null): SessionMessage[] => {
      stillOpen(r);
      return db.transaction(() => [addMessage(r.id, 'user', text, userExtra), addMessage(r.id, 'assistant', reply, replyExtra)])();
    };
    if (mode === 'conversation') {
      const reply = await askConversation(r, setup, text);
      const added = save({ corrections: reply.corrections }, reply.reply);
      recordMistakes(db, deps.userId, 'freestyle_chat', reply.corrections, { now });
      return added;
    }
    if (mode === 'grammar_drill') {
      const reply = await ask(buildDrillPrompt({ level: r.level, topic: String(setup.topic), history: history(r.id), answer: text }), parseDrillReply);
      return save(null, reply.next, { verdict: reply.verdict, explanation: reply.explanation });
    }
    if (mode === 'free_writing') {
      const prompt = nonEmpty(setup.prompt) ? setup.prompt : '';
      // B1: a corrected text plus every correction outgrows the adapter's default output cap.
      const reply = await ask({ ...buildWritingPrompt({ level: r.level, prompt, text }), maxTokens: WRITING_MAX_TOKENS }, parseWritingReply);
      const added = save(null, reply.corrected, { corrections: reply.corrections, comment: reply.comment });
      // I5: a resubmission logs its corrections again.
      recordMistakes(db, deps.userId, 'freestyle_writing', reply.corrections, { now });
      return added;
    }
    throw new FreestyleError('This mode has no turns', 'bad_request');
  }

  // The student's recording is a clip in `freestyle:spoken`; its transcript is the message. The reply is rendered
  // in the partner's voice into a clip of the same scope, and a failed render keeps the text only.
  async function spokenTurn(r: SessionRow, input: string | { clipId: string }): Promise<SessionMessage[]> {
    if (typeof input === 'string' || !nonEmpty(input?.clipId)) throw new FreestyleError('clipId is required', 'bad_request');
    if (r.ending) throw new FreestyleError('This session is already ending', 'busy');
    const clip = clips.getClip(input.clipId);
    if (!clip || clip.scope !== 'freestyle:spoken' || clip.role !== 'student') throw new FreestyleError('Unknown recording', 'bad_request');
    if (messagesOf(r.id).some((m) => m.extra?.clipId === clip.id)) throw new FreestyleError('That recording was already sent', 'bad_request');
    const text = clip.transcript ?? '';
    if (!nonEmpty(text)) throw new FreestyleError('Nothing was heard in that recording', 'bad_request');
    const setup = JSON.parse(r.setup) as Record<string, unknown>;
    const reply = await askConversation(r, setup, text);
    let audio: Buffer | null = null;
    try {
      audio = await (deps.provider ?? getSpeechProvider(db)).render({ segments: [{ text: reply.reply, voice: PARTNER_VOICES.f }], filter: 'none', pauseMs: 600 });
    } catch {
      audio = null;
    }
    const replyClipId = clips.savePartnerClip('freestyle:spoken', audio, reply.reply);
    let added: SessionMessage[];
    try {
      stillOpen(r);
      added = db.transaction(() => {
        // A concurrent request may have stored this recording while the AI ran.
        if (messagesOf(r.id).some((m) => m.extra?.clipId === clip.id)) throw new FreestyleError('That recording was already sent', 'bad_request');
        return [
          addMessage(r.id, 'user', text, { corrections: reply.corrections, clipId: clip.id }),
          addMessage(r.id, 'assistant', reply.reply, { clipId: replyClipId, audio: audio !== null }),
        ];
      })();
    } catch (err) {
      clips.deleteClip(replyClipId);
      throw err;
    }
    recordMistakes(db, deps.userId, 'freestyle_chat', reply.corrections, { now });
    return added;
  }

  async function newArticle(): Promise<SessionView> {
    const r = requireSession('free_reading');
    if (r.ending) throw new FreestyleError('This session is already ending', 'busy');
    const setup = JSON.parse(r.setup) as Record<string, unknown>;
    setup.article = await ask(buildArticlePrompt({ level: r.level, topic: String(setup.topic) }), parseArticleReply);
    stillOpen(r);
    db.prepare('UPDATE freestyle_sessions SET setup = ? WHERE id = ? AND user_id = ?').run(JSON.stringify(setup), r.id, deps.userId);
    return view(row('free_reading')!);
  }

  // A reading session has no messages; its article is what the summary is about.
  function transcriptOf(r: SessionRow): string {
    const lines: string[] = [];
    const article = (JSON.parse(r.setup) as { article?: { title?: unknown; text?: unknown } }).article;
    if (r.mode === 'free_reading' && article && typeof article.title === 'string' && typeof article.text === 'string') {
      lines.push(`Article read by the learner: ${article.title}`, article.text);
    }
    lines.push(...messagesOf(r.id).map((m) => `${m.role}: ${m.content}`));
    return lines.join('\n') || '(no messages)';
  }

  async function end(mode: FreestyleMode, opts: { skipSummary?: boolean }): Promise<SessionSummary | null> {
    const r = requireSession(mode);
    // Review Focus 1: claim the End synchronously, before any await. A second End (with or
    // without a summary) while this one runs is refused, so there is one summary call and one delete.
    const claimed = db.prepare('UPDATE freestyle_sessions SET ending = 1 WHERE id = ? AND user_id = ? AND ending = 0').run(r.id, deps.userId).changes === 1;
    if (!claimed) throw new FreestyleError('This session is already ending', 'busy');
    // Messages go with the session (ON DELETE CASCADE, plus an explicit delete for safety).
    const remove = db.transaction(() => {
      db.prepare('DELETE FROM freestyle_messages WHERE session_id IN (SELECT id FROM freestyle_sessions WHERE id = ? AND user_id = ?)').run(r.id, deps.userId);
      db.prepare('DELETE FROM freestyle_sessions WHERE id = ? AND user_id = ?').run(r.id, deps.userId);
    });
    // Spoken: the recordings go with the session.
    const removeAll = () => {
      remove();
      if (mode === 'spoken') clips.deleteScope('freestyle:spoken');
    };
    if (opts.skipSummary) {
      removeAll();
      return null;
    }
    const transcript = transcriptOf(r);
    try {
      const summary = await ask(buildSummaryPrompt({ mode, level: r.level, transcript }), parseSummaryReply);
      removeAll();
      return summary;
    } catch (err) {
      // The summary failed: release the claim and keep the session so the student can retry.
      db.prepare('UPDATE freestyle_sessions SET ending = 0 WHERE id = ? AND user_id = ?').run(r.id, deps.userId);
      throw err;
    }
  }

  // S16: the active track's grammar lesson titles at an unlocked level, ranked milestones only, in tree order.
  function grammarTopics(level: unknown): string[] {
    if (!isCefrLevel(level)) throw new FreestyleError(`Not a level: ${String(level)}`, 'bad_request');
    const profile = profiles.getProfile();
    if (!isAtOrBelow(level, profile.highestUnlockedLevel)) {
      throw new FreestyleError(`Level ${level} is locked`, 'locked', 'level_locked', { level });
    }
    const isGrammar = db.prepare('SELECT 1 FROM lessons WHERE id = ? AND skill = ?');
    const text = createContentText(db);
    const titles = loadLevelGating(db, deps.userId, profile.activeTrack, level)
      .lessonsInTreeOrder()
      .filter((id) => isGrammar.get(id, 'grammar'))
      .map((id) => text.lessonTitle(id, profile.uiLanguage));
    return [...new Set(titles)];
  }

  return { overview, session, start, turn, newArticle, end, grammarTopics };
}
