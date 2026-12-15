// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { getDb, closeDb } from '@/lib/db/client';
import { saveLegalText } from '@/lib/services/legalService';
import { proxy } from '@/proxy';
import { NextRequest } from 'next/server';

let locale = 'en';
vi.mock('next-intl/server', () => ({ getLocale: async () => locale, getTranslations: async () => (key: string) => key }));
import PrivacyPage from './privacy/page';
import ImpressumPage from './impressum/page';

describe('the public Privacy and Impressum pages', () => {
  beforeEach(() => {
    process.env.GAIT_DATA_DIR = mkdtempSync(join(tmpdir(), 'gait-legal-pages-'));
    locale = 'en';
  });
  afterEach(() => {
    closeDb();
    delete process.env.GAIT_DATA_DIR;
  });

  it('are reachable without a session (proxy)', () => {
    for (const path of ['/privacy', '/impressum']) {
      const res = proxy(new NextRequest(`http://localhost${path}`));
      expect(res.headers.get('x-middleware-next')).toBe('1');
    }
  });

  it('show a placeholder Impressum, and an accurate default privacy text, when nothing is saved', async () => {
    render(await ImpressumPage());
    expect(screen.getByRole('heading', { name: 'Impressum' })).toBeInTheDocument();
    expect(screen.getByText(/Placeholder/)).toBeInTheDocument();
    render(await PrivacyPage());
    expect(screen.getByText(/48 hours/)).toBeInTheDocument();
    expect(screen.getByText(/answer "not found"/)).toBeInTheDocument();
  });

  it('answer in German when the locale is German', async () => {
    locale = 'de';
    render(await PrivacyPage());
    expect(screen.getByRole('heading', { name: 'Datenschutz' })).toBeInTheDocument();
  });

  it('render the Owner text as Markdown, and never raw HTML', async () => {
    saveLegalText(getDb(), 'impressum', 'en', '# Our firm\n\n**Bold line** <script>window.__x = 1</script>\n\n<img src=x onerror="alert(1)">');
    const { container } = render(await ImpressumPage());
    expect(screen.getByRole('heading', { name: 'Our firm' })).toBeInTheDocument();
    expect(container.querySelector('strong')?.textContent).toBe('Bold line');
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
  });
});
