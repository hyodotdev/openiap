import {useState} from 'react';
import {Platform, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {
  canMakePaymentsIOS,
  canPresentExternalPurchaseNoticeIOS,
  currentEntitlementIOS,
  fetchProducts,
  getActiveSubscriptions,
  getAllTransactionsIOS,
  getAvailablePurchases,
  getPendingTransactionsIOS,
  getPromotedProductIOS,
  getReceiptDataIOS,
  getStorefront,
  getTransactionJwsIOS,
  hasActiveSubscriptions,
  isBillingProgramAvailableAndroid,
  isEligibleForExternalPurchaseCustomLinkIOS,
  isEligibleForIntroOfferIOS,
  isExternalPurchaseLinkAvailable,
  isTransactionVerifiedIOS,
  isVegaOS,
  latestTransactionIOS,
  subscriptionStatusIOS,
  ErrorCode,
  type ProductQueryType,
  type Purchase,
} from 'react-native-iap';
import {
  NON_CONSUMABLE_PRODUCT_IDS,
  PRODUCT_IDS,
  SUBSCRIPTION_PRODUCT_IDS,
} from '../utils/constants';
import {getErrorMessage} from '../utils/errorUtils';

/** Resolves to whether the store's answer makes sense, not only that it answered. */
type Check = [name: string, run: () => Promise<boolean>];

const CERTIFIED_ID = NON_CONSUMABLE_PRODUCT_IDS[0]!;
const SUBSCRIPTION_ID = SUBSCRIPTION_PRODUCT_IDS[0]!;

/** Google Play answers an unknown SKU with a placeholder that has no price. */
async function pricedTypes(skus: string[], type: ProductQueryType) {
  const items = (await fetchProducts({skus, type})) ?? [];
  const priced = items.filter(({displayPrice}) => displayPrice);
  return [...new Set(priced.map((item) => item.type))].sort().join();
}

/** The certified product's id when the purchases list it, else null. */
const certifiedIn = (purchases: Purchase[]) =>
  purchases.some(({productId}) => productId === CERTIFIED_ID)
    ? CERTIFIED_ID
    : null;

const SHARED_CHECKS: Check[] = [
  [
    'fetchProducts all',
    async () =>
      (await pricedTypes(
        [...PRODUCT_IDS, ...SUBSCRIPTION_PRODUCT_IDS],
        'all',
      )) === 'in-app,subs',
  ],
  [
    'fetchProducts in-app',
    async () => (await pricedTypes(PRODUCT_IDS, 'in-app')) === 'in-app',
  ],
  [
    'fetchProducts subs',
    async () =>
      (await pricedTypes(SUBSCRIPTION_PRODUCT_IDS, 'subs')) === 'subs',
  ],
  ['getStorefront', async () => (await getStorefront()).length > 0],
  [
    'getAvailablePurchases',
    async () =>
      (await getAvailablePurchases()).every(({productId}) => productId),
  ],
  [
    'getActiveSubscriptions',
    async () =>
      (await getActiveSubscriptions()).every(({productId}) => productId),
  ],
  [
    'hasActiveSubscriptions',
    async () =>
      (await hasActiveSubscriptions()) ===
      (await getActiveSubscriptions()).length > 0,
  ],
  [
    'isExternalPurchaseLinkAvailable',
    async () => typeof (await isExternalPurchaseLinkAvailable()) === 'boolean',
  ],
];

const ANDROID_CHECKS: Check[] = [
  [
    'isBillingProgramAvailableAndroid',
    async () => {
      const program = 'external-offer';
      const result = await isBillingProgramAvailableAndroid(program);
      return result.billingProgram === program;
    },
  ],
];

const IOS_CHECKS: Check[] = [
  [
    'canMakePaymentsIOS',
    async () => typeof (await canMakePaymentsIOS()) === 'boolean',
  ],
  [
    'currentEntitlementIOS',
    async () =>
      ((await currentEntitlementIOS(CERTIFIED_ID))?.productId ?? null) ===
      certifiedIn(await getAvailablePurchases()),
  ],
  [
    'latestTransactionIOS',
    async () =>
      ((await latestTransactionIOS(CERTIFIED_ID))?.productId ?? null) ===
      certifiedIn(await getAllTransactionsIOS()),
  ],
  [
    'isTransactionVerifiedIOS',
    async () =>
      (await isTransactionVerifiedIOS(CERTIFIED_ID)) ===
      Boolean(await latestTransactionIOS(CERTIFIED_ID)),
  ],
  [
    'getTransactionJwsIOS',
    async () =>
      Boolean(await getTransactionJwsIOS(CERTIFIED_ID)) ===
      Boolean(await latestTransactionIOS(CERTIFIED_ID)),
  ],
  [
    'getAllTransactionsIOS',
    async () =>
      (await getAllTransactionsIOS()).every(({productId}) => productId),
  ],
  [
    'getPendingTransactionsIOS',
    async () =>
      (await getPendingTransactionsIOS()).every(({productId}) => productId),
  ],
  [
    'subscriptionStatusIOS',
    async () =>
      (await subscriptionStatusIOS(SUBSCRIPTION_ID)).every(({state}) => state),
  ],
  [
    'isEligibleForIntroOfferIOS',
    async () => {
      const items =
        (await fetchProducts({skus: [SUBSCRIPTION_ID], type: 'subs'})) ?? [];
      const groupId = items
        .map(
          (item) =>
            'subscriptionGroupIdIOS' in item && item.subscriptionGroupIdIOS,
        )
        .find(Boolean);
      return (
        Boolean(groupId) &&
        typeof (await isEligibleForIntroOfferIOS(String(groupId))) === 'boolean'
      );
    },
  ],
  // A development build has no receipt file, which this API reports as an error.
  [
    'getReceiptDataIOS',
    () =>
      getReceiptDataIOS().then(
        Boolean,
        (error) => error.code === ErrorCode.PurchaseVerificationFailed,
      ),
  ],
  // Null unless the app was opened from a promoted product.
  [
    'getPromotedProductIOS',
    async () => (await getPromotedProductIOS())?.id !== '',
  ],
  [
    'canPresentExternalPurchaseNoticeIOS',
    async () =>
      typeof (await canPresentExternalPurchaseNoticeIOS()) === 'boolean',
  ],
  [
    'isEligibleForExternalPurchaseCustomLinkIOS',
    async () =>
      typeof (await isEligibleForExternalPurchaseCustomLinkIOS()) === 'boolean',
  ],
];

const CHECKS = [
  ...SHARED_CHECKS,
  ...(Platform.OS === 'ios' ? IOS_CHECKS : isVegaOS() ? [] : ANDROID_CHECKS),
];

type Result = {name: string; error?: string};

async function runCheck([name, run]: Check): Promise<Result> {
  try {
    return (await run()) ? {name} : {name, error: 'unexpected result'};
  } catch (error) {
    return {name, error: getErrorMessage(error)};
  }
}

/** Calls every store API that needs no purchase, sign-in, or store screen. */
export default function StoreApiCheck() {
  const [results, setResults] = useState<Result[]>([]);
  const [running, setRunning] = useState(false);

  const runChecks = async () => {
    setRunning(true);
    const finished: Result[] = [];
    for (const check of CHECKS) finished.push(await runCheck(check));
    setResults(finished);
    setRunning(false);
  };

  const failed = results.filter(({error}) => error).length;

  return (
    <View style={styles.container}>
      <TouchableOpacity
        style={styles.button}
        onPress={runChecks}
        disabled={running}
      >
        <Text style={styles.buttonText}>
          {running ? 'Checking...' : 'Check Store APIs'}
        </Text>
      </TouchableOpacity>
      {results.length > 0 && !running ? (
        <Text style={styles.summary}>
          {`API check: ${results.length - failed} passed, ${failed} failed`}
        </Text>
      ) : null}
      {results.map(({name, error}) => (
        <Text key={name} style={styles.result}>
          {error ? `❌ ${name}: ${error}` : `✅ ${name}`}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginHorizontal: 15,
    marginBottom: 15,
  },
  button: {
    backgroundColor: '#007AFF',
    borderRadius: 8,
    padding: 12,
    alignItems: 'center',
  },
  buttonText: {
    color: 'white',
    fontWeight: '600',
  },
  summary: {
    marginTop: 10,
    fontWeight: '600',
    color: '#333',
  },
  result: {
    marginTop: 4,
    fontSize: 12,
    color: '#666',
  },
});
