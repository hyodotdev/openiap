import type {Subscription} from 'crosstive';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {Platform} from 'react-native';
import * as android from './android';
import {getPromotedProductIOS} from './ios';
import {
  developerProvidedBillingListenerAndroid,
  promotedProductListenerIOS,
  purchaseErrorListener,
  purchaseUpdatedListener,
  subscriptionBillingIssueListener,
  userChoiceBillingListenerAndroid,
} from './listeners';
import * as store from './operations';
import type {PurchaseFlow, PurchaseFlowOutcome} from './purchase-flow-core';
import {
  ErrorCode,
  type ActiveSubscription,
  type BillingChoiceScreenTypeAndroid,
  type BillingProgramAndroid,
  type DeveloperProvidedBillingDetailsAndroid,
  type InitConnectionConfig,
  type MutationFinishTransactionArgs,
  type MutationRequestPurchaseArgs,
  type Product,
  type ProductRequest,
  type ProductSubscription,
  type Purchase,
  type PurchaseOptions,
  type PurchaseUpdatedListenerOptions,
  type UserChoiceBillingDetails,
} from './types';
import {
  getUserFriendlyErrorMessage,
  isRecoverableError,
  isUserCancelledError,
  type PurchaseError,
} from './utils/errorMapping';
import {deliverPurchase} from './utils/purchaseDelivery';

const report = (
  level: 'warn' | 'error',
  message: string,
  detail: unknown,
): void => console[level](`[crosstive-iap] ${message}`, detail);

// Hooks share one store connection; the last mounted hook ends it.
let connectionOwners = 0;

const releaseConnection = (): void => {
  connectionOwners -= 1;
  if (connectionOwners > 0) return;
  store.endConnection().catch((error: unknown) => {
    report('warn', 'endConnection failed:', error);
  });
};

export interface UseIAPOptions {
  /**
   * Verify, grant and finish the purchase here. Return the promise of that work,
   * so `availablePurchases` and `activeSubscriptions` refresh once it is done.
   */
  onPurchaseSuccess?: (purchase: Purchase) => void;
  /**
   * The app's flow from `createPurchaseFlow`, which confirms and finishes
   * every purchase. The hook recovers unfinished purchases once connected or
   * when the flow changes, reports outcomes, and refreshes ownership after
   * each. Leave finishing out of `onPurchaseSuccess` when this is set.
   */
  purchaseFlow?: PurchaseFlow<Purchase>;
  /** Each purchase's outcome from `purchaseFlow`. */
  onPurchaseFlowOutcome?: (outcome: PurchaseFlowOutcome<Purchase>) => void;
  onPurchaseError?: (error: PurchaseError) => void;
  /**
   * Options for the purchase success listener. iOS hides StoreKit's replays of
   * a transaction; set `dedupeTransactionIOS` to false only for diagnostics.
   */
  purchaseUpdatedListenerOptions?: PurchaseUpdatedListenerOptions | null;
  /**
   * Called when a hook method such as fetchProducts, getAvailablePurchases,
   * getActiveSubscriptions or restorePurchases fails.
   */
  onError?: (error: Error) => void;
  onPromotedProductIOS?: (product: Product) => void;
  onUserChoiceBillingAndroid?: (details: UserChoiceBillingDetails) => void;
  /** Fires when the user chooses your billing in Google's screen. */
  onDeveloperProvidedBillingAndroid?: (
    details: DeveloperProvidedBillingDetailsAndroid,
  ) => void;
  /** Fires when a subscription has a payment problem. */
  onSubscriptionBillingIssue?: (purchase: Purchase) => void;
  /** The Google Play billing program to connect with. */
  enableBillingProgramAndroid?: BillingProgramAndroid;
  /**
   * Who draws the Billing Choice screen. Must match the choiceScreenType that
   * isBillingProgramAvailableAndroid returns.
   */
  billingChoiceScreenTypeAndroid?: BillingChoiceScreenTypeAndroid;
}

export interface UseIAP {
  connected: boolean;
  products: Product[];
  subscriptions: ProductSubscription[];
  availablePurchases: Purchase[];
  activeSubscriptions: ActiveSubscription[];
  promotedProductIOS?: Product;
  /** Loads products into `products` and `subscriptions`. */
  fetchProducts: (request: ProductRequest) => Promise<void>;
  /** Loads owned purchases into `availablePurchases`. */
  getAvailablePurchases: (options?: PurchaseOptions) => Promise<void>;
  /** Loads active subscriptions into `activeSubscriptions` and returns them. */
  getActiveSubscriptions: (
    subscriptionIds?: string[],
  ) => Promise<ActiveSubscription[]>;
  hasActiveSubscriptions: (subscriptionIds?: string[]) => Promise<boolean>;
  requestPurchase: typeof store.requestPurchase;
  finishTransaction: (
    args: Omit<MutationFinishTransactionArgs, 'purchase'> & {
      purchase: Purchase;
    },
  ) => Promise<void>;
  /**
   * Restores purchases into `availablePurchases`. With `purchaseFlow`, it
   * confirms every owned purchase through the flow instead of the store's
   * restore, so iOS asks for no sign-in, and rejects when a confirmation fails.
   */
  restorePurchases: (options?: PurchaseOptions) => Promise<void>;
  /** Connects again, for example after the store was not ready at mount. */
  reconnect: () => Promise<boolean>;
  verifyPurchase: typeof store.verifyPurchase;
  verifyPurchaseWithProvider: typeof store.verifyPurchaseWithProvider;
  openRedeemOfferCode: typeof store.openRedeemOfferCode;
  isExternalPurchaseLinkAvailable: typeof store.isExternalPurchaseLinkAvailable;
  openExternalPurchaseLink: typeof store.openExternalPurchaseLink;
  getPromotedProductIOS: typeof getPromotedProductIOS;
  getBillingChoiceInfoAndroid: typeof android.getBillingChoiceInfoAndroid;
  isBillingProgramAvailableAndroid: typeof android.isBillingProgramAvailableAndroid;
  createBillingProgramReportingDetailsAndroid: typeof android.createBillingProgramReportingDetailsAndroid;
  launchExternalLinkAndroid: typeof android.launchExternalLinkAndroid;
  showBillingProgramInformationDialogAndroid: typeof android.showBillingProgramInformationDialogAndroid;
  showAlternativeBillingOnlyInformationDialogAndroid: typeof android.showAlternativeBillingOnlyInformationDialogAndroid;
  showInAppMessagesAndroid: typeof android.showInAppMessagesAndroid;
}

// Operations the hook only passes on.
const passedOn = {
  verifyPurchase: store.verifyPurchase,
  verifyPurchaseWithProvider: store.verifyPurchaseWithProvider,
  openRedeemOfferCode: store.openRedeemOfferCode,
  isExternalPurchaseLinkAvailable: store.isExternalPurchaseLinkAvailable,
  openExternalPurchaseLink: store.openExternalPurchaseLink,
  getPromotedProductIOS,
  getBillingChoiceInfoAndroid: android.getBillingChoiceInfoAndroid,
  isBillingProgramAvailableAndroid: android.isBillingProgramAvailableAndroid,
  createBillingProgramReportingDetailsAndroid:
    android.createBillingProgramReportingDetailsAndroid,
  launchExternalLinkAndroid: android.launchExternalLinkAndroid,
  showBillingProgramInformationDialogAndroid:
    android.showBillingProgramInformationDialogAndroid,
  showAlternativeBillingOnlyInformationDialogAndroid:
    android.showAlternativeBillingOnlyInformationDialogAndroid,
  showInAppMessagesAndroid: android.showInAppMessagesAndroid,
};

// The store refused a new billing program because a purchase is in progress;
// the live connection stays up.
const isRefusedRebuild = (error: unknown): boolean =>
  error instanceof Error &&
  'code' in error &&
  error.code === ErrorCode.DeveloperError;

// A loaded item replaces the one it updates, keeping the list's order.
const merge = <T extends {id: string}>(current: T[], loaded: T[]): T[] => {
  const merged = new Map(current.map((item) => [item.id, item] as const));
  for (const item of loaded) merged.set(item.id, item);
  return [...merged.values()];
};

// Store reads can resolve out of order. A result publishes only when no newer
// read has published, so a failed newer read lets an older result through,
// and a purchase makes every read that started before it stale.
class ReadOrder {
  private started = 0;
  private published = 0;

  /** Starts a read; the returned function says whether its result may publish. */
  start(): () => boolean {
    const read = ++this.started;
    return () => {
      if (read <= this.published) return false;
      this.published = read;
      return true;
    };
  }

  /** Makes every read that has started stale. */
  invalidate(): void {
    this.published = ++this.started;
  }
}

/**
 * Connects to the store while the component is mounted and keeps products,
 * purchases and subscriptions as state.
 *
 * @example
 * ```tsx
 * const {connected, products, fetchProducts, requestPurchase} = useIAP({
 *   onPurchaseSuccess: async (purchase) => {
 *     if (await verifyOnServer(purchase)) await finishTransaction({purchase});
 *   },
 * });
 * ```
 *
 * @see {@link https://openiap.dev/docs/setup/crosstive}
 */
export function useIAP(options?: UseIAPOptions): UseIAP {
  const [connected, setConnected] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [subscriptions, setSubscriptions] = useState<ProductSubscription[]>([]);
  const [availablePurchases, setAvailablePurchases] = useState<Purchase[]>([]);
  const [activeSubscriptions, setActiveSubscriptions] = useState<
    ActiveSubscription[]
  >([]);
  const [promotedProductIOS, setPromotedProductIOS] = useState<Product>();

  const optionsRef = useRef(options);
  const connectedRef = useRef(false);
  const mountedRef = useRef(false);
  // Counts mounts, so work of an earlier mount can tell it is over.
  const mountRef = useRef(0);
  const connectAttemptRef = useRef(0);
  const subscriptionsRef = useRef<ProductSubscription[]>([]);
  const [listeners] = useState(() => new Map<string, Subscription>());
  const productRequestRef = useRef(0);
  // The request whose result each product shows; an older one never replaces it.
  const productSourcesRef = useRef(new Map<string, number>());
  const [purchaseReads] = useState(() => new ReadOrder());
  const [subscriptionReads] = useState(() => new ReadOrder());

  // Before any effect runs, so a purchase never reaches a stale callback.
  useLayoutEffect(() => {
    optionsRef.current = options;
    connectedRef.current = connected;
    subscriptionsRef.current = subscriptions;
  }, [options, connected, subscriptions]);

  // Reports a failure to `onError` and passes it on to the caller.
  const reportError = useCallback((error: unknown): void => {
    if (!mountedRef.current) return;
    optionsRef.current?.onError?.(
      error instanceof Error ? error : new Error(String(error)),
    );
  }, []);

  const reporting = useCallback(
    async <T>(run: () => Promise<T>): Promise<T> => {
      try {
        return await run();
      } catch (error) {
        reportError(error);
        throw error;
      }
    },
    [reportError],
  );

  const fetchProducts = useCallback(
    (request: ProductRequest): Promise<void> =>
      reporting(async () => {
        const generation = ++productRequestRef.current;
        const loaded: (Product | ProductSubscription)[] =
          (await store.fetchProducts(request)) ?? [];
        const sources = productSourcesRef.current;
        const newer = loaded.filter(
          (item) => (sources.get(item.id) ?? 0) < generation,
        );
        for (const item of newer) sources.set(item.id, generation);

        const isSubscription = (
          item: Product | ProductSubscription,
        ): item is ProductSubscription => item.type === 'subs';
        setSubscriptions((current) =>
          merge(current, newer.filter(isSubscription)),
        );
        setProducts((current) =>
          merge(
            current,
            newer.filter((item): item is Product => !isSubscription(item)),
          ),
        );
      }),
    [reporting],
  );

  const getAvailablePurchases = useCallback(
    (purchaseOptions?: PurchaseOptions): Promise<void> =>
      reporting(async () => {
        const mayPublish = purchaseReads.start();
        const purchases = await store.getAvailablePurchases(purchaseOptions);
        if (mayPublish()) setAvailablePurchases(purchases);
      }),
    [purchaseReads, reporting],
  );

  const getActiveSubscriptions = useCallback(
    (subscriptionIds?: string[]): Promise<ActiveSubscription[]> =>
      reporting(async () => {
        const mayPublish = subscriptionReads.start();
        const active = await store.getActiveSubscriptions(subscriptionIds);
        if (mayPublish()) setActiveSubscriptions(active);
        return active;
      }),
    [reporting, subscriptionReads],
  );

  const hasActiveSubscriptions = useCallback(
    (subscriptionIds?: string[]) =>
      reporting(() => store.hasActiveSubscriptions(subscriptionIds)),
    [reporting],
  );

  const finishTransaction = useCallback<UseIAP['finishTransaction']>(
    ({purchase, isConsumable}) =>
      store.finishTransaction({purchase, isConsumable}),
    [],
  );

  const restorePurchases = useCallback(
    (purchaseOptions?: PurchaseOptions): Promise<void> =>
      reporting(async () => {
        const flow = optionsRef.current?.purchaseFlow;
        if (flow) {
          const outcomes = await flow.recoverPurchases({includeFinished: true});
          // Its purchase stays unfinished, so the next restore tries it again.
          for (const {status} of outcomes) {
            if (status.status === 'failed') throw status.error;
          }
        } else {
          await store.restorePurchases();
        }

        const mayPublish = purchaseReads.start();
        const purchases = await store.getAvailablePurchases(purchaseOptions);
        if (mayPublish()) setAvailablePurchases(purchases);
      }),
    [purchaseReads, reporting],
  );

  // Replaces the reads a purchase made stale. A loaded subscription first loads
  // again, because its offers can change.
  const refreshAfterPurchase = useCallback(
    async (productId: string): Promise<void> => {
      const mount = mountRef.current;
      const isCurrent = () => mountedRef.current && mountRef.current === mount;
      const refreshes: (() => Promise<unknown>)[] = [
        getAvailablePurchases,
        getActiveSubscriptions,
      ];
      if (subscriptionsRef.current.some(({id}) => id === productId)) {
        refreshes.unshift(() =>
          fetchProducts({skus: [productId], type: 'subs'}),
        );
      }
      for (const refresh of refreshes) {
        if (!isCurrent()) return;
        try {
          await refresh();
        } catch (error) {
          if (isCurrent()) {
            report('warn', 'Failed to refresh after a purchase:', error);
          }
        }
      }
    },
    [fetchProducts, getActiveSubscriptions, getAvailablePurchases],
  );

  const handlePurchase = useCallback(
    async (purchase: Purchase): Promise<void> => {
      // Before the callback, which may read again.
      purchaseReads.invalidate();
      subscriptionReads.invalidate();
      await deliverPurchase({
        deliver: () => optionsRef.current?.onPurchaseSuccess?.(purchase),
        onDeliverFailed: (error) =>
          report('error', 'onPurchaseSuccess failed:', error),
        // A purchase flow refreshes when it settles the purchase instead.
        refresh: async () => {
          if (!optionsRef.current?.purchaseFlow) {
            await refreshAfterPurchase(purchase.productId);
          }
        },
      });
    },
    [purchaseReads, refreshAfterPurchase, subscriptionReads],
  );

  const handlePurchaseError = useCallback((error: PurchaseError): void => {
    // `reconnect` and `onError` report a failed connection.
    if (!connectedRef.current && error.code === ErrorCode.InitConnection) {
      return;
    }
    if (
      error.code !== ErrorCode.AlreadyOwned &&
      !isUserCancelledError(error) &&
      !isRecoverableError(error)
    ) {
      report('warn', 'Purchase error:', getUserFriendlyErrorMessage(error));
    }
    optionsRef.current?.onPurchaseError?.(error);
  }, []);

  // Adds only missing listeners, so `reconnect` can bring back removed ones.
  const addListeners = useCallback((): void => {
    const add = (name: string, listen: () => Subscription): void => {
      if (!listeners.has(name)) listeners.set(name, listen());
    };

    add('purchaseUpdated', () =>
      purchaseUpdatedListener(
        handlePurchase,
        optionsRef.current?.purchaseUpdatedListenerOptions,
      ),
    );
    add('purchaseError', () => purchaseErrorListener(handlePurchaseError));
    add('subscriptionBillingIssue', () =>
      subscriptionBillingIssueListener((purchase) =>
        optionsRef.current?.onSubscriptionBillingIssue?.(purchase),
      ),
    );
    if (Platform.OS === 'ios') {
      add('promotedProduct', () =>
        promotedProductListenerIOS((product) => {
          setPromotedProductIOS(product);
          optionsRef.current?.onPromotedProductIOS?.(product);
        }),
      );
    }
    if (Platform.OS === 'android') {
      add('userChoiceBilling', () =>
        userChoiceBillingListenerAndroid((details) =>
          optionsRef.current?.onUserChoiceBillingAndroid?.(details),
        ),
      );
      add('developerProvidedBilling', () =>
        developerProvidedBillingListenerAndroid((details) =>
          optionsRef.current?.onDeveloperProvidedBillingAndroid?.(details),
        ),
      );
    }
  }, [handlePurchase, handlePurchaseError, listeners]);

  const removeListeners = useCallback(
    (...names: string[]): void => {
      for (const name of names) {
        listeners.get(name)?.remove();
        listeners.delete(name);
      }
    },
    [listeners],
  );

  const requestPurchase = useCallback(
    (args: MutationRequestPurchaseArgs) => {
      // A failed connection removed the purchase listener; add it before buying.
      if (mountedRef.current) addListeners();
      return store.requestPurchase(args);
    },
    [addListeners],
  );

  // One path for mount and reconnect; the newest attempt owns the outcome.
  const connect = useCallback(async (): Promise<boolean> => {
    // Unmounting already removed the listeners; nothing would remove new ones.
    if (!mountedRef.current) return false;
    const attempt = ++connectAttemptRef.current;
    const isCurrent = () =>
      mountedRef.current && connectAttemptRef.current === attempt;

    // First, because events can arrive as soon as the store connects.
    addListeners();

    // Purchase errors stay on, so a later purchase can still report one.
    const disconnected = (): void => {
      removeListeners('purchaseUpdated', 'promotedProduct');
      setConnected(false);
    };

    const {enableBillingProgramAndroid, billingChoiceScreenTypeAndroid} =
      optionsRef.current ?? {};
    const config: InitConnectionConfig | undefined =
      enableBillingProgramAndroid && {
        enableBillingProgramAndroid,
        billingChoiceScreenTypeAndroid,
      };
    try {
      const isConnected = await store.initConnection(config);
      if (!isCurrent()) return false;
      if (isConnected) setConnected(true);
      else disconnected();
      return isConnected;
    } catch (error) {
      if (!isCurrent()) return false;
      if (isRefusedRebuild(error)) {
        setConnected(true);
      } else {
        report('error', 'initConnection failed:', error);
        disconnected();
      }
      reportError(error);
      return false;
    }
  }, [addListeners, removeListeners, reportError]);

  const purchaseFlow = options?.purchaseFlow;
  useEffect(
    () =>
      purchaseFlow?.subscribe((outcome) => {
        // Reads that started before the purchase settled are stale.
        purchaseReads.invalidate();
        subscriptionReads.invalidate();
        try {
          optionsRef.current?.onPurchaseFlowOutcome?.(outcome);
        } catch (error) {
          report('error', 'onPurchaseFlowOutcome failed:', error);
        }
        void refreshAfterPurchase(outcome.purchase.productId);
      }),
    [purchaseFlow, purchaseReads, refreshAfterPurchase, subscriptionReads],
  );

  // Once connected, and again for a new account's flow.
  useEffect(() => {
    if (!connected || !purchaseFlow) return;
    purchaseFlow.recoverPurchases().catch((error: unknown) => {
      report('warn', 'Purchase recovery failed:', error);
      reportError(error);
    });
  }, [connected, purchaseFlow, reportError]);

  useEffect(() => {
    const mount = ++mountRef.current;
    let ownsConnection = false;
    mountedRef.current = true;
    // Later, so Strict Mode's extra mount never opens a connection.
    void Promise.resolve().then(() => {
      if (!mountedRef.current || mountRef.current !== mount) return;
      ownsConnection = true;
      connectionOwners += 1;
      void connect();
    });

    return () => {
      mountedRef.current = false;
      removeListeners(...listeners.keys());
      if (ownsConnection) releaseConnection();
      setConnected(false);
    };
  }, [connect, listeners, removeListeners]);

  return useMemo(
    () => ({
      ...passedOn,
      connected,
      products,
      subscriptions,
      availablePurchases,
      activeSubscriptions,
      promotedProductIOS,
      fetchProducts,
      getAvailablePurchases,
      getActiveSubscriptions,
      hasActiveSubscriptions,
      requestPurchase,
      finishTransaction,
      restorePurchases,
      reconnect: connect,
    }),
    [
      connected,
      products,
      subscriptions,
      availablePurchases,
      activeSubscriptions,
      promotedProductIOS,
      fetchProducts,
      getAvailablePurchases,
      getActiveSubscriptions,
      hasActiveSubscriptions,
      requestPurchase,
      finishTransaction,
      restorePurchases,
      connect,
    ],
  );
}
