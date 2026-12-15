// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

// Task 5 (preflight S5): the proxy only sees that a session cookie exists, so every server page that isn't public
// checks the real session itself: requireUserPage, or requireRolePage for admin pages (a 404 without the role). The
// two client-rendered admin pages are covered by the admin layout's role check. A new page fails here until it is
// guarded or listed as public.
const ROOT = join(__dirname, '..');
const PUBLIC = new Set(['app/login/page.tsx', 'app/signup/page.tsx', 'app/setup/page.tsx', 'app/verify-email/page.tsx', 'app/signup/finish/page.tsx', 'app/privacy/page.tsx', 'app/impressum/page.tsx']);

function pageFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return pageFiles(path);
    return name === 'page.tsx' ? [relative(ROOT, path)] : [];
  });
}

const PAGES = pageFiles(join(ROOT, 'app')).sort();
const read = (file: string) => readFileSync(join(ROOT, file), 'utf8');
const isClient = (src: string) => /^['"]use client['"]/.test(src.trimStart());

describe('page guards over every page file', () => {
  it('finds the pages, and every public one exists', () => {
    expect(PAGES.length).toBeGreaterThan(25);
    for (const file of PUBLIC) expect(PAGES).toContain(file);
    expect(PAGES).not.toContain('app/admin/login/page.tsx');
  });

  it('every non-public student page awaits requireUserPage (or a role check)', () => {
    for (const file of PAGES.filter((f) => !PUBLIC.has(f) && !f.startsWith('app/admin/'))) {
      expect(read(file), file).toMatch(/await require(User|Role)Page\(/);
    }
  });

  it('every admin server page awaits requireRolePage; client admin pages sit under the guarded admin layout', () => {
    expect(read('app/admin/layout.tsx')).toMatch(/await requireRolePage\(\['owner', 'content_admin'\]/);
    for (const file of PAGES.filter((f) => f.startsWith('app/admin/'))) {
      const src = read(file);
      if (isClient(src)) continue;
      expect(src, file).toMatch(/await requireRolePage\(/);
    }
  });

  it('owner-only admin pages ask for the owner role', () => {
    for (const file of ['app/admin/settings/page.tsx', 'app/admin/users/page.tsx']) expect(read(file), file).toMatch(/requireRolePage\('owner'/);
  });

  it('no page keeps the old admin password check', () => {
    for (const file of PAGES) expect(read(file), file).not.toMatch(/isAdminSessionValid|admin\/login/);
  });
});
