import type Database from 'better-sqlite3';

export interface MemoryEntity {
  entityType: string;
  entityKey: string;
  value: unknown;
  updatedByProvider: string | null;
  updatedAt: string;
}

interface Row {
  entity_type: string;
  entity_key: string;
  value: string;
  updated_by_provider: string | null;
  updated_at: string;
}

function rowToEntity(row: Row): MemoryEntity {
  return {
    entityType: row.entity_type,
    entityKey: row.entity_key,
    value: JSON.parse(row.value),
    updatedByProvider: row.updated_by_provider,
    updatedAt: row.updated_at,
  };
}

// The user's own memory entries (key: user_id, entity_type, entity_key).
export function createMemoryStore(db: Database.Database, { userId }: { userId: string }) {
  function setEntity(entityType: string, entityKey: string, value: unknown, updatedByProvider?: string): void {
    db.prepare(
      `INSERT INTO memory_store (user_id, entity_type, entity_key, value, updated_by_provider, updated_at)
       VALUES (?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(user_id, entity_type, entity_key) DO UPDATE SET
         value = excluded.value, updated_by_provider = excluded.updated_by_provider, updated_at = excluded.updated_at`
    ).run(userId, entityType, entityKey, JSON.stringify(value), updatedByProvider ?? null);
  }

  function getEntity(entityType: string, entityKey: string): MemoryEntity | null {
    const row = db
      .prepare('SELECT * FROM memory_store WHERE user_id = ? AND entity_type = ? AND entity_key = ?')
      .get(userId, entityType, entityKey) as Row | undefined;
    return row ? rowToEntity(row) : null;
  }

  function queryEntities(entityType: string): MemoryEntity[] {
    const rows = db
      .prepare('SELECT * FROM memory_store WHERE user_id = ? AND entity_type = ? ORDER BY updated_at DESC')
      .all(userId, entityType) as Row[];
    return rows.map(rowToEntity);
  }

  function deleteEntity(entityType: string, entityKey: string): void {
    db.prepare('DELETE FROM memory_store WHERE user_id = ? AND entity_type = ? AND entity_key = ?').run(userId, entityType, entityKey);
  }

  return { setEntity, getEntity, queryEntities, deleteEntity };
}

export type MemoryStore = ReturnType<typeof createMemoryStore>;
