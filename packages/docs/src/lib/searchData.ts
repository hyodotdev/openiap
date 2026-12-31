import { LIBRARIES } from './images';

export interface ApiItem {
  id: string;
  title: string;
  category: string;
  description?: string;
  parameters?: string;
  returns?: string;
  path: string;
}

export const apiData: ApiItem[] = [
  {
    id: 'openiap-cli',
    title: 'OpenIAP CLI: init and doctor',
    category: 'Guides',
    description:
      'Optional AI implementation briefs and repeatable local configuration checks with JSON output',
    path: '/docs/guides/ai-assistants#start-in-your-project',
  },
  // Connection Management
  {
    id: 'init-connection',
    title: 'initConnection',
    category: 'Connection',
    description: 'Initialize connection to the store service',
    parameters: 'config: InitConnectionConfig',
    returns: 'Boolean!',
    path: '/docs/apis/init-connection',
  },
  {
    id: 'end-connection',
    title: 'endConnection',
    category: 'Connection',
    description: 'End connection to the store service',
    parameters: '',
    returns: 'Boolean!',
    path: '/docs/apis/end-connection',
  },

  // Product Management
  {
    id: 'fetch-products',
    title: 'fetchProducts',
    category: 'Products',
    description: 'Retrieve products or subscriptions from the store',
    parameters: 'params: ProductRequest!',
    returns: 'FetchProductsResult!',
    path: '/docs/apis/fetch-products',
  },
  {
    id: 'get-available-purchases',
    title: 'getAvailablePurchases',
    category: 'Products',
    description: 'Get all available purchases for the current user',
    parameters: 'options: PurchaseOptions',
    returns: '[Purchase!]!',
    path: '/docs/apis/get-available-purchases',
  },

  // Purchase Operations
  {
    id: 'request-purchase',
    title: 'requestPurchase',
    category: 'Purchase',
    description: 'Request a purchase (one-time or subscription)',
    parameters: 'params: RequestPurchaseProps!',
    returns: 'RequestPurchaseResult',
    path: '/docs/apis/request-purchase',
  },
  {
    id: 'finish-transaction',
    title: 'finishTransaction',
    category: 'Purchase',
    description:
      'Complete a purchase transaction. Must be called after successful verification',
    parameters: 'purchase: PurchaseInput!, isConsumable: Boolean',
    returns: 'VoidResult!',
    path: '/docs/apis/finish-transaction',
  },
  {
    id: 'restore-purchases',
    title: 'restorePurchases',
    category: 'Purchase',
    description: 'Restore completed transactions (cross-platform)',
    parameters: '',
    returns: 'VoidResult!',
    path: '/docs/apis/restore-purchases',
  },
  {
    id: 'verify-app-ownership',
    title: 'verifyAppOwnership',
    category: 'Purchase',
    description:
      'Verify app acquisition with AppTransaction or collect Play Integrity evidence for backend licensing checks',
    parameters: 'options: VerifyAppOwnershipProps',
    returns: 'AppOwnershipVerificationResult!',
    path: '/docs/apis/verify-app-ownership',
  },
  {
    id: 'open-redeem-offer-code',
    title: 'openRedeemOfferCode',
    category: 'Purchase',
    description:
      'Open the platform offer/promo code redemption flow; resolves the verified purchase only on Apple 27+ from Xcode 27+ builds, otherwise null',
    parameters: '',
    returns: 'Purchase',
    path: '/docs/apis/open-redeem-offer-code',
  },
  {
    id: 'is-external-purchase-link-available',
    title: 'isExternalPurchaseLinkAvailable',
    category: 'Purchase',
    description:
      'Check whether this device and storefront may link out to an external purchase',
    parameters: '',
    returns: 'Boolean!',
    path: '/docs/apis/is-external-purchase-link-available',
  },
  {
    id: 'open-external-purchase-link',
    title: 'openExternalPurchaseLink',
    category: 'Purchase',
    description:
      'Show the store disclosure, open the external purchase link after the user continues, and return the report token',
    parameters: 'request: ExternalPurchaseLinkRequest!',
    returns: 'ExternalPurchaseLinkResult!',
    path: '/docs/apis/open-external-purchase-link',
  },
  {
    id: 'get-storefront',
    title: 'getStorefront',
    category: 'Purchase',
    description: 'Get storefront country code for the active user',
    parameters: '',
    returns: 'String!',
    path: '/docs/apis/get-storefront',
  },

  // Subscription Management
  {
    id: 'get-active-subscriptions',
    title: 'getActiveSubscriptions',
    category: 'Subscription',
    description: 'Get all active subscriptions with detailed information',
    parameters: 'subscriptionIds: [String!]',
    returns: '[ActiveSubscription!]!',
    path: '/docs/apis/get-active-subscriptions',
  },
  {
    id: 'has-active-subscriptions',
    title: 'hasActiveSubscriptions',
    category: 'Subscription',
    description: 'Check if the user has any active subscriptions',
    parameters: 'subscriptionIds: [String!]',
    returns: 'Boolean!',
    path: '/docs/apis/has-active-subscriptions',
  },
  {
    id: 'deep-link-to-subscriptions',
    title: 'deepLinkToSubscriptions',
    category: 'Subscription',
    description: 'Open native subscription management interface',
    parameters: 'options: DeepLinkOptions',
    returns: 'VoidResult!',
    path: '/docs/apis/deep-link-to-subscriptions',
  },

  // Verification
  {
    id: 'verify-purchase',
    title: 'verifyPurchase',
    category: 'Validation',
    description: 'Verify purchases with your server or platform providers',
    parameters: 'options: VerifyPurchaseProps!',
    returns: 'VerifyPurchaseResult!',
    path: '/docs/features/validation#verify-purchase',
  },
  {
    id: 'verify-purchase-with-provider',
    title: 'verifyPurchaseWithProvider',
    category: 'Validation',
    description:
      'Verify purchases with IAPKit and optionally retrieve a public product client payload',
    parameters: 'options: VerifyPurchaseWithProviderProps!',
    returns: 'VerifyPurchaseWithProviderResult!',
    path: '/docs/features/validation#verify-purchase-with-provider',
  },

  // iOS Specific
  {
    id: 'clear-transaction-ios',
    title: 'clearTransactionIOS',
    category: 'iOS Specific',
    description: 'Clear pending transactions',
    parameters: '',
    returns: 'Boolean!',
    path: '/docs/apis/ios/clear-transaction-ios',
  },
  {
    id: 'sync-ios',
    title: 'syncIOS',
    category: 'iOS Specific',
    description: 'Force StoreKit transaction sync (iOS 15+)',
    parameters: '',
    returns: 'Boolean!',
    path: '/docs/apis/ios/sync-ios',
  },
  {
    id: 'get-promoted-product-ios',
    title: 'getPromotedProductIOS',
    category: 'iOS Specific',
    description: 'Get the currently promoted product (iOS 15+)',
    parameters: '',
    returns: 'ProductIOS',
    path: '/docs/apis/ios/get-promoted-product-ios',
  },
  {
    id: 'get-pending-transactions-ios',
    title: 'getPendingTransactionsIOS',
    category: 'iOS Specific',
    description: 'Retrieve pending StoreKit transactions',
    parameters: '',
    returns: '[PurchaseIOS!]!',
    path: '/docs/apis/ios/get-pending-transactions-ios',
  },
  {
    id: 'can-make-payments-ios',
    title: 'canMakePaymentsIOS',
    category: 'iOS Specific',
    description: 'Check whether Screen Time or MDM blocks purchases',
    parameters: '',
    returns: 'Boolean!',
    path: '/docs/apis/ios/can-make-payments-ios',
  },
  {
    id: 'is-eligible-for-intro-offer-ios',
    title: 'isEligibleForIntroOfferIOS',
    category: 'iOS Specific',
    description: 'Check introductory offer eligibility',
    parameters: 'groupID: String!',
    returns: 'Boolean!',
    path: '/docs/apis/ios/is-eligible-for-intro-offer-ios',
  },
  {
    id: 'subscription-status-ios',
    title: 'subscriptionStatusIOS',
    category: 'iOS Specific',
    description: 'Get StoreKit 2 subscription status (iOS 15+)',
    parameters: 'sku: String!',
    returns: '[SubscriptionStatusIOS!]!',
    path: '/docs/apis/ios/subscription-status-ios',
  },
  {
    id: 'current-entitlement-ios',
    title: 'currentEntitlementIOS',
    category: 'iOS Specific',
    description: 'Get current StoreKit 2 entitlement (iOS 15+)',
    parameters: 'sku: String!',
    returns: 'PurchaseIOS',
    path: '/docs/apis/ios/current-entitlement-ios',
  },
  {
    id: 'latest-transaction-ios',
    title: 'latestTransactionIOS',
    category: 'iOS Specific',
    description: 'Get latest StoreKit 2 transaction (iOS 15+)',
    parameters: 'sku: String!',
    returns: 'PurchaseIOS',
    path: '/docs/apis/ios/latest-transaction-ios',
  },
  {
    id: 'show-manage-subscriptions-ios',
    title: 'showManageSubscriptionsIOS',
    category: 'iOS Specific',
    description: 'Open subscription management UI and return changes (iOS 15+)',
    parameters: '',
    returns: '[PurchaseIOS!]!',
    path: '/docs/apis/ios/show-manage-subscriptions-ios',
  },
  {
    id: 'begin-refund-request-ios',
    title: 'beginRefundRequestIOS',
    category: 'iOS Specific',
    description: 'Initiate refund request (iOS 15+)',
    parameters: 'sku: String!',
    returns: 'String',
    path: '/docs/apis/ios/begin-refund-request-ios',
  },
  {
    id: 'is-transaction-verified-ios',
    title: 'isTransactionVerifiedIOS',
    category: 'iOS Specific',
    description: 'Verify StoreKit 2 transaction signature',
    parameters: 'sku: String!',
    returns: 'Boolean!',
    path: '/docs/apis/ios/is-transaction-verified-ios',
  },
  {
    id: 'get-transaction-jws-ios',
    title: 'getTransactionJwsIOS',
    category: 'iOS Specific',
    description: 'Get the transaction JWS (StoreKit 2)',
    parameters: 'sku: String!',
    returns: 'String',
    path: '/docs/apis/ios/get-transaction-jws-ios',
  },
  {
    id: 'get-receipt-data-ios',
    title: 'getReceiptDataIOS',
    category: 'iOS Specific',
    description: 'Get base64-encoded receipt data for validation',
    parameters: '',
    returns: 'String',
    path: '/docs/apis/ios/get-receipt-data-ios',
  },
  {
    id: 'get-app-transaction-ios',
    title: 'getAppTransactionIOS',
    category: 'iOS Specific',
    description: 'Fetch the current app transaction (iOS 16+)',
    parameters: '',
    returns: 'AppTransaction',
    path: '/docs/apis/ios/get-app-transaction-ios',
  },
  {
    id: 'external-purchase-ios',
    title: 'iOS External Purchase',
    category: 'iOS Specific',
    description: 'External purchase flow for iOS 17.4+',
    parameters: '',
    returns: '',
    path: '/docs/features/external-purchase',
  },
  {
    id: 'get-all-transactions-ios',
    title: 'getAllTransactionsIOS',
    category: 'iOS Specific',
    description:
      'Get the full StoreKit 2 transaction history as PurchaseIOS values (iOS 18+ requires SKIncludeConsumableInAppPurchaseHistory Info.plist key for consumables)',
    parameters: '',
    returns: '[PurchaseIOS!]!',
    path: '/docs/apis/ios/get-all-transactions-ios',
  },
  {
    id: 'can-present-external-purchase-notice-ios',
    title: 'canPresentExternalPurchaseNoticeIOS',
    category: 'iOS Specific',
    description:
      'Deprecated: use isExternalPurchaseLinkAvailable. Check if the external purchase notice sheet can be presented (iOS 17.4+)',
    parameters: '',
    returns: 'Boolean!',
    path: '/docs/apis/ios/can-present-external-purchase-notice-ios',
  },
  {
    id: 'present-external-purchase-notice-sheet-ios',
    title: 'presentExternalPurchaseNoticeSheetIOS',
    category: 'iOS Specific',
    description:
      "Deprecated: use openExternalPurchaseLink. Present Apple's compliance notice sheet (iOS 17.4+)",
    parameters: '',
    returns: 'ExternalPurchaseNoticeResultIOS!',
    path: '/docs/apis/ios/present-external-purchase-notice-sheet-ios',
  },
  {
    id: 'present-external-purchase-link-ios',
    title: 'presentExternalPurchaseLinkIOS',
    category: 'iOS Specific',
    description:
      'Deprecated: use openExternalPurchaseLink. Open the external purchase URL in Safari (iOS 16+)',
    parameters: 'url: String!',
    returns: 'ExternalPurchaseLinkResultIOS!',
    path: '/docs/apis/ios/present-external-purchase-link-ios',
  },
  {
    id: 'is-eligible-for-external-purchase-custom-link-ios',
    title: 'isEligibleForExternalPurchaseCustomLinkIOS',
    category: 'iOS Specific',
    description:
      'Deprecated: use isExternalPurchaseLinkAvailable. Check whether the app can use the iOS 18.1+ ExternalPurchaseCustomLink API',
    parameters: '',
    returns: 'Boolean!',
    path: '/docs/apis/ios/is-eligible-for-external-purchase-custom-link-ios',
  },
  {
    id: 'get-external-purchase-custom-link-token-ios',
    title: 'getExternalPurchaseCustomLinkTokenIOS',
    category: 'iOS Specific',
    description:
      'Get the iOS 18.1+ ExternalPurchaseCustomLink token for reporting transactions to Apple',
    parameters: 'tokenType: ExternalPurchaseCustomLinkTokenTypeIOS!',
    returns: 'ExternalPurchaseCustomLinkTokenResultIOS!',
    path: '/docs/apis/ios/get-external-purchase-custom-link-token-ios',
  },
  {
    id: 'show-external-purchase-custom-link-notice-ios',
    title: 'showExternalPurchaseCustomLinkNoticeIOS',
    category: 'iOS Specific',
    description:
      'Show the iOS 18.1+ ExternalPurchaseCustomLink notice sheet before linking out to external purchases',
    parameters: 'noticeType: ExternalPurchaseCustomLinkNoticeTypeIOS!',
    returns: 'ExternalPurchaseCustomLinkNoticeResultIOS!',
    path: '/docs/apis/ios/show-external-purchase-custom-link-notice-ios',
  },

  // Android Specific
  {
    id: 'acknowledge-purchase-android',
    title: 'acknowledgePurchaseAndroid',
    category: 'Android Specific',
    description: 'Acknowledge a non-consumable purchase or subscription',
    parameters: 'purchaseToken: String!',
    returns: 'Boolean!',
    path: '/docs/apis/android/acknowledge-purchase-android',
  },
  {
    id: 'consume-purchase-android',
    title: 'consumePurchaseAndroid',
    category: 'Android Specific',
    description: 'Consume a purchase (for consumable products only)',
    parameters: 'purchaseToken: String!',
    returns: 'Boolean!',
    path: '/docs/apis/android/consume-purchase-android',
  },
  {
    id: 'enable-billing-program-android',
    title: 'enableBillingProgramAndroid',
    category: 'Android Specific',
    description:
      'Step 0 of Billing Programs API. Enable a billing program before initConnection() (Billing Library 8.2.0+)',
    parameters:
      'InitConnectionConfig.enableBillingProgramAndroid: BillingProgramAndroid',
    path: '/docs/apis/android/enable-billing-program-android',
  },
  {
    id: 'is-billing-program-available-android',
    title: 'isBillingProgramAvailableAndroid',
    category: 'Android Specific',
    description:
      'Step 1 of Billing Programs API. Check if a billing program is available for the current user',
    parameters: 'program: BillingProgramAndroid!',
    returns: 'BillingProgramAvailabilityResultAndroid!',
    path: '/docs/apis/android/is-billing-program-available-android',
  },
  {
    id: 'get-billing-choice-info-android',
    title: 'getBillingChoiceInfoAndroid',
    category: 'Android Specific',
    description:
      'Fetch Play Billing Choice display assets for developer-rendered choice screens',
    parameters: 'params: GetBillingChoiceInfoParamsAndroid!',
    returns: 'BillingChoiceInfoAndroid!',
    path: '/docs/apis/android/get-billing-choice-info-android',
  },
  {
    id: 'launch-external-link-android',
    title: 'launchExternalLinkAndroid',
    category: 'Android Specific',
    description:
      'Step 2 of Billing Programs API. Launch external link flow — shows Play Store dialog and optionally launches external URL',
    parameters: 'params: LaunchExternalLinkParamsAndroid!',
    returns: 'Boolean!',
    path: '/docs/apis/android/launch-external-link-android',
  },
  {
    id: 'create-billing-program-reporting-details-android',
    title: 'createBillingProgramReportingDetailsAndroid',
    category: 'Android Specific',
    description:
      'Step 3 of Billing Programs API. Create reporting details with external transaction token after successful payment',
    parameters:
      'program: BillingProgramAndroid!, developerBillingType: DeveloperBillingTypeAndroid',
    returns: 'BillingProgramReportingDetailsAndroid!',
    path: '/docs/apis/android/create-billing-program-reporting-details-android',
  },
  {
    id: 'show-billing-program-information-dialog-android',
    title: 'showBillingProgramInformationDialogAndroid',
    category: 'Android Specific',
    description:
      'Show the mandatory Play information dialog before a developer-rendered in-app Billing Choice screen',
    parameters: 'params: BillingProgramInformationDialogParamsAndroid!',
    returns: 'BillingResultAndroid!',
    path: '/docs/apis/android/show-billing-program-information-dialog-android',
  },
  {
    id: 'show-alternative-billing-only-information-dialog-android',
    title: 'showAlternativeBillingOnlyInformationDialogAndroid',
    category: 'Android Specific',
    description:
      'Show the Google Play Alternative Billing Only information dialog before each checkout',
    parameters: '',
    returns: 'BillingResultAndroid!',
    path: '/docs/apis/android/show-alternative-billing-only-information-dialog-android',
  },
  {
    id: 'show-in-app-messages-android',
    title: 'showInAppMessagesAndroid',
    category: 'Android Specific',
    description:
      'Show Google Play billing in-app messages and return subscription status updates when applicable',
    parameters: 'params: InAppMessageParamsAndroid',
    returns: 'InAppMessageResultAndroid!',
    path: '/docs/apis/android/show-in-app-messages-android',
  },

  // Debugging & Logging (moved to Features)
  {
    id: 'debugging-logging',
    title: 'Debugging & Logging',
    category: 'Debugging',
    description: 'Enable verbose logging for development',
    parameters: '',
    returns: '',
    path: '/docs/features/debugging',
  },
  {
    id: 'enable-logging',
    title: 'Enable Logging',
    category: 'Debugging',
    description: 'Enable or disable debug logs',
    parameters: 'Boolean',
    returns: '',
    path: '/docs/features/debugging#enable-logging',
  },
  {
    id: 'baseplanid-limitation',
    title: 'Android basePlanId Limitation',
    category: 'Debugging',
    description: 'Understanding basePlanId limitations with multiple offers',
    parameters: '',
    returns: '',
    path: '/docs/features/debugging#android-baseplanid-limitation',
  },

  // Documentation Pages
  {
    id: 'external-purchase-page',
    title: 'External Purchase',
    category: 'Documentation',
    description:
      'External purchase links for iOS - redirect users to external payment websites (iOS 17.4+)',
    path: '/docs/features/external-purchase',
  },
  {
    id: 'refund-page',
    title: 'Refund',
    category: 'Documentation',
    description:
      'Handle refunds across iOS and Android. beginRefundRequestIOS, Android auto-refund, App Store Server Notifications, Real-time Developer Notifications',
    path: '/docs/features/refund',
  },
  {
    id: 'refund-ios',
    title: 'iOS Refund Request',
    category: 'Refund',
    description:
      'Present in-app refund sheet on iOS 15+ via beginRefundRequestIOS',
    path: '/docs/features/refund#begin-refund-request-ios',
  },
  {
    id: 'refund-ios-server-notifications',
    title: 'App Store Server Notifications V2 (Refund)',
    category: 'Refund',
    description:
      'Detect approved iOS refunds via REFUND, REVOKE, REFUND_DECLINED notifications',
    path: '/docs/features/refund#ios-server-notifications',
  },
  {
    id: 'refund-android-rtdn',
    title: 'Real-time Developer Notifications (Refund)',
    category: 'Refund',
    description:
      'Detect Android refunds via voidedPurchaseNotification and SUBSCRIPTION_REVOKED RTDN',
    path: '/docs/features/refund#android-rtdn',
  },
  {
    id: 'refund-android-voided-api',
    title: 'Voided Purchases API',
    category: 'Refund',
    description: 'Poll Google Play Voided Purchases API as a fallback',
    path: '/docs/features/refund#android-voided-api',
  },
  {
    id: 'entitlement-revocation',
    title: 'Revoking Entitlements',
    category: 'Refund',
    description:
      'Revoke user entitlements after a refund is detected — server-side cleanup pattern',
    path: '/docs/features/refund#entitlement-revocation',
  },
  {
    id: 'validation-page',
    title: 'Validation',
    category: 'Documentation',
    description:
      'Server-side purchase validation with verifyPurchase and verifyPurchaseWithProvider (IAPKit)',
    path: '/docs/features/validation',
  },
  {
    id: 'ios-commitment-billing-plans',
    title: 'iOS Commitment Billing Plans',
    category: 'Subscription',
    description:
      'StoreKit 26.4 monthly billing with 12-month commitment, up-front billing, pricingTermsIOS, billingPlanType, and commitmentInfoIOS',
    path: '/docs/features/subscription#ios-commitment-billing-plans',
  },
  {
    id: 'debugging-page',
    title: 'Debugging',
    category: 'Documentation',
    description:
      'Enable OpenIapLog and understand common warnings such as Android basePlanId limitation',
    path: '/docs/features/debugging',
  },
  {
    id: 'purchase-page',
    title: 'Purchase',
    category: 'Documentation',
    description:
      'Purchase flow: setup, request, validation, and finishing the transaction',
    path: '/docs/features/purchase',
  },
  {
    id: 'active-subscriptions-page',
    title: 'Active Subscriptions',
    category: 'Subscription',
    description:
      'Check active subscription state across Apple, Google Play, Meta Horizon, and Amazon',
    path: '/docs/features/subscription/active-subscriptions',
  },
  {
    id: 'subscription-upgrade-downgrade',
    title: 'Subscription Upgrade & Downgrade',
    category: 'Subscription',
    description:
      'Subscription tier changes on iOS and Android: proration and replacement modes',
    path: '/docs/features/subscription/upgrade-downgrade',
  },
  {
    id: 'subscription-billing-issue-page',
    title: 'Subscription Billing Issue Event',
    category: 'Subscription',
    description:
      'Cross-platform event for a subscription that needs the user to fix a billing problem',
    path: '/docs/features/subscription-billing-issue',
  },
  {
    id: 'subscription-lifecycle',
    title: 'Subscription Lifecycle',
    category: 'Subscription',
    description:
      'Renewal info, expiration, grace periods, and platform differences',
    path: '/docs/lifecycle/subscription',
  },
  {
    id: 'discounts-page',
    title: 'Discounts',
    category: 'Documentation',
    description:
      'Google Play one-time product discounts: original prices, badges, and offers',
    path: '/docs/features/discount',
  },
  {
    id: 'offer-code-redemption-page',
    title: 'Offer Code Redemption',
    category: 'Documentation',
    description:
      'Offer code and promo code redemption on iOS and Android with openRedeemOfferCode',
    path: '/docs/features/offer-code-redemption',
  },
  {
    id: 'lifecycle-page',
    title: 'Life Cycle',
    category: 'Documentation',
    description:
      'Purchase lifecycle: initialization, product discovery, purchase, verification, and completion',
    path: '/docs/lifecycle',
  },
  {
    id: 'testing-page',
    title: 'Testing & Sandbox',
    category: 'Guides',
    description:
      'Test purchases with sandbox accounts, StoreKit testing, license testers, Stripe and Paddle sandboxes, and the Microsoft Store',
    path: '/docs/guides/testing',
  },
  {
    id: 'store-providers-page',
    title: 'Community Store Providers',
    category: 'Guides',
    description:
      'Build, verify, register, and select an independent Apple or Android store provider',
    path: '/docs/guides/store-providers',
  },
  {
    id: 'windows-setup',
    title: 'Windows Setup (experimental)',
    category: 'Setup Guide',
    description:
      'Experimental: set up a Windows app to sell add-ons from the Microsoft Store (Partner Center, add-on types, the Rust crate, troubleshooting), or through hosted checkout in an app you distribute yourself',
    path: '/docs/setup/platform/windows',
  },
  {
    id: 'web-setup',
    title: 'Web and Linux Setup (experimental)',
    category: 'Setup Guide',
    description:
      'Experimental: set up hosted checkout (Stripe, Paddle) for the web or a Linux desktop app: the package and the checkout server',
    path: '/docs/setup/platform/web',
  },
  {
    id: 'linux-setup',
    title: 'Linux Setup (experimental)',
    category: 'Setup Guide',
    description:
      'Experimental: sell in a Linux desktop app through hosted checkout (Stripe, Paddle) opened in the default browser',
    path: '/docs/setup/platform/web#linux',
  },
  {
    id: 'hosted-checkout-reference-page',
    title: 'Hosted Checkout Reference',
    category: 'Guides',
    description:
      'Alpha: HostedCheckoutClient and CheckoutServer options, calls, statuses, errors, and webhook events',
    path: '/docs/guides/hosted-checkout-reference',
  },
  {
    id: 'microsoft-store-reference-page',
    title: 'Microsoft Store Reference',
    category: 'Guides',
    description:
      'Alpha: the calls and error codes of the openiap-win Rust crate for Microsoft Store add-ons',
    path: '/docs/guides/microsoft-store-reference',
  },
  {
    id: 'purchase-hosted-checkout-web',
    title: 'Buy from a Web Page (experimental)',
    category: 'Purchase',
    description:
      'Hosted checkout with @hyodotdev/openiap-web: connect, requestPurchase, the return URL, and finishing the purchase',
    path: '/docs/features/purchase#hosted-checkout-web',
  },
  {
    id: 'purchase-hosted-checkout-desktop',
    title: 'Buy from a Desktop App (experimental)',
    category: 'Purchase',
    description:
      'Hosted checkout in a Windows or Linux app, such as a Tauri one: the system browser, the loopback return, and waitForAttempt',
    path: '/docs/features/purchase#hosted-checkout-desktop',
  },
  {
    id: 'purchase-microsoft-store',
    title: 'Microsoft Store Purchase (experimental)',
    category: 'Purchase',
    description:
      'List the add-ons, buy and fulfill, and read what the buyer owns with the openiap-win crate',
    path: '/docs/features/purchase#microsoft-store',
  },
  {
    id: 'subscription-web-and-desktop',
    title: 'Web, Linux, and Windows Subscriptions (experimental)',
    category: 'Subscription',
    description:
      'Hosted-checkout subscriptions (plan change, auto-renew, management page) and Microsoft Store subscription add-ons',
    path: '/docs/features/subscription#web-and-desktop',
  },
  {
    id: 'validation-web-and-desktop',
    title:
      'Verify Stripe, Paddle, and Microsoft Store Purchases (experimental)',
    category: 'Validation',
    description:
      'verifyPurchaseWithProvider from @hyodotdev/openiap-web with the stripe, paddle, and microsoft payloads, and where Store ID keys come from',
    path: '/docs/features/validation#web-and-desktop',
  },
  {
    id: 'ecosystem-page',
    title: 'Ecosystem',
    category: 'Documentation',
    description:
      'How the native modules, framework SDKs, and the Commerce Protocol fit together',
    path: '/docs/ecosystem',
  },
  {
    id: 'types-page',
    title: 'Types',
    category: 'Documentation',
    description: 'Type definitions and data structures',
    path: '/docs/types',
  },
  {
    id: 'types-product',
    title: 'Product Types',
    category: 'Types',
    description:
      'Product, SubscriptionProduct, Unified Platform Types, Storefront',
    path: '/docs/types/product',
  },
  {
    id: 'product',
    title: 'Product',
    category: 'Types',
    description:
      'Base product type: id, title, description, price, currency, type',
    path: '/docs/types/product#product',
  },
  {
    id: 'subscription-product',
    title: 'ProductSubscription',
    category: 'Types',
    description:
      'Subscription product with pricing phases, intro offers, billing periods',
    path: '/docs/types/subscription-product',
  },
  {
    id: 'storefront',
    title: 'Storefront',
    category: 'Types',
    description: 'Store region info: countryCode returned by getStorefront()',
    path: '/docs/types/storefront',
  },
  {
    id: 'types-purchase',
    title: 'Purchase Types',
    category: 'Types',
    description: 'Purchase, PurchaseState, ActiveSubscription, RenewalInfoIOS',
    path: '/docs/types/purchase',
  },
  {
    id: 'purchase',
    title: 'Purchase',
    category: 'Types',
    description:
      'Purchase transaction: id, productId, transactionDate, purchaseToken',
    path: '/docs/types/purchase#purchase',
  },
  {
    id: 'purchase-state',
    title: 'PurchaseState',
    category: 'Types',
    description:
      'Purchase state enum: purchased, pending, failed, restored, deferred',
    path: '/docs/types/purchase',
  },
  {
    id: 'active-subscription',
    title: 'ActiveSubscription',
    category: 'Types',
    description:
      'Active subscription: id, productId, isActive from getActiveSubscriptions()',
    path: '/docs/types/active-subscription',
  },
  {
    id: 'types-request',
    title: 'Request Types',
    category: 'Types',
    description:
      'ProductRequest, RequestPurchaseProps, platform-specific request types',
    path: '/docs/types/request-purchase-props',
  },
  {
    id: 'purchase-updated-listener-options',
    title: 'PurchaseUpdatedListenerOptions',
    category: 'Types',
    description:
      'Options for purchaseUpdatedListener, including iOS duplicate StoreKit replay delivery',
    path: '/docs/types/purchase-updated-listener-options',
  },
  {
    id: 'types-verification',
    title: 'Verification Types',
    category: 'Types',
    description:
      'VerifyPurchaseProps, IAPKit integration, purchase verification',
    path: '/docs/types/verify-purchase',
  },
  {
    id: 'types-ios',
    title: 'iOS Types',
    category: 'Types',
    description:
      'SubscriptionOffer, SubscriptionStatusIOS, PaymentMode, AppTransaction, SubscriptionBillingPlanTypeIOS',
    path: '/docs/types#ios-types',
  },
  {
    id: 'types-android',
    title: 'Android Types',
    category: 'Types',
    description: 'SubscriptionOffer, PricingPhase, PricingPhasesAndroid',
    path: '/docs/types#android-types',
  },
  {
    id: 'types-alternative',
    title: 'Alternative Billing Types',
    category: 'Types',
    description:
      'BillingProgramAndroid, InitConnectionConfig, External Purchase Link',
    path: '/docs/types/alternative-billing-types',
  },
  {
    id: 'types-app-ownership',
    title: 'App Ownership Verification Types',
    category: 'Types',
    description:
      'VerifyAppOwnershipProps, PlayIntegrityParamsAndroid, AppOwnershipVerificationResult, AppOwnershipStatus, AppOwnershipVerificationReason',
    path: '/docs/types/app-ownership-verification',
  },
  {
    id: 'discount-offer',
    title: 'DiscountOffer',
    category: 'Types',
    description:
      'Standardized Android one-time product purchase options and offers',
    path: '/docs/types/discount-offer',
  },
  {
    id: 'subscription-offer',
    title: 'SubscriptionOffer',
    category: 'Types',
    description:
      'Standardized iOS and Android subscription introductory and promotional offers',
    path: '/docs/types/subscription-offer',
  },

  // iOS-Specific Types (from types/ios.tsx)
  {
    id: 'discount',
    title: 'Discount',
    category: 'Types (iOS)',
    description:
      'Legacy iOS discount info, now standardized as SubscriptionOffer',
    path: '/docs/types/subscription-offer',
  },
  {
    id: 'subscription-period-ios',
    title: 'SubscriptionPeriodIOS',
    category: 'Types (iOS)',
    description: 'iOS subscription period units: Day, Week, Month, Year',
    path: '/docs/types/ios/subscription-period-ios',
  },
  {
    id: 'subscription-billing-plan-ios',
    title: 'Subscription Billing Plan iOS',
    category: 'Types (iOS)',
    description:
      'StoreKit 26.4 billing plan and commitment types: SubscriptionBillingPlanTypeIOS, SubscriptionPricingTermsIOS, TransactionCommitmentInfoIOS, RenewalCommitmentInfoIOS',
    path: '/docs/types/ios/subscription-billing-plan-ios',
  },
  {
    id: 'subscription-billing-plan-type-ios',
    title: 'SubscriptionBillingPlanTypeIOS',
    category: 'Types (iOS)',
    description:
      'iOS subscription billing plan values: unknown, monthly, up-front',
    path: '/docs/types/ios/subscription-billing-plan-ios#subscription-billing-plan-type-ios',
  },
  {
    id: 'payment-mode',
    title: 'PaymentMode',
    category: 'Types (iOS)',
    description:
      'iOS payment mode for offers: FreeTrial, PayAsYouGo, PayUpFront',
    path: '/docs/types/ios/payment-mode-ios',
  },
  {
    id: 'subscription-status-ios-type',
    title: 'SubscriptionStatusIOS',
    category: 'Types (iOS)',
    description: 'iOS subscription status from StoreKit 2: state, renewalInfo',
    path: '/docs/types/ios/subscription-status-ios',
  },
  {
    id: 'app-transaction',
    title: 'AppTransaction',
    category: 'Types (iOS)',
    description:
      'iOS app transaction info: bundleId, appVersion, originalAppVersion, environment',
    path: '/docs/types/ios/app-transaction-ios',
  },

  // Android-Specific Types (from types/android.tsx)
  {
    id: 'pricing-phase',
    title: 'PricingPhase',
    category: 'Types (Android)',
    description:
      'Android pricing phase: billingPeriod, formattedPrice, priceAmountMicros, recurrenceMode',
    path: '/docs/types/android/pricing-phase-android',
  },
  {
    id: 'pricing-phases-android',
    title: 'PricingPhasesAndroid',
    category: 'Types (Android)',
    description: 'Android pricing phases container: pricingPhaseList array',
    path: '/docs/types/android/pricing-phase-android#pricing-phases-android',
  },

  // Alternative Billing Types (from types/alternative.tsx)
  {
    id: 'init-connection-config',
    title: 'InitConnectionConfig',
    category: 'Types',
    description:
      'Configuration for initConnection: enableBillingProgramAndroid',
    path: '/docs/types/alternative-billing-types',
  },
  {
    id: 'external-purchase-link-ios',
    title: 'External Purchase Link (iOS)',
    category: 'Types (iOS)',
    description:
      'iOS external purchase APIs: canPresent, presentNoticeSheet, presentLink (iOS 17.4+)',
    path: '/docs/types/external-purchase-link',
  },
  {
    id: 'billing-programs',
    title: 'Billing Programs',
    category: 'Types',
    description:
      'Android Billing Programs API (Play Billing 8.2.0+ and Billing Choice 9.1.0+): BillingProgramAndroid, ExternalLink launch modes, Billing Choice, and Developer Provided Billing parameters',
    path: '/docs/types/billing-programs',
  },

  // Platform-Specific Request Types
  {
    id: 'request-purchase-ios-props',
    title: 'RequestPurchaseIosProps',
    category: 'Types (iOS)',
    description:
      'iOS purchase request parameters: sku, appAccountToken, quantity, withOffer',
    path: '/docs/types/request-purchase-props',
  },
  {
    id: 'request-purchase-android-props',
    title: 'RequestPurchaseAndroidProps',
    category: 'Types (Android)',
    description:
      'Android purchase request parameters: skus, obfuscatedAccountId, isOfferPersonalized',
    path: '/docs/types/request-purchase-props',
  },
  {
    id: 'request-subscription-ios-props',
    title: 'RequestSubscriptionIosProps',
    category: 'Types (iOS)',
    description:
      'iOS subscription request parameters: billingPlanType, compactJWS, promotionalOfferJWS, winBackOffer',
    path: '/docs/types/request-purchase-props',
  },
  {
    id: 'request-subscription-android-props',
    title: 'RequestSubscriptionAndroidProps',
    category: 'Types (Android)',
    description:
      'Android subscription request: purchaseToken, replacementMode, subscriptionOffers',
    path: '/docs/types/request-purchase-props',
  },

  // Platform-Specific Product Types
  {
    id: 'product-ios',
    title: 'ProductIOS',
    category: 'Types (iOS)',
    description:
      'iOS product fields: typeIOS, isFamilyShareableIOS, subscriptionOffers',
    path: '/docs/types/product#product-ios',
  },
  {
    id: 'product-android',
    title: 'ProductAndroid',
    category: 'Types (Android)',
    description:
      'Android product fields: nameAndroid, discountOffers, subscriptionOffers',
    path: '/docs/types/product#product-android',
  },
  {
    id: 'subscription-product-ios',
    title: 'ProductSubscriptionIOS',
    category: 'Types (iOS)',
    description:
      'iOS subscription fields: subscriptionOffers, introductoryPriceIOS, subscriptionPeriodUnitIOS',
    path: '/docs/types/subscription-product#subscription-product-ios',
  },
  {
    id: 'subscription-product-android',
    title: 'ProductSubscriptionAndroid',
    category: 'Types (Android)',
    description: 'Android subscription fields: subscriptionOffers',
    path: '/docs/types/subscription-product#subscription-product-android',
  },

  // Platform-Specific Purchase Types
  {
    id: 'purchase-ios',
    title: 'PurchaseIOS',
    category: 'Types (iOS)',
    description:
      'iOS purchase fields: originalTransactionDateIOS, expirationDateIOS, renewalInfoIOS',
    path: '/docs/types/purchase#purchase-ios',
  },
  {
    id: 'purchase-android',
    title: 'PurchaseAndroid',
    category: 'Types (Android)',
    description:
      'Android purchase fields: dataAndroid, signatureAndroid, isAcknowledgedAndroid',
    path: '/docs/types/purchase#purchase-android',
  },
  {
    id: 'renewal-info-ios',
    title: 'RenewalInfoIOS',
    category: 'Types (iOS)',
    description:
      'iOS subscription renewal info: willAutoRenew, expirationReason, gracePeriodExpirationDate',
    path: '/docs/types/ios/renewal-info-ios',
  },
  {
    id: 'active-subscription-ios',
    title: 'ActiveSubscriptionIOS',
    category: 'Types (iOS)',
    description:
      'iOS active subscription: expirationDateIOS, environmentIOS, daysUntilExpirationIOS',
    path: '/docs/types/active-subscription#active-subscription-ios',
  },
  {
    id: 'active-subscription-android',
    title: 'ActiveSubscription (Android fields)',
    category: 'Types (Android)',
    description:
      'Android active subscription: autoRenewingAndroid, basePlanIdAndroid, purchaseTokenAndroid',
    path: '/docs/types/active-subscription#active-subscription-android',
  },

  // Platform-Specific Verification Types
  {
    id: 'verify-purchase-result-ios',
    title: 'VerifyPurchaseResultIOS',
    category: 'Types (iOS)',
    description:
      'iOS verification result: isValid, receiptData, jwsRepresentation, latestTransaction',
    path: '/docs/types/verify-purchase#verify-purchase-result-ios',
  },
  {
    id: 'verify-purchase-result-android',
    title: 'VerifyPurchaseResultAndroid',
    category: 'Types (Android)',
    description:
      'Android verification result: isValid, autoRenewing, cancelDate, renewalDate, transactionId',
    path: '/docs/types/verify-purchase#verify-purchase-result-android',
  },
  {
    id: 'verify-purchase-result-horizon',
    title: 'VerifyPurchaseResultHorizon',
    category: 'Types (Horizon)',
    description: 'Meta Quest verification result: isValid and grantTime',
    path: '/docs/types/verify-purchase#verify-purchase-result-horizon',
  },
  {
    id: 'product-request',
    title: 'ProductRequest',
    category: 'Types',
    description: 'fetchProducts request: skus and product type',
    path: '/docs/types/product-request',
  },
  {
    id: 'verify-purchase-with-provider-props',
    title: 'VerifyPurchaseWithProviderProps',
    category: 'Types',
    description:
      'verifyPurchaseWithProvider request, including the IAPKit store payloads',
    path: '/docs/types/verify-purchase-with-provider-props',
  },
  {
    id: 'verify-purchase-with-provider-result',
    title: 'VerifyPurchaseWithProviderResult',
    category: 'Types',
    description:
      'verifyPurchaseWithProvider result: IAPKit state, store, and verified product ID',
    path: '/docs/types/verify-purchase-with-provider-result',
  },
  {
    id: 'external-purchase-link-request',
    title: 'ExternalPurchaseLinkRequest',
    category: 'Types',
    description: 'openExternalPurchaseLink request: url and Apple token type',
    path: '/docs/types/external-purchase-link#external-purchase-link-request',
  },
  {
    id: 'external-purchase-link-result',
    title: 'ExternalPurchaseLinkResult',
    category: 'Types',
    description:
      'openExternalPurchaseLink result: status, reportToken, and platform',
    path: '/docs/types/external-purchase-link#external-purchase-link-result',
  },
  {
    id: 'product-type-ios',
    title: 'ProductTypeIOS',
    category: 'Types (iOS)',
    description:
      'Detailed StoreKit product type, including subscription bundles and suites',
    path: '/docs/types/product#product-type-ios',
  },
  {
    id: 'bundled-subscription-ios',
    title: 'BundledSubscriptionIOS',
    category: 'Types (iOS)',
    description:
      'Component subscription of an Apple Subscription Bundle or Suite',
    path: '/docs/types/subscription-product#bundled-subscription-ios',
  },
  {
    id: 'purchase-offer-ios',
    title: 'PurchaseOfferIOS',
    category: 'Types (iOS)',
    description: 'Offer applied to an iOS purchase: id, type, and paymentMode',
    path: '/docs/types/purchase#purchase-offer-ios',
  },
  {
    id: 'advanced-commerce-info-ios',
    title: 'AdvancedCommerceInfoIOS',
    category: 'Types (iOS)',
    description:
      'Advanced Commerce API transaction metadata: items, period, and tax (iOS 18.4+)',
    path: '/docs/types/purchase#advanced-commerce-info-ios',
  },
  {
    id: 'subscription-period-value-ios',
    title: 'SubscriptionPeriodValueIOS',
    category: 'Types (iOS)',
    description: 'Subscription period as a unit and a count',
    path: '/docs/types/ios/subscription-period-ios#subscription-period-value-ios',
  },
  {
    id: 'win-back-offer-input-ios',
    title: 'WinBackOfferInputIOS',
    category: 'Types (iOS)',
    description: 'Win-back offer ID for a subscription purchase (iOS 18+)',
    path: '/docs/types/request-purchase-props#win-back-offer-input-ios',
  },
  {
    id: 'promotional-offer-jws-input-ios',
    title: 'PromotionalOfferJWSInputIOS',
    category: 'Types (iOS)',
    description: 'JWS-signed promotional offer: offerId and compact JWS',
    path: '/docs/types/request-purchase-props#promotional-offer-jws-input-ios',
  },
  {
    id: 'product-status-android',
    title: 'ProductStatusAndroid',
    category: 'Types (Android)',
    description:
      'Per-product fetch status: ok, not-found, no-offers-available, unknown',
    path: '/docs/types/product#product-status-android',
  },

  {
    id: 'apis-page',
    title: 'APIs',
    category: 'Documentation',
    description: 'API reference and function signatures',
    path: '/docs/apis',
  },
  {
    id: 'events-page',
    title: 'Events',
    category: 'Documentation',
    description: 'Event listeners and callbacks',
    path: '/docs/events',
  },
  {
    id: 'purchase-updated-listener',
    title: 'purchaseUpdatedListener',
    category: 'Events',
    description:
      'Fires when a purchase succeeds or a pending purchase completes',
    path: '/docs/events/purchase-updated-listener',
  },
  {
    id: 'purchase-error-listener',
    title: 'purchaseErrorListener',
    category: 'Events',
    description: 'Fires when a purchase fails or the user cancels it',
    path: '/docs/events/purchase-error-listener',
  },
  {
    id: 'subscription-billing-issue-listener',
    title: 'subscriptionBillingIssueListener',
    category: 'Events',
    description:
      'Fires when a subscription enters a billing issue state (iOS 16.4+, Play Billing 8.1+)',
    path: '/docs/events/subscription-billing-issue-listener',
  },
  {
    id: 'promoted-product-listener-ios',
    title: 'promotedProductListenerIOS',
    category: 'Events',
    description:
      'Fires when a user selects a promoted in-app purchase in the App Store',
    path: '/docs/events/ios/promoted-product-listener-ios',
  },
  {
    id: 'user-choice-billing-listener-android',
    title: 'userChoiceBillingListenerAndroid',
    category: 'Events',
    description:
      'Fires when a user selects alternative billing in the User Choice Billing dialog',
    path: '/docs/events/android/user-choice-billing-listener-android',
  },
  {
    id: 'developer-provided-billing-listener-android',
    title: 'developerProvidedBillingListenerAndroid',
    category: 'Events',
    description:
      'Fires when a user selects developer-provided billing in an External Payments or Billing Choice flow',
    path: '/docs/events/android/developer-provided-billing-listener-android',
  },
  {
    id: 'protocols',
    title: 'Protocols',
    category: 'Documentation',
    description:
      'The two protocols OpenIAP governs: the Client Protocol an app calls and the Commerce Protocol backends use',
    path: '/protocols',
  },
  {
    id: 'client-protocol',
    title: 'Client Protocol',
    category: 'Documentation',
    description:
      'The purchase API every SDK implements: one GraphQL contract, its platforms and stores, and generated types',
    path: '/protocols/client',
  },
  {
    id: 'commerce-protocol',
    title: 'OpenIAP Commerce Protocol',
    category: 'Documentation',
    description:
      'Vendor-neutral server-side contract for commerce events, subscription lifecycle, entitlements, signed webhooks, and conformance',
    path: '/protocols/commerce',
  },
  {
    id: 'commerce-protocol-client',
    title: 'Commerce Protocol From Your App',
    category: 'Documentation',
    description:
      'What the app sends to its backend, purchase-to-evidence mapping per store, and what verifyPurchaseWithProvider is',
    path: '/protocols/commerce/client',
  },
  {
    id: 'commerce-protocol-ecosystem',
    title: 'Commerce Protocol Join the Ecosystem',
    category: 'Documentation',
    description:
      'Paywall, commerce, and data roles, composable platform boundaries, and how to contribute',
    path: '/protocols/commerce/ecosystem',
  },
  {
    id: 'commerce-protocol-getting-started',
    title: 'Commerce Protocol Call a Provider',
    category: 'Documentation',
    description:
      'Verify, bind, and read access from your backend, following Alice’s subscription step by step',
    path: '/protocols/commerce/getting-started',
  },
  {
    id: 'commerce-protocol-implementation',
    title: 'Commerce Protocol Build Your Backend',
    category: 'Documentation',
    description:
      'Choose your services, give AI a product brief, and review the running purchase flow',
    path: '/protocols/commerce/implementation',
  },
  {
    id: 'commerce-protocol-whitepaper',
    title: 'Commerce Protocol Whitepaper',
    category: 'Documentation',
    description:
      'Design rationale and implementation blueprint with a downloadable PDF',
    path: '/protocols/commerce/whitepaper',
  },
  {
    id: 'commerce-protocol-profiles',
    title: 'Commerce Protocol Profiles',
    category: 'Documentation',
    description:
      'Verification, entitlements, events, and account-lifecycle operation profiles',
    path: '/protocols/commerce/profiles',
  },
  {
    id: 'commerce-protocol-operations',
    title: 'Commerce Protocol Operations',
    category: 'Documentation',
    description:
      'verifyPurchase, subscriptionStatus, entitlements, bindPurchase, eraseUser, providerCapabilities',
    path: '/protocols/commerce/operations',
  },
  {
    id: 'commerce-protocol-rest',
    title: 'Commerce Protocol REST Binding',
    category: 'Documentation',
    description:
      'HTTP/JSON binding under /commerce/v1 with the generated OpenAPI document',
    path: '/protocols/commerce/rest',
  },
  {
    id: 'commerce-protocol-graphql',
    title: 'Commerce Protocol GraphQL Binding',
    category: 'Documentation',
    description:
      'Executable GraphQL binding serving the generated schema projection',
    path: '/protocols/commerce/graphql',
  },
  {
    id: 'commerce-protocol-authentication',
    title: 'Commerce Protocol Authentication',
    category: 'Documentation',
    description:
      'Verification and server credential roles, fail-close trust rules',
    path: '/protocols/commerce/authentication',
  },
  {
    id: 'commerce-protocol-capabilities',
    title: 'Commerce Protocol Capabilities',
    category: 'Documentation',
    description:
      'Machine-readable provider descriptor: profiles, bindings, per-store support',
    path: '/protocols/commerce/capabilities',
  },
  {
    id: 'commerce-protocol-conformance',
    title: 'Commerce Protocol Conformance',
    category: 'Documentation',
    description:
      'Portable conformance runner, binding conformance levels, dual-binding parity',
    path: '/protocols/commerce/conformance',
  },
  {
    id: 'commerce-protocol-versioning',
    title: 'Commerce Protocol Versioning',
    category: 'Documentation',
    description:
      'MAJOR.MINOR rules for the protocol, profiles, and transport bindings',
    path: '/protocols/commerce/versioning',
  },
  {
    id: 'commerce-protocol-webhook-contract',
    title: 'Commerce Protocol Webhook Contract',
    category: 'Documentation',
    description:
      'Signed request, HMAC verification, retry, idempotency, ordering, and destination-safety rules',
    path: '/protocols/commerce/webhooks',
  },
  {
    id: 'errors-page',
    title: 'Errors',
    category: 'Documentation',
    description: 'Error codes and error handling',
    path: '/docs/errors',
  },
  {
    id: 'migration',
    title: 'Migration',
    category: 'Documentation',
    description:
      'Per-major migration trains: removal schedule and canonical replacements for OpenIAP and each framework library',
    path: '/docs/updates/migration',
  },
  {
    id: 'getting-started',
    title: 'Getting Started',
    category: 'Setup Guide',
    description:
      'Add in-app purchases with AI, or follow the store and framework setup guides',
    path: '/docs/getting-started',
  },
  {
    id: 'setup-guide',
    title: 'Setup Guide',
    category: 'Setup Guide',
    description:
      'Find which setup guide your app needs: framework, platform, or store',
    path: '/docs/setup',
  },
  {
    id: 'platform-setup',
    title: 'Platform Setup',
    category: 'Setup Guide',
    description:
      'One guide per platform and its default store: iOS, Android, Web, Windows, and Linux',
    path: '/docs/setup/platform',
  },
  {
    id: 'framework-setup',
    title: 'Framework Setup',
    category: 'Setup Guide',
    description: 'Choose a framework SDK and follow its install guide',
    path: '/docs/setup/framework',
  },
  ...LIBRARIES.map((library) => ({
    id: `setup-${library.name}`,
    title: `${library.frameworkName} Setup`,
    category: 'Setup Guide',
    description: `Install and configure ${library.displayName}`,
    path: library.setupPath,
  })),
  {
    id: 'ios-setup',
    title: 'iOS Setup',
    category: 'Setup Guide',
    description:
      'Xcode configuration, App Store Connect, StoreKit 2, and sandbox testing',
    path: '/docs/setup/platform/ios',
  },
  {
    id: 'android-setup',
    title: 'Android Setup',
    category: 'Setup Guide',
    description:
      'Google Play Console, Play Billing Library, products, and license testers',
    path: '/docs/setup/platform/android',
  },
  {
    id: 'examples-page',
    title: 'Examples',
    category: 'Guides',
    description:
      'Recorded purchase, subscription, restore, and verification walkthroughs per store',
    path: '/docs/example',
  },
  {
    id: 'security-overview',
    title: 'Supply Chain Security',
    category: 'Security',
    description:
      'SBOMs, build provenance, release integrity, and vulnerability reporting',
    path: '/docs/security/overview',
  },
  {
    id: 'security-sbom',
    title: 'SBOM',
    category: 'Security',
    description:
      'Download, verify, and reproduce the CycloneDX SBOM of each release',
    path: '/docs/security/sbom',
  },
  {
    id: 'security-compliance',
    title: 'Compliance',
    category: 'Security',
    description:
      'CRA readiness, OpenChain self-assessment, and behavioral conformance',
    path: '/docs/security/compliance',
  },
  {
    id: 'announcements',
    title: 'Announcements',
    category: 'Updates',
    description: 'News about new features, deprecations, and ecosystem changes',
    path: '/docs/updates/announcements',
  },
  {
    id: 'releases',
    title: 'Releases',
    category: 'Updates',
    description: 'Release notes for OpenIAP packages and framework libraries',
    path: '/docs/updates/releases',
  },
  {
    id: 'versions',
    title: 'Versions',
    category: 'Updates',
    description:
      'Latest versions of openiap-apple, openiap-google, and the Client Protocol',
    path: '/docs/updates/versions',
  },
  {
    id: 'foundation-about',
    title: 'About OpenIAP',
    category: 'Foundation',
    description:
      'A neutral interoperability layer for in-app purchase APIs and verification',
    path: '/docs/foundation/about',
  },
  {
    id: 'foundation-governance',
    title: 'Governance',
    category: 'Foundation',
    description:
      'Decision-making, maintainer structure, and steering committee',
    path: '/docs/foundation/governance',
  },
  {
    id: 'foundation-sponsorship',
    title: 'Sponsorship',
    category: 'Foundation',
    description: 'Why and how to sponsor OpenIAP',
    path: '/docs/foundation/sponsorship',
  },
  {
    id: 'foundation-roadmap-budget',
    title: 'Roadmap & Budget',
    category: 'Foundation',
    description: 'Project roadmap and how sponsorship funds are allocated',
    path: '/docs/foundation/roadmap-budget',
  },
  {
    id: 'foundation-founding-supporters',
    title: 'Become a Founding Supporter',
    category: 'Foundation',
    description: 'Join OpenIAP as a Founding Supporter',
    path: '/docs/foundation/founding-supporters',
  },
  {
    id: 'foundation-research',
    title: 'Research Foundations',
    category: 'Foundation',
    description:
      'Peer-reviewed research behind the design, mapped to where the project applies it',
    path: '/docs/foundation/research',
  },
  {
    id: 'foundation-whitepapers',
    title: 'Whitepapers',
    category: 'Foundation',
    description:
      'The reasoning behind the specification, published as citable PDFs',
    path: '/docs/foundation/whitepapers',
  },
  {
    id: 'store-setup',
    title: 'Store Setup',
    category: 'Setup Guide',
    description:
      'Configure Horizon OS, Amazon Fire OS, Vega OS, and Onside store targets',
    path: '/docs/setup/store',
  },
  {
    id: 'horizon-store-setup',
    title: 'Horizon OS Store Setup',
    category: 'Setup Guide',
    description:
      'Meta Quest app id, Android horizon flavor, and framework-specific Horizon setup',
    path: '/docs/setup/store/horizon',
  },
  {
    id: 'amazon-store-setup',
    title: 'Amazon Store Setup',
    category: 'Setup Guide',
    description:
      'Amazon Fire OS Android flavor, Vega OS runtime target, and Amazon receipt verification',
    path: '/docs/setup/store/amazon',
  },
  {
    id: 'onside-store-setup',
    title: 'Onside Store Setup',
    category: 'Setup Guide',
    description:
      'Expo-only iOS Onside alternative marketplace setup and required values',
    path: '/docs/setup/store/onside',
  },
  {
    id: 'community-resources',
    title: 'Official OpenIAP Updates and Community Resources',
    category: 'Community',
    description:
      'Official updates from OpenIAP and third-party articles, videos, documentation, and community coverage',
    path: '/community-resources',
  },
];
