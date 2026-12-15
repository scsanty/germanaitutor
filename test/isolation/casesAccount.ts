import { id, r, type Classified } from './caseTypes';
import { queueAiReply } from './fakeAi';
import { MARKERS } from './markers';

// Task 8: profile, providers, usage, tutoring, placement and flashcards.
const UNKNOWN = 999_999;
// Ben's own ids from earlier answers, for phase-2 cases.
const ben = { testOutFirst: '' };
const mc = (selectedIndex: number) => ({ type: 'multiple_choice', selectedIndex });

export const ACCOUNT_CASES: Record<string, Classified> = {
  [r('profile')]: {
    kind: 'user',
    cases: [
      { method: 'GET', kind: 'read', call: () => ({}), aSees: ['displayName'] },
      { method: 'PATCH', kind: 'own', status: [200], call: () => ({ body: { displayName: 'Ben-name' } }) },
    ],
  },
  [r('providers')]: {
    kind: 'user',
    cases: [
      { method: 'GET', kind: 'read', call: () => ({}), aSees: ['providerLabel'] },
      { method: 'POST', kind: 'own', status: [201], call: () => ({ body: { providerType: 'openai', label: 'B-second', apiKey: 'sk-B-2' } }) },
    ],
  },
  [r('providers/[id]')]: {
    kind: 'user',
    cases: [
      { method: 'PATCH', kind: 'foreign', call: (ids) => ({ params: id(ids.providerId), body: { label: 'stolen' } }), unknown: () => ({ params: id(UNKNOWN), body: { label: 'stolen' } }), aStatus: 200 },
      // Anna's own DELETE would end her key; PATCH, test and models prove the id is hers.
      { method: 'DELETE', kind: 'foreign', call: (ids) => ({ params: id(ids.providerId) }), unknown: () => ({ params: id(UNKNOWN) }), aStatus: 'skip' },
    ],
  },
  [r('providers/[id]/test')]: {
    kind: 'user',
    cases: [{ method: 'POST', kind: 'foreign', call: (ids) => ({ params: id(ids.providerId) }), unknown: () => ({ params: id(UNKNOWN) }), aStatus: 200 }],
  },
  [r('providers/[id]/models')]: {
    kind: 'user',
    cases: [{ method: 'GET', kind: 'foreign', call: (ids) => ({ params: id(ids.providerId) }), unknown: () => ({ params: id(UNKNOWN) }), aStatus: 200 }],
  },
  [r('providers/active')]: {
    kind: 'user',
    cases: [
      { method: 'GET', kind: 'read', call: () => ({}), aSees: ['providerLabel'] },
      { method: 'PUT', kind: 'foreign', call: (ids) => ({ body: { id: ids.providerId } }), unknown: () => ({ body: { id: UNKNOWN } }), aStatus: 200 },
    ],
  },
  // Task 9: who is signed in (S8), the personal export (decoded from the zip by callRoute) and self-deletion. Ben's
  // export must hold none of Anna's markers; Anna's holds hers (the positive control). Ben sends Anna's email and her id:
  // refused, since only his session decides whose account it is, and the typed email is not his.
  [r('me')]: {
    kind: 'user',
    cases: [
      { method: 'GET', kind: 'read', call: () => ({}), aSees: ['email'] },
      { method: 'DELETE', kind: 'own', status: [400], call: (ids) => ({ body: { email: MARKERS.email, userId: ids.userId } }) },
    ],
  },
  [r('me/export')]: {
    kind: 'user',
    cases: [{ method: 'GET', kind: 'read', call: () => ({}), aSees: ['displayName', 'providerLabel', 'chat', 'aiReply', 'freestyle', 'deckMeaning', 'wrong', 'notes', 'memory', 'clip', 'testOut', 'lessonAnswer', 'email'] }],
  },
  [r('usage')]: { kind: 'user', cases: [{ method: 'GET', kind: 'read', call: (ids) => ({ query: { connectionId: ids.providerId, days: 30 } }) }] },

  [r('tutoring/tree')]: { kind: 'user', cases: [{ method: 'GET', kind: 'read', call: () => ({}) }] },
  [r('tutoring/dashboard')]: { kind: 'user', cases: [{ method: 'GET', kind: 'read', call: () => ({}) }] },
  [r('tutoring/mistakes')]: { kind: 'user', cases: [{ method: 'GET', kind: 'read', call: () => ({}), aSees: ['wrong'] }] },
  [r('tutoring/queue')]: { kind: 'user', cases: [{ method: 'GET', kind: 'read', call: () => ({}) }] },
  [r('tutoring/queue/count')]: { kind: 'user', cases: [{ method: 'GET', kind: 'read', call: () => ({}) }] },
  [r('tutoring/lessons/[id]')]: { kind: 'user', cases: [{ method: 'GET', kind: 'read', call: () => ({ params: id('a1-greet') }) }] },
  [r('tutoring/lessons/[id]/chat')]: {
    kind: 'user',
    cases: [
      { method: 'GET', kind: 'read', call: () => ({ params: id('a1-greet') }), aSees: ['chat', 'aiReply'] },
      { method: 'POST', kind: 'own', status: [200], call: () => ({ params: id('a1-greet'), body: { message: 'Ben fragt' } }) },
      // I2: Anna's latest answer to ex3 carries a marker. Ben never answered it, so he can't ask about it (and her
      // answer must never be loaded into his prompt).
      { method: 'POST', label: 'about an exercise Anna answered', kind: 'own', status: [400], call: () => ({ params: id('a1-greet'), body: { message: 'Warum?', exerciseId: 'a1-greet__ex3' } }) },
    ],
  },
  [r('tutoring/lessons/[id]/complete')]: { kind: 'user', cases: [{ method: 'POST', kind: 'own', status: [400], call: () => ({ params: id('a1-greet') }) }] },
  // Anna finished a1-greet and has a practice batch; Ben hasn't, so practice stays closed to him.
  [r('tutoring/lessons/[id]/practice')]: { kind: 'user', cases: [{ method: 'POST', kind: 'own', status: [409], call: () => ({ params: id('a1-greet') }) }] },
  [r('tutoring/attempts')]: {
    kind: 'user',
    cases: [{ method: 'POST', kind: 'own', status: [200], call: () => ({ body: { exerciseId: 'a1-greet__ex1', answer: mc(1), source: 'lesson' } }) }],
  },
  [r('tutoring/practice/answer')]: {
    kind: 'user',
    cases: [{ method: 'POST', kind: 'own', status: [409], call: () => ({ body: { practiceExerciseId: 'a1-greet__p1', answer: mc(1) } }) }],
  },
  // I1: Anna has a run in progress (one answer) and a failed run cooling down on g-a1-m2, which is offered to Ben too.
  // Ben first answers her next question (he has no run: 409), then starts his own run (never hers), then answers his own
  // first question; her row stays unchanged throughout.
  [r('tutoring/milestones/[id]/testout/answer')]: {
    kind: 'user',
    cases: [
      { method: 'POST', kind: 'own', status: [409], call: (ids) => ({ params: id('g-a1-m2'), body: { exerciseId: ids.testOutNextExerciseId, answer: mc(0) } }) },
      { method: 'POST', label: 'his own run', phase: 2, kind: 'own', status: [200], call: () => ({ params: id('g-a1-m2'), body: { exerciseId: ben.testOutFirst, answer: mc(0) } }) },
    ],
  },
  [r('tutoring/milestones/[id]/testout')]: {
    kind: 'user',
    cases: [
      { method: 'GET', kind: 'read', call: () => ({ params: id('g-a1-m1') }), aSees: ['testOut'] },
      // Ben's state of g-a1-m2: offered, as if Anna didn't exist (the differential compares it with Anna deleted).
      { method: 'GET', label: 'the milestone Anna is testing out of', kind: 'read', call: () => ({ params: id('g-a1-m2') }) },
      {
        method: 'POST',
        kind: 'own',
        status: [200],
        call: () => ({ params: id('g-a1-m2') }),
        after: (json) => (ben.testOutFirst = json?.questions?.[0]?.id ?? ''),
        bCheck: (json, ids) => (json?.attemptId === ids.testOutAttemptId || json?.answered !== 0 ? `got Anna's run or a used one: ${JSON.stringify(json).slice(0, 120)}` : null),
      },
    ],
  },
  [r('tutoring/unlock-notice')]: { kind: 'user', cases: [{ method: 'POST', kind: 'own', status: [200], call: () => ({ body: { action: 'dismiss' } }) }] },

  // Placement: Ben answers and stops before he starts (Anna's test is running), then starts and skips his own.
  [r('placement')]: { kind: 'user', cases: [{ method: 'GET', kind: 'read', call: () => ({}) }] },
  [r('placement/answer')]: { kind: 'user', cases: [{ method: 'POST', kind: 'own', status: [409], call: () => ({ body: { questionId: 'A1-mc', answer: mc(0) } }) }] },
  [r('placement/stop')]: { kind: 'user', cases: [{ method: 'POST', kind: 'own', status: [409], call: () => ({}) }] },
  [r('placement/start')]: { kind: 'user', cases: [{ method: 'POST', kind: 'own', status: [200], call: () => ({}) }] },
  [r('placement/skip')]: { kind: 'user', cases: [{ method: 'POST', kind: 'own', status: [200], call: () => ({}) }] },

  [r('flashcards')]: { kind: 'user', cases: [{ method: 'GET', kind: 'read', call: () => ({}) }] },
  [r('flashcards/count')]: { kind: 'user', cases: [{ method: 'GET', kind: 'read', call: () => ({}) }] },
  [r('flashcards/words')]: {
    kind: 'user',
    cases: [
      { method: 'GET', kind: 'read', call: () => ({ query: { query: '' } }), aSees: ['deckMeaning'] },
      {
        method: 'POST',
        kind: 'own',
        status: [200],
        before: () => queueAiReply(JSON.stringify({ lemma: 'aquarellieren', partOfSpeech: 'verb', plural: null, meaningEn: 'to paint', meaningDe: 'malen' })),
        call: () => ({ body: { word: 'aquarellieren' } }),
      },
    ],
  },
  [r('flashcards/answer')]: {
    kind: 'user',
    cases: [{ method: 'POST', kind: 'foreign', call: (ids) => ({ body: { itemId: ids.deckItemId, rating: 'knew' } }), unknown: () => ({ body: { itemId: UNKNOWN, rating: 'knew' } }), aStatus: 200 }],
  },
};
