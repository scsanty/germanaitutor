import type { ProviderAdapter } from '@/lib/providers/types';

// Task 8: the provider adapter, faked below aiService, so the real BYOK choice (each user's own active key) still runs.
//   vi.mock('@/lib/providers/registry', async () => (await import('@/test/isolation/fakeAi')).registryMock());
// Replies come from a queue, else a Freestyle conversation reply (most services accept or ignore it).
const queue: string[] = [];
export const DEFAULT_REPLY = JSON.stringify({ corrections: [], reply: 'Gut so.' });
export const keysUsed: (string | undefined)[] = [];
// Every prompt sent, with the key it was sent with (I2: another user's data must never reach a user's prompt).
export const prompts: { key: string | undefined; text: string }[] = [];

export function queueAiReply(...texts: string[]): void {
  queue.push(...texts);
}

export function resetFakeAi(): void {
  queue.length = 0;
  keysUsed.length = 0;
  prompts.length = 0;
}

const adapter: ProviderAdapter = {
  async testConnection(creds) {
    keysUsed.push(creds.apiKey);
    return { ok: true };
  },
  async listModels(creds) {
    keysUsed.push(creds.apiKey);
    return [{ id: 'model-1', label: 'Model 1' }];
  },
  async generateText(creds, params) {
    keysUsed.push(creds.apiKey);
    prompts.push({ key: creds.apiKey, text: [params.systemPrompt ?? '', ...params.messages.map((m) => m.content)].join('\n') });
    return { text: queue.shift() ?? DEFAULT_REPLY, inputTokens: 3, outputTokens: 4 };
  },
};

export function registryMock() {
  return { getAdapter: () => adapter };
}
