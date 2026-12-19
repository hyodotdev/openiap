import { afterEach, describe, expect, it, vi } from "vitest";

import {
  availableMethods,
  defaultMethod,
  isMissingCommand,
  loadIapkitConfig,
  microsoftServiceTickets,
  saveMethod,
  savedMethod,
  verifyWithIapkit,
  type IapkitEvidence,
} from "../src/clients/web/iapkit.ts";
import { ShellBridge } from "../src/clients/web/shell-bridge.ts";
import { PurchaseError } from "../src/core/types.ts";

// The web example's IAPKit settings and grant rules (src/clients/web/iapkit.ts), with a stubbed fetch and a fake Tauri shell.

const PK = "openiap-kit_pk_test";
const CERTIFIED = "dev.hyo.martie.certified";
const BULBS = "dev.hyo.martie.10bulbs";

afterEach(() => {
  vi.unstubAllGlobals();
});

/** A Tauri shell whose `iapkit_config` command runs `iapkitConfig`; a rejection is what the Rust side or Tauri sent. */
function fakeShell(iapkitConfig: () => Promise<unknown>): ShellBridge {
  vi.stubGlobal("__TAURI__", {
    core: {
      invoke: (command: string) =>
        command === "iapkit_config"
          ? iapkitConfig()
          : Promise.reject(`unexpected ${command}`),
    },
    event: { listen: () => Promise.resolve(() => {}) },
  });
  const shell = ShellBridge.detect();
  if (!shell) throw new Error("the fake shell was not detected");
  return shell;
}

/** Serves `/iapkit.json` with `body`; null answers 404. */
function serveIapkitJson(body: unknown) {
  const fetchMock = vi.fn<typeof fetch>(() =>
    Promise.resolve(
      body === null
        ? new Response("not found", { status: 404 })
        : new Response(JSON.stringify(body), { status: 200 }),
    ),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

/** Answers IAPKit's verify endpoint with `body`. */
function iapkitAnswers(body: Record<string, unknown>) {
  const fetchMock = vi.fn<typeof fetch>(() =>
    Promise.resolve(new Response(JSON.stringify(body), { status: 200 })),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("loadIapkitConfig", () => {
  it("takes the shell's key over the server's /iapkit.json", async () => {
    const fetchMock = serveIapkitJson({ apiKey: "openiap-kit_pk_server" });
    const shell = fakeShell(() =>
      Promise.resolve({
        apiKey: ` ${PK} `,
        baseUrl: " http://localhost:3000 ",
      }),
    );
    expect(await loadIapkitConfig(shell)).toEqual({
      config: { apiKey: PK, baseUrl: "http://localhost:3000" },
      problem: null,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("falls back to the server quietly when the shell has no iapkit_config command", async () => {
    serveIapkitJson({ apiKey: "openiap-kit_pk_server", baseUrl: "" });
    const shell = fakeShell(() =>
      Promise.reject("Command iapkit_config not found"),
    );
    expect(await loadIapkitConfig(shell)).toEqual({
      config: { apiKey: "openiap-kit_pk_server" },
      problem: null,
    });
  });

  it("falls back to the server when the shell's settings are empty", async () => {
    const fetchMock = serveIapkitJson({ apiKey: "openiap-kit_pk_server" });
    const shell = fakeShell(() => Promise.resolve({ apiKey: "", baseUrl: "" }));
    expect(await loadIapkitConfig(shell)).toEqual({
      config: { apiKey: "openiap-kit_pk_server" },
      problem: null,
    });
    expect(fetchMock).toHaveBeenCalledWith("/iapkit.json");
  });

  it("leaves verification off without a problem when nobody has a key", async () => {
    serveIapkitJson(null);
    expect(await loadIapkitConfig(null)).toEqual({ config: {}, problem: null });
    serveIapkitJson({ apiKey: "  ", baseUrl: "http://localhost:3000" });
    expect(await loadIapkitConfig(null)).toEqual({
      config: { baseUrl: "http://localhost:3000" },
      problem: null,
    });
  });

  it("stays quiet when neither the shell nor the server knows IAPKit", async () => {
    serveIapkitJson(null);
    const shell = fakeShell(() =>
      Promise.reject("Command iapkit_config not found"),
    );
    expect(await loadIapkitConfig(shell)).toEqual({
      config: {},
      problem: null,
    });
  });

  it("stays quiet when no server answers, or the Store build answers with its own page", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("offline")));
    expect(await loadIapkitConfig(null)).toEqual({ config: {}, problem: null });
    vi.stubGlobal("fetch", () =>
      Promise.resolve(
        new Response("<!doctype html>", {
          headers: { "content-type": "text/html" },
        }),
      ),
    );
    expect(await loadIapkitConfig(null)).toEqual({ config: {}, problem: null });
  });

  it("reports a server that fails or answers something else than JSON", async () => {
    vi.stubGlobal("fetch", () =>
      Promise.resolve(new Response("{}", { status: 500 })),
    );
    expect(await loadIapkitConfig(null)).toEqual({
      config: {},
      problem: "the server's /iapkit.json: HTTP 500",
    });
    vi.stubGlobal("fetch", () => Promise.resolve(new Response("{ not json")));
    const setup = await loadIapkitConfig(null);
    expect(setup.config).toEqual({});
    expect(setup.problem).toMatch(/^the server's \/iapkit\.json: .*JSON/);
  });

  it("refuses a secret key and reports it as the problem", async () => {
    serveIapkitJson(null);
    const shell = fakeShell(() =>
      Promise.resolve({ apiKey: "openiap-kit_sk_secret" }),
    );
    const setup = await loadIapkitConfig(shell);
    expect(setup.config).toEqual({});
    expect(setup.problem).toMatch(
      /^the app's IAPKit settings: developer-error: an openiap-kit_sk_ secret key/,
    );

    serveIapkitJson({ apiKey: "openiap-kit_sk_secret" });
    expect((await loadIapkitConfig(null)).problem).toMatch(
      /^the server's \/iapkit\.json: developer-error:/,
    );
  });

  it("drops the shell's problem once the server supplies a key", async () => {
    serveIapkitJson({ apiKey: "openiap-kit_pk_server" });
    const shell = fakeShell(() =>
      Promise.resolve({ apiKey: "openiap-kit_sk_secret" }),
    );
    expect(await loadIapkitConfig(shell)).toEqual({
      config: { apiKey: "openiap-kit_pk_server" },
      problem: null,
    });
  });

  it("reports a shell refusal that is not a missing command", async () => {
    serveIapkitJson(null);
    const shell = fakeShell(() =>
      Promise.reject({ code: "developer-error", message: "settings locked" }),
    );
    expect((await loadIapkitConfig(shell)).problem).toBe(
      "the app's IAPKit settings: developer-error: settings locked",
    );
  });
});

describe("isMissingCommand", () => {
  it("recognizes only Tauri's missing-command refusal as a bridge error", () => {
    expect(
      isMissingCommand(
        new PurchaseError("service-error", "Command iapkit_config not found"),
      ),
    ).toBe(true);
    expect(
      isMissingCommand(
        new PurchaseError(
          "service-error",
          "iapkit_config not allowed. Command not found",
        ),
      ),
    ).toBe(true);
    expect(isMissingCommand(new Error("Command iapkit_config not found"))).toBe(
      false,
    );
    expect(
      isMissingCommand(new PurchaseError("item-unavailable", "not found")),
    ).toBe(false);
    expect(isMissingCommand("Command iapkit_config not found")).toBe(false);
  });
});

describe("verification methods", () => {
  it("lists them in the framework examples' order and defaults to the first", () => {
    const cases = [
      [{}, ["ignore"]],
      [{ baseUrl: "http://localhost:3000" }, ["ignore"]],
      [{ apiKey: PK }, ["iapkit", "ignore"]],
      [
        { apiKey: PK, baseUrl: "http://localhost:3000" },
        ["iapkit-localhost", "iapkit", "ignore"],
      ],
    ] as const;
    for (const [config, methods] of cases) {
      expect(availableMethods(config)).toEqual(methods);
      expect(defaultMethod(config)).toBe(methods[0]);
    }
  });

  it("remembers the picked one while it is available", () => {
    const storage = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => void storage.set(key, value),
    });
    expect(savedMethod({ apiKey: PK })).toBe("iapkit");
    saveMethod("ignore");
    expect(savedMethod({ apiKey: PK })).toBe("ignore");
    saveMethod("iapkit-localhost");
    expect(savedMethod({ apiKey: PK })).toBe("iapkit");
  });

  it("falls back to the default in a page the browser denies storage", () => {
    const denied = (): never => {
      throw new DOMException("denied", "SecurityError");
    };
    vi.stubGlobal("localStorage", { getItem: denied, setItem: denied });
    expect(() => saveMethod("ignore")).not.toThrow();
    expect(savedMethod({ apiKey: PK })).toBe("iapkit");
  });
});

it.each([200, 503])(
  "gives up on an IAPKit answer with status %i whose body never ends",
  async (status) => {
    const deadline = new AbortController();
    const timeout = vi
      .spyOn(AbortSignal, "timeout")
      .mockReturnValue(deadline.signal);
    vi.stubGlobal("fetch", async (_input: unknown, init: RequestInit) => {
      const body = new ReadableStream({
        start: (controller) =>
          init.signal?.addEventListener("abort", () =>
            controller.error(init.signal?.reason),
          ),
      });
      setTimeout(() => deadline.abort(new Error("too slow")), 10);
      return new Response(body, { status });
    });
    const late = { code: "network-error", message: "Error: too slow" };
    try {
      const config = { apiKey: PK };
      await expect(
        Promise.all([
          expect(
            microsoftServiceTickets("iapkit", config),
          ).rejects.toMatchObject(late),
          expect(
            verifyWithIapkit(
              "iapkit",
              config,
              { stripe: { checkoutSessionId: "cs_test_1" } },
              { productId: CERTIFIED, isConsumable: false },
            ),
          ).rejects.toMatchObject(late),
        ]),
      ).resolves.toBeDefined();
    } finally {
      timeout.mockRestore();
    }
  },
);

describe("microsoftServiceTickets", () => {
  const tickets = { collectionsTicket: "c", purchaseTicket: "p" };

  it("asks the picked IAPKit, and follows no redirect", async () => {
    const fetchMock = iapkitAnswers(tickets);
    const config = { apiKey: PK, baseUrl: "http://localhost:3000/" };
    await expect(
      microsoftServiceTickets("iapkit-localhost", config),
    ).resolves.toEqual(tickets);
    await microsoftServiceTickets("iapkit", config);
    expect(
      fetchMock.mock.calls.map(([url, init]) => [url, init?.redirect]),
    ).toEqual([
      ["http://localhost:3000/v1/microsoft/service-tickets", "error"],
      ["https://kit.openiap.dev/v1/microsoft/service-tickets", "error"],
    ]);
  });

  it("sends the key to no plain-http host but a loopback one", async () => {
    const fetchMock = iapkitAnswers(tickets);
    await expect(
      microsoftServiceTickets("iapkit-localhost", {
        apiKey: PK,
        baseUrl: "http://kit.example",
      }),
    ).rejects.toMatchObject({ code: "developer-error" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("verifyWithIapkit", () => {
  const config = { apiKey: PK, baseUrl: "http://localhost:3000" };
  const stripe: IapkitEvidence = { stripe: { checkoutSessionId: "cs_test_1" } };
  const microsoft = (productId: string): IapkitEvidence => ({
    microsoft: {
      productId,
      storeProductId: "9TESTADDON01",
      collectionsKey: "collections-key",
      purchaseKey: "purchase-key",
    },
  });

  it("grants an entitled Stripe purchase and calls Local (IAPKit) only when picked", async () => {
    const fetchMock = iapkitAnswers({
      store: "stripe",
      isValid: true,
      state: "ENTITLED",
      productId: CERTIFIED,
    });
    await expect(
      verifyWithIapkit("iapkit-localhost", config, stripe, {
        productId: CERTIFIED,
        isConsumable: false,
      }),
    ).resolves.toBe("entitled");
    await expect(
      verifyWithIapkit("iapkit", config, stripe, {
        productId: CERTIFIED,
        isConsumable: false,
      }),
    ).resolves.toBe("entitled");
    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual([
      "http://localhost:3000/v1/purchase/verify",
      "https://kit.openiap.dev/v1/purchase/verify",
    ]);
  });

  it("refuses a verdict for another product", async () => {
    iapkitAnswers({
      store: "stripe",
      isValid: true,
      state: "ENTITLED",
      productId: "dev.hyo.martie.premium",
    });
    await expect(
      verifyWithIapkit("iapkit", config, stripe, {
        productId: CERTIFIED,
        isConsumable: false,
      }),
    ).rejects.toMatchObject({
      code: "purchase-verification-failed",
      message: `IAPKit verified product dev.hyo.martie.premium, expected ${CERTIFIED}`,
    });
  });

  it("grants a Microsoft subscription IAPKit matched on its Store ID alone, as the real Store lists it only in recurrences", async () => {
    iapkitAnswers({ store: "microsoft", isValid: true, state: "ENTITLED" });
    await expect(
      verifyWithIapkit(
        "iapkit",
        config,
        microsoft("dev.hyo.martie.premium_year"),
        {
          productId: "dev.hyo.martie.premium_year",
          isConsumable: false,
        },
      ),
    ).resolves.toBe("entitled");
  });

  it("refuses a Stripe verdict that names no product", async () => {
    iapkitAnswers({ store: "stripe", isValid: true, state: "ENTITLED" });
    await expect(
      verifyWithIapkit("iapkit", config, stripe, {
        productId: CERTIFIED,
        isConsumable: false,
      }),
    ).rejects.toMatchObject({
      code: "purchase-verification-failed",
      message: `IAPKit verified product (none), expected ${CERTIFIED}`,
    });
  });

  it("requires isValid even when the state would grant", async () => {
    iapkitAnswers({
      store: "stripe",
      isValid: false,
      state: "ENTITLED",
      productId: CERTIFIED,
    });
    await expect(
      verifyWithIapkit("iapkit", config, stripe, {
        productId: CERTIFIED,
        isConsumable: false,
      }),
    ).rejects.toMatchObject({ code: "purchase-verification-failed" });
  });

  it("grants a developer-managed Microsoft Store consumable only from ready-to-consume", async () => {
    const expected = { productId: BULBS, isConsumable: true };
    iapkitAnswers({
      store: "microsoft",
      isValid: true,
      state: "ENTITLED",
      productId: BULBS,
    });
    await expect(
      verifyWithIapkit("iapkit", config, microsoft(BULBS), expected),
    ).rejects.toMatchObject({ code: "purchase-verification-failed" });
    iapkitAnswers({
      store: "microsoft",
      isValid: true,
      state: "READY_TO_CONSUME",
      productId: BULBS,
    });
    await expect(
      verifyWithIapkit("iapkit", config, microsoft(BULBS), expected),
    ).resolves.toBe("ready-to-consume");
  });

  it("grants anything else only from entitled", async () => {
    iapkitAnswers({
      store: "microsoft",
      isValid: true,
      state: "ENTITLED",
      productId: CERTIFIED,
    });
    await expect(
      verifyWithIapkit("iapkit", config, microsoft(CERTIFIED), {
        productId: CERTIFIED,
        isConsumable: false,
      }),
    ).resolves.toBe("entitled");
    // A hosted-checkout consumable is entitled until the server consumes it.
    iapkitAnswers({
      store: "stripe",
      isValid: true,
      state: "READY_TO_CONSUME",
      productId: BULBS,
    });
    await expect(
      verifyWithIapkit("iapkit", config, stripe, {
        productId: BULBS,
        isConsumable: true,
      }),
    ).rejects.toMatchObject({ code: "purchase-verification-failed" });
    for (const state of ["PENDING", "CONSUMED", "EXPIRED", "INAUTHENTIC"]) {
      iapkitAnswers({
        store: "stripe",
        isValid: true,
        state,
        productId: CERTIFIED,
      });
      await expect(
        verifyWithIapkit("iapkit", config, stripe, {
          productId: CERTIFIED,
          isConsumable: false,
        }),
      ).rejects.toMatchObject({ code: "purchase-verification-failed" });
    }
  });
});
