import { describe, it, expect, vi } from 'vitest';
import { createDbClient } from '../db/client';
import { createAttemptService } from './attemptService';
import { createLessonChatService } from './lessonChatService';
import { createPracticeService } from './practiceService';
import { addPracticeExercise, markComplete, seedTutoringCurriculum } from '@/test/tutoringFixtures';
import { testUser } from '@/test/users';

// Task 6: two users on one database. Anna's chat and practice state are never read or changed for Ben.
function twoUsers() {
  const db = createDbClient(':memory:');
  seedTutoringCurriculum(db);
  const anna = testUser(db, { id: 'anna' });
  const ben = testUser(db, { id: 'ben' });
  return { db, anna, ben };
}

describe('lessonChatService per user', () => {
  const chatFor = (db: ReturnType<typeof twoUsers>['db'], userId: string, generate = vi.fn().mockResolvedValue({ ok: true, text: 'Antwort.' })) =>
    createLessonChatService(db, { userId, generate, now: () => new Date('2026-09-24T10:00:00.000Z') });

  it("shows, sends and grounds each user's own thread only", async () => {
    const { db, anna, ben } = twoUsers();
    await createAttemptService(db, { userId: anna, now: () => new Date(2026, 8, 24, 10) }).recordAttempt(
      'a1-greet__ex1',
      { type: 'multiple_choice', selectedIndex: 1 },
      'lesson'
    );
    await chatFor(db, anna).send('a1-greet', 'anna-secret question', 'a1-greet__ex1');
    expect(chatFor(db, anna).getThread('a1-greet').messages).toHaveLength(2);
    expect(chatFor(db, ben).getThread('a1-greet').messages).toEqual([]);

    // Anna's answer is not Ben's: he must answer the exercise himself before asking about it.
    await expect(chatFor(db, ben).send('a1-greet', 'Warum?', 'a1-greet__ex1')).rejects.toMatchObject({ kind: 'bad_request' });

    const generate = vi.fn().mockResolvedValue({ ok: true, text: 'Hallo Ben.' });
    const { messages } = await chatFor(db, ben, generate).send('a1-greet', 'Hallo?', null);
    expect(messages.map((m) => m.content)).toEqual(['Hallo?', 'Hallo Ben.']);
    expect(JSON.stringify(generate.mock.calls[0][0].messages)).not.toContain('anna-secret');
    expect(db.prepare('SELECT user_id, COUNT(*) AS n FROM lesson_chat_messages GROUP BY user_id ORDER BY user_id').all()).toEqual([
      { user_id: anna, n: 2 },
      { user_id: ben, n: 2 },
    ]);
    expect(chatFor(db, anna).getThread('a1-greet').messages.map((m) => m.content)).toEqual(['anna-secret question', 'Antwort.']);
  });
});

describe('practiceService per user', () => {
  const practiceFor = (db: ReturnType<typeof twoUsers>['db'], userId: string) =>
    createPracticeService(db, {
      userId,
      generate: vi.fn().mockResolvedValue({ ok: true, text: JSON.stringify({ exercises: [] }) }),
      now: () => new Date('2026-09-29T10:00:00.000Z'),
    });

  it("serves each user the pool items they haven't seen, whatever another user has seen", async () => {
    const { db, anna, ben } = twoUsers();
    for (let i = 1; i <= 3; i++) addPracticeExercise(db, `px-${i}`, 'a1-greet', { createdAt: `2026-09-29T10:00:0${i}.000Z` });
    markComplete(db, 'a1-greet', anna);
    // Anna's completion does not open practice for Ben.
    await expect(practiceFor(db, ben).serveBatch('a1-greet')).rejects.toMatchObject({ kind: 'not_completed' });
    markComplete(db, 'a1-greet', ben);

    expect((await practiceFor(db, anna).serveBatch('a1-greet')).exercises.map((e) => e.id)).toEqual(['px-1', 'px-2', 'px-3']);
    expect((await practiceFor(db, ben).serveBatch('a1-greet')).exercises.map((e) => e.id)).toEqual(['px-1', 'px-2', 'px-3']);
    expect(db.prepare('SELECT user_id, COUNT(*) AS n FROM practice_seen GROUP BY user_id ORDER BY user_id').all()).toEqual([
      { user_id: anna, n: 3 },
      { user_id: ben, n: 3 },
    ]);
    // Seen is per user: Anna has none left, and neither does Ben, each from their own batch.
    await expect(practiceFor(db, anna).serveBatch('a1-greet')).rejects.toMatchObject({ kind: 'ai_failed' });
  });

  // S10: one user's two tabs serve one after the other, so the second never re-serves the first's items.
  it('serves the same user one batch at a time', async () => {
    const { db, anna } = twoUsers();
    for (let i = 1; i <= 3; i++) addPracticeExercise(db, `px-${i}`, 'a1-greet', { createdAt: `2026-09-29T10:00:0${i}.000Z` });
    markComplete(db, 'a1-greet', anna);
    const [first, second] = await Promise.allSettled([practiceFor(db, anna).serveBatch('a1-greet'), practiceFor(db, anna).serveBatch('a1-greet')]);
    expect(first).toMatchObject({ status: 'fulfilled', value: { exercises: [{ id: 'px-1' }, { id: 'px-2' }, { id: 'px-3' }] } });
    expect(second).toMatchObject({ status: 'rejected' });
  });
});
