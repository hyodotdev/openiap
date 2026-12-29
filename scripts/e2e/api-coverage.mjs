// Which device scenario calls each public operation. api-coverage.test.mjs
// fails when an operation is missing here, or when an example's API check does
// not call one listed as `api-check`, so nothing goes untested unnoticed.

/** Called by "Check Store APIs" on every example's All Products screen. */
const apiCheck = (platform = "all") => ({ scenario: "api-check", platform });
const covered = (scenario) => ({ scenario });
/** Not run unattended, and why. */
const manual = (reason) => ({ reason });

const NEEDS_PROGRAM = "needs a store account enrolled in the billing program";
const NEEDS_ENTITLEMENT = "needs Apple's external purchase entitlement";
const FINISH_TRANSACTION =
  "the scenarios finish purchases with finishTransaction; covered by unit tests";
const OPENS_SHEET = "opens a store screen that a person completes";

export const API_COVERAGE = {
  // Connection and catalog
  initConnection: covered("every scenario"),
  endConnection: manual("runs as a screen closes; covered by unit tests"),
  fetchProducts: apiCheck(),
  getStorefront: apiCheck(),

  // Purchases
  requestPurchase: covered("consumable, non-consumable, subscription, upgrade"),
  finishTransaction: covered(
    "consumable (a second purchase needs the first consumed)",
  ),
  purchaseUpdated: covered("consumable, non-consumable, subscription"),
  purchaseError: covered("cancelled or stopped purchase sheets"),
  verifyPurchaseWithProvider: covered(
    "consumable, non-consumable, subscription",
  ),
  verifyPurchase: manual(
    "needs a purchase, and a Play access token on Android; covered by unit tests",
  ),
  restorePurchases: covered("restore"),
  getAvailablePurchases: apiCheck(),
  getActiveSubscriptions: apiCheck(),
  hasActiveSubscriptions: apiCheck(),
  deepLinkToSubscriptions: covered("cancel-subscription on iOS"),
  subscriptionBillingIssue: manual("needs a declined renewal"),
  openRedeemOfferCode: manual(OPENS_SHEET),
  verifyAppOwnership: manual("asks for a store sign-in or a Cloud project"),
  isExternalPurchaseLinkAvailable: apiCheck(),
  openExternalPurchaseLink: manual(NEEDS_ENTITLEMENT),

  // Android
  acknowledgePurchaseAndroid: manual(FINISH_TRANSACTION),
  consumePurchaseAndroid: manual(FINISH_TRANSACTION),
  isBillingProgramAvailableAndroid: apiCheck("android"),
  getBillingChoiceInfoAndroid: manual(NEEDS_PROGRAM),
  createBillingProgramReportingDetailsAndroid: manual(NEEDS_PROGRAM),
  launchExternalLinkAndroid: manual(NEEDS_PROGRAM),
  showBillingProgramInformationDialogAndroid: manual(NEEDS_PROGRAM),
  showAlternativeBillingOnlyInformationDialogAndroid: manual(NEEDS_PROGRAM),
  showInAppMessagesAndroid: manual("can open a store message over the app"),
  userChoiceBillingAndroid: manual(NEEDS_PROGRAM),
  developerProvidedBillingAndroid: manual(NEEDS_PROGRAM),

  // iOS
  canMakePaymentsIOS: apiCheck("ios"),
  currentEntitlementIOS: apiCheck("ios"),
  latestTransactionIOS: apiCheck("ios"),
  isTransactionVerifiedIOS: apiCheck("ios"),
  getTransactionJwsIOS: apiCheck("ios"),
  getAllTransactionsIOS: apiCheck("ios"),
  getPendingTransactionsIOS: apiCheck("ios"),
  subscriptionStatusIOS: apiCheck("ios"),
  isEligibleForIntroOfferIOS: apiCheck("ios"),
  getReceiptDataIOS: apiCheck("ios"),
  getPromotedProductIOS: apiCheck("ios"),
  canPresentExternalPurchaseNoticeIOS: apiCheck("ios"),
  isEligibleForExternalPurchaseCustomLinkIOS: apiCheck("ios"),
  showManageSubscriptionsIOS: covered("cancel-subscription"),
  promotedProductIOS: manual(
    "needs a promoted product opened from the App Store",
  ),
  getAppTransactionIOS: manual(
    "can ask for the Sandbox Apple Account password",
  ),
  syncIOS: manual("asks for the Sandbox Apple Account password"),
  clearTransactionIOS: manual(
    "drops unfinished purchases without delivering them",
  ),
  beginRefundRequestIOS: manual(OPENS_SHEET),
  presentExternalPurchaseNoticeSheetIOS: manual(NEEDS_ENTITLEMENT),
  presentExternalPurchaseLinkIOS: manual(NEEDS_ENTITLEMENT),
  getExternalPurchaseCustomLinkTokenIOS: manual(NEEDS_ENTITLEMENT),
  showExternalPurchaseCustomLinkNoticeIOS: manual(NEEDS_ENTITLEMENT),
};

/** The file holding each example's API check, and the platforms it runs on. */
export const API_CHECK_SOURCES = {
  google: {
    file: "packages/google/Example/src/main/java/dev/hyo/martie/screens/StoreApiCheck.kt",
    platforms: ["android"],
    // OpenIapStore does not offer it; the framework examples check it.
    without: ["getStorefront"],
  },
  apple: {
    file: "packages/apple/Example/OpenIapExample/Screens/uis/StoreApiCheckCard.swift",
    platforms: ["ios"],
  },
  rn: {
    file: "libraries/react-native-iap/example/src/components/StoreApiCheck.tsx",
    platforms: ["android", "ios"],
  },
  expo: {
    file: "libraries/expo-iap/example/src/components/StoreApiCheck.tsx",
    platforms: ["android", "ios"],
  },
  crosstive: {
    file: "libraries/crosstive-iap/example/src/components/StoreApiCheck.tsx",
    platforms: ["android", "ios"],
  },
  flutter: {
    file: "libraries/flutter_inapp_purchase/example/lib/src/widgets/store_api_check.dart",
    platforms: ["android", "ios"],
  },
  kmp: {
    file: "libraries/kmp-iap/example/composeApp/src/commonMain/kotlin/dev/hyo/martie/screens/StoreApiCheck.kt",
    platforms: ["android", "ios"],
  },
  maui: {
    file: "libraries/maui-iap/example/OpenIap.Maui.Example/Components/StoreApiCheck.cs",
    platforms: ["android", "ios"],
  },
  godot: {
    file: "libraries/godot-iap/Example/store_api_check.gd",
    platforms: ["android", "ios"],
  },
};

/** The operations a cell's API check must call on `platform`. */
export function apiCheckOperations(cell, platform) {
  const { without = [] } = API_CHECK_SOURCES[cell];
  return Object.keys(API_COVERAGE).filter((name) => {
    const { scenario, platform: only } = API_COVERAGE[name];
    return (
      scenario === "api-check" &&
      (only === "all" || only === platform) &&
      !without.includes(name)
    );
  });
}

/** How many checks a complete run reports: fetchProducts has one per query type (all, in-app, subs). */
export const apiCheckCount = (cell, platform) =>
  apiCheckOperations(cell, platform).length + 2;
