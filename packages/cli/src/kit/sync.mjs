import { setTimeout as delay } from "node:timers/promises";
import { KitError } from "./client.mjs";

const FINISHED = ["succeeded", "failed", "cancelled"];

/** Polls a store sync job until it finishes, or fails at `deadline` (epoch ms). */
export async function waitForSyncJob(client, projectId, jobId, deadline) {
  for (;;) {
    const left = deadline - Date.now();
    if (left <= 0) break;
    let job;
    try {
      job = await client.run("sync status", { projectId, jobId }, false, left);
    } catch (error) {
      if (Date.now() < deadline) throw error;
      break;
    }
    if (FINISHED.includes(job.status)) return job;
    await delay(Math.min(2000, Math.max(0, deadline - Date.now())));
  }
  throw new KitError(
    "WAIT_TIMEOUT",
    `Job ${jobId} is still running. Use sync status.`,
    { jobId },
  );
}
