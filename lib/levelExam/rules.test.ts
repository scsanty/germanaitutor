import { describe, it, expect } from 'vitest';
import { blockResult, chooseExam, examNodeState, focusPoints } from './rules';

const now = new Date('2026-09-29T12:00:00Z');
const block = { passRatio: 0.6 };

describe('level exam rules', () => {
  it('passes a block at its ratio of that block’s points', () => {
    expect(
      blockResult(
        [
          { skill: 'reading', score: 60, maxScore: 75 },
          { skill: 'listening', score: 20, maxScore: 45 },
        ],
        block
      )
    ).toMatchObject({ score: 80, maxScore: 120, percent: 67, passed: true });
    expect(
      blockResult(
        [
          { skill: 'reading', score: 40, maxScore: 75 },
          { skill: 'listening', score: 20, maxScore: 45 },
        ],
        block
      )
    ).toMatchObject({ passed: false, percent: 50 });
  });

  it('reports each skill as a module', () => {
    expect(
      blockResult(
        [
          { skill: 'reading', score: 30, maxScore: 50 },
          { skill: 'reading', score: 30, maxScore: 50 },
          { skill: 'listening', score: 10, maxScore: 50 },
        ],
        block
      ).modules
    ).toEqual([
      { skill: 'reading', score: 60, maxScore: 100, percent: 60, passed: true },
      { skill: 'listening', score: 10, maxScore: 50, percent: 20, passed: false },
    ]);
  });

  it('by skill (Goethe B1–C1 modules), fails a block whose total passes but one module does not', () => {
    const parts = [
      { skill: 'reading' as const, score: 100, maxScore: 100 },
      { skill: 'listening' as const, score: 59, maxScore: 100 },
    ];
    expect(blockResult(parts, block)).toMatchObject({ percent: 80, passed: true });
    expect(blockResult(parts, { passRatio: 0.6, passBy: 'skill' })).toMatchObject({ percent: 80, passed: false });
    expect(blockResult([{ skill: 'reading', score: 60, maxScore: 100 }, { skill: 'listening', score: 60, maxScore: 100 }], { passRatio: 0.6, passBy: 'skill' }).passed).toBe(true);
  });

  it('tolerates the fractional Goethe points at the pass mark', () => {
    // 20 + 20 + 23.33 + 23.33 + 13.34 = 100 in floating point only approximately; 60% of it must pass.
    const maxes = [20, 20, 23.33, 23.33, 13.34];
    const parts = maxes.map((m) => ({ skill: 'reading' as const, score: m * 0.6, maxScore: m }));
    const r = blockResult(parts, { passRatio: 0.6, passBy: 'skill' });
    expect(r).toMatchObject({ maxScore: 100, score: 60, percent: 60, passed: true });
  });

  it('fails an empty block rather than dividing by zero', () => {
    expect(blockResult([], block)).toEqual({ score: 0, maxScore: 0, percent: 0, passed: false, modules: [] });
  });

  it('chooses unsat reserved exams first, then unsat non-rejected generated ones', () => {
    const c = [
      { id: 'g1', kind: 'generated' as const, reviewStatus: 'unreviewed' as const },
      { id: 'x2', kind: 'reserved' as const, reviewStatus: 'approved' as const },
      { id: 'x1', kind: 'reserved' as const, reviewStatus: 'approved' as const },
      { id: 'g0', kind: 'generated' as const, reviewStatus: 'rejected' as const },
    ];
    expect(chooseExam(c, new Set())).toBe('x1');
    expect(chooseExam(c, new Set(['x1', 'x2']))).toBe('g1');
    expect(chooseExam(c, new Set(['x1', 'x2', 'g1']))).toBeNull();
  });

  it('never chooses a rejected exam, reserved or not', () => {
    expect(chooseExam([{ id: 'x1', kind: 'reserved', reviewStatus: 'rejected' }], new Set())).toBeNull();
  });
});

type Sitting = Parameters<typeof examNodeState>[0]['sittings'][number];
const node = (sittings: Sitting[], milestonesComplete = true) =>
  examNodeState({ milestonesComplete, nadochOpenedByOtherTrack: false, sittings, now });
const fresh = [
  { block: 'written', passed: false, retryAt: null },
  { block: 'oral', passed: false, retryAt: null },
];

describe('exam node state', () => {
  it('is locked until the milestones are complete, unless the NaDoch exam was opened by another track', () => {
    expect(examNodeState({ milestonesComplete: false, nadochOpenedByOtherTrack: false, sittings: [], now })).toEqual({ status: 'locked' });
    expect(examNodeState({ milestonesComplete: false, nadochOpenedByOtherTrack: true, sittings: [], now })).toEqual({ status: 'open', blocks: fresh });
    expect(node([])).toEqual({ status: 'open', blocks: fresh });
  });

  it('is in progress while a sitting is preparing, running or grading', () => {
    expect(node([{ id: 3, block: 'oral', status: 'in_progress', finishedAt: null }])).toEqual({
      status: 'in_progress',
      block: 'oral',
      sittingId: 3,
      phase: 'in_progress',
    });
    expect(node([{ id: 4, block: 'oral', status: 'preparing', finishedAt: null }])).toMatchObject({ status: 'in_progress', phase: 'preparing' });
    expect(
      node([
        { id: 1, block: 'oral', status: 'failed', finishedAt: '2026-09-28T10:00:00Z' },
        { id: 5, block: 'written', status: 'grading', finishedAt: null },
      ])
    ).toEqual({ status: 'in_progress', block: 'written', sittingId: 5, phase: 'grading' });
  });

  it('cools down for 24 h when no unpassed block can start', () => {
    expect(
      node([
        { id: 1, block: 'written', status: 'passed', finishedAt: '2026-09-20T10:00:00Z' },
        { id: 2, block: 'oral', status: 'failed', finishedAt: '2026-09-29T10:00:00Z' },
      ])
    ).toEqual({
      status: 'cooldown',
      retryAt: '2026-09-30T10:00:00.000Z',
      blocks: [
        { block: 'written', passed: true, retryAt: null },
        { block: 'oral', passed: false, retryAt: '2026-09-30T10:00:00.000Z' },
      ],
    });
    expect(
      node([
        { id: 1, block: 'written', status: 'failed', finishedAt: '2026-09-29T11:00:00Z' },
        { id: 2, block: 'oral', status: 'failed', finishedAt: '2026-09-29T09:00:00Z' },
      ])
    ).toMatchObject({ status: 'cooldown', retryAt: '2026-09-30T09:00:00.000Z' });
  });

  it('is open when one block cools down and the other can start', () => {
    expect(node([{ id: 2, block: 'oral', status: 'failed', finishedAt: '2026-09-29T10:00:00Z' }])).toEqual({
      status: 'open',
      blocks: [
        { block: 'written', passed: false, retryAt: null },
        { block: 'oral', passed: false, retryAt: '2026-09-30T10:00:00.000Z' },
      ],
    });
  });

  it('counts the latest failure only, and a past retry time as startable', () => {
    expect(
      node([
        { id: 1, block: 'written', status: 'passed', finishedAt: '2026-09-01T10:00:00Z' },
        { id: 2, block: 'oral', status: 'failed', finishedAt: '2026-09-28T11:00:00Z' },
        { id: 3, block: 'oral', status: 'failed', finishedAt: '2026-09-27T10:00:00Z' },
      ])
    ).toEqual({ status: 'open', blocks: [{ block: 'written', passed: true, retryAt: null }, { block: 'oral', passed: false, retryAt: null }] });
  });

  it('is passed when both blocks have a passed sitting, from any sittings in any order, even if later locked', () => {
    const passed = node(
      [
        { id: 1, block: 'oral', status: 'passed', finishedAt: '2026-09-10T10:00:00Z' },
        { id: 2, block: 'written', status: 'failed', finishedAt: '2026-09-11T10:00:00Z' },
        { id: 3, block: 'written', status: 'passed', finishedAt: '2026-09-29T11:00:00Z' },
      ],
      false
    );
    expect(passed).toEqual({
      status: 'passed',
      blocks: [
        { block: 'written', passed: true, retryAt: null },
        { block: 'oral', passed: true, retryAt: null },
      ],
    });
  });
});

describe('focus points', () => {
  it('lists weak parts under 60% and the top 5 mistakes', () => {
    const points = focusPoints(
      [
        { partId: 'lesen-1', title: { en: 'R1', de: 'L1' }, percent: 80 },
        { partId: 'hoeren-2', title: { en: 'L2', de: 'H2' }, percent: 40 },
        { partId: 'hoeren-3', title: { en: 'L3', de: 'H3' }, percent: 60 },
      ],
      Array.from({ length: 7 }, (_, i) => ({ categoryId: `c${i}`, label: { en: `c${i}`, de: `c${i}` }, count: i + 1 }))
    );
    expect(points.weakParts.map((p) => p.partId)).toEqual(['hoeren-2']);
    expect(points.mistakes.map((m) => m.categoryId)).toEqual(['c6', 'c5', 'c4', 'c3', 'c2']);
  });
});
