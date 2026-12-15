import { screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderWithIntl } from '@/test/renderWithIntl';
import { LegalTextsCard } from './LegalTextsCard';
import { LegalLinks } from '@/components/legal/LegalLinks';

const cell = (markdown: string, custom = false) => ({ markdown, custom });
const TEXTS = {
  privacy: { en: cell('# Privacy'), de: cell('# Datenschutz') },
  impressum: { en: cell('# Impressum\n\n**Placeholder.**'), de: cell('# Impressum') },
};
let fetchMock: ReturnType<typeof vi.fn>;
const json = (body: unknown) => Promise.resolve({ ok: true, status: 200, json: async () => body });

beforeEach(() => {
  fetchMock = vi.fn((_url: string, init?: RequestInit) => json(init?.method === 'PUT' ? { ok: true } : { texts: TEXTS }));
  vi.stubGlobal('fetch', fetchMock);
});

describe('LegalTextsCard (Owner)', () => {
  it('loads the Impressum, previews the Markdown without HTML, and saves one page and language', async () => {
    const { container } = renderWithIntl(<LegalTextsCard />);
    const box = await screen.findByLabelText('Text (Markdown)');
    await waitFor(() => expect(box).toHaveValue('# Impressum\n\n**Placeholder.**'));
    fireEvent.change(box, { target: { value: '# Legal\n\n**Me** <script>x</script>' } });
    expect(screen.getByTestId('legal-preview').querySelector('strong')?.textContent).toBe('Me');
    expect(container.querySelector('script')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.getByText('Saved.')).toBeInTheDocument());
    const put = fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT')!;
    expect(JSON.parse(put[1].body)).toEqual({ kind: 'impressum', locale: 'en', markdown: '# Legal\n\n**Me** <script>x</script>' });
  });
});

describe('LegalLinks', () => {
  it('links to both public pages, in German too', () => {
    renderWithIntl(<LegalLinks />, 'de');
    expect(screen.getByRole('link', { name: 'Datenschutz' })).toHaveAttribute('href', '/privacy');
    expect(screen.getByRole('link', { name: 'Impressum' })).toHaveAttribute('href', '/impressum');
  });
});
