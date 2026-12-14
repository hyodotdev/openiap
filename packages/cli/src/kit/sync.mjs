import { setTimeout as delay } from "node:timers/promises";
import { KitError } from "./client.mjs";

const FINISHED = ["succeeded", "failed", "cancelled"];

// A status read that may work on the next poll: a lost or garbled response, a
// server error or rate limiting. Any other 4xx answer is final.
const retryable = (error) =>
  ["NETWORK_ERROR", "INVALID_RESPONSE"].includes(error.code) ||
  error.status >= 500 ||
  error.status === 429;

/** Polls a store sync job until it finishes, or fails at `deadline` (epoch ms). */
export async function waitForSyncJob(client, projectId, jobId, deadline) {
  // The last read's failure, cleared by a read that works.
  let unread;
  for (;;) {
    const left = deadline - Date.now();
    if (left <= 0) break;
    let job;
    try {
      job = await client.run("sync status", { projectId, jobId }, false, left);
      unread = undefined;
    } catch (error) {
      if (Date.now() >= deadline || error.code === "WAIT_TIMEOUT") break;
      if (!retryable(error)) throw error;
      unread = error;
    }
    if (FINISHED.includes(job?.status)) return job;
    await delay(Math.min(2000, Math.max(0, deadline - Date.now())));
  }
  if (unread)
    throw new KitError(
      unread.code,
      `Job ${jobId}'s status could not be read before the deadline: ${unread.message}`,
      { jobId },
    );
  throw new KitError(
    "WAIT_TIMEOUT",
    `Job ${jobId} is still running. Use sync status.`,
    { jobId },
  );
}
