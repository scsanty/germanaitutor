import { describe, it, expect, beforeEach, afterEach } from 'vitest';
vi.mock('@/lib/auth/session', async () => (await import('@/test/session')).sessionModuleMock());
import { vi } from 'vitest';
import { signInAs } from '@/test/session';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { getDb, closeDb } from '@/lib/db/client';
import { createProfileService } from '@/lib/services/profileService';
import { createTeilSetContent } from '@/lib/services/teilSetService';
import { sharedSpeechAvailability } from '@/lib/speech/speechAvailability';
import { getSpeechUrl } from '@/lib/speech/speechProvider';
import { POST as start } from './start/route';
import { POST as submit } from './submit/route';
import { POST as explain } from './explain/route';
import { POST as startMockOral } from './mock/oral/route';
import { POST as spokenTurn } from './spoken/turn/route';
import { POST as spokenFinish } from './spoken/finish/route';
import { GET as readiness } from './readiness/route';

// Task 7 (T5 rereview carry): requireAttempt is per user, so Ben can never drive Anna's practice attempt by its id.
const post = (fn: (r: Request) => Promise<Response>, body: unknown) => fn(new Request('http://localhost', { method: 'POST', body: JSON.stringify(body) }));
const attemptRow = (id: number) => getDb().prepare('SELECT user_id, finished_at, answers, score FROM teil_attempts WHERE id = ?').get(id);

describe('/api/exam-practice across users', () => {
  beforeEach(() => {
    process.env.GAIT_DATA_DIR = mkdtempSync(join(tmpdir(), 'gait-exam-isolation-'));
    const db = getDb();
    for (const id of ['anna', 'ben']) {
      signInAs(db, { id });
      createProfileService(db, { userId: id }).updateProfile({ activeTrack: 'telc' });
      createProfileService(db, { userId: id }).writeLevelState({ highestUnlockedLevel: 'B1', activeLevel: 'B1' });
    }
    createTeilSetContent(db).loadBundled();
    sharedSpeechAvailability().record(getSpeechUrl(db), false);
  });

  afterEach(() => {
    closeDb();
    sharedSpeechAvailability().clear();
    delete process.env.GAIT_DATA_DIR;
  });

  it("answers 404 to Ben for Anna's attempt on submit and explain, and leaves it open", async () => {
    signInAs(getDb(), { id: 'anna' });
    const run = await (await post(start, { formatId: 'telc-b1', partId: 'lesen-1' })).json();
    const before = attemptRow(run.attemptId);
    signInAs(getDb(), { id: 'ben' });
    const answers = { type: 'matching', selected: [-1, -1, -1, -1, -1] };
    expect((await post(submit, { attemptId: run.attemptId, answers })).status).toBe(404);
    expect((await post(explain, { attemptId: run.attemptId, itemIndex: 0, question: 'Warum?' })).status).toBe(404);
    expect(attemptRow(run.attemptId)).toEqual(before);
    signInAs(getDb(), { id: 'anna' });
    expect((await post(submit, { attemptId: run.attemptId, answers })).status).toBe(200);
  });

  it("answers 404 to Ben for Anna's spoken attempt on turn and finish, and never finishes it", async () => {
    const db = getDb();
    const set = db.prepare("SELECT id FROM teil_sets WHERE format_id = 'telc-b1' AND part_id = 'sprechen-3' ORDER BY id LIMIT 1").get() as { id: string };
    expect(set).toBeDefined();
    const id = Number(
      db
        .prepare(
          "INSERT INTO teil_attempts (user_id, format_id, part_id, set_id, kind, max_score, started_at, answers) VALUES ('anna', 'telc-b1', 'sprechen-3', ?, 'practice', 15, ?, ?)"
        )
        .run(set.id, new Date().toISOString(), JSON.stringify({ type: 'spoken', clipIds: [] })).lastInsertRowid
    );
    const before = attemptRow(id);
    signInAs(db, { id: 'ben' });
    expect((await post(spokenFinish, { attemptId: id })).status).toBe(404);
    expect((await post(spokenTurn, { attemptId: id, clipId: 'x' })).status).toBe(404);
    expect(attemptRow(id)).toEqual(before);
  });

  it("does not let Ben start the oral block of Anna's mock, nor see her results in his readiness", async () => {
    signInAs(getDb(), { id: 'anna' });
    const run = await (await post(start, { formatId: 'telc-b1', partId: 'lesen-1' })).json();
    await post(submit, { attemptId: run.attemptId, answers: { type: 'matching', selected: [-1, -1, -1, -1, -1] } });
    getDb().prepare("UPDATE teil_attempts SET mock_id = 'mock-anna' WHERE id = ?").run(run.attemptId);
    const lesen1 = async () => ((await (await readiness()).json()).parts as { partId: string; attempts: number }[]).find((p) => p.partId === 'lesen-1');
    expect(await lesen1()).toMatchObject({ attempts: 1, averagePercent: 0 });
    signInAs(getDb(), { id: 'ben' });
    expect((await post(startMockOral, { mockId: 'mock-anna' })).status).toBe(404);
    expect(await lesen1()).toMatchObject({ attempts: 0, averagePercent: null });
  });
});
