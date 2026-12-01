import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SeedFile } from './curriculumSeedLoader';

// Concept links across all 15 seed files: each joins two lessons of different tracks at the same
// level, and is listed, in the same A/B order, in both files it touches.
const DIR = join(process.cwd(), 'data', 'curriculum-seed');
const seeds = readdirSync(DIR)
  .filter((f) => f.endsWith('.json'))
  .map((f) => [f, JSON.parse(readFileSync(join(DIR, f), 'utf8')) as SeedFile] as const);

const owner = new Map<string, SeedFile>();
for (const [, seed] of seeds) for (const l of seed.lessons) owner.set(l.id, seed);

describe('concept links', () => {
  it.each(seeds)('%s: joins existing lessons of another track at the same level, listed in both files', (_file, seed) => {
    for (const link of seed.conceptLinks ?? []) {
      const name = `${link.lessonAId} ↔ ${link.lessonBId}`;
      const a = owner.get(link.lessonAId);
      const b = owner.get(link.lessonBId);
      expect(a, `${link.lessonAId} does not exist in any seed file`).toBeDefined();
      expect(b, `${link.lessonBId} does not exist in any seed file`).toBeDefined();
      expect(a === seed || b === seed, `${name} touches neither lesson of this file`).toBe(true);
      expect(a!.track, `${name} is not cross-track`).not.toBe(b!.track);
      expect(a!.level, `${name} is not at one level`).toBe(b!.level);
      const other = a === seed ? b! : a!;
      const listed = (other.conceptLinks ?? []).some((x) => x.lessonAId === link.lessonAId && x.lessonBId === link.lessonBId);
      expect(listed, `${name} missing (or reversed) in the other file`).toBe(true);
    }
  });

  it.each(seeds)('%s: lists each pair once, in one orientation', (_file, seed) => {
    const seen = new Set<string>();
    const problems: string[] = [];
    for (const { lessonAId: a, lessonBId: b } of seed.conceptLinks ?? []) {
      if (seen.has(`${a}|${b}`)) problems.push(`duplicate ${a} ↔ ${b}`);
      if (seen.has(`${b}|${a}`)) problems.push(`both orientations ${a} ↔ ${b}`);
      seen.add(`${a}|${b}`);
    }
    expect(problems).toEqual([]);
  });
});
