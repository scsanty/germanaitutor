import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { PER_USER_TABLES } from './userScope';
import { USER_SCOPE_ALLOWLIST, type ScopeAllowance } from './userScopeAllowlist';

// Task 7: no SQL in lib/ or app/ may read or write a per-user table without a user filter. Every SQL string literal
// (plain or template) that names a per-user table, or freestyle_messages, after FROM / JOIN / INTO / UPDATE must also
// filter on user_id (a bound `user_id = ?`, `user_id IS ?` or `user_id IN (`) or, for an INSERT, write it, unless it is on the explicit allowlist
// (lib/db/userScopeAllowlist.ts), each entry with its reason. Merely selecting user_id is not a filter.

const ROOT = path.resolve(__dirname, '../..');
const TABLES = [...PER_USER_TABLES, 'freestyle_messages'];
const TOUCH = new RegExp(`\\b(?:FROM|JOIN|INTO|UPDATE)\\s+"?(${TABLES.join('|')})\\b(?!\\.)`);

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'node_modules') out.push(...sourceFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name) && !/\.test\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
      out.push(full);
    }
  }
  return out;
}

type Literal = { file: string; line: number; text: string };

function sqlLiterals(file: string): Literal[] {
  const text = fs.readFileSync(file, 'utf8');
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const rel = path.relative(ROOT, file);
  const out: Literal[] = [];
  const visit = (node: ts.Node) => {
    let literal: string | undefined;
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) literal = node.text;
    else if (ts.isTemplateExpression(node)) literal = [node.head.text, ...node.templateSpans.map((s) => `\${…}${s.literal.text}`)].join('');
    if (literal !== undefined && TOUCH.test(literal)) {
      out.push({ file: rel, line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1, text: literal });
    }
    if (!ts.isTemplateExpression(node)) ts.forEachChild(node, visit);
    else node.templateSpans.forEach((s) => ts.forEachChild(s.expression, visit));
  };
  visit(source);
  return out;
}

const normalize = (text: string) => text.replace(/\s+/g, ' ').trim();

// Review M1: a filter binds the caller's user (`user_id = ?`, `user_id IS ?`, `user_id IN (?`); a join equality such as
// `s.user_id = i.user_id` or `user_id IS NULL` alone is not one. An INSERT must write user_id. Final review #30: an
// IN list must start with a bound parameter, so `user_id IN (SELECT id FROM "user")` (every user) is not a filter.
const scoped = (text: string) =>
  /\buser_id\s*(?:=\s*\?|IS\s+\?|IN\s*\(\s*\?)/i.test(text) || (/\bINSERT\b/i.test(text) && /\buser_id\b/.test(text));

const entryLabel = (a: ScopeAllowance) => `${a.file}: ${a.sql.slice(0, 80)}`;

// Review I-1: an entry exempts only a literal whose whole normalised text equals its `sql`, and a non-'*' entry must
// match exactly one literal, so an identical twin (e.g. a per-user query that lost its filter) is reported.
function evaluate(literals: Literal[], allowlist: ScopeAllowance[]): { offenders: string[]; problems: string[] } {
  const unscoped = literals.filter((l) => !scoped(l.text));
  const matches = (a: ScopeAllowance, l: Literal) => a.file === l.file && (a.sql === '*' || a.sql === normalize(l.text));
  const offenders = unscoped
    .filter((l) => !allowlist.some((a) => matches(a, l)))
    .map((l) => `${l.file}:${l.line} ${normalize(l.text).slice(0, 140)}`);
  const problems: string[] = [];
  for (const entry of allowlist) {
    const hits = unscoped.filter((l) => matches(entry, l));
    if (entry.sql === '*' ? hits.length === 0 : hits.length !== 1) {
      problems.push(`${entryLabel(entry)} matches ${hits.length} literal(s)${hits.map((h) => ` ${h.file}:${h.line}`).join('')}`);
    }
  }
  return { offenders, problems };
}

describe('every per-user query carries a user filter (Task 7)', () => {
  // The allowlist itself quotes SQL; it is data, not queries.
  const literals = ['lib', 'app']
    .flatMap((d) => sourceFiles(path.join(ROOT, d)))
    .filter((f) => !f.endsWith(path.join('lib', 'db', 'userScopeAllowlist.ts')))
    .flatMap(sqlLiterals);

  it('finds the SQL it is meant to check', () => {
    expect(literals.length).toBeGreaterThan(100);
    expect(literals.some((l) => l.file === 'lib/services/deckService.ts')).toBe(true);
  });

  it('has no unscoped per-user query outside the allowlist, and each entry matches exactly one query', () => {
    const { offenders, problems } = evaluate(literals, USER_SCOPE_ALLOWLIST);
    expect(offenders).toEqual([]);
    expect(problems).toEqual([]);
  });

  it('keeps the allowlist small and reasoned', () => {
    for (const entry of USER_SCOPE_ALLOWLIST) expect(entry.reason.length, entryLabel(entry)).toBeGreaterThan(20);
    expect(USER_SCOPE_ALLOWLIST.length).toBeLessThanOrEqual(40);
  });

  // Review I-1 regressions: drop the user filter from a per-user query that shares its text with an allowlisted global
  // one, and the guard must fail.
  it.each([
    ['lib/services/speechClipService.ts', 'SELECT id, file FROM speech_clips WHERE scope = ? AND user_id = ?', 'SELECT id, file FROM speech_clips WHERE scope = ?'],
    ['lib/services/speechClipService.ts', 'DELETE FROM speech_clips WHERE scope = ? AND user_id = ?', 'DELETE FROM speech_clips WHERE scope = ?'],
    ['lib/services/certificateService.ts', 'SELECT * FROM certificates WHERE id = ? AND user_id = ?', 'SELECT * FROM certificates WHERE id = ?'],
  ])('fails when %s loses the user filter of "%s"', (file, scopedSql, regressed) => {
    const target = literals.filter((l) => l.file === file && normalize(l.text) === scopedSql);
    expect(target, 'the scoped query exists today').toHaveLength(1);
    const mutated = literals.map((l) => (l === target[0] ? { ...l, text: regressed } : l));
    const { offenders, problems } = evaluate(mutated, USER_SCOPE_ALLOWLIST);
    expect([...offenders, ...problems].join('\n')).toMatch(/matches 2 literal/);
  });

  it('fails on an unlisted unscoped query, a join-only or IS NULL user_id, and a stale entry', () => {
    const probe = (text: string): Literal => ({ file: 'lib/services/probe.ts', line: 1, text });
    expect(evaluate([probe('SELECT * FROM vocabulary_items WHERE lemma_key = ?')], []).offenders).toHaveLength(1);
    expect(scoped('SELECT * FROM vocabulary_items i JOIN vocabulary_srs_state s ON s.user_id = i.user_id WHERE i.id = ?')).toBe(false);
    expect(scoped('SELECT * FROM level_clearances WHERE user_id IS NULL')).toBe(false);
    expect(scoped('SELECT id, user_id FROM exam_sittings')).toBe(false);
    expect(scoped('SELECT 1 FROM exam_sittings WHERE user_id = ?')).toBe(true);
    expect(scoped('SELECT id FROM vocabulary_items WHERE user_id IS ? AND lemma_key = ?')).toBe(true);
    // Final review #30: an IN list is a filter only when it binds the user; a subquery over all users is not.
    expect(scoped('SELECT * FROM exam_sittings WHERE user_id IN (SELECT id FROM "user")')).toBe(false);
    expect(scoped('SELECT * FROM exam_sittings WHERE user_id IN ( SELECT id FROM "user" WHERE id = ?)')).toBe(false);
    expect(scoped('SELECT * FROM exam_sittings WHERE user_id IN (?)')).toBe(true);
    expect(scoped('SELECT * FROM exam_sittings WHERE user_id IN ( ?, ? )')).toBe(true);
    const stale: ScopeAllowance = { file: 'lib/services/probe.ts', sql: 'DELETE FROM teil_seen', reason: 'a stale entry for the probe' };
    expect(evaluate([], [stale]).problems).toEqual(['lib/services/probe.ts: DELETE FROM teil_seen matches 0 literal(s)']);
  });

  it('reads literals from source (the scanner itself)', () => {
    const tmp = path.join(ROOT, 'lib', '__guard_probe__.ts');
    fs.writeFileSync(tmp, "export const q = `SELECT * FROM vocabulary_items WHERE lemma_key = ?`;\n");
    try {
      const found = sqlLiterals(tmp);
      expect(found).toHaveLength(1);
      expect(evaluate(found, USER_SCOPE_ALLOWLIST).offenders).toHaveLength(1);
    } finally {
      fs.unlinkSync(tmp);
    }
  });
});
