import { describe, expect, it, vi } from "vitest";

import { USE_RECORD_INTERVAL_MS } from "../convex/utils/helpers";
import { createApiKeyUseRecorder } from "./apiKeyUse";

const grantApiKeyLike = `openiap-kit_sk_oauth_grant_r_${"a".repeat(64)}`;

function recorder(
  record = vi.fn(async (_apiKey: string): Promise<null> => null),
) {
  let at = 1_000_000;
  const note = createApiKeyUseRecorder(record, () => at);
  return { note, record, advance: (ms: number) => (at += ms) };
}

describe("createApiKeyUseRecorder", () => {
  it("records a key once per interval", () => {
    const { note, record, advance } = recorder();

    note("openiap-kit_pk_a");
    note("openiap-kit_pk_a");
    advance(USE_RECORD_INTERVAL_MS - 1);
    note("openiap-kit_pk_a");
    expect(record).toHaveBeenCalledTimes(1);

    advance(1);
    note("openiap-kit_pk_a");
    expect(record).toHaveBeenCalledTimes(2);
    expect(record).toHaveBeenLastCalledWith("openiap-kit_pk_a");
  });

  it("tracks keys separately", () => {
    const { note, record } = recorder();

    note("openiap-kit_pk_a");
    note("openiap-kit_sk_b");

    expect(record).toHaveBeenCalledTimes(2);
  });

  it("ignores calls without a key, CLI pointers and connector credentials", () => {
    const { note, record } = recorder();

    note(undefined);
    note("");
    note(42);
    note("session-project:abc");
    note(grantApiKeyLike);

    expect(record).not.toHaveBeenCalled();
  });

  it("forgets the least recently recorded key past its bound", () => {
    const { note, record } = recorder();

    note("first");
    for (let index = 0; index < 10_000; index++) note(`key-${index}`);
    note("first");

    expect(record).toHaveBeenCalledTimes(10_002);
  });

  it("waits out the interval after a failed record", async () => {
    const record = vi
      .fn<(apiKey: string) => Promise<null>>()
      .mockRejectedValue(new Error("offline"));
    const { note, advance } = recorder(record);

    note("openiap-kit_pk_a");
    await Promise.resolve();
    note("openiap-kit_pk_a");
    expect(record).toHaveBeenCalledTimes(1);

    advance(USE_RECORD_INTERVAL_MS);
    note("openiap-kit_pk_a");
    expect(record).toHaveBeenCalledTimes(2);
  });
});
