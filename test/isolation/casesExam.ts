import { id, r, type Classified } from './caseTypes';
import { queueAiReply } from './fakeAi';

// Task 8: Freestyle, exam practice, level exams, certificates and speech.
const UNKNOWN = 999_999;
// Ben's own ids from earlier answers, for phase-2 cases.
const ben = { clipId: '' };
const matching = { type: 'matching', selected: [-1, -1, -1, -1, -1] };
const OGG = { bytes: new Uint8Array(Buffer.from('OggS-ben-recording')), type: 'audio/ogg' };
const conversation = { mode: 'conversation' };
const sit = (n: number) => id(n);

export const EXAM_CASES: Record<string, Classified> = {
  // Ben has no open session: Anna's (same mode) can't be continued or ended by him; then he starts his own.
  [r('freestyle')]: { kind: 'user', cases: [{ method: 'GET', kind: 'read', call: () => ({}) }] },
  [r('freestyle/topics')]: { kind: 'user', cases: [{ method: 'GET', kind: 'read', call: () => ({ query: { level: 'A1' } }) }] },
  [r('freestyle/[mode]/message')]: {
    kind: 'user',
    cases: [
      { method: 'POST', kind: 'own', status: [404], call: () => ({ params: conversation, body: { text: 'Ben schreibt' } }) },
      // I2, phase 2: in his own sessions (typed, writing, spoken) every prompt is checked for Anna's markers.
      { method: 'POST', label: 'his own conversation', phase: 2, kind: 'own', status: [200], call: () => ({ params: conversation, body: { text: 'Ich gehe heute ins Kino.' } }) },
      {
        method: 'POST',
        label: 'his own writing',
        phase: 2,
        kind: 'own',
        status: [200],
        before: () => queueAiReply(JSON.stringify({ corrections: [], corrected: 'Ich schreibe.', comment_en: 'Good.', comment_de: 'Gut.' })),
        call: () => ({ params: { mode: 'free_writing' }, body: { text: 'Ich schreibe einen Brief.' } }),
      },
      { method: 'POST', label: 'his own spoken turn', phase: 3, kind: 'own', status: [200], call: () => ({ params: { mode: 'spoken' }, body: { clipId: ben.clipId } }) },
    ],
  },
  [r('freestyle/[mode]/end')]: {
    kind: 'user',
    cases: [{ method: 'POST', kind: 'own', status: [404], call: () => ({ params: conversation, body: { skipSummary: true } }) }],
  },
  [r('freestyle/[mode]/session')]: {
    kind: 'user',
    cases: [
      { method: 'GET', kind: 'read', call: () => ({ params: conversation }), aSees: ['freestyle'] },
      { method: 'POST', kind: 'own', status: [200], call: () => ({ params: conversation, body: { level: 'A1', setup: {} } }) },
      { method: 'POST', label: 'writing', kind: 'own', status: [200], call: () => ({ params: { mode: 'free_writing' }, body: { level: 'A1', setup: {} } }) },
      { method: 'POST', label: 'spoken', kind: 'own', status: [200], call: () => ({ params: { mode: 'spoken' }, body: { level: 'A1', setup: {} } }) },
    ],
  },
  [r('freestyle/free_reading/article')]: { kind: 'user', cases: [{ method: 'POST', kind: 'own', status: [404], call: () => ({}) }] },

  [r('exam-practice')]: { kind: 'user', cases: [{ method: 'GET', kind: 'read', call: () => ({}) }] },
  [r('exam-practice/readiness')]: { kind: 'user', cases: [{ method: 'GET', kind: 'read', call: () => ({}) }] },
  [r('exam-practice/submit')]: {
    kind: 'user',
    cases: [
      {
        method: 'POST',
        kind: 'foreign',
        call: (ids) => ({ body: { attemptId: ids.openAttemptId, answers: matching } }),
        unknown: () => ({ body: { attemptId: UNKNOWN, answers: matching } }),
        aStatus: 200,
      },
    ],
  },
  [r('exam-practice/explain')]: {
    kind: 'user',
    cases: [
      {
        method: 'POST',
        kind: 'foreign',
        call: (ids) => ({ body: { attemptId: ids.finishedAttemptId, itemIndex: 0, question: 'Warum?' } }),
        unknown: () => ({ body: { attemptId: UNKNOWN, itemIndex: 0, question: 'Warum?' } }),
        aStatus: 200,
      },
    ],
  },
  [r('exam-practice/mock/oral')]: {
    kind: 'user',
    cases: [{ method: 'POST', kind: 'foreign', call: (ids) => ({ body: { mockId: ids.mockId } }), unknown: () => ({ body: { mockId: 'mock-never' } }), aStatus: 200 }],
  },
  [r('exam-practice/spoken/turn')]: {
    kind: 'user',
    cases: [
      {
        method: 'POST',
        kind: 'foreign',
        call: (ids) => ({ body: { attemptId: ids.spokenAttemptId, clipId: ids.teilClipId } }),
        unknown: (ids) => ({ body: { attemptId: UNKNOWN, clipId: ids.teilClipId } }),
        aStatus: 400, aText: 'does not belong to this conversation',
      },
    ],
  },
  [r('exam-practice/spoken/finish')]: {
    kind: 'user',
    cases: [{ method: 'POST', kind: 'foreign', call: (ids) => ({ body: { attemptId: ids.spokenAttemptId } }), unknown: () => ({ body: { attemptId: UNKNOWN } }), aStatus: 400, aText: 'Say something before you finish' }],
  },
  [r('exam-practice/start')]: {
    kind: 'user',
    cases: [{ method: 'POST', kind: 'own', status: [200], call: () => ({ body: { formatId: 'telc-b1', partId: 'lesen-1' } }) }],
  },
  [r('exam-practice/mock/start')]: { kind: 'user', cases: [{ method: 'POST', kind: 'own', status: [200, 409], call: () => ({ body: { formatId: 'telc-b1' } }) }] },

  [r('level-exam/[track]/[level]')]: {
    kind: 'user',
    cases: [
      { method: 'GET', kind: 'read', call: () => ({ params: { track: 'telc', level: 'B1' } }) },
      // Ben hasn't done the B1 lessons: locked for him, whatever Anna has done or is sitting.
      { method: 'POST', kind: 'own', status: [409], call: () => ({ params: { track: 'telc', level: 'B1' }, body: { block: 'written' } }) },
    ],
  },
  [r('level-exam/history')]: { kind: 'user', cases: [{ method: 'GET', kind: 'read', call: () => ({}) }] },
  [r('level-exam/sittings/[id]')]: {
    kind: 'user',
    cases: [{ method: 'GET', kind: 'foreign', call: (ids) => ({ params: sit(ids.sittingId) }), unknown: () => ({ params: sit(UNKNOWN) }), aStatus: 200 }],
  },
  [r('level-exam/sittings/[id]/begin')]: {
    kind: 'user',
    cases: [{ method: 'POST', kind: 'foreign', call: (ids) => ({ params: sit(ids.sittingId) }), unknown: () => ({ params: sit(UNKNOWN) }), aStatus: 400, aText: 'Only the oral block has a preparation' }],
  },
  [r('level-exam/sittings/[id]/notes')]: {
    kind: 'user',
    cases: [{ method: 'PUT', kind: 'foreign', call: (ids) => ({ params: sit(ids.sittingId), body: { notes: 'x' } }), unknown: () => ({ params: sit(UNKNOWN), body: { notes: 'x' } }), aStatus: 400, aText: 'Only the oral block has notes' }],
  },
  [r('level-exam/sittings/[id]/part')]: {
    kind: 'user',
    cases: [
      { method: 'POST', label: 'open a part', kind: 'foreign', call: (ids) => ({ params: sit(ids.sittingId), body: { partId: 'lesen-2' } }), unknown: () => ({ params: sit(UNKNOWN), body: { partId: 'lesen-2' } }), aStatus: 200 },
      {
        method: 'PUT',
        kind: 'foreign',
        call: (ids) => ({ params: sit(ids.sittingId), body: { attemptId: ids.sittingAttemptId, draft: matching } }),
        unknown: (ids) => ({ params: sit(UNKNOWN), body: { attemptId: ids.sittingAttemptId, draft: matching } }),
        aStatus: 200,
      },
      {
        method: 'POST',
        label: 'submit a part',
        kind: 'foreign',
        call: (ids) => ({ params: sit(ids.sittingId), body: { attemptId: ids.sittingAttemptId, answers: matching } }),
        unknown: (ids) => ({ params: sit(UNKNOWN), body: { attemptId: ids.sittingAttemptId, answers: matching } }),
        aStatus: 200,
      },
    ],
  },
  [r('level-exam/sittings/[id]/spoken/turn')]: {
    kind: 'user',
    cases: [
      {
        method: 'POST',
        kind: 'foreign',
        call: (ids) => ({ params: sit(ids.sittingId), body: { attemptId: ids.sittingAttemptId, clipId: ids.teilClipId } }),
        unknown: (ids) => ({ params: sit(UNKNOWN), body: { attemptId: ids.sittingAttemptId, clipId: ids.teilClipId } }),
        aStatus: 400, aText: 'already submitted',
      },
    ],
  },
  [r('level-exam/sittings/[id]/spoken/finish')]: {
    kind: 'user',
    cases: [
      {
        method: 'POST',
        kind: 'foreign',
        call: (ids) => ({ params: sit(ids.sittingId), body: { attemptId: ids.sittingAttemptId } }),
        unknown: (ids) => ({ params: sit(UNKNOWN), body: { attemptId: ids.sittingAttemptId } }),
        aStatus: 400, aText: 'already submitted',
      },
    ],
  },
  // Last of the sitting routes: Anna's own finish ends her sitting.
  [r('level-exam/sittings/[id]/finish')]: {
    kind: 'user',
    cases: [{ method: 'POST', kind: 'foreign', call: (ids) => ({ params: sit(ids.sittingId) }), unknown: () => ({ params: sit(UNKNOWN) }), aStatus: 200 }],
  },

  [r('certificates')]: { kind: 'user', cases: [{ method: 'POST', kind: 'own', status: [400], call: () => ({ body: { level: 'B1' } }) }] },
  [r('certificates/[id]/pdf')]: {
    kind: 'user',
    cases: [{ method: 'GET', kind: 'foreign', call: (ids) => ({ params: id(ids.certificateId) }), unknown: () => ({ params: id('00000000-0000-4000-8000-000000000000') }), aStatus: 200 }],
  },
  [r('certificates/[id]/regenerate')]: {
    kind: 'user',
    cases: [{ method: 'POST', kind: 'foreign', call: (ids) => ({ params: id(ids.certificateId) }), unknown: () => ({ params: id('00000000-0000-4000-8000-000000000000') }), aStatus: 200 }],
  },

  [r('speech/clip/[id]')]: {
    kind: 'user',
    cases: [{ method: 'GET', kind: 'foreign', call: (ids) => ({ params: id(ids.lessonClipId) }), unknown: () => ({ params: id('00000000-0000-4000-8000-000000000000') }), aStatus: 200 }],
  },
  // A recording for Anna's open spoken attempt: "not open" for Ben, exactly as for an attempt that never existed.
  [r('speech/transcribe')]: {
    kind: 'user',
    cases: [
      { method: 'POST', kind: 'foreign', status: 400, call: (ids) => ({ query: { scope: `teil:${ids.spokenAttemptId}` }, raw: OGG }), unknown: () => ({ query: { scope: `teil:${UNKNOWN}` }, raw: OGG }), aStatus: 200 },
      // Phase 2: a recording in his own spoken Freestyle session, sent as his next turn.
      { method: 'POST', label: 'his own spoken session', phase: 2, kind: 'own', status: [200], call: () => ({ query: { scope: 'freestyle:spoken' }, raw: OGG }), after: (json) => (ben.clipId = json?.clipId ?? '') },
    ],
  },
  // Scope strings repeat across users: Ben deleting "his" scopes must leave Anna's clips (rows and files).
  [r('speech/scope')]: {
    kind: 'user',
    cases: [
      { method: 'DELETE', label: 'lesson scope', kind: 'own', status: [200], call: () => ({ query: { scope: 'lesson:a1-greet' } }) },
      { method: 'DELETE', label: "Anna's Teil scope", kind: 'own', status: [200], call: (ids) => ({ query: { scope: `teil:${ids.spokenAttemptId}` } }) },
    ],
  },
};
