import Foundation
import StoreKit

// MARK: - iOS Props Protocol

/// Protocol for iOS purchase/subscription props to enable polymorphic handling.
/// Both RequestPurchaseIosProps and RequestSubscriptionIosProps conform to this protocol.
public protocol IosPropsProtocol {
    var sku: String { get }
    var quantity: Int? { get }
    var appAccountToken: String? { get }
    var withOffer: DiscountOfferInputIOS? { get }
    var advancedCommerceData: String? { get }
    var andDangerouslyFinishTransactionAutomatically: Bool? { get }
}

extension RequestPurchaseIosProps: IosPropsProtocol {}
extension RequestSubscriptionIosProps: IosPropsProtocol {}

// MARK: - Event Listeners
// SeeAlso: https://developer.apple.com/documentation/storekit/transaction

@available(iOS 15.0, macOS 14.0, tvOS 16.0, watchOS 8.0, *)
public typealias PurchaseUpdatedListener = @Sendable (Purchase) -> Void

@available(iOS 15.0, macOS 14.0, tvOS 16.0, watchOS 8.0, *)
public typealias PurchaseErrorListener = @Sendable (PurchaseError) -> Void

@available(iOS 15.0, macOS 14.0, tvOS 16.0, watchOS 8.0, *)
public typealias PromotedProductListener = @Sendable (String) -> Void

@available(iOS 15.0, macOS 14.0, tvOS 16.0, watchOS 8.0, *)
public typealias SubscriptionBillingIssueListener = @Sendable (Purchase) -> Void

// MARK: - Protocol
// SeeAlso: https://developer.apple.com/documentation/storekit/in-app_purchase

@available(iOS 15.0, macOS 14.0, tvOS 16.0, watchOS 8.0, *)
public protocol OpenIapModuleProtocol {
    // Connection Management
    func initConnection() async throws -> Bool
    func endConnection() async throws -> Bool

    // Product Management
    func fetchProducts(_ params: ProductRequest) async throws -> FetchProductsResult
    func getPromotedProductIOS() async throws -> ProductIOS?

    // Purchase Management
    func requestPurchase(_ params: RequestPurchaseProps) async throws -> RequestPurchaseResult?
    func restorePurchases() async throws -> Void
    func getAvailablePurchases(_ options: PurchaseOptions?) async throws -> [Purchase]
    func getAllTransactionsIOS() async throws -> [PurchaseIOS]

    // Transaction Management
    func finishTransaction(purchase: PurchaseInput, isConsumable: Bool?) async throws -> Void
    func getPendingTransactionsIOS() async throws -> [PurchaseIOS]
    func clearTransactionIOS() async throws -> Bool
    func isTransactionVerifiedIOS(sku: String) async throws -> Bool
    func getTransactionJwsIOS(sku: String) async throws -> String?
    func currentEntitlementIOS(sku: String) async throws -> PurchaseIOS?
    func latestTransactionIOS(sku: String) async throws -> PurchaseIOS?

    // Validation
    func getReceiptDataIOS() async throws -> String?
    func verifyPurchase(_ props: VerifyPurchaseProps) async throws -> VerifyPurchaseResult
    func verifyAppOwnership(_ options: VerifyAppOwnershipProps?) async throws -> AppOwnershipVerificationResult
    func verifyPurchaseWithProvider(_ props: VerifyPurchaseWithProviderProps) async throws -> VerifyPurchaseWithProviderResult

    // Store Information
    func getStorefront() async throws -> String
    func canMakePaymentsIOS() async throws -> Bool
    @available(iOS 16.0, macOS 14.0, tvOS 16.0, watchOS 9.0, *)
    func getAppTransactionIOS() async throws -> AppTransaction?

    // Subscription Management
    func getActiveSubscriptions(_ subscriptionIds: [String]?) async throws -> [ActiveSubscription]
    func hasActiveSubscriptions(_ subscriptionIds: [String]?) async throws -> Bool
    func subscriptionStatusIOS(sku: String) async throws -> [SubscriptionStatusIOS]
    func isEligibleForIntroOfferIOS(groupID: String) async throws -> Bool

    // Refunds (iOS 15+)
    func beginRefundRequestIOS(sku: String) async throws -> String?

    // Misc
    func syncIOS() async throws -> Bool
    func openRedeemOfferCode() async throws -> PurchaseIOS?
    func showManageSubscriptionsIOS() async throws -> [PurchaseIOS]
    func deepLinkToSubscriptions(_ options: DeepLinkOptions?) async throws -> Void
    func canPresentExternalPurchaseNoticeIOS() async throws -> Bool
    func presentExternalPurchaseNoticeSheetIOS() async throws -> ExternalPurchaseNoticeResultIOS
    func presentExternalPurchaseLinkIOS(_ url: String) async throws -> ExternalPurchaseLinkResultIOS
    func isEligibleForExternalPurchaseCustomLinkIOS() async throws -> Bool
    func getExternalPurchaseCustomLinkTokenIOS(
        _ tokenType: ExternalPurchaseCustomLinkTokenTypeIOS
    ) async throws -> ExternalPurchaseCustomLinkTokenResultIOS
    func showExternalPurchaseCustomLinkNoticeIOS(
        _ noticeType: ExternalPurchaseCustomLinkNoticeTypeIOS
    ) async throws -> ExternalPurchaseCustomLinkNoticeResultIOS
    func isExternalPurchaseLinkAvailable() async throws -> Bool
    func openExternalPurchaseLink(_ request: ExternalPurchaseLinkRequest) async throws -> ExternalPurchaseLinkResult

    // Event Listeners
    func purchaseUpdatedListener(
        _ listener: @escaping PurchaseUpdatedListener,
        options: PurchaseUpdatedListenerOptions?
    ) -> Subscription
    func purchaseErrorListener(_ listener: @escaping PurchaseErrorListener) -> Subscription
    func promotedProductListenerIOS(_ listener: @escaping PromotedProductListener) -> Subscription
    /// Listener for subscription billing-issue events (iOS / Mac Catalyst 16.4+, visionOS 1.0+).
    /// Fires when StoreKit delivers a `Message.Reason.billingIssue` for an
    /// auto-renewable subscription in retry or grace period. A retrying
    /// subscription may no longer be a current entitlement. On older versions,
    /// and on macOS, tvOS, or watchOS, this is a no-op.
    func subscriptionBillingIssueListener(_ listener: @escaping SubscriptionBillingIssueListener) -> Subscription
    func removeListener(_ subscription: Subscription)
    func removeAllListeners()
}

public extension OpenIapModuleProtocol {
    func verifyAppOwnership(_ options: VerifyAppOwnershipProps?) async throws -> AppOwnershipVerificationResult {
        throw PurchaseError.make(code: .featureNotSupported, message: "App ownership verification is unavailable for this provider")
    }

    func verifyPurchaseWithProvider(_ props: VerifyPurchaseWithProviderProps) async throws -> VerifyPurchaseWithProviderResult {
        throw PurchaseError(code: .featureNotSupported, message: "verifyPurchaseWithProvider not supported")
    }

    func canMakePaymentsIOS() async throws -> Bool {
        throw PurchaseError(
            code: .featureNotSupported,
            message: "canMakePaymentsIOS not supported"
        )
    }

    func canPresentExternalPurchaseNoticeIOS() async throws -> Bool {
        throw PurchaseError(
            code: .featureNotSupported,
            message: "canPresentExternalPurchaseNoticeIOS not supported"
        )
    }

    func presentExternalPurchaseNoticeSheetIOS() async throws -> ExternalPurchaseNoticeResultIOS {
        throw PurchaseError(
            code: .featureNotSupported,
            message: "presentExternalPurchaseNoticeSheetIOS not supported"
        )
    }

    func presentExternalPurchaseLinkIOS(_ url: String) async throws -> ExternalPurchaseLinkResultIOS {
        throw PurchaseError(
            code: .featureNotSupported,
            message: "presentExternalPurchaseLinkIOS not supported"
        )
    }

    func isEligibleForExternalPurchaseCustomLinkIOS() async throws -> Bool {
        throw PurchaseError(
            code: .featureNotSupported,
            message: "isEligibleForExternalPurchaseCustomLinkIOS not supported"
        )
    }

    func getExternalPurchaseCustomLinkTokenIOS(
        _ tokenType: ExternalPurchaseCustomLinkTokenTypeIOS
    ) async throws -> ExternalPurchaseCustomLinkTokenResultIOS {
        throw PurchaseError(
            code: .featureNotSupported,
            message: "getExternalPurchaseCustomLinkTokenIOS not supported"
        )
    }

    func showExternalPurchaseCustomLinkNoticeIOS(
        _ noticeType: ExternalPurchaseCustomLinkNoticeTypeIOS
    ) async throws -> ExternalPurchaseCustomLinkNoticeResultIOS {
        throw PurchaseError(
            code: .featureNotSupported,
            message: "showExternalPurchaseCustomLinkNoticeIOS not supported"
        )
    }

    func getPromotedProductIOS() async throws -> ProductIOS? {
        throw PurchaseError.make(code: .featureNotSupported, message: "getPromotedProductIOS not supported by this provider")
    }

    func getAllTransactionsIOS() async throws -> [PurchaseIOS] {
        throw PurchaseError.make(code: .featureNotSupported, message: "getAllTransactionsIOS not supported by this provider")
    }

    func getPendingTransactionsIOS() async throws -> [PurchaseIOS] {
        throw PurchaseError.make(code: .featureNotSupported, message: "getPendingTransactionsIOS not supported by this provider")
    }

    func clearTransactionIOS() async throws -> Bool {
        throw PurchaseError.make(code: .featureNotSupported, message: "clearTransactionIOS not supported by this provider")
    }

    func isTransactionVerifiedIOS(sku: String) async throws -> Bool {
        throw PurchaseError.make(code: .featureNotSupported, message: "isTransactionVerifiedIOS not supported by this provider")
    }

    func getTransactionJwsIOS(sku: String) async throws -> String? {
        throw PurchaseError.make(code: .featureNotSupported, message: "getTransactionJwsIOS not supported by this provider")
    }

    func currentEntitlementIOS(sku: String) async throws -> PurchaseIOS? {
        throw PurchaseError.make(code: .featureNotSupported, message: "currentEntitlementIOS not supported by this provider")
    }

    func latestTransactionIOS(sku: String) async throws -> PurchaseIOS? {
        throw PurchaseError.make(code: .featureNotSupported, message: "latestTransactionIOS not supported by this provider")
    }

    func getReceiptDataIOS() async throws -> String? {
        throw PurchaseError.make(code: .featureNotSupported, message: "getReceiptDataIOS not supported by this provider")
    }

    @available(iOS 16.0, macOS 14.0, tvOS 16.0, watchOS 9.0, *)
    func getAppTransactionIOS() async throws -> AppTransaction? {
        throw PurchaseError.make(code: .featureNotSupported, message: "getAppTransactionIOS not supported by this provider")
    }

    func subscriptionStatusIOS(sku: String) async throws -> [SubscriptionStatusIOS] {
        throw PurchaseError.make(code: .featureNotSupported, message: "subscriptionStatusIOS not supported by this provider")
    }

    func isEligibleForIntroOfferIOS(groupID: String) async throws -> Bool {
        throw PurchaseError.make(code: .featureNotSupported, message: "isEligibleForIntroOfferIOS not supported by this provider")
    }

    func beginRefundRequestIOS(sku: String) async throws -> String? {
        throw PurchaseError.make(code: .featureNotSupported, message: "beginRefundRequestIOS not supported by this provider")
    }

    func syncIOS() async throws -> Bool {
        throw PurchaseError.make(code: .featureNotSupported, message: "syncIOS not supported by this provider")
    }

    func openRedeemOfferCode() async throws -> PurchaseIOS? {
        throw PurchaseError.make(code: .featureNotSupported, message: "openRedeemOfferCode not supported by this provider")
    }

    func showManageSubscriptionsIOS() async throws -> [PurchaseIOS] {
        throw PurchaseError.make(code: .featureNotSupported, message: "showManageSubscriptionsIOS not supported by this provider")
    }

    func promotedProductListenerIOS(_ listener: @escaping PromotedProductListener) -> Subscription {
        Subscription(eventType: .promotedProductIos)
    }

    func subscriptionBillingIssueListener(_ listener: @escaping SubscriptionBillingIssueListener) -> Subscription {
        Subscription(eventType: .subscriptionBillingIssue)
    }
}
