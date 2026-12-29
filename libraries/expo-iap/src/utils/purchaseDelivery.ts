// How useIAP hands a purchase to the app. Synced to the other React Native
// packages.
import type {ReadOrder} from './readOrder';

interface PurchaseDelivery {
  /** Calls the app's `onPurchaseSuccess`. */
  deliver: () => unknown;
  onDeliverFailed: (error: unknown) => void;
  /** The lists of what the user owns, invalidated when the purchase arrived. */
  lists: readonly ReadOrder[];
  /**
   * Reads the lists again; must not throw. Asks `isUnread`, when given, right
   * before each read, because the app can read a list while an earlier one
   * loads.
   */
  refresh: (isUnread?: (list: ReadOrder) => boolean) => Promise<void>;
}

/**
 * The app hears first, so a refresh cannot delay finishing the purchase. When
 * `deliver` returns a promise, ownership refreshes again once it settles,
 * because the app may have finished the purchase by then. That second refresh
 * leaves out a list the app read itself, whose options may have shaped it.
 */
export async function deliverPurchase({
  deliver,
  onDeliverFailed,
  lists,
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
  const isUnread = (list: ReadOrder) => !list.isReadByApp;
  if (lists.some(isUnread)) await refresh(isUnread);
}
