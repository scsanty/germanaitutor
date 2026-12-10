import { describe, it, expect } from 'vitest';
import { createDbClient } from '../db/client';
import { createMemoryStore } from './memoryStore';
import { testUser } from '@/test/users';

describe('memoryStore', () => {
  it('round-trips arbitrary JSON values by type and key', () => {
    const db = createDbClient(':memory:');
    const store = createMemoryStore(db, { userId: testUser(db) });
    store.setEntity('note', 'session-1', { summary: 'covered separable verbs' }, 'anthropic');
    const entity = store.getEntity('note', 'session-1');
    expect(entity?.value).toEqual({ summary: 'covered separable verbs' });
    expect(entity?.updatedByProvider).toBe('anthropic');
  });

  it('overwrites the value on a repeated key', () => {
    const db = createDbClient(':memory:');
    const store = createMemoryStore(db, { userId: testUser(db) });
    store.setEntity('note', 'session-1', { summary: 'v1' });
    store.setEntity('note', 'session-1', { summary: 'v2' });
    expect(store.queryEntities('note')).toHaveLength(1);
    expect(store.getEntity('note', 'session-1')?.value).toEqual({ summary: 'v2' });
  });

  it('deletes an entity', () => {
    const db = createDbClient(':memory:');
    const store = createMemoryStore(db, { userId: testUser(db) });
    store.setEntity('note', 'a', { x: 1 });
    store.deleteEntity('note', 'a');
    expect(store.getEntity('note', 'a')).toBeNull();
  });
});

describe('memoryStore per user (Task 5)', () => {
  it("keeps the same key apart per user and never reads or deletes another user's entry", () => {
    const db = createDbClient(':memory:');
    const a = createMemoryStore(db, { userId: testUser(db, { id: 'anna' }) });
    const b = createMemoryStore(db, { userId: testUser(db, { id: 'ben' }) });
    a.setEntity('word', 'hund', { n: 1 });
    a.setEntity('word', 'hund', { n: 2 });
    b.setEntity('word', 'hund', { n: 9 });
    b.deleteEntity('word', 'hund');
    expect(a.getEntity('word', 'hund')?.value).toEqual({ n: 2 });
    expect(b.getEntity('word', 'hund')).toBeNull();
    expect(a.queryEntities('word')).toHaveLength(1);
  });
});
