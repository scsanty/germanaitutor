import { describe, it, expect, vi } from 'vitest';
import { createDbClient } from '../db/client';

vi.mock('./aiService', () => ({ generateWithActiveProvider: vi.fn() }));
import { generateWithActiveProvider } from './aiService';
import { gradeFreeText } from './freeTextGradingService';

const input = {
  prompt: 'Write.',
  modelAnswer: 'Ich schreibe.',
  studentAnswer: 'Ich schreib.',
  level: 'A2' as const,
};

describe('gradeFreeText', () => {
  it('returns the parsed grade', async () => {
    vi.mocked(generateWithActiveProvider).mockResolvedValue({ ok: true, text: '{"result":"almost","feedback_en":"Ending.","feedback_de":"Endung."}' });
    expect(await gradeFreeText(createDbClient(':memory:'), 'u1', input)).toEqual({
      ok: true,
      result: 'almost',
      feedback: { en: 'Ending.', de: 'Endung.' },
      mistakes: [],
    });
  });

  it('treats an unexpected reply as a failure', async () => {
    vi.mocked(generateWithActiveProvider).mockResolvedValue({ ok: true, text: 'Looks good!' });
    expect(await gradeFreeText(createDbClient(':memory:'), 'u1', input)).toEqual({
      ok: false,
      error: 'The AI replied in an unexpected format',
      code: 'ai_bad_reply',
    });
  });

  it("grades with the given user's AI key (BYOK)", async () => {
    vi.mocked(generateWithActiveProvider).mockResolvedValue({ ok: true, text: '{"result":"correct","feedback_en":"x","feedback_de":"y"}' });
    await gradeFreeText(createDbClient(':memory:'), 'anna', input);
    expect(vi.mocked(generateWithActiveProvider).mock.lastCall?.[2]).toBe('anna');
  });

  it('passes through a provider failure', async () => {
    const failure = { ok: false as const, error: 'No AI provider is set up', code: 'no_provider' as const };
    vi.mocked(generateWithActiveProvider).mockResolvedValue(failure);
    expect(await gradeFreeText(createDbClient(':memory:'), 'u1', input)).toEqual(failure);
  });
});

describe('gradeFreeText for a spoken answer (S15)', () => {
  it('returns the pronunciation comment when unclearWords were sent, and fails without it', async () => {
    vi.mocked(generateWithActiveProvider).mockResolvedValue({
      ok: true,
      text: '{"result":"correct","feedback_en":"Good.","feedback_de":"Gut.","pronunciation_en":"Clear.","pronunciation_de":"Deutlich."}',
    });
    expect(await gradeFreeText(createDbClient(':memory:'), 'u1', { ...input, unclearWords: [] })).toEqual({
      ok: true,
      result: 'correct',
      feedback: { en: 'Good.', de: 'Gut.' },
      mistakes: [],
      pronunciation: { en: 'Clear.', de: 'Deutlich.' },
    });
    vi.mocked(generateWithActiveProvider).mockResolvedValue({ ok: true, text: '{"result":"correct","feedback_en":"Good.","feedback_de":"Gut."}' });
    expect(await gradeFreeText(createDbClient(':memory:'), 'u1', { ...input, unclearWords: ['x'] })).toMatchObject({ ok: false, code: 'ai_bad_reply' });
  });
});
