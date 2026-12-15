import type Database from 'better-sqlite3';

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

// Usage per connection and day, for the user's own connections only (BYOK). A row's user is its connection's user.
export function createUsageService(db: Database.Database, { userId }: { userId: string }) {
  function recordUsage(
    connectionId: number,
    requestDelta: number,
    tokenDelta: number,
    date: string = todayISO()
  ): void {
    db.prepare(
      `INSERT INTO provider_usage (user_id, connection_id, date, request_count, token_count)
       SELECT user_id, id, ?, ?, ? FROM provider_connections WHERE id = ? AND user_id = ?
       ON CONFLICT(connection_id, date) DO UPDATE SET
         request_count = request_count + excluded.request_count,
         token_count = token_count + excluded.token_count`
    ).run(date, requestDelta, tokenDelta, connectionId, userId);
  }

  function getUsageForDate(
    connectionId: number,
    date: string = todayISO()
  ): { requestCount: number; tokenCount: number } {
    const row = db
      .prepare('SELECT request_count, token_count FROM provider_usage WHERE connection_id = ? AND date = ? AND user_id = ?')
      .get(connectionId, date, userId) as { request_count: number; token_count: number } | undefined;
    return { requestCount: row?.request_count ?? 0, tokenCount: row?.token_count ?? 0 };
  }

  function getUsageHistory(
    connectionId: number,
    days: number
  ): { date: string; requestCount: number; tokenCount: number }[] {
    const rows = db
      .prepare(
        `SELECT date, request_count, token_count FROM provider_usage WHERE connection_id = ? AND user_id = ? ORDER BY date DESC LIMIT ?`
      )
      .all(connectionId, userId, days) as { date: string; request_count: number; token_count: number }[];
    return rows.map((r) => ({ date: r.date, requestCount: r.request_count, tokenCount: r.token_count }));
  }

  return { recordUsage, getUsageForDate, getUsageHistory };
}

export type UsageService = ReturnType<typeof createUsageService>;
