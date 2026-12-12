import { setTimeout as delay } from "node:timers/promises";
import { KitError } from "./client.mjs";

const FINISHED = ["succeeded", "failed", "cancelled"];

/** Polls a store sync job until it finishes or the `deadline` (epoch ms). */
export async function waitForSyncJob(client, projectId, jobId, deadline) {
  let job;
  for (;;) {
    job = await client.run("sync status", { projectId, jobId });
    if (FINISHED.includes(job.status)) return job;
    const left = deadline - Date.now();
    if (left <= 0) break;
    await delay(Math.min(2000, left));
  }
  throw new KitError(
    "WAIT_TIMEOUT",
    `Job ${jobId} is still running. Use sync status.`,
    { jobId },
  );
}
