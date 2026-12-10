import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { PER_USER_TABLES } from './userScope';
import { USER_SCOPE_ALLOWLIST } from './userScopeAllowlist';

// Task 7: no SQL in lib/ or app/ may read or write a per-user table without a user filter. Every SQL string literal
// (plain or template) that names a per-user table, or freestyle_messages, after FROM / JOIN / INTO / UPDATE must also
// filter on user_id (`user_id = / IS / IN`) or, for an INSERT, write it, unless it is on the explicit allowlist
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

const scoped = (text: string) => /\buser_id\s*(?:=|IS\b|IN\b)/i.test(text) || (/\bINSERT\b/i.test(text) && /\buser_id\b/.test(text));
const allowed = (l: Literal) => USER_SCOPE_ALLOWLIST.find((a) => a.file === l.file && (a.match === '*' || l.text.includes(a.match)));

describe('every per-user query carries a user filter (Task 7)', () => {
  // The allowlist itself quotes SQL fragments; it is data, not queries.
  const literals = ['lib', 'app']
    .flatMap((d) => sourceFiles(path.join(ROOT, d)))
    .filter((f) => !f.endsWith(path.join('lib', 'db', 'userScopeAllowlist.ts')))
    .flatMap(sqlLiterals);

  it('finds the SQL it is meant to check', () => {
    expect(literals.length).toBeGreaterThan(100);
    expect(literals.some((l) => l.file === 'lib/services/deckService.ts')).toBe(true);
  });

  it('has no unscoped per-user query outside the allowlist', () => {
    const offenders = literals
      .filter((l) => !scoped(l.text) && !allowed(l))
      .map((l) => `${l.file}:${l.line} ${l.text.replace(/\s+/g, ' ').trim().slice(0, 140)}`);
    expect(offenders).toEqual([]);
  });

  it('keeps the allowlist small, reasoned and live', () => {
    for (const entry of USER_SCOPE_ALLOWLIST) {
      expect(entry.reason.length, `${entry.file}: ${entry.match}`).toBeGreaterThan(20);
      const used = literals.some((l) => !scoped(l.text) && allowed(l) === entry);
      expect(used, `stale allowlist entry ${entry.file}: ${entry.match}`).toBe(true);
    }
    expect(USER_SCOPE_ALLOWLIST.length).toBeLessThanOrEqual(40);
  });

  it('catches an unscoped query (the scanner itself)', () => {
    const tmp = path.join(ROOT, 'lib', '__guard_probe__.ts');
    fs.writeFileSync(tmp, "export const q = `SELECT * FROM vocabulary_items WHERE lemma_key = ?`;\n");
    try {
      const found = sqlLiterals(tmp);
      expect(found).toHaveLength(1);
      expect(scoped(found[0].text) || allowed(found[0])).toBeFalsy();
      expect(scoped('SELECT id, user_id FROM exam_sittings')).toBe(false);
      expect(scoped('SELECT 1 FROM exam_sittings WHERE user_id = ?')).toBe(true);
    } finally {
      fs.unlinkSync(tmp);
    }
  });
});
