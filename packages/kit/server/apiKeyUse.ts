import {
  isSessionProjectKey,
  USE_RECORD_INTERVAL_MS,
} from "../convex/utils/helpers";
import { isGrantApiKey } from "../convex/oauth/grants";
import { hashApiKey } from "./api/v1/rate-limit";

// Past this the least recently recorded key is forgotten, so random keys
// cannot grow the map; a forgotten key only costs one extra record call.
const MAX_TRACKED_KEYS = 10_000;

/**
 * Notes that an API key authenticated a request, calling `record` at most
 * once per key per interval on this machine. Convex applies the same interval,
 * so more machines add calls, not writes.
 */
export function createApiKeyUseRecorder(
  record: (apiKey: string) => Promise<unknown>,
  now: () => number = Date.now,
): (apiKey: unknown) => void {
  const recordedAt = new Map<string, number>();
  return (apiKey) => {
    // A CLI session's project pointer and an OAuth connector's credential
    // have no key row; the connector records its own use.
    if (
      typeof apiKey !== "string" ||
      !apiKey ||
      isSessionProjectKey(apiKey) ||
      isGrantApiKey(apiKey)
    )
      return;
    // The rate limiter's keyed pseudonym: no key or plain digest is kept.
    const id = hashApiKey(apiKey);
    const at = now();
    const last = recordedAt.get(id);
    if (last !== undefined && at - last < USE_RECORD_INTERVAL_MS) return;
    recordedAt.delete(id);
    recordedAt.set(id, at);
    if (recordedAt.size > MAX_TRACKED_KEYS) {
      const oldest = recordedAt.keys().next().value;
      if (oldest !== undefined) recordedAt.delete(oldest);
    }
    // Best effort: a failed record never fails the request it follows, and
    // waits out the interval instead of retrying on every request.
    record(apiKey).catch(() => undefined);
  };
}
