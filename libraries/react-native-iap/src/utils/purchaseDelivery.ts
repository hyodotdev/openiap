// How useIAP hands a purchase to the app. Synced to the other React Native
// packages.
import type {ReadOrder} from './readOrder';

interface PurchaseDelivery {
  /** Calls the app's `onPurchaseSuccess`. */
  deliver: () => unknown;
  onDeliverFailed: (error: unknown) => void;
  /** The lists of what the user owns. */
  lists: readonly ReadOrder[];
  /**
   * Reads the lists again; must not throw. Asks `isUnread` right before each
   * read, because the app can read a list while an earlier one loads.
   */
  refresh: (isUnread: (list: ReadOrder) => boolean) => Promise<void>;
}

/**
 * The app hears first, so a refresh cannot delay finishing the purchase. When
 * `deliver` returns a promise, ownership refreshes again once it settles,
 * because the app may have finished the purchase by then. A list the app reads
 * itself keeps that result, which its own options may have shaped.
 */
export async function deliverPurchase({
  deliver,
  onDeliverFailed,
  lists,
  refresh,
}: PurchaseDelivery): Promise<void> {
  const readsBefore = new Map(lists.map((list) => [list, list.appReads]));
  const isUnread = (list: ReadOrder) => list.appReads === readsBefore.get(list);
  let settled: Promise<unknown> | undefined;
  try {
    const result = deliver();
    if (typeof (result as PromiseLike<unknown> | null)?.then === 'function') {
      settled = Promise.resolve(result).catch(onDeliverFailed);
    }
  } catch (error) {
    onDeliverFailed(error);
  }

  await refresh(isUnread);
  if (!settled) return;
  await settled;
  if (lists.some(isUnread)) await refresh(isUnread);
}
