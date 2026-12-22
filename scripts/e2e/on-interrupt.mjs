// Shared by the device runners: undoes a run's side effects when Ctrl-C or a
// kill stops it, since `finally` blocks never run on a signal.

const handlers = new Set();
let installed = false;

/** Runs `undo` if the process is interrupted; call the returned function once `undo` is no longer needed. */
export function onInterrupt(undo) {
  if (!installed) {
    installed = true;
    for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
      process.once(signal, () => {
        for (const handler of [...handlers].reverse()) {
          try {
            handler();
          } catch (error) {
            console.error(`cleanup after ${signal} failed: ${error.message}`);
          }
        }
        process.exit(130);
      });
    }
  }
  handlers.add(undo);
  return () => handlers.delete(undo);
}
