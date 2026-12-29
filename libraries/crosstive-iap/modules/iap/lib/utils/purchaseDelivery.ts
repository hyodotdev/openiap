// How useIAP hands a purchase to the app. Synced to the other React Native
// packages.
import type {ReadOrder} from './readOrder';

interface PurchaseDelivery {
  /** Calls the app's `onPurchaseSuccess`. */
  deliver: () => unknown;
  onDeliverFailed: (error: unknown) => void;
  /** The lists of what the user owns. */
  lists: readonly ReadOrder[];
  /** Reads `lists` again; must not throw. */
  refresh: (lists: readonly ReadOrder[]) => Promise<void>;
}

/**
 * The app hears first, so a refresh cannot delay finishing the purchase. When
 * `deliver` returns a promise, ownership refreshes again once it settles,
 * because the app may have finished the purchase by then. A list the app read
 * meanwhile keeps that result, which its own options may have shaped.
 */
export async function deliverPurchase({
  deliver,
  onDeliverFailed,
  lists,
  refresh,
}: PurchaseDelivery): Promise<void> {
  const readsBefore = lists.map((list) => list.appReads);
  let settled: Promise<unknown> | undefined;
  try {
    const result = deliver();
    if (typeof (result as PromiseLike<unknown> | null)?.then === 'function') {
      settled = Promise.resolve(result).catch(onDeliverFailed);
    }
  } catch (error) {
    onDeliverFailed(error);
  }

  await refresh(lists);
  if (!settled) return;
  await settled;
  const unread = lists.filter((list, i) => list.appReads === readsBefore[i]);
  if (unread.length > 0) await refresh(unread);
}
