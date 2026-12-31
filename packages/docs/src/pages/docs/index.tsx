import { Route, Routes, NavLink } from 'react-router-dom';
import DocsShell from '../../components/DocsShell';
import { MenuDropdown } from '../../components/MenuDropdown';
import ExternalRedirect from '../../components/ExternalRedirect';
import { LIBRARIES } from '../../lib/images';
import GettingStarted from './getting-started';
import Ecosystem from './ecosystem';
import LifeCycle from './lifecycle';
import Subscription from './lifecycle/subscription';
import TypesIndex from './types/index';
import TypesProduct from './types/product';
import TypesSubscriptionProduct from './types/subscription-product';
import TypesStorefront from './types/storefront';
import TypesPurchase from './types/purchase';
import TypesActiveSubscription from './types/active-subscription';
import TypesProductRequest from './types/product-request';
import TypesPurchaseUpdatedListenerOptions from './types/purchase-updated-listener-options';
import TypesRequestPurchaseProps from './types/request-purchase-props';
import TypesAlternativeBillingTypes from './types/alternative-billing-types';
import TypesBillingPrograms from './types/billing-programs';
import TypesExternalPurchaseLink from './types/external-purchase-link';
import TypesVerifyPurchase from './types/verify-purchase';
import TypesVerifyPurchaseWithProviderProps from './types/verify-purchase-with-provider-props';
import TypesVerifyPurchaseWithProviderResult from './types/verify-purchase-with-provider-result';
import TypesAppOwnershipVerification from './types/app-ownership-verification';
import TypesSubscriptionPeriodIOS from './types/ios/subscription-period-ios';
import TypesSubscriptionBillingPlanIOS from './types/ios/subscription-billing-plan-ios';
import TypesPaymentModeIOS from './types/ios/payment-mode-ios';
import TypesSubscriptionStatusIOS from './types/ios/subscription-status-ios';
import TypesAppTransactionIOS from './types/ios/app-transaction-ios';
import TypesRenewalInfoIOS from './types/ios/renewal-info-ios';
import TypesPricingPhaseAndroid from './types/android/pricing-phase-android';
import TypesDiscountOffer from './types/discount-offer';
import TypesSubscriptionOffer from './types/subscription-offer';
import APIsIndex from './apis/index';
import APIsInitConnection from './apis/init-connection';
import APIsEndConnection from './apis/end-connection';
import APIsFetchProducts from './apis/fetch-products';
import APIsGetAvailablePurchases from './apis/get-available-purchases';
import APIsRequestPurchase from './apis/request-purchase';
import APIsFinishTransaction from './apis/finish-transaction';
import APIsRestorePurchases from './apis/restore-purchases';
import APIsGetStorefront from './apis/get-storefront';
import APIsGetActiveSubscriptions from './apis/get-active-subscriptions';
import APIsHasActiveSubscriptions from './apis/has-active-subscriptions';
import APIsDeepLinkToSubscriptions from './apis/deep-link-to-subscriptions';
import APIsOpenRedeemOfferCode from './apis/open-redeem-offer-code';
import APIsIsExternalPurchaseLinkAvailable from './apis/is-external-purchase-link-available';
import APIsOpenExternalPurchaseLink from './apis/open-external-purchase-link';
import APIsVerifyAppOwnership from './apis/verify-app-ownership';
import APIsClearTransactionIOS from './apis/ios/clear-transaction-ios';
import APIsGetPendingTransactionsIOS from './apis/ios/get-pending-transactions-ios';
import APIsGetAllTransactionsIOS from './apis/ios/get-all-transactions-ios';
import APIsSyncIOS from './apis/ios/sync-ios';
import APIsGetPromotedProductIOS from './apis/ios/get-promoted-product-ios';
import APIsCanMakePaymentsIOS from './apis/ios/can-make-payments-ios';
import APIsIsEligibleForIntroOfferIOS from './apis/ios/is-eligible-for-intro-offer-ios';
import APIsSubscriptionStatusIOS from './apis/ios/subscription-status-ios';
import APIsCurrentEntitlementIOS from './apis/ios/current-entitlement-ios';
import APIsLatestTransactionIOS from './apis/ios/latest-transaction-ios';
import APIsShowManageSubscriptionsIOS from './apis/ios/show-manage-subscriptions-ios';
import APIsIsTransactionVerifiedIOS from './apis/ios/is-transaction-verified-ios';
import APIsGetTransactionJwsIOS from './apis/ios/get-transaction-jws-ios';
import APIsGetReceiptDataIOS from './apis/ios/get-receipt-data-ios';
import APIsBeginRefundRequestIOS from './apis/ios/begin-refund-request-ios';
import APIsGetAppTransactionIOS from './apis/ios/get-app-transaction-ios';
import APIsCanPresentExternalPurchaseNoticeIOS from './apis/ios/can-present-external-purchase-notice-ios';
import APIsPresentExternalPurchaseNoticeSheetIOS from './apis/ios/present-external-purchase-notice-sheet-ios';
import APIsPresentExternalPurchaseLinkIOS from './apis/ios/present-external-purchase-link-ios';
import APIsIsEligibleForExternalPurchaseCustomLinkIOS from './apis/ios/is-eligible-for-external-purchase-custom-link-ios';
import APIsGetExternalPurchaseCustomLinkTokenIOS from './apis/ios/get-external-purchase-custom-link-token-ios';
import APIsShowExternalPurchaseCustomLinkNoticeIOS from './apis/ios/show-external-purchase-custom-link-notice-ios';
import APIsAcknowledgePurchaseAndroid from './apis/android/acknowledge-purchase-android';
import APIsConsumePurchaseAndroid from './apis/android/consume-purchase-android';
import APIsEnableBillingProgramAndroid from './apis/android/enable-billing-program-android';
import APIsIsBillingProgramAvailableAndroid from './apis/android/is-billing-program-available-android';
import APIsGetBillingChoiceInfoAndroid from './apis/android/get-billing-choice-info-android';
import APIsLaunchExternalLinkAndroid from './apis/android/launch-external-link-android';
import APIsCreateBillingProgramReportingDetailsAndroid from './apis/android/create-billing-program-reporting-details-android';
import APIsShowBillingProgramInformationDialogAndroid from './apis/android/show-billing-program-information-dialog-android';
import APIsShowAlternativeBillingOnlyInformationDialogAndroid from './apis/android/show-alternative-billing-only-information-dialog-android';
import APIsShowInAppMessagesAndroid from './apis/android/show-in-app-messages-android';
import Events from './events';
import EventsPurchaseUpdatedListener from './events/purchase-updated-listener';
import EventsPurchaseErrorListener from './events/purchase-error-listener';
import EventsSubscriptionBillingIssueListener from './events/subscription-billing-issue-listener';
import EventsPromotedProductListenerIOS from './events/ios/promoted-product-listener-ios';
import EventsUserChoiceBillingListenerAndroid from './events/android/user-choice-billing-listener-android';
import EventsDeveloperProvidedBillingListenerAndroid from './events/android/developer-provided-billing-listener-android';
import Errors from './errors';
import Purchase from './features/purchase';
import SubscriptionFeature from './features/subscription/index';
import SubscriptionUpgradeDowngrade from './features/subscription/upgrade-downgrade';
import SubscriptionActiveSubscriptions from './features/subscription/active-subscriptions';
import Discount from './features/discount';
import OfferCodeRedemption from './features/offer-code-redemption';
import ExternalPurchase from './features/external-purchase';
import SubscriptionBillingIssue from './features/subscription-billing-issue';
import Refund from './features/refund';
import Validation from './features/validation';
import Debugging from './features/debugging';
import SetupGuide from './setup/index';
import PlatformSetup from './setup/platform/index';
import IOSSetup from './setup/platform/ios';
import AndroidSetup from './setup/platform/android';
import WebSetup from './setup/platform/web';
import WindowsSetup from './setup/platform/windows';
import FrameworkSetup from './setup/framework/index';
import ReactNativeSetup from './setup/framework/react-native';
import ExpoSetup from './setup/framework/expo';
import CrosstiveSetup from './setup/framework/crosstive';
import FlutterSetup from './setup/framework/flutter';
import GodotSetup from './setup/framework/godot';
import KmpSetup from './setup/framework/kmp';
import MauiSetup from './setup/framework/maui';
import StoreSetup from './setup/store/index';
import HorizonStoreSetup from './setup/store/horizon';
import AmazonStoreSetup from './setup/store/amazon';
import OnsideStoreSetup from './setup/store/onside';
import Example from './example';
import Announcements from './updates/announcements';
import Migration from './updates/migration';
import Releases from './updates/releases';
import Versions from './updates/versions';
import AIAssistants from './guides/ai-assistants';
import Testing from './guides/testing';
import StoreProviders from './guides/store-providers';
import HostedCheckoutReference from './guides/hosted-checkout-reference';
import MicrosoftStoreReference from './guides/microsoft-store-reference';
import SecurityOverview from './security/overview';
import SecuritySbom from './security/sbom';
import SecurityCompliance from './security/compliance';
import FoundationGovernance from './foundation/governance';
import FoundationOnePager from './foundation/one-pager';
import FoundationSponsorship from './foundation/sponsorship';
import FoundationRoadmapBudget from './foundation/roadmap-budget';
import FoundationFoundingSupporters from './foundation/founding-supporters';
import FoundationResearch from './foundation/research';
import FoundationWhitepapers from './foundation/whitepapers';
import NotFound from '../404';

function Docs() {
  return (
    <DocsShell
      navLabel="documentation navigation"
      nav={(closeSidebar) => (
        <>
          <ul>
            <li>
              <NavLink
                to="/docs/getting-started"
                className={({ isActive }) => (isActive ? 'active' : '')}
                onClick={closeSidebar}
              >
                Getting Started
              </NavLink>
            </li>
            <li>
              <NavLink
                to="/docs/ecosystem"
                className={({ isActive }) => (isActive ? 'active' : '')}
                onClick={closeSidebar}
              >
                Ecosystem
              </NavLink>
            </li>
            <MenuDropdown
              title="Life Cycle"
              titleTo="/docs/lifecycle"
              items={[
                { to: '/docs/lifecycle/subscription', label: 'Subscription' },
              ]}
              onItemClick={closeSidebar}
            />
            <MenuDropdown
              title="Types"
              titleTo="/docs/types"
              items={[
                { to: '/docs/types/product', label: 'Product' },
                {
                  to: '/docs/types/subscription-product',
                  label: 'ProductSubscription',
                },
                { to: '/docs/types/storefront', label: 'Storefront' },
                { to: '/docs/types/purchase', label: 'Purchase' },
                {
                  to: '/docs/types/active-subscription',
                  label: 'ActiveSubscription',
                },
                {
                  to: '/docs/types/product-request',
                  label: 'ProductRequest',
                },
                {
                  to: '/docs/types/request-purchase-props',
                  label: 'RequestPurchaseProps',
                },
                {
                  to: '/docs/types/purchase-updated-listener-options',
                  label: 'PurchaseUpdatedListenerOptions',
                },
                {
                  to: '/docs/types/discount-offer',
                  label: 'DiscountOffer',
                },
                {
                  to: '/docs/types/subscription-offer',
                  label: 'SubscriptionOffer',
                },
                {
                  to: '/docs/types/verify-purchase',
                  label: 'VerifyPurchase',
                },
                {
                  to: '/docs/types/verify-purchase-with-provider-props',
                  label: 'VerifyPurchaseWithProviderProps',
                },
                {
                  to: '/docs/types/verify-purchase-with-provider-result',
                  label: 'VerifyPurchaseWithProviderResult',
                },
                {
                  to: '/docs/types/app-ownership-verification',
                  label: 'AppOwnershipVerification',
                },
                {
                  to: '/docs/types/alternative-billing-types',
                  label: 'AlternativeBilling',
                },
                {
                  to: '/docs/types/billing-programs',
                  label: 'BillingPrograms',
                },
                {
                  to: '/docs/types/external-purchase-link',
                  label: 'ExternalPurchaseLink',
                },
                {
                  label: 'iOS Specific',
                  items: [
                    {
                      to: '/docs/types/ios/subscription-period-ios',
                      label: 'SubscriptionPeriodIOS',
                    },
                    {
                      to: '/docs/types/ios/subscription-billing-plan-ios',
                      label: 'Subscription Billing Plans',
                    },
                    {
                      to: '/docs/types/ios/payment-mode-ios',
                      label: 'PaymentModeIOS',
                    },
                    {
                      to: '/docs/types/ios/subscription-status-ios',
                      label: 'SubscriptionStatusIOS',
                    },
                    {
                      to: '/docs/types/ios/app-transaction-ios',
                      label: 'AppTransaction',
                    },
                    {
                      to: '/docs/types/ios/renewal-info-ios',
                      label: 'RenewalInfoIOS',
                    },
                  ],
                },
                {
                  label: 'Android Specific',
                  items: [
                    {
                      to: '/docs/types/android/pricing-phase-android',
                      label: 'PricingPhaseAndroid',
                    },
                  ],
                },
              ]}
              onItemClick={closeSidebar}
            />
            <MenuDropdown
              title="APIs"
              titleTo="/docs/apis"
              items={[
                {
                  to: '/docs/apis/init-connection',
                  label: 'initConnection',
                },
                {
                  to: '/docs/apis/end-connection',
                  label: 'endConnection',
                },
                {
                  to: '/docs/apis/fetch-products',
                  label: 'fetchProducts',
                },
                {
                  to: '/docs/apis/get-available-purchases',
                  label: 'getAvailablePurchases',
                },
                {
                  to: '/docs/apis/request-purchase',
                  label: 'requestPurchase',
                },
                {
                  to: '/docs/apis/finish-transaction',
                  label: 'finishTransaction',
                },
                {
                  to: '/docs/apis/restore-purchases',
                  label: 'restorePurchases',
                },
                {
                  to: '/docs/apis/get-storefront',
                  label: 'getStorefront',
                },
                {
                  to: '/docs/apis/get-active-subscriptions',
                  label: 'getActiveSubscriptions',
                },
                {
                  to: '/docs/apis/has-active-subscriptions',
                  label: 'hasActiveSubscriptions',
                },
                {
                  to: '/docs/apis/deep-link-to-subscriptions',
                  label: 'deepLinkToSubscriptions',
                },
                {
                  to: '/docs/apis/verify-app-ownership',
                  label: 'verifyAppOwnership',
                },
                {
                  to: '/docs/apis/open-redeem-offer-code',
                  label: 'openRedeemOfferCode',
                },
                {
                  to: '/docs/apis/is-external-purchase-link-available',
                  label: 'isExternalPurchaseLinkAvailable',
                },
                {
                  to: '/docs/apis/open-external-purchase-link',
                  label: 'openExternalPurchaseLink',
                },
                {
                  label: 'iOS Specific',
                  items: [
                    { to: '/docs/apis/ios/sync-ios', label: 'syncIOS' },
                    {
                      to: '/docs/apis/ios/clear-transaction-ios',
                      label: 'clearTransactionIOS',
                    },
                    {
                      to: '/docs/apis/ios/get-pending-transactions-ios',
                      label: 'getPendingTransactionsIOS',
                    },
                    {
                      to: '/docs/apis/ios/get-all-transactions-ios',
                      label: 'getAllTransactionsIOS',
                    },
                    {
                      to: '/docs/apis/ios/get-promoted-product-ios',
                      label: 'getPromotedProductIOS',
                    },
                    {
                      to: '/docs/apis/ios/can-make-payments-ios',
                      label: 'canMakePaymentsIOS',
                    },
                    {
                      to: '/docs/apis/ios/is-eligible-for-intro-offer-ios',
                      label: 'isEligibleForIntroOfferIOS',
                    },
                    {
                      to: '/docs/apis/ios/subscription-status-ios',
                      label: 'subscriptionStatusIOS',
                    },
                    {
                      to: '/docs/apis/ios/current-entitlement-ios',
                      label: 'currentEntitlementIOS',
                    },
                    {
                      to: '/docs/apis/ios/latest-transaction-ios',
                      label: 'latestTransactionIOS',
                    },
                    {
                      to: '/docs/apis/ios/show-manage-subscriptions-ios',
                      label: 'showManageSubscriptionsIOS',
                    },
                    {
                      to: '/docs/apis/ios/is-transaction-verified-ios',
                      label: 'isTransactionVerifiedIOS',
                    },
                    {
                      to: '/docs/apis/ios/get-transaction-jws-ios',
                      label: 'getTransactionJwsIOS',
                    },
                    {
                      to: '/docs/apis/ios/get-receipt-data-ios',
                      label: 'getReceiptDataIOS',
                    },
                    {
                      to: '/docs/apis/ios/begin-refund-request-ios',
                      label: 'beginRefundRequestIOS',
                    },
                    {
                      to: '/docs/apis/ios/get-app-transaction-ios',
                      label: 'getAppTransactionIOS',
                    },
                    {
                      to: '/docs/apis/ios/can-present-external-purchase-notice-ios',
                      label: 'canPresentExternalPurchaseNoticeIOS',
                    },
                    {
                      to: '/docs/apis/ios/present-external-purchase-notice-sheet-ios',
                      label: 'presentExternalPurchaseNoticeSheetIOS',
                    },
                    {
                      to: '/docs/apis/ios/present-external-purchase-link-ios',
                      label: 'presentExternalPurchaseLinkIOS',
                    },
                    {
                      to: '/docs/apis/ios/is-eligible-for-external-purchase-custom-link-ios',
                      label: 'isEligibleForExternalPurchaseCustomLinkIOS',
                    },
                    {
                      to: '/docs/apis/ios/get-external-purchase-custom-link-token-ios',
                      label: 'getExternalPurchaseCustomLinkTokenIOS',
                    },
                    {
                      to: '/docs/apis/ios/show-external-purchase-custom-link-notice-ios',
                      label: 'showExternalPurchaseCustomLinkNoticeIOS',
                    },
                  ],
                },
                {
                  label: 'Android Specific',
                  items: [
                    {
                      to: '/docs/apis/android/acknowledge-purchase-android',
                      label: 'acknowledgePurchaseAndroid',
                    },
                    {
                      to: '/docs/apis/android/consume-purchase-android',
                      label: 'consumePurchaseAndroid',
                    },
                    {
                      to: '/docs/apis/android/enable-billing-program-android',
                      label: 'enableBillingProgramAndroid',
                    },
                    {
                      to: '/docs/apis/android/is-billing-program-available-android',
                      label: 'isBillingProgramAvailableAndroid',
                    },
                    {
                      to: '/docs/apis/android/get-billing-choice-info-android',
                      label: 'getBillingChoiceInfoAndroid',
                    },
                    {
                      to: '/docs/apis/android/launch-external-link-android',
                      label: 'launchExternalLinkAndroid',
                    },
                    {
                      to: '/docs/apis/android/create-billing-program-reporting-details-android',
                      label: 'createBillingProgramReportingDetailsAndroid',
                    },
                    {
                      to: '/docs/apis/android/show-billing-program-information-dialog-android',
                      label: 'showBillingProgramInformationDialogAndroid',
                    },
                    {
                      to: '/docs/apis/android/show-alternative-billing-only-information-dialog-android',
                      label:
                        'showAlternativeBillingOnlyInformationDialogAndroid',
                    },
                    {
                      to: '/docs/apis/android/show-in-app-messages-android',
                      label: 'showInAppMessagesAndroid',
                    },
                  ],
                },
                {
                  label: 'Web Specific',
                  items: [
                    {
                      to: '/docs/guides/hosted-checkout-reference',
                      label: 'Hosted checkout reference',
                    },
                  ],
                },
                {
                  label: 'Windows Specific',
                  items: [
                    {
                      to: '/docs/guides/microsoft-store-reference',
                      label: 'Microsoft Store reference',
                    },
                  ],
                },
              ]}
              onItemClick={closeSidebar}
            />
            <MenuDropdown
              title="Events"
              titleTo="/docs/events"
              items={[
                {
                  to: '/docs/events/purchase-updated-listener',
                  label: 'purchaseUpdatedListener',
                },
                {
                  to: '/docs/events/purchase-error-listener',
                  label: 'purchaseErrorListener',
                },
                {
                  to: '/docs/events/subscription-billing-issue-listener',
                  label: 'subscriptionBillingIssueListener',
                },
                {
                  label: 'iOS Specific',
                  items: [
                    {
                      to: '/docs/events/ios/promoted-product-listener-ios',
                      label: 'promotedProductListenerIOS',
                    },
                  ],
                },
                {
                  label: 'Android Specific',
                  items: [
                    {
                      to: '/docs/events/android/user-choice-billing-listener-android',
                      label: 'userChoiceBillingListenerAndroid',
                    },
                    {
                      to: '/docs/events/android/developer-provided-billing-listener-android',
                      label: 'developerProvidedBillingListenerAndroid',
                    },
                  ],
                },
              ]}
              onItemClick={closeSidebar}
            />
            <li>
              <NavLink
                to="/docs/errors"
                className={({ isActive }) => (isActive ? 'active' : '')}
                onClick={closeSidebar}
              >
                Errors
              </NavLink>
            </li>
          </ul>
          <h3 style={{ marginTop: '2rem' }}>Setup Guide</h3>
          <ul>
            <li>
              <NavLink
                to="/docs/setup"
                end
                className={({ isActive }) => (isActive ? 'active' : '')}
                onClick={closeSidebar}
              >
                Overview
              </NavLink>
            </li>
            <MenuDropdown
              title="Platform Setup"
              titleTo="/docs/setup/platform"
              defaultExpanded
              items={[
                { to: '/docs/setup/platform/ios', label: 'iOS' },
                { to: '/docs/setup/platform/android', label: 'Android' },
                {
                  to: '/docs/setup/platform/windows',
                  label: 'Windows (experimental)',
                },
                {
                  to: '/docs/setup/platform/web',
                  label: 'Web / Linux (experimental)',
                },
              ]}
              onItemClick={closeSidebar}
            />
            <MenuDropdown
              title="Framework Setup"
              titleTo="/docs/setup/framework"
              items={LIBRARIES.map((library) => ({
                to: library.setupPath,
                label: library.frameworkName,
              }))}
              onItemClick={closeSidebar}
            />
            <MenuDropdown
              title="Store Setup"
              titleTo="/docs/setup/store"
              items={[
                {
                  to: '/docs/setup/store/horizon',
                  label: 'Horizon OS',
                },
                {
                  to: '/docs/setup/store/amazon',
                  label: 'Amazon',
                },
                {
                  to: '/docs/setup/store/onside',
                  label: 'Onside',
                },
              ]}
              onItemClick={closeSidebar}
            />
            <li>
              <NavLink
                to="/docs/guides/store-providers"
                className={({ isActive }) => (isActive ? 'active' : '')}
                onClick={closeSidebar}
              >
                Store Providers
              </NavLink>
            </li>
            <li>
              <NavLink
                to="/docs/guides/testing"
                className={({ isActive }) => (isActive ? 'active' : '')}
                onClick={closeSidebar}
              >
                Testing & Sandbox
              </NavLink>
            </li>
            <li>
              <NavLink
                to="/docs/guides/ai-assistants"
                className={({ isActive }) => (isActive ? 'active' : '')}
                onClick={closeSidebar}
              >
                AI Assistants
              </NavLink>
            </li>
            <li>
              <NavLink
                to="/docs/example"
                className={({ isActive }) => (isActive ? 'active' : '')}
                onClick={closeSidebar}
              >
                Example
              </NavLink>
            </li>
          </ul>
          <h3 style={{ marginTop: '2rem' }}>Features</h3>
          <ul>
            <li>
              <NavLink
                to="/docs/features/purchase"
                className={({ isActive }) => (isActive ? 'active' : '')}
                onClick={closeSidebar}
              >
                Purchase
              </NavLink>
            </li>
            <MenuDropdown
              title="Subscription"
              titleTo="/docs/features/subscription"
              items={[
                {
                  to: '/docs/features/subscription/upgrade-downgrade',
                  label: 'Upgrade/Downgrade',
                },
                {
                  to: '/docs/features/subscription/active-subscriptions',
                  label: 'Active Subscriptions',
                },
              ]}
              onItemClick={closeSidebar}
            />
            <li>
              <NavLink
                to="/docs/features/validation"
                className={({ isActive }) => (isActive ? 'active' : '')}
                onClick={closeSidebar}
              >
                Validation
              </NavLink>
            </li>
            <li>
              <NavLink
                to="/docs/features/refund"
                className={({ isActive }) => (isActive ? 'active' : '')}
                onClick={closeSidebar}
              >
                Refund
              </NavLink>
            </li>
            <li>
              <NavLink
                to="/docs/features/offer-code-redemption"
                className={({ isActive }) => (isActive ? 'active' : '')}
                onClick={closeSidebar}
              >
                Offer Code Redemption
              </NavLink>
            </li>
            <li>
              <NavLink
                to="/docs/features/external-purchase"
                className={({ isActive }) => (isActive ? 'active' : '')}
                onClick={closeSidebar}
              >
                External Purchase
              </NavLink>
            </li>
            <li>
              <NavLink
                to="/docs/features/subscription-billing-issue"
                className={({ isActive }) => (isActive ? 'active' : '')}
                onClick={closeSidebar}
              >
                Subscription Billing Issue
              </NavLink>
            </li>
            <li>
              <NavLink
                to="/docs/features/debugging"
                className={({ isActive }) => (isActive ? 'active' : '')}
                onClick={closeSidebar}
              >
                Debugging
              </NavLink>
            </li>
            <li>
              <NavLink
                to="/docs/features/discount"
                className={({ isActive }) => (isActive ? 'active' : '')}
                onClick={closeSidebar}
              >
                Discounts (Android)
              </NavLink>
            </li>
          </ul>
          <h3 style={{ marginTop: '2rem' }}>Security</h3>
          <ul>
            <MenuDropdown
              title="Overview"
              titleTo="/docs/security/overview"
              items={[
                { to: '/docs/security/sbom', label: 'SBOM' },
                { to: '/docs/security/compliance', label: 'Compliance' },
              ]}
              onItemClick={closeSidebar}
            />
          </ul>
          <h3 style={{ marginTop: '2rem' }}>Foundation</h3>
          <ul>
            <MenuDropdown
              title="About"
              titleTo="/docs/foundation/about"
              items={[
                { to: '/docs/foundation/governance', label: 'Governance' },
                { to: '/docs/foundation/sponsorship', label: 'Sponsorship' },
                {
                  to: '/docs/foundation/roadmap-budget',
                  label: 'Roadmap & Budget',
                },
                {
                  to: '/docs/foundation/founding-supporters',
                  label: 'Founding Supporters',
                },
                { to: '/docs/foundation/research', label: 'Research' },
                {
                  to: '/docs/foundation/whitepapers',
                  label: 'Whitepapers',
                },
              ]}
              onItemClick={closeSidebar}
            />
          </ul>
          <h3 style={{ marginTop: '2rem' }}>Updates</h3>
          <ul>
            <li>
              <NavLink
                to="/docs/updates/announcements"
                className={({ isActive }) => (isActive ? 'active' : '')}
                onClick={closeSidebar}
              >
                Announcements
              </NavLink>
            </li>
            <li>
              <NavLink
                to="/docs/updates/releases"
                className={({ isActive }) => (isActive ? 'active' : '')}
                onClick={closeSidebar}
              >
                Releases
              </NavLink>
            </li>
            <li>
              <NavLink
                to="/docs/updates/migration"
                className={({ isActive }) => (isActive ? 'active' : '')}
                onClick={closeSidebar}
              >
                Migration
              </NavLink>
            </li>
            <li>
              <NavLink
                to="/docs/updates/versions"
                className={({ isActive }) => (isActive ? 'active' : '')}
                onClick={closeSidebar}
              >
                Versions
              </NavLink>
            </li>
          </ul>
        </>
      )}
    >
      <Routes>
        <Route path="getting-started" element={<GettingStarted />} />
        <Route path="ecosystem" element={<Ecosystem />} />
        <Route path="lifecycle" element={<LifeCycle />} />
        <Route path="lifecycle/subscription" element={<Subscription />} />
        <Route path="types" element={<TypesIndex />} />
        <Route path="types/product" element={<TypesProduct />} />
        <Route
          path="types/subscription-product"
          element={<TypesSubscriptionProduct />}
        />
        <Route path="types/storefront" element={<TypesStorefront />} />
        <Route path="types/purchase" element={<TypesPurchase />} />
        <Route
          path="types/active-subscription"
          element={<TypesActiveSubscription />}
        />
        <Route path="types/product-request" element={<TypesProductRequest />} />
        <Route
          path="types/request-purchase-props"
          element={<TypesRequestPurchaseProps />}
        />
        <Route
          path="types/purchase-updated-listener-options"
          element={<TypesPurchaseUpdatedListenerOptions />}
        />
        <Route
          path="types/alternative-billing-types"
          element={<TypesAlternativeBillingTypes />}
        />
        <Route
          path="types/billing-programs"
          element={<TypesBillingPrograms />}
        />
        <Route
          path="types/external-purchase-link"
          element={<TypesExternalPurchaseLink />}
        />
        <Route path="types/verify-purchase" element={<TypesVerifyPurchase />} />
        <Route
          path="types/verify-purchase-with-provider-props"
          element={<TypesVerifyPurchaseWithProviderProps />}
        />
        <Route
          path="types/verify-purchase-with-provider-result"
          element={<TypesVerifyPurchaseWithProviderResult />}
        />
        <Route
          path="types/app-ownership-verification"
          element={<TypesAppOwnershipVerification />}
        />
        <Route
          path="types/ios/subscription-period-ios"
          element={<TypesSubscriptionPeriodIOS />}
        />
        <Route
          path="types/ios/subscription-billing-plan-ios"
          element={<TypesSubscriptionBillingPlanIOS />}
        />
        <Route
          path="types/ios/payment-mode-ios"
          element={<TypesPaymentModeIOS />}
        />
        <Route
          path="types/ios/subscription-status-ios"
          element={<TypesSubscriptionStatusIOS />}
        />
        <Route
          path="types/ios/app-transaction-ios"
          element={<TypesAppTransactionIOS />}
        />
        <Route
          path="types/ios/renewal-info-ios"
          element={<TypesRenewalInfoIOS />}
        />
        <Route
          path="types/android/pricing-phase-android"
          element={<TypesPricingPhaseAndroid />}
        />
        <Route path="types/discount-offer" element={<TypesDiscountOffer />} />
        <Route
          path="types/subscription-offer"
          element={<TypesSubscriptionOffer />}
        />
        <Route path="apis" element={<APIsIndex />} />
        <Route path="apis/init-connection" element={<APIsInitConnection />} />
        <Route path="apis/end-connection" element={<APIsEndConnection />} />
        <Route path="apis/fetch-products" element={<APIsFetchProducts />} />
        <Route
          path="apis/get-available-purchases"
          element={<APIsGetAvailablePurchases />}
        />
        <Route path="apis/request-purchase" element={<APIsRequestPurchase />} />
        <Route
          path="apis/finish-transaction"
          element={<APIsFinishTransaction />}
        />
        <Route
          path="apis/restore-purchases"
          element={<APIsRestorePurchases />}
        />
        <Route path="apis/get-storefront" element={<APIsGetStorefront />} />
        <Route
          path="apis/get-active-subscriptions"
          element={<APIsGetActiveSubscriptions />}
        />
        <Route
          path="apis/has-active-subscriptions"
          element={<APIsHasActiveSubscriptions />}
        />
        <Route
          path="apis/deep-link-to-subscriptions"
          element={<APIsDeepLinkToSubscriptions />}
        />
        <Route
          path="apis/verify-app-ownership"
          element={<APIsVerifyAppOwnership />}
        />
        <Route
          path="apis/open-redeem-offer-code"
          element={<APIsOpenRedeemOfferCode />}
        />
        <Route
          path="apis/is-external-purchase-link-available"
          element={<APIsIsExternalPurchaseLinkAvailable />}
        />
        <Route
          path="apis/open-external-purchase-link"
          element={<APIsOpenExternalPurchaseLink />}
        />
        <Route
          path="apis/ios/clear-transaction-ios"
          element={<APIsClearTransactionIOS />}
        />
        <Route
          path="apis/ios/get-pending-transactions-ios"
          element={<APIsGetPendingTransactionsIOS />}
        />
        <Route
          path="apis/ios/get-all-transactions-ios"
          element={<APIsGetAllTransactionsIOS />}
        />
        <Route path="apis/ios/sync-ios" element={<APIsSyncIOS />} />
        <Route
          path="apis/ios/get-promoted-product-ios"
          element={<APIsGetPromotedProductIOS />}
        />
        <Route
          path="apis/ios/can-make-payments-ios"
          element={<APIsCanMakePaymentsIOS />}
        />
        <Route
          path="apis/ios/is-eligible-for-intro-offer-ios"
          element={<APIsIsEligibleForIntroOfferIOS />}
        />
        <Route
          path="apis/ios/subscription-status-ios"
          element={<APIsSubscriptionStatusIOS />}
        />
        <Route
          path="apis/ios/current-entitlement-ios"
          element={<APIsCurrentEntitlementIOS />}
        />
        <Route
          path="apis/ios/latest-transaction-ios"
          element={<APIsLatestTransactionIOS />}
        />
        <Route
          path="apis/ios/show-manage-subscriptions-ios"
          element={<APIsShowManageSubscriptionsIOS />}
        />
        <Route
          path="apis/ios/is-transaction-verified-ios"
          element={<APIsIsTransactionVerifiedIOS />}
        />
        <Route
          path="apis/ios/get-transaction-jws-ios"
          element={<APIsGetTransactionJwsIOS />}
        />
        <Route
          path="apis/ios/get-receipt-data-ios"
          element={<APIsGetReceiptDataIOS />}
        />
        <Route
          path="apis/ios/begin-refund-request-ios"
          element={<APIsBeginRefundRequestIOS />}
        />
        <Route
          path="apis/ios/get-app-transaction-ios"
          element={<APIsGetAppTransactionIOS />}
        />
        <Route
          path="apis/ios/can-present-external-purchase-notice-ios"
          element={<APIsCanPresentExternalPurchaseNoticeIOS />}
        />
        <Route
          path="apis/ios/present-external-purchase-notice-sheet-ios"
          element={<APIsPresentExternalPurchaseNoticeSheetIOS />}
        />
        <Route
          path="apis/ios/present-external-purchase-link-ios"
          element={<APIsPresentExternalPurchaseLinkIOS />}
        />
        <Route
          path="apis/ios/is-eligible-for-external-purchase-custom-link-ios"
          element={<APIsIsEligibleForExternalPurchaseCustomLinkIOS />}
        />
        <Route
          path="apis/ios/get-external-purchase-custom-link-token-ios"
          element={<APIsGetExternalPurchaseCustomLinkTokenIOS />}
        />
        <Route
          path="apis/ios/show-external-purchase-custom-link-notice-ios"
          element={<APIsShowExternalPurchaseCustomLinkNoticeIOS />}
        />
        <Route
          path="apis/android/acknowledge-purchase-android"
          element={<APIsAcknowledgePurchaseAndroid />}
        />
        <Route
          path="apis/android/consume-purchase-android"
          element={<APIsConsumePurchaseAndroid />}
        />
        <Route
          path="apis/android/enable-billing-program-android"
          element={<APIsEnableBillingProgramAndroid />}
        />
        <Route
          path="apis/android/is-billing-program-available-android"
          element={<APIsIsBillingProgramAvailableAndroid />}
        />
        <Route
          path="apis/android/get-billing-choice-info-android"
          element={<APIsGetBillingChoiceInfoAndroid />}
        />
        <Route
          path="apis/android/launch-external-link-android"
          element={<APIsLaunchExternalLinkAndroid />}
        />
        <Route
          path="apis/android/create-billing-program-reporting-details-android"
          element={<APIsCreateBillingProgramReportingDetailsAndroid />}
        />
        <Route
          path="apis/android/show-billing-program-information-dialog-android"
          element={<APIsShowBillingProgramInformationDialogAndroid />}
        />
        <Route
          path="apis/android/show-alternative-billing-only-information-dialog-android"
          element={<APIsShowAlternativeBillingOnlyInformationDialogAndroid />}
        />
        <Route
          path="apis/android/show-in-app-messages-android"
          element={<APIsShowInAppMessagesAndroid />}
        />
        <Route path="events" element={<Events />} />
        <Route
          path="kit-backend"
          element={
            <ExternalRedirect
              to="https://kit.openiap.dev/docs"
              hashTargets={{
                '#surface': 'https://kit.openiap.dev/docs/api',
                '#api-keys-environments': 'https://kit.openiap.dev/docs/api',
                '#dashboard': 'https://kit.openiap.dev/docs/projects',
                '#order-lookup': 'https://kit.openiap.dev/docs/orders',
                '#purchase-verification': 'https://kit.openiap.dev/docs/api',
                '#entitlements': 'https://kit.openiap.dev/docs/api',
                '#refresh-entitlements-without-sse':
                  'https://kit.openiap.dev/docs/api',
                '#hosted-capacity': 'https://kit.openiap.dev/docs/operations',
                '#product-client-payloads':
                  'https://kit.openiap.dev/docs/products',
                '#fetch-client-payload-on-app-open':
                  'https://kit.openiap.dev/docs/products',
                '#cost-and-abuse-guardrails':
                  'https://kit.openiap.dev/docs/products',
                '#write-client-payload-from-ci':
                  'https://kit.openiap.dev/docs/products',
                '#client-payload-behavior':
                  'https://kit.openiap.dev/docs/products',
                '#product-sync': 'https://kit.openiap.dev/docs/products',
                '#mcp': 'https://kit.openiap.dev/docs/ai-assistants',
              }}
            />
          }
        />
        <Route
          path="kit-compatibility"
          element={
            <ExternalRedirect
              to="https://kit.openiap.dev/docs/compatibility"
              hashTargets={Object.fromEntries(
                [
                  '#three-clocks',
                  '#guarantees',
                  '#degrade',
                  '#spec-header',
                  '#enforcement',
                  '#your-side',
                ].map((hash) => [
                  hash,
                  `https://kit.openiap.dev/docs/compatibility${hash}`,
                ])
              )}
            />
          }
        />
        <Route
          path="events/purchase-updated-listener"
          element={<EventsPurchaseUpdatedListener />}
        />
        <Route
          path="events/purchase-error-listener"
          element={<EventsPurchaseErrorListener />}
        />
        <Route
          path="events/subscription-billing-issue-listener"
          element={<EventsSubscriptionBillingIssueListener />}
        />
        <Route
          path="events/ios/promoted-product-listener-ios"
          element={<EventsPromotedProductListenerIOS />}
        />
        <Route
          path="events/android/user-choice-billing-listener-android"
          element={<EventsUserChoiceBillingListenerAndroid />}
        />
        <Route
          path="events/android/developer-provided-billing-listener-android"
          element={<EventsDeveloperProvidedBillingListenerAndroid />}
        />
        <Route path="errors" element={<Errors />} />
        <Route path="features/purchase" element={<Purchase />} />
        <Route path="features/subscription" element={<SubscriptionFeature />} />
        <Route
          path="features/subscription/upgrade-downgrade"
          element={<SubscriptionUpgradeDowngrade />}
        />
        <Route
          path="features/subscription/active-subscriptions"
          element={<SubscriptionActiveSubscriptions />}
        />
        <Route path="features/discount" element={<Discount />} />
        <Route
          path="features/offer-code-redemption"
          element={<OfferCodeRedemption />}
        />
        <Route
          path="features/external-purchase"
          element={<ExternalPurchase />}
        />
        <Route
          path="features/subscription-billing-issue"
          element={<SubscriptionBillingIssue />}
        />
        <Route path="features/refund" element={<Refund />} />
        <Route path="features/validation" element={<Validation />} />
        <Route path="features/debugging" element={<Debugging />} />
        <Route path="setup" element={<SetupGuide />} />
        <Route path="setup/platform" element={<PlatformSetup />} />
        <Route path="setup/platform/ios" element={<IOSSetup />} />
        <Route path="setup/platform/android" element={<AndroidSetup />} />
        <Route path="setup/platform/windows" element={<WindowsSetup />} />
        <Route path="setup/platform/web" element={<WebSetup />} />
        <Route path="setup/framework" element={<FrameworkSetup />} />
        <Route
          path="setup/framework/react-native"
          element={<ReactNativeSetup />}
        />
        <Route path="setup/framework/expo" element={<ExpoSetup />} />
        <Route path="setup/framework/crosstive" element={<CrosstiveSetup />} />
        <Route path="setup/framework/flutter" element={<FlutterSetup />} />
        <Route path="setup/framework/godot" element={<GodotSetup />} />
        <Route path="setup/framework/kmp" element={<KmpSetup />} />
        <Route path="setup/framework/maui" element={<MauiSetup />} />
        <Route path="setup/store" element={<StoreSetup />} />
        <Route path="setup/store/horizon" element={<HorizonStoreSetup />} />
        <Route path="setup/store/amazon" element={<AmazonStoreSetup />} />
        <Route path="setup/store/onside" element={<OnsideStoreSetup />} />
        <Route path="example" element={<Example />} />
        <Route path="guides/ai-assistants" element={<AIAssistants />} />
        <Route
          path="guides/mcp-server"
          element={
            <ExternalRedirect
              to="https://kit.openiap.dev/docs/ai-assistants"
              hashTargets={{
                '#where-to-open-it':
                  'https://kit.openiap.dev/docs/ai-assistants',
                '#codex-plugin':
                  'https://kit.openiap.dev/docs/ai-assistants/codex-plugin',
                '#claude-code-plugin':
                  'https://kit.openiap.dev/docs/ai-assistants/claude-plugin',
                '#manual-config':
                  'https://kit.openiap.dev/docs/ai-assistants/codex-plugin',
                '#expo-smoke-test':
                  'https://kit.openiap.dev/docs/ai-assistants/codex-plugin',
                '#example-app':
                  'https://kit.openiap.dev/docs/ai-assistants/codex-plugin',
                '#tools': 'https://kit.openiap.dev/docs/ai-assistants',
                '#safety': 'https://kit.openiap.dev/docs/ai-assistants',
              }}
            />
          }
        />
        <Route path="guides/testing" element={<Testing />} />
        <Route path="guides/store-providers" element={<StoreProviders />} />
        <Route
          path="guides/hosted-checkout-reference"
          element={<HostedCheckoutReference />}
        />
        <Route
          path="guides/microsoft-store-reference"
          element={<MicrosoftStoreReference />}
        />
        <Route path="security/overview" element={<SecurityOverview />} />
        <Route path="security/sbom" element={<SecuritySbom />} />
        <Route path="security/compliance" element={<SecurityCompliance />} />
        <Route path="foundation/about" element={<FoundationOnePager />} />
        <Route
          path="foundation/governance"
          element={<FoundationGovernance />}
        />
        <Route
          path="foundation/sponsorship"
          element={<FoundationSponsorship />}
        />
        <Route
          path="foundation/roadmap-budget"
          element={<FoundationRoadmapBudget />}
        />
        <Route
          path="foundation/founding-supporters"
          element={<FoundationFoundingSupporters />}
        />
        <Route path="foundation/research" element={<FoundationResearch />} />
        <Route
          path="foundation/whitepapers"
          element={<FoundationWhitepapers />}
        />
        <Route path="updates/announcements" element={<Announcements />} />
        <Route path="updates/releases" element={<Releases />} />
        <Route path="updates/migration" element={<Migration />} />
        <Route path="updates/versions" element={<Versions />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </DocsShell>
  );
}

export default Docs;
