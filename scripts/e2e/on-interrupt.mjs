// Shared by the device runners: undoes a run's side effects when Ctrl-C or a
// kill stops it, since `finally` blocks never run on a signal.

const handlers = new Set();
let installed = false;
let deferred = null;
let interrupted = false;

function undoAll(signal) {
  for (const handler of [...handlers].reverse()) {
    try {
      handler();
    } catch (error) {
      console.error(`cleanup after ${signal} failed: ${error.message}`);
    }
  }
  process.exit(130);
}

function install() {
  if (installed) return;
  installed = true;
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"])
    process.on(signal, () => {
      if (!deferred || interrupted) return undoAll(signal);
      interrupted = true;
      deferred();
    });
}

/** Runs `undo` if the process is interrupted; call the returned function once `undo` is no longer needed. */
export function onInterrupt(undo) {
  install();
  handlers.add(undo);
  return () => handlers.delete(undo);
}

/** The first signal calls `notify` and lets the runner reach its own cleanup; the second one stops at once. */
export function finishOnInterrupt(notify) {
  install();
  deferred = notify;
}

/** True once a deferred signal arrived; waits a turn first, since a synchronous child process holds signals back. */
export async function wasInterrupted() {
  await new Promise((resolve) => setImmediate(resolve));
  return interrupted;
}

/** Throws once a deferred signal arrived, to end a step early. */
export async function stopIfInterrupted() {
  if (await wasInterrupted()) throw new Error("interrupted");
}
