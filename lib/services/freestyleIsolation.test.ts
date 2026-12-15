import { describe, it, expect, vi } from 'vitest';
import { createDbClient } from '../db/client';
import { createProfileService } from './profileService';
import { createFreestyleService } from './freestyleService';
import { testUser } from '@/test/users';

// Task 7: Freestyle sessions, their messages and their reply clips are per user (messages through their session).
const conversationReply = JSON.stringify({ corrections: [], reply: 'Wohin bist du gegangen?' });
const summaryReply = JSON.stringify({ wentWell: [], mistakes: [], words: [] });

function twoUsers() {
  const db = createDbClient(':memory:');
  const generate = vi.fn(async () => ({ ok: true as const, text: conversationReply }));
  const serviceOf = (id: string) => {
    const userId = testUser(db, { id });
    createProfileService(db, { userId }).writeLevelState({ highestUnlockedLevel: 'B1', activeLevel: 'B1' });
    return createFreestyleService(db, { userId, generate, now: () => new Date('2026-09-29T10:00:00Z') });
  };
  return { db, generate, anna: serviceOf('anna'), ben: serviceOf('ben') };
}

describe('freestyleService per user', () => {
  it("never shows, resumes or continues another user's open session", async () => {
    const { db, anna, ben } = twoUsers();
    await anna.start('conversation', { level: 'B1', setup: { scenarioId: 'b1-doctor' } });
    await anna.turn('conversation', 'Anna sagt etwas Privates.');
    expect(ben.session('conversation')).toBeNull();
    expect(ben.overview().modes.find((m) => m.mode === 'conversation')?.open).toBe(false);
    await expect(ben.turn('conversation', 'Hallo')).rejects.toMatchObject({ kind: 'not_found' });
    const benStart = await ben.start('conversation', { level: 'A1', setup: {} });
    expect(benStart.level).toBe('A1');
    expect(JSON.stringify(benStart.messages)).not.toContain('Anna sagt');
    expect(db.prepare('SELECT user_id, level FROM freestyle_sessions ORDER BY user_id').all()).toEqual([
      { user_id: 'anna', level: 'B1' },
      { user_id: 'ben', level: 'A1' },
    ]);
  });

  it("ends only the user's own session and keeps the other user's messages", async () => {
    const { db, generate, anna, ben } = twoUsers();
    await anna.start('conversation', { level: 'B1', setup: {} });
    await anna.turn('conversation', 'Anna sagt etwas.');
    const annaMessages = (db.prepare('SELECT COUNT(*) AS n FROM freestyle_messages').get() as { n: number }).n;
    await expect(ben.end('conversation', { skipSummary: true })).rejects.toMatchObject({ kind: 'not_found' });
    await ben.start('conversation', { level: 'B1', setup: {} });
    generate.mockResolvedValueOnce({ ok: true, text: summaryReply });
    await ben.end('conversation', {});
    expect(anna.session('conversation')?.messages).toHaveLength(annaMessages);
    expect(ben.session('conversation')).toBeNull();
  });

  it("marks a reply clip as expired when the clip belongs to another user", async () => {
    const { db, anna } = twoUsers();
    db.prepare("INSERT INTO freestyle_sessions (user_id, mode, level, setup, started_at) VALUES ('anna', 'spoken', 'B1', '{}', 'now')").run();
    const sessionId = (db.prepare("SELECT id FROM freestyle_sessions WHERE user_id = 'anna'").get() as { id: number }).id;
    db.prepare(
      "INSERT INTO speech_clips (id, user_id, scope, role, file, transcript, created_at) VALUES ('clip-ben', 'ben', 'freestyle:spoken', 'partner', 'clip-ben.ogg', 'x', 'now')",
    ).run();
    db.prepare("INSERT INTO freestyle_messages (session_id, role, content, extra, created_at) VALUES (?, 'assistant', 'Hallo', ?, 'now')").run(
      sessionId,
      JSON.stringify({ audio: true, clipId: 'clip-ben' }),
    );
    expect(anna.session('spoken')?.messages[0].extra).toMatchObject({ audio: false, expired: true });
  });
});
