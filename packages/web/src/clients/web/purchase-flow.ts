import { errorText, isCode } from "../../core/example-flows.ts";
import { PurchaseError } from "../../core/types.ts";
import {
  METHOD_LABEL,
  microsoftServiceTickets,
  verifyWithIapkit,
  type IapkitConfig,
  type VerificationMethod,
} from "./iapkit.ts";
import type {
  PurchaseOutcome,
  Shop,
  ShopProduct,
  ShopPurchase,
} from "./shops.ts";

// Buy, verify, finish, and recovery behind the screens: it works on a Shop and touches no DOM.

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

/** What a screen shows of a purchase or a subscription change. */
export interface WorkScreen extends Progress {
  /** Puts every step back to idle. */
  reset: () => void;
  status: Report;
  purchase: (purchase: ShopPurchase) => void;
  /** Runs when the work starts and when it ends. */
  changed: () => void | Promise<void>;
}

export type Settled =
  | { finished: true; verified: boolean; skipped: string | null }
  | { finished: false; message: string };

/** Work that runs once at a time, whichever screen started it, and shows on the newest screen: one opened meanwhile takes over from the one before. */
export class RunningWork {
  #running = false;
  #newest: WorkScreen | null = null;

  /** Forwards to the newest screen; the work reports here, so it need not know which screen is open. */
  readonly screen: WorkScreen = {
    set: (step, state) => this.#newest?.set(step, state),
    note: (text) => this.#newest?.note(text),
    reset: () => this.#newest?.reset(),
    status: (text, tone) => this.#newest?.status(text, tone),
    purchase: (purchase) => this.#newest?.purchase(purchase),
    changed: () => this.#newest?.changed(),
  };

  get running(): boolean {
    return this.#running;
  }

  showOn(screen: WorkScreen): void {
    this.#newest = screen;
  }

  /** A second call does nothing while one runs. */
  async run(work: () => Promise<void>): Promise<void> {
    if (this.#running) return;
    this.#running = true;
    try {
      await this.screen.changed();
      await work();
    } finally {
      this.#running = false;
      await this.screen.changed();
    }
  }
}

/** Numbers overlapping reads: the returned check says whether a read is still the newest one, so an older answer never replaces a newer one. */
export function newestRead(): () => () => boolean {
  let newest = 0;
  return () => {
    const read = ++newest;
    return () => read === newest;
  };
}

/** Picks up a returned checkout, then calls `settled` when its attempt is terminal, or `unsettled` when it can be picked up again. */
export async function resumeReturned(
  resume: () => Promise<PurchaseOutcome>,
  settled: () => void,
  unsettled: () => void,
): Promise<PurchaseOutcome> {
  let terminal = false;
  try {
    const outcome = await resume();
    terminal = outcome.kind === "purchased" || outcome.kind === "cancelled";
    return outcome;
  } catch (error) {
    // The payment failed, the server does not know the attempt, or its purchase is no longer listed.
    terminal =
      isCode(error, "purchase-error") ||
      isCode(error, "developer-error") ||
      isCode(error, "item-not-owned");
    throw error;
  } finally {
    if (terminal) settled();
    else unsettled();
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
  /** The method picked when the running purchase or recovery started, so a later pick applies to the next one. */
  #method: VerificationMethod | null = null;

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
      this.#method = this.#options.method();
      return await work();
    } finally {
      this.#running = false;
      this.#method = null;
    }
  }

  /** Runs one purchase on either billing route, then verifies and finishes it, reporting each step; `product` is null for a returned checkout, which does not name one. */
  async buy(
    product: ShopProduct | null,
    start: (onProcessing: () => void) => Promise<PurchaseOutcome>,
    verifiedMessage: string,
    screen: WorkScreen,
  ): Promise<void> {
    try {
      await this.exclusive(async () => {
        const outcome = await this.#outcomeOf(product, start, screen);
        if (outcome?.kind === "purchased")
          await this.#settle(outcome, verifiedMessage, screen);
      });
    } catch (error) {
      screen.status(`Purchase not started: ${errorText(error)}`, "error");
    }
  }

  /** Takes the payment and reports how it ended; null when it failed. */
  async #outcomeOf(
    product: ShopProduct | null,
    start: (onProcessing: () => void) => Promise<PurchaseOutcome>,
    screen: WorkScreen,
  ): Promise<PurchaseOutcome | null> {
    const { hosted } = this.#options;
    screen.reset();
    screen.set(0, "running");
    screen.note(
      hosted
        ? "Waiting for checkout. Opening the checkout page does not confirm payment."
        : "Waiting for the store. Opening its sheet does not confirm payment.",
    );
    screen.status(
      product
        ? `Processing ${hosted ? "checkout" : "purchase"} for ${product.title}...`
        : "Processing purchase...",
    );
    let outcome: PurchaseOutcome;
    try {
      outcome = await start(() => screen.set(0, "waiting"));
    } catch (error) {
      await this.#reportFailure(product, error, screen);
      return null;
    }
    switch (outcome.kind) {
      case "redirected":
        screen.status("Opening hosted checkout...");
        break;
      case "cancelled":
        screen.set(0, "skipped");
        screen.note("Purchase cancelled. No new payment was confirmed.");
        screen.status("Purchase cancelled by user");
        break;
      case "pending": {
        // The Store build keeps the framework examples' wording.
        const pending = `Payment is pending at the ${hosted ? "payment provider" : "store"}.`;
        screen.set(0, "waiting");
        screen.note(pending);
        screen.status(pending);
      }
    }
    return outcome;
  }

  async #reportFailure(
    product: ShopProduct | null,
    error: unknown,
    screen: WorkScreen,
  ): Promise<void> {
    if (isCode(error, "purchase-in-progress")) {
      screen.set(0, "waiting");
      screen.note("Another purchase is still in progress.");
      screen.status(`Purchase not started: ${errorText(error)}`, "error");
      return;
    }
    if (!product && isCode(error, "item-not-owned")) {
      // The payment was confirmed; another screen, or the server, dealt with its purchase before this return was picked up.
      screen.set(0, "done");
      screen.note("The payment was confirmed earlier.");
      screen.status(
        "This checkout is already settled: its purchase was finished, refunded, or ended.",
      );
      return;
    }
    screen.set(0, "failed");
    screen.note(
      !this.#options.hosted
        ? "The store reported a purchase error."
        : isCode(error, "network-error")
          ? "The checkout server could not be reached."
          : "The checkout server reported a purchase error.",
    );
    screen.status(`Purchase failed: ${errorText(error)}`, "error");
    // An owned consumable is one the app never finished: finish it, then it sells again.
    if (product?.type !== "consumable" || !isCode(error, "already-owned"))
      return;
    const recovered = await this.#recoverLocked().catch((reason: unknown) => ({
      lines: [`Checking unfinished purchases failed: ${errorText(reason)}`],
      failed: true,
    }));
    screen.status(
      [
        `${product.title} is already owned and unfinished.`,
        ...recovered.lines,
        ...(recovered.failed ? [] : ["Try the purchase again."]),
      ].join("\n"),
      recovered.failed ? "error" : "ok",
    );
  }

  async #settle(
    { purchase, verifiedBy }: Extract<PurchaseOutcome, { kind: "purchased" }>,
    verifiedMessage: string,
    screen: WorkScreen,
  ): Promise<void> {
    screen.set(0, "done");
    screen.purchase(purchase);
    const settled = await this.verifyAndFinish(
      purchase,
      verifiedBy === "server",
      screen,
    );
    if (!settled.finished) {
      screen.status(settled.message, "error");
      return;
    }
    screen.purchase({ ...purchase, isFinished: true });
    if (settled.verified) {
      screen.note(
        "Transaction settled. Your app still owns the access decision.",
      );
      screen.status(verifiedMessage, "ok");
      return;
    }
    screen.note(
      settled.skipped ??
        "Store-reported purchase finished. No server verified it.",
    );
    screen.status(
      `The Store reported the purchase and the transaction is finished. No server verified it.${settled.skipped ? ` ${settled.skipped}` : ""}`,
      "ok",
    );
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
    const method = this.#method ?? this.#options.method();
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

  /** A purchase row's action: verifies and finishes an unfinished purchase, or verifies again one the Store already lists as owned. */
  async retry(purchase: ShopPurchase, report: Report): Promise<void> {
    const title = this.#options.titleOf(purchase.productId);
    try {
      const settled = await this.exclusive(() =>
        this.verifyAndFinish(purchase, this.#options.hosted, UNOBSERVED),
      );
      if (!settled.finished) {
        report(`${title}: ${settled.message}`, "error");
        return;
      }
      const skipped = settled.skipped ? ` ${settled.skipped}` : "";
      if (!purchase.isFinished) report(`Finished ${title}.${skipped}`, "ok");
      else if (settled.verified) report(`Verified ${title}.`, "ok");
      else
        report(
          `${title} was not verified.${skipped || " Receipt verification is off."}`,
          "error",
        );
    } catch (error) {
      report(`${title}: ${errorText(error)}`, "error");
    }
  }

  /** Verifies and finishes every purchase paid for but not finished; the caller holds the purchase lock. */
  async #recoverLocked(): Promise<{ lines: string[]; failed: boolean }> {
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
        this.#recoverLocked(),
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
}
