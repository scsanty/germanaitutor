// Level exams: the pure rules (pass, selection, node state, focus points). No database, no clock of their own.
import type { ExamBlock, ExamPart } from '../exam/formats';
import type { LocalizedText } from '../i18n/localizedText';
import { cooldownEndsAt } from '../tutoring/testOut';

export type BlockId = ExamBlock['id'];
export type Skill = ExamPart['skill'];
export type SittingStatus = 'preparing' | 'in_progress' | 'grading' | 'passed' | 'failed';

// A failed block can be sat again this many hours after it finished.
export const EXAM_COOLDOWN_HOURS = 24;
// A part below this share is a focus point on the results page.
export const WEAK_PART_PERCENT = 60;
export const FOCUS_MISTAKES = 5;
// Goethe points are fractional (23.33, 13.34, …), so sums only approximately reach the pass mark.
const EPSILON = 1e-6;

const BLOCK_ORDER: BlockId[] = ['written', 'oral'];
const OPEN_STATUSES = new Set<SittingStatus>(['preparing', 'in_progress', 'grading']);

const round2 = (n: number) => Math.round(n * 100) / 100;
const percentOf = (score: number, maxScore: number) => (maxScore > 0 ? Math.round((score / maxScore) * 100) : 0);
const reaches = (score: number, maxScore: number, passRatio: number) => maxScore > 0 && score >= passRatio * maxScore - EPSILON;

export interface ModuleResult {
  skill: Skill;
  score: number;
  maxScore: number;
  percent: number;
  passed: boolean;
}

export interface BlockResult {
  score: number;
  maxScore: number;
  percent: number;
  passed: boolean;
  modules: ModuleResult[];
}

// A block passes at its passRatio of the block's points ('block': telc, Goethe A1/A2, NaDoch), or when every
// skill module reaches it ('skill': Goethe B1–C1 written, which are modular). modules lists each skill in the
// order it first appears, for the results page; percent is the whole block's, rounded for display only.
export function blockResult(
  parts: { skill: Skill; score: number; maxScore: number }[],
  block: Pick<ExamBlock, 'passRatio' | 'passBy'>
): BlockResult {
  const groups = new Map<Skill, { score: number; maxScore: number }>();
  for (const p of parts) {
    const g = groups.get(p.skill) ?? { score: 0, maxScore: 0 };
    g.score += p.score;
    g.maxScore += p.maxScore;
    groups.set(p.skill, g);
  }
  const modules = [...groups].map(([skill, g]) => ({
    skill,
    score: round2(g.score),
    maxScore: round2(g.maxScore),
    percent: percentOf(g.score, g.maxScore),
    passed: reaches(g.score, g.maxScore, block.passRatio),
  }));
  const score = parts.reduce((s, p) => s + p.score, 0);
  const maxScore = parts.reduce((s, p) => s + p.maxScore, 0);
  const passed = block.passBy === 'skill' ? modules.length > 0 && modules.every((m) => m.passed) : reaches(score, maxScore, block.passRatio);
  return { score: round2(score), maxScore: round2(maxScore), percent: percentOf(score, maxScore), passed, modules };
}

export interface ExamCandidate {
  id: string;
  kind: 'reserved' | 'generated';
  reviewStatus: 'approved' | 'unreviewed' | 'rejected';
}

// Reserved exams first, then generated ones, each by id; never a rejected exam or one already sat
// (the caller passes the ids sat for this block).
export function chooseExam(candidates: ExamCandidate[], satIds: Set<string>): string | null {
  const usable = candidates.filter((c) => c.reviewStatus !== 'rejected' && !satIds.has(c.id));
  const byId = (a: ExamCandidate, b: ExamCandidate) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  for (const kind of ['reserved', 'generated'] as const) {
    const pick = usable.filter((c) => c.kind === kind).sort(byId)[0];
    if (pick) return pick.id;
  }
  return null;
}

// retryAt is set only while the block is cooling down: a past retry time means it can start now.
export interface BlockState {
  block: BlockId;
  passed: boolean;
  retryAt: string | null;
}

export type ExamNodeState =
  | { status: 'locked' }
  | { status: 'open'; blocks: BlockState[] }
  | { status: 'in_progress'; block: BlockId; sittingId: number; phase: 'preparing' | 'in_progress' | 'grading' }
  | { status: 'cooldown'; blocks: BlockState[]; retryAt: string }
  | { status: 'passed'; blocks: BlockState[] };

export interface SittingSummary {
  id: number;
  block: BlockId;
  status: SittingStatus;
  finishedAt: string | null;
}

// The tree node of a track+level's exam. A running sitting wins (so it can always be resumed), then a passed
// exam (both blocks, from any sittings); otherwise it is locked until the milestones are complete (or the NaDoch
// exam was opened by another track), open when an unpassed block can start, and cooling down when none can.
export function examNodeState(input: {
  milestonesComplete: boolean;
  nadochOpenedByOtherTrack: boolean;
  sittings: SittingSummary[];
  now: Date;
}): ExamNodeState {
  const running = input.sittings.filter((s) => OPEN_STATUSES.has(s.status)).sort((a, b) => b.id - a.id)[0];
  if (running) {
    return { status: 'in_progress', block: running.block, sittingId: running.id, phase: running.status as 'preparing' | 'in_progress' | 'grading' };
  }
  const blocks = BLOCK_ORDER.map((block): BlockState => {
    const own = input.sittings.filter((s) => s.block === block);
    if (own.some((s) => s.status === 'passed')) return { block, passed: true, retryAt: null };
    const lastFailure = own
      .filter((s) => s.status === 'failed' && s.finishedAt)
      .map((s) => s.finishedAt!)
      .sort((a, b) => Date.parse(b) - Date.parse(a))[0];
    const retryAt = lastFailure ? cooldownEndsAt(lastFailure, EXAM_COOLDOWN_HOURS) : null;
    return { block, passed: false, retryAt: retryAt && Date.parse(retryAt) > input.now.getTime() ? retryAt : null };
  });
  if (blocks.every((b) => b.passed)) return { status: 'passed', blocks };
  if (!input.milestonesComplete && !input.nadochOpenedByOtherTrack) return { status: 'locked' };
  const waiting = blocks.filter((b) => !b.passed);
  if (waiting.some((b) => b.retryAt === null)) return { status: 'open', blocks };
  const retryAt = waiting.map((b) => b.retryAt!).sort((a, b) => Date.parse(a) - Date.parse(b))[0];
  return { status: 'cooldown', blocks, retryAt };
}

export interface FocusPart {
  partId: string;
  title: LocalizedText;
  percent: number;
}

export interface FocusMistake {
  categoryId: string;
  label: LocalizedText;
  count: number;
}

// The results page's focus points: the parts under 60%, in exam order, and the five most frequent mistakes.
export function focusPoints<P extends FocusPart, M extends FocusMistake>(parts: P[], mistakes: M[]): { weakParts: P[]; mistakes: M[] } {
  return {
    weakParts: parts.filter((p) => p.percent < WEAK_PART_PERCENT),
    mistakes: [...mistakes].sort((a, b) => b.count - a.count).slice(0, FOCUS_MISTAKES),
  };
}
