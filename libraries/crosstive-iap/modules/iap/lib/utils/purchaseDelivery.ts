// How useIAP hands a purchase to the app. Synced to the other React Native
// packages.
interface PurchaseDelivery {
  /** Calls the app's `onPurchaseSuccess`. */
  deliver: () => unknown;
  onDeliverFailed: (error: unknown) => void;
  /** Reads what the user owns; must not throw. */
  refresh: () => Promise<void>;
}

/**
 * The app hears first, so a refresh cannot delay finishing the purchase. When
 * `deliver` returns a promise, ownership refreshes again once it settles,
 * because the app may have finished the purchase by then.
 */
export async function deliverPurchase({
  deliver,
  onDeliverFailed,
  refresh,
}: PurchaseDelivery): Promise<void> {
  let settled: Promise<unknown> | undefined;
  try {
    const result = deliver();
    if (typeof (result as PromiseLike<unknown> | null)?.then === 'function') {
      settled = Promise.resolve(result).catch(onDeliverFailed);
    }
  } catch (error) {
    onDeliverFailed(error);
  }

  await refresh();
  if (!settled) return;
  await settled;
  await refresh();
}
