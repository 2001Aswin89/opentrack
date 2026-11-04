/**
 * Runs an action on each item in turn (bulk actions, S56-04): one after another, so the saves keep
 * the order they were chosen in and never compete for the same column, and one failure does not
 * stop the rest. Says which items were done and how many failed, with the first failure's error.
 */
export async function runEach<T>(
  items: readonly T[],
  action: (item: T) => Promise<unknown>,
): Promise<{ done: T[]; failed: number; error?: unknown }> {
  const done: T[] = [];
  let failed = 0;
  let error: unknown;
  for (const item of items) {
    try {
      await action(item);
      done.push(item);
    } catch (caught) {
      failed += 1;
      error ??= caught;
    }
  }
  return { done, failed, error };
}
