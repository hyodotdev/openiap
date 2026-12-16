import type { ProductKind } from "../../core/example-flows.ts";
import { PurchaseError } from "../../core/types.ts";
import {
  METHOD_LABEL,
  microsoftServiceTickets,
  verifyWithIapkit,
  type IapkitConfig,
  type VerificationMethod,
} from "./iapkit.ts";
import type { PurchaseOutcome, Shop, ShopPurchase } from "./shops.ts";

// Verify, finish, and recovery behind the screens: it works on a Shop and touches no DOM.

export type Tone = "ok" | "error";
export type Report = (text: string, tone?: Tone) => void;

export type StepState =
  | "idle"
  | "running"
  | "done"
  | "waiting"
  | "failed"
  | "skipped";

/** Where verify and finish report each step. */
export interface Progress {
  set: (step: 0 | 1 | 2, state: StepState) => void;
  note: (text: string) => void;
}

export const UNOBSERVED: Progress = { set: () => {}, note: () => {} };

export type Settled =
  | { finished: true; verified: boolean; skipped: string | null }
  | { finished: false; message: string };

export function errorText(error: unknown): string {
  return error instanceof PurchaseError
    ? `${error.code}: ${error.message}`
    : String(error);
}

export function isCode(
  error: unknown,
  code: PurchaseError["code"],
): error is PurchaseError {
  return error instanceof PurchaseError && error.code === code;
}

/** Numbers overlapping reads: the returned check says whether a read is still the newest one, so an older answer never replaces a newer one. */
export function newestRead(): () => () => boolean {
  let newest = 0;
  return () => {
    const read = ++newest;
    return () => read === newest;
  };
}

/** Picks up a returned checkout and calls `settled` once its attempt is terminal; after any other end a reload can try again. */
export async function resumeReturned(
  resume: () => Promise<PurchaseOutcome>,
  settled: () => void,
): Promise<PurchaseOutcome> {
  try {
    const outcome = await resume();
    if (outcome.kind === "purchased" || outcome.kind === "cancelled") settled();
    return outcome;
  } catch (error) {
    // The payment failed, or the server does not know the attempt.
    if (isCode(error, "purchase-error") || isCode(error, "developer-error"))
      settled();
    throw error;
  }
}

export interface PurchaseFlowOptions {
  shop: Shop;
  /** The sample server confirmed every purchase the shop lists before the app sees it. */
  hosted: boolean;
  iapkitConfig: IapkitConfig;
  /** The receipt verification picked now; it can change between purchases. */
  method: () => VerificationMethod;
  titleOf: (productId: string) => string;
}

export class PurchaseFlow {
  readonly #options: PurchaseFlowOptions;
  #running = false;

  constructor(options: PurchaseFlowOptions) {
    this.#options = options;
  }

  /** A purchase or recovery holds the lock. */
  get running(): boolean {
    return this.#running;
  }

  /** One purchase or recovery at a time across every screen; another one is refused as purchase-in-progress. */
  async exclusive<T>(work: () => Promise<T>): Promise<T> {
    if (this.#running) {
      throw new PurchaseError(
        "purchase-in-progress",
        "another purchase is still being processed; try again when it finishes",
      );
    }
    this.#running = true;
    try {
      return await work();
    } finally {
      this.#running = false;
    }
  }

  /** Verifies the purchase with the chosen method, then finishes it; nothing is finished unless verification passed or was skipped. */
  async verifyAndFinish(
    purchase: ShopPurchase,
    confirmedByServer: boolean,
    steps: Progress,
  ): Promise<Settled> {
    const { shop, iapkitConfig } = this.#options;
    let verified = confirmedByServer;
    let skipped: string | null = null;
    const method = this.#options.method();
    if (method !== "ignore") {
      steps.set(1, "running");
      steps.note(`Verifying with ${METHOD_LABEL[method]}...`);
      try {
        const evidence = await shop.iapkitEvidence(purchase, () =>
          microsoftServiceTickets(method, iapkitConfig),
        );
        const state = await verifyWithIapkit(method, iapkitConfig, evidence, {
          productId: purchase.productId,
          isConsumable: purchase.productType === "consumable",
        });
        verified = true;
        steps.note(`${METHOD_LABEL[method]} verified the purchase (${state}).`);
      } catch (error) {
        if (!isCode(error, "feature-not-supported")) {
          steps.set(1, "failed");
          steps.note(
            "IAPKit did not verify the purchase, so it stays unfinished.",
          );
          return {
            finished: false,
            message: `Verification failed: ${errorText(error)}`,
          };
        }
        // IAPKit cannot verify this kind of purchase at all, so retrying would fail forever.
        skipped = `${METHOD_LABEL[method]} skipped: ${error.message}.`;
        steps.note(skipped);
      }
    }
    steps.set(1, verified ? "done" : "skipped");
    steps.set(2, "running");
    try {
      await shop.finish(purchase);
    } catch (error) {
      steps.set(2, "failed");
      steps.note("Finishing needs retry; the purchase stays unfinished.");
      return {
        finished: false,
        message: `Finishing failed: ${errorText(error)}`,
      };
    }
    steps.set(2, "done");
    return { finished: true, verified, skipped };
  }

  /** Verifies and finishes every purchase paid for but not finished; the caller holds the purchase lock. */
  async recoverLocked(): Promise<{ lines: string[]; failed: boolean }> {
    const { shop, hosted, titleOf } = this.#options;
    const lines: string[] = [];
    let failed = false;
    for (const purchase of await shop.unfinishedPurchases()) {
      const settled = await this.verifyAndFinish(purchase, hosted, UNOBSERVED);
      const title = titleOf(purchase.productId);
      if (settled.finished) {
        lines.push(
          `Finished ${title}.${settled.skipped ? ` ${settled.skipped}` : ""}`,
        );
      } else {
        failed = true;
        lines.push(`${title}: ${settled.message}`);
      }
    }
    return { lines, failed };
  }

  /** Recovers unfinished purchases when nothing else is running ("busy" otherwise); reports only when there was something to finish. */
  async recoverUnfinished(
    report: Report,
  ): Promise<"completed" | "failed" | "busy"> {
    if (this.#running) return "busy";
    try {
      const { lines, failed } = await this.exclusive(() =>
        this.recoverLocked(),
      );
      if (lines.length)
        report(
          `Unfinished purchases:\n${lines.join("\n")}`,
          failed ? "error" : "ok",
        );
      return failed ? "failed" : "completed";
    } catch (error) {
      report(
        `Checking unfinished purchases failed: ${errorText(error)}`,
        "error",
      );
      return "failed";
    }
  }

  /** An owned consumable is one the app never finished: finishes it so it sells again; null for any other purchase error. The caller holds the purchase lock. */
  async recoverAlreadyOwned(
    error: unknown,
    productType: ProductKind | undefined,
  ): Promise<{ lines: string[]; failed: boolean } | null> {
    if (!isCode(error, "already-owned") || productType !== "consumable")
      return null;
    return this.recoverLocked().catch((reason: unknown) => ({
      lines: [`Checking unfinished purchases failed: ${errorText(reason)}`],
      failed: true,
    }));
  }
}
