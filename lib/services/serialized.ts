import type Database from 'better-sqlite3';

// Runs tasks that share a key one at a time (per database handle, in this process). Review: two exam starts at the
// same moment must not generate two exams; preflight S10: one user's two tabs must not serve the same practice batch.
const queues = new WeakMap<Database.Database, Map<string, Promise<unknown>>>();

export function serialized<T>(db: Database.Database, key: string, task: () => Promise<T>): Promise<T> {
  let queue = queues.get(db);
  if (!queue) queues.set(db, (queue = new Map()));
  const run = (queue.get(key) ?? Promise.resolve()).then(task, task);
  const tail = run.catch(() => undefined);
  queue.set(key, tail);
  void tail.then(() => {
    if (queue.get(key) === tail) queue.delete(key);
  });
  return run;
}
