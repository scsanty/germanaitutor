import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
vi.mock('@/lib/auth/session', async () => (await import('@/test/session')).sessionModuleMock());
import { signInAs } from '@/test/session';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { getDb, closeDb } from '@/lib/db/client';
import { addSecondMilestone, seedTutoringCurriculum, markComplete, passLevelExam } from '@/test/tutoringFixtures';
import { createProfileService } from '@/lib/services/profileService';
import { LETTER_MAX_LENGTH } from '@/lib/tasks/letter';
import { GET as getTree } from './tree/route';
import { GET as getQueue } from './queue/route';
import { POST as postAttempt } from './attempts/route';
import { GET as getLesson } from './lessons/[id]/route';
import { POST as completeLesson } from './lessons/[id]/complete/route';
import { testUser } from '@/test/users';

function attempt(body: unknown) {
  return postAttempt(new Request('http://localhost', { method: 'POST', body: JSON.stringify(body) }));
}

function params(id: string) {
  return { params: Promise.resolve({ id }) };
}

describe('/api/tutoring', () => {
  beforeEach(() => {
    process.env.GAIT_DATA_DIR = mkdtempSync(join(tmpdir(), 'gait-tutoring-'));
    signInAs(getDb());
    seedTutoringCurriculum(getDb());
  });

  afterEach(() => {
    closeDb();
    delete process.env.GAIT_DATA_DIR;
  });

  it('GET /queue/count returns the number of reviews left today', async () => {
    const { GET: getCount } = await import('./queue/count/route');
    expect(await (await getCount()).json()).toEqual({ due: 0 });
  });

  it('GET tree returns the active track+level', async () => {
    const tree = await (await getTree()).json();
    expect(tree).toMatchObject({ track: 'generic', level: 'A1' });
    expect(tree.milestones[0].lessons.map((l: { id: string }) => l.id)).toEqual(['a1-greet', 'a1-sein']);
  });

  // M-3: an admin edit (here, deleting the level's last unfinished lesson) can finish a level
  // without a new completion ever being recorded; the tree load must still catch it up.
  // B1: with the level's exam passed, as the lessons alone no longer clear it.
  it('GET tree unlocks the next level when an admin edit already finished the active one', async () => {
    const db = getDb();
    passLevelExam(db, testUser(db), 'generic', 'A1');
    markComplete(db, 'a1-greet');
    db.prepare('DELETE FROM lessons WHERE id = ?').run('a1-sein');

    const tree = await (await getTree()).json();
    expect(tree.milestones[0].lessons.map((l: { id: string }) => l.id)).toEqual(['a1-greet']);

    const profile = createProfileService(db, { userId: testUser(db) }).getProfile();
    expect(profile).toMatchObject({ highestUnlockedLevel: 'A2', unlockNoticeLevel: 'A2' });
  });

  // B1: the tree GET runs the level check on every read; finished lessons alone must not unlock.
  it('GET tree does not unlock on finished lessons alone', async () => {
    const db = getDb();
    markComplete(db, 'a1-greet');
    markComplete(db, 'a1-sein');
    await getTree();
    expect(createProfileService(db, { userId: testUser(db) }).getProfile()).toMatchObject({ highestUnlockedLevel: 'A1', unlockNoticeLevel: null });
  });

  it('GET tree shows the exam node locked, then open once the milestones are complete', async () => {
    const db = getDb();
    expect((await (await getTree()).json()).exam).toEqual({ status: 'locked' });
    markComplete(db, 'a1-greet');
    markComplete(db, 'a1-sein');
    expect((await (await getTree()).json()).exam).toEqual({
      status: 'open',
      blocks: [
        { block: 'written', passed: false, retryAt: null },
        { block: 'oral', passed: false, retryAt: null },
      ],
    });
  });

  it('GET lesson returns the lesson, a locked view, or 404', async () => {
    const request = new Request('http://localhost');
    expect(await (await getLesson(request, params('a1-greet'))).json()).toMatchObject({ locked: false, id: 'a1-greet' });
    expect(await (await getLesson(request, params('a2-past'))).json()).toMatchObject({ locked: 'level', unlocksAfter: 'A1' });
    const missing = await getLesson(request, params('nope'));
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ error: 'Lesson not found', code: 'not_found' });
  });

  it('POST attempts grades an answer', async () => {
    const res = await attempt({
      exerciseId: 'a1-greet__ex1',
      answer: { type: 'multiple_choice', selectedIndex: 0 },
      source: 'lesson',
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ result: 'correct', correctAnswer: 'Hallo', lessonCompleted: false });
  });

  it('POST attempts answers 400, 404, and 403 for bad requests', async () => {
    const mc = { type: 'multiple_choice', selectedIndex: 0 };
    expect((await attempt({ exerciseId: 'a1-greet__ex1', answer: { type: 'multiple_choice' }, source: 'lesson' })).status).toBe(400);
    expect((await attempt({ exerciseId: 'a1-greet__ex1', answer: mc, source: 'freestyle' })).status).toBe(400);
    expect((await attempt({ exerciseId: 'nope', answer: mc, source: 'lesson' })).status).toBe(404);
    const locked = await attempt({ exerciseId: 'a2-past__ex1', answer: { type: 'fill_blank', text: 'war' }, source: 'lesson' });
    expect(locked.status).toBe(403);
    expect(await locked.json()).toEqual({ error: 'Level A2 is locked', code: 'level_locked', params: { level: 'A2' } });
  });

  // Final review Important 1: the server caps a letter's length, not only the textarea.
  it('POST attempts answers 400 for a letter longer than LETTER_MAX_LENGTH', async () => {
    const text = 'a'.repeat(LETTER_MAX_LENGTH + 1);
    const res = await attempt({ exerciseId: 'a1-greet__ex1', answer: { type: 'letter', taskIndex: 0, text }, source: 'lesson' });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: 'bad_request' });
  });

  it('POST attempts refuses a queue answer that is not due', async () => {
    const res = await attempt({ exerciseId: 'a1-greet__ex1', answer: { type: 'multiple_choice', selectedIndex: 0 }, source: 'queue' });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'This review is not due', code: 'not_due' });
  });

  it('POST complete refuses a lesson that has exercises', async () => {
    const res = await completeLesson(new Request('http://localhost', { method: 'POST' }), params('a1-greet'));
    expect(res.status).toBe(400);
  });

  it("GET queue returns today's queue with a suggested lesson", async () => {
    expect(await (await getQueue()).json()).toMatchObject({
      cap: 50,
      answeredToday: 0,
      items: [],
      suggestedLesson: { id: 'a1-greet', title: 'Saying hello' },
    });
  });

  it('refuses lesson answers and "mark as done" for a locked lesson, with the lesson_locked code', async () => {
    addSecondMilestone(getDb());
    const res = await attempt({ exerciseId: 'a1-late__ex1', answer: { type: 'multiple_choice', selectedIndex: 0 }, source: 'lesson' });
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: 'lesson_locked' });
    const done = await completeLesson(new Request('http://localhost', { method: 'POST' }), params('a1-late'));
    expect(done.status).toBe(403);
  });
});
