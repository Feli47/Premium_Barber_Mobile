// Focus, foreground and calendar actions can request the same state at once.
// Share that read; invalidate it explicitly after a mutation or a session change.
export function createStateReader<T>(read: (signal: AbortSignal) => Promise<T>, events: {
  start(): void; success(value: T): void; failure(error: unknown): void; finish(): void;
}) {
  let current: { controller: AbortController; result: Promise<T | null> } | null = null;
  return {
    run(): Promise<T | null> {
      if (current) return current.result;
      const controller = new AbortController();
      const task: { controller: AbortController; result: Promise<T | null> } = {
        controller, result: Promise.resolve(null),
      };
      current = task;
      events.start();
      task.result = Promise.resolve().then(() => read(controller.signal)).then((value) => {
        if (current !== task || controller.signal.aborted) return null;
        events.success(value);
        return value;
      }).catch((error: unknown) => {
        if (current === task) events.failure(error);
        return null;
      }).finally(() => {
        if (current === task) { current = null; events.finish(); }
      });
      return task.result;
    },
    cancel() {
      const previous = current;
      current = null;
      previous?.controller.abort();
    },
  };
}
