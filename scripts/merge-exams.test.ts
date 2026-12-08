// @vitest-environment node
import { describe, it, expect, beforeEach } from 'vitest';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ExamFile } from '../lib/levelExam/examFiles';
import type { TeilSetContent } from '../lib/exam/teilSets';
import { examTexts, mergeExams, overlapProblems } from './merge-exams';

const REAL = join(process.cwd(), 'data');
const X1: ExamFile = JSON.parse(readFileSync(join(REAL, 'exams', 'telc-b1', 'telc-b1__x1.json'), 'utf8'));
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
let root: string;
let work: string;

// Writes one draft file per part: <work>/telc-b1/<examId>/<partId>.json.
function putExam(examId: string, parts: Record<string, TeilSetContent>) {
  mkdirSync(join(work, 'telc-b1', examId), { recursive: true });
  for (const [partId, set] of Object.entries(parts)) writeFileSync(join(work, 'telc-b1', examId, `${partId}.json`), JSON.stringify(set));
}
const outPath = (examId = 'telc-b1__x1') => join(root, 'exams', 'telc-b1', `${examId}.json`);
const out = (examId = 'telc-b1__x1'): ExamFile => JSON.parse(readFileSync(outPath(examId), 'utf8'));

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'exam-root-'));
  work = mkdtempSync(join(tmpdir(), 'exam-work-'));
  cpSync(join(REAL, 'exam-formats'), join(root, 'exam-formats'), { recursive: true });
  cpSync(join(process.cwd(), 'test', 'fixtures', 'teil-sets', 'telc-b1'), join(root, 'teil-sets', 'telc-b1'), { recursive: true });
});

describe('mergeExams', () => {
  it('writes one exam file from the part drafts, and bumps the version only when the content changes', () => {
    putExam('telc-b1__x1', clone(X1.parts));
    const first = mergeExams({ workDir: work, dataRoot: root });
    expect(first.ok, first.lines.join('\n')).toBe(true);
    expect(out()).toEqual({ examId: 'telc-b1__x1', formatId: 'telc-b1', version: '1', parts: X1.parts });

    const again = mergeExams({ workDir: work, dataRoot: root });
    expect(again.lines).toContain('telc-b1__x1: 12 parts OK, unchanged (version 1)');

    const changed = clone(X1.parts);
    (changed['lesen-2'].explanations[0] as { en: string }).en = 'A changed explanation.';
    putExam('telc-b1__x1', changed);
    const third = mergeExams({ workDir: work, dataRoot: root });
    expect(third.lines).toContain('telc-b1__x1: 12 parts OK, version 1 -> 2');
    expect(out().version).toBe('2');
  });

  it('refuses an exam with a missing part, naming it, and writes nothing', () => {
    const parts = clone(X1.parts);
    delete parts['sprechen-2'];
    putExam('telc-b1__x1', parts);
    const result = mergeExams({ workDir: work, dataRoot: root });
    expect(result.ok).toBe(false);
    expect(result.lines.join('\n')).toMatch(/missing part sprechen-2/);
    expect(existsSync(outPath())).toBe(false);
  });

  it('refuses an exam id that is not <formatId>__x<number>', () => {
    putExam('telc-b1__extra', clone(X1.parts));
    const result = mergeExams({ workDir: work, dataRoot: root });
    expect(result.ok).toBe(false);
    expect(result.lines.join('\n')).toMatch(/bundled exams are named telc-b1__x<number>/);
  });

  it('refuses a passage taken from a practice set, and a transcript shared with the other exam', () => {
    const practice = JSON.parse(readFileSync(join(root, 'teil-sets', 'telc-b1', 'lesen-2.json'), 'utf8')).sets[0];
    const parts = clone(X1.parts);
    parts['lesen-2'] = practice.set;
    putExam('telc-b1__x2', parts);
    putExam('telc-b1__x1', clone(X1.parts));
    const result = mergeExams({ workDir: work, dataRoot: root, checkOnly: true });
    expect(result.ok).toBe(false);
    const text = result.lines.join('\n');
    expect(text).toContain(`lesen-2: passage overlaps ${practice.id}`);
    expect(text).toContain('hoeren-1: transcript overlaps telc-b1__x1');
    expect(existsSync(outPath('telc-b1__x2'))).toBe(false);
  });

  it('check-only validates without writing', () => {
    putExam('telc-b1__x1', clone(X1.parts));
    const result = mergeExams({ workDir: work, dataRoot: root, checkOnly: true });
    expect(result.ok).toBe(true);
    expect(existsSync(outPath())).toBe(false);
  });
});

describe('overlapProblems', () => {
  const passage = (text: string): TeilSetContent => ({ taskType: 'passage_questions', content: { passage: text, questions: [] } as never, explanations: [] });
  const long = 'Der Sommer in der kleinen Stadt war ruhig, die Leute saßen abends lange vor ihren Häusern und erzählten von früher.';

  it('flags the same opening after normalising case, spaces and punctuation', () => {
    expect(overlapProblems(passage(long), [{ id: 'p1', set: passage(long.toUpperCase().replace(/,/g, ' ;')) }])).toEqual(['passage overlaps p1']);
  });

  it('flags a near-copy by word trigrams, and passes new material', () => {
    const near = `Ein Bericht. ${long} Und noch ein Satz am Ende.`;
    expect(overlapProblems(passage(near), [{ id: 'p1', set: passage(long) }])).toEqual(['passage overlaps p1']);
    expect(overlapProblems(passage('Im Hafen von Kiel legen jeden Morgen die Fähren nach Skandinavien ab, voll mit Lastwagen und Urlaubern.'), [{ id: 'p1', set: passage(long) }])).toEqual([]);
  });

  it('ignores text the practice sets themselves repeat (fixed format wording)', () => {
    const spoken = (situation: string, profile: string): TeilSetContent => ({
      taskType: 'spoken',
      content: { situation, materials: [{ title: 'Themen', points: ['Name'] }], examinerIntro: 'Bitte beginnen Sie.', partner: { name: 'A', gender: 'f', profile }, turns: 4 } as never,
      explanations: [],
    });
    const fixed = 'Sie und Ihr Partner kennen sich noch nicht. Unterhalten Sie sich und lernen Sie sich kennen. Stellen Sie Fragen.';
    const others = [
      { id: 's1', set: spoken(fixed, 'Leyla ist 32 und kommt aus Izmir, sie arbeitet als Erzieherin in Mannheim und tanzt gern.') },
      { id: 's2', set: spoken(fixed, 'Diego ist 41, kommt aus Valencia und repariert Fahrräder in einer kleinen Werkstatt in Leipzig.') },
    ];
    expect(overlapProblems(spoken(fixed, 'Amira ist 27, studiert Informatik in Darmstadt und spielt in ihrer Freizeit Basketball im Verein.'), others)).toEqual([]);
    expect(overlapProblems(spoken(fixed, others[0].set.content && (others[0].set.content as { partner: { profile: string } }).partner.profile), others)).toEqual([
      'partner overlaps s1',
    ]);
  });

  it('strips speaker tags, filters and marker lines from transcripts', () => {
    const audio = (t: string): TeilSetContent => ({ taskType: 'audio_questions', content: { transcript: t, questions: [] } as never, explanations: [] });
    expect(examTexts(audio('@filter radio\n[Ansage f] Text 1.\n[Moderator m] Guten Morgen, liebe Hörer.'))).toEqual([{ kind: 'transcript', text: 'guten morgen liebe hörer' }]);
  });
});
