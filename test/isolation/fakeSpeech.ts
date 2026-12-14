import type { SpeechProvider } from '@/lib/speech/speechProvider';

// Task 8: the speech sidecar, faked, so no test call can reach a real one on 127.0.0.1:5002.
//   vi.mock('@/lib/speech/speechProvider', async (orig) => (await import('@/test/isolation/fakeSpeech')).speechMock(await orig()));
const OGG = Buffer.from('OggS-fake-audio');
const provider: SpeechProvider = {
  async health() {
    return { ok: true, voices: [] };
  },
  async render() {
    return OGG;
  },
  async convert() {
    return OGG;
  },
  async transcribe() {
    return { text: 'Ich spreche.', language: 'de', duration: 1, words: [] };
  },
};

export function speechMock<T extends object>(actual: T) {
  return { ...actual, getSpeechProvider: () => provider };
}
