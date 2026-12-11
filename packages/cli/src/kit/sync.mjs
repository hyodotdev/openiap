import { setTimeout as delay } from "node:timers/promises";
import { KitError } from "./client.mjs";

const FINISHED = ["succeeded", "failed", "cancelled"];

/** Polls a store sync job until it finishes or `timeout` seconds pass. */
export async function waitForSyncJob(client, projectId, jobId, timeout) {
  const deadline = Date.now() + timeout * 1000;
  let job;
  do {
    job = await client.run("sync status", { projectId, jobId });
    if (FINISHED.includes(job.status)) return job;
    await delay(2000);
  } while (Date.now() < deadline);
  throw new KitError(
    "WAIT_TIMEOUT",
    `Job ${jobId} is still running. Use sync status.`,
    { jobId },
  );
}
