/**
 * Title and description share one text version (HLD section 6, R2), so their saves run one after
 * another, each using the version the previous save returned (LLD-frontend 4.5, R23). Without
 * this, a description save racing a title save would conflict with the user's own edit.
 */

export type TextFields = { title?: string; description?: string };

export type TextSaveQueue = {
  /** Runs after every earlier save; rejects if this save fails (for example a conflict). */
  enqueue(fields: TextFields): Promise<{ textVersion: number }>;
  /** The version the next save will be based on. */
  readonly version: number;
  /** After reloading the task, or to keep a change over a newer version. */
  setVersion(version: number): void;
  /** Resolves when every queued save has finished, successfully or not. */
  idle(): Promise<void>;
};

export function createTextSaveQueue(options: {
  initialVersion: number;
  save: (fields: TextFields, textVersion: number) => Promise<{ textVersion: number }>;
}): TextSaveQueue {
  let version = options.initialVersion;
  let tail: Promise<void> = Promise.resolve();

  return {
    enqueue(fields) {
      const run = tail.then(async () => {
        const result = await options.save(fields, version);
        version = result.textVersion;
        return result;
      });
      tail = run.then(
        () => undefined,
        () => undefined,
      );
      return run;
    },
    get version() {
      return version;
    },
    setVersion(next) {
      version = next;
    },
    idle: () => tail,
  };
}
