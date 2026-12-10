import { describe, it, expect, vi } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDbClient } from '../db/client';
import { createPlacementService } from './placementService';
import { createSpeechClipService } from './speechClipService';
import { createProfileService } from './profileService';
import { smallPlacementExam, rightAnswer, wrongAnswer } from '@/test/placementFixtures';
import { testUser } from '@/test/users';
import type { SpeechProvider } from '../speech/speechProvider';

// Task 6: two users take the placement test on one database. Anna's session and best result are never read,
// changed or ended for Ben.
function twoUsers() {
  const db = createDbClient(':memory:');
  const anna = testUser(db, { id: 'anna' });
  const ben = testUser(db, { id: 'ben' });
  const exam = smallPlacementExam();
  const placementFor = (userId: string) => createPlacementService(db, { userId, gradeFreeText: vi.fn(), deleteSpeechScope: () => 0 });
  placementFor(anna).replaceExam(exam);
  return { db, anna, ben, exam, placementFor };
}

describe('placementService per user', () => {
  it("runs each user's session and best result apart", async () => {
    const { db, anna, ben, exam, placementFor } = twoUsers();
    await placementFor(anna).start();
    await placementFor(anna).answer(exam[0].id, rightAnswer(exam[0]));

    // Ben has no session of his own: Anna's isn't his to answer or stop.
    await expect(placementFor(ben).answer(exam[1].id, rightAnswer(exam[1]))).rejects.toMatchObject({ kind: 'no_session' });
    expect(() => placementFor(ben).stop()).toThrow(expect.objectContaining({ kind: 'no_session' }));

    // Ben's start leaves Anna at her second question.
    const benState = await placementFor(ben).start();
    expect(benState).toMatchObject({ status: 'in_progress', question: { position: 1 } });
    await placementFor(ben).answer(exam[0].id, wrongAnswer(exam[0]));
    const annaNext = await placementFor(anna).answer(exam[1].id, rightAnswer(exam[1]));
    expect(annaNext).toMatchObject({ status: 'in_progress', question: { position: 3 } });
    expect(db.prepare('SELECT user_id, next_position FROM placement_session ORDER BY user_id').all()).toEqual([
      { user_id: anna, next_position: 3 },
      { user_id: ben, next_position: 2 },
    ]);

    // Anna finishes: her best result, her profile; Ben's session and profile are untouched.
    const done = placementFor(anna).stop();
    expect(done.status).toBe('finished');
    expect(placementFor(anna).getBestResult()).not.toBeNull();
    expect(placementFor(ben).getBestResult()).toBeNull();
    expect(createProfileService(db, { userId: ben }).getProfile().placementStatus).toBe('pending');
    expect(db.prepare('SELECT user_id FROM placement_session').all()).toEqual([{ user_id: ben }]);

    placementFor(ben).stop();
    expect(db.prepare('SELECT user_id FROM placement_best_result ORDER BY user_id').all()).toEqual([{ user_id: anna }, { user_id: ben }]);
    expect(placementFor(anna).getBestResult()?.score).toBeGreaterThan(placementFor(ben).getBestResult()!.score);
  });

  it("checks a placement recording against the user's own open session", async () => {
    const { db, anna, ben, placementFor } = twoUsers();
    const provider: SpeechProvider = { transcribe: vi.fn().mockResolvedValue({ text: 'Hallo', words: [] }) } as unknown as SpeechProvider;
    const dir = mkdtempSync(join(tmpdir(), 'gait-placement-clips-'));
    const clips = (userId: string) => createSpeechClipService(db, { userId, provider, dir });
    await placementFor(anna).start();
    await expect(clips(ben).transcribeForScope('placement', Buffer.from('x'), 'audio/webm')).rejects.toMatchObject({
      message: 'No placement test is open',
    });
    await clips(anna).transcribeForScope('placement', Buffer.from('x'), 'audio/webm');
    expect(db.prepare('SELECT user_id FROM speech_clips').all()).toEqual([{ user_id: anna }]);
  });
});
