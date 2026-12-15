// lib/services/providerService.test.ts
import { describe, it, expect, vi } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';
import { createDbClient } from '../db/client';
import { encrypt } from '../crypto/encrypt';
import { createProviderService } from './providerService';
import { testUser } from '@/test/users';

const { mockTestConnection } = vi.hoisted(() => ({ mockTestConnection: vi.fn() }));
vi.mock('../providers/registry', () => ({
  getAdapter: vi.fn(() => ({
    testConnection: mockTestConnection.mockResolvedValue({ ok: true }),
    listModels: vi.fn(),
    generateText: vi.fn(),
  })),
}));

function setup() {
  const db = createDbClient(':memory:');
  const keyFilePath = join(mkdtempSync(join(tmpdir(), 'gait-')), 'master.key');
  const service = createProviderService(db, { userId: testUser(db), keyFilePath: keyFilePath });
  return { service, db };
}

describe('providerService', () => {
  it('creates a connection with an encrypted API key and decrypts it back on demand', () => {
    const { service, db } = setup();
    const created = service.createConnection({ providerType: 'anthropic', apiKey: 'sk-ant-test' });
    expect(created.providerType).toBe('anthropic');

    // Verify the API key is actually encrypted in the database
    const row = db.prepare('SELECT encrypted_api_key FROM provider_connections WHERE id = ?').get(created.id) as { encrypted_api_key: string | null };
    expect(row.encrypted_api_key).toBeTruthy();
    expect(row.encrypted_api_key).not.toBe('sk-ant-test');

    // Verify it can be decrypted back to the original
    expect(service.getDecryptedApiKey(created.id)).toBe('sk-ant-test');
  });

  it('only allows one active connection at a time', () => {
    const { service } = setup();
    const a = service.createConnection({ providerType: 'anthropic', apiKey: 'a' });
    const b = service.createConnection({ providerType: 'openai', apiKey: 'b' });
    service.setActiveConnection(a.id);
    service.setActiveConnection(b.id);
    expect(service.getActiveConnection()?.id).toBe(b.id);
  });

  it('updates last_validated_status after testConnection', async () => {
    const { service } = setup();
    const created = service.createConnection({ providerType: 'anthropic', apiKey: 'sk-ant-test' });
    const result = await service.testConnection(created.id);
    expect(result.ok).toBe(true);
    expect(service.getConnection(created.id)?.lastValidatedStatus).toBe('valid');
  });

  it('passes the selected model to the adapter so the check covers it', async () => {
    const { service } = setup();
    const created = service.createConnection({ providerType: 'gemini', apiKey: 'gm-test', selectedModel: 'models/gemini-3.5-flash' });
    await service.testConnection(created.id);
    expect(mockTestConnection).toHaveBeenLastCalledWith({ apiKey: 'gm-test', host: undefined }, { model: 'models/gemini-3.5-flash' });
  });

  it('marks the connection untested when the model, key or host changes, but not when unchanged', async () => {
    const { service } = setup();
    const created = service.createConnection({ providerType: 'gemini', apiKey: 'gm-test', selectedModel: 'gemini-a' });
    await service.testConnection(created.id);
    service.updateConnection(created.id, { selectedModel: 'gemini-a', label: 'Same model' });
    expect(service.getConnection(created.id)?.lastValidatedStatus).toBe('valid');
    service.updateConnection(created.id, { selectedModel: 'gemini-b' });
    expect(service.getConnection(created.id)?.lastValidatedStatus).toBe('untested');
    expect(service.getConnection(created.id)?.lastError).toBeNull();
    await service.testConnection(created.id);
    service.updateConnection(created.id, { apiKey: 'gm-other' });
    expect(service.getConnection(created.id)?.lastValidatedStatus).toBe('untested');
  });

  it('returns an error instead of throwing when the stored key cannot be decrypted', async () => {
    const { service, db } = setup();
    const created = service.createConnection({ providerType: 'anthropic', apiKey: 'sk-ant-test' });
    // Simulate a key file that no longer matches what encrypted this row
    // (e.g. a half-applied backup restore) by re-encrypting under a foreign key.
    db.prepare('UPDATE provider_connections SET encrypted_api_key = ? WHERE id = ?').run(
      encrypt('sk-ant-test', randomBytes(32)),
      created.id
    );

    const result = await service.testConnection(created.id);
    expect(result).toEqual({ ok: false, error: 'Stored credentials could not be decrypted' });
    expect(service.getConnection(created.id)?.lastValidatedStatus).toBe('invalid');
    expect(service.getConnection(created.id)?.lastError).toBe('Stored credentials could not be decrypted');
  });

  it('records failures and successes', () => {
    const { service } = setup();
    const created = service.createConnection({ providerType: 'anthropic', apiKey: 'sk-ant-test' });
    service.recordFailure(created.id, 'quota exceeded');
    expect(service.getConnection(created.id)?.lastValidatedStatus).toBe('failing');
    service.recordSuccess(created.id);
    expect(service.getConnection(created.id)?.lastValidatedStatus).toBe('valid');
  });
});
