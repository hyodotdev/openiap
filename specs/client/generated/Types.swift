// ============================================================================
// AUTO-GENERATED TYPES — DO NOT EDIT DIRECTLY
// Refresh this file with the generated-types workflow documented for your checkout.
// ============================================================================

import Foundation

public enum StoreIds {
    public static let Apple = "apple"
    public static let Play = "play"
    public static let Horizon = "horizon"
    public static let Amazon = "amazon"
    public static let Microsoft = "microsoft"
    public static let Stripe = "stripe"
    public static let Paddle = "paddle"
}

private func resolveStoreId(_ store: IapStore, _ value: String?) -> String? {
    let official: String?
    switch store {
    case .apple: official = "apple"
    case .google: official = "play"
    case .horizon: official = "horizon"
    case .amazon: official = "amazon"
    case .microsoft: official = "microsoft"
    case .stripe: official = "stripe"
    case .paddle: official = "paddle"
    case .unknown: official = nil
    }
    guard let id = value ?? official else { return nil }
    if let official { return id == official ? id : nil }
    guard id.range(of: "^[a-z][a-z0-9_]*$", options: .regularExpression) == id.startIndex..<id.endIndex,
          !["auto", "none", "unknown", "apple", "play", "google", "horizon", "amazon", "microsoft", "stripe", "paddle", "ios", "android", "windows", "web"].contains(id) else { return nil }
    return id
}

/// Union JSON is flat and names its member type in `__typename`.
private enum UnionTypenameKey: String, CodingKey {
    case typename = "__typename"
}

/// Reads the wrapped `{"purchaseIos":{"_0":{...}}}` union JSON older releases wrote; remove in the next major.
private struct LegacyUnionKey: CodingKey {
    let stringValue: String
    var intValue: Int? { nil }
    init(stringValue: String) { self.stringValue = stringValue }
    init?(intValue: Int) { nil }
}

private extension KeyedDecodingContainer where Key == LegacyUnionKey {
    func payload<Value: Decodable>(_ type: Value.Type, forCase name: String) throws -> Value? {
        let key = LegacyUnionKey(stringValue: name)
        guard contains(key) else { return nil }
        return try nestedContainer(keyedBy: LegacyUnionKey.self, forKey: key).decode(type, forKey: LegacyUnionKey(stringValue: "_0"))
    }
}

/// Input enums reject unrecognized values; only output decoding falls back to `.unknown`.
private struct StrictInputEnum<Value: RawRepresentable>: Decodable where Value.RawValue == String {
    let value: Value

    init(from decoder: Decoder) throws {
        let container = try decoder.singleValueContainer()
        let rawValue = try container.decode(String.self)
        guard let value = Value(rawValue: rawValue) else {
            throw DecodingError.dataCorruptedError(in: container, debugDescription: "Unknown \(Value.self) input value: \(rawValue)")
        }
        self.value = value
    }
}

// MARK: - Enums

/// App acquisition verdict; unknown means no trustworthy decision is available.
public enum AppOwnershipStatus: String, Codable, CaseIterable {
    case licensed = "licensed"
    case unlicensed = "unlicensed"
    case unknown = "unknown"

    public init?(rawValue: String) {
        switch rawValue {
        case "licensed", "LICENSED", "Licensed":
            self = .licensed
        case "unlicensed", "UNLICENSED", "Unlicensed":
            self = .unlicensed
        case "unknown", "UNKNOWN", "Unknown":
            self = .unknown
        default:
            return nil
        }
    }

    /// Unrecognized wire values decode as `.unknown`.
    public init(from decoder: Decoder) throws {
        self = Self(rawValue: try decoder.singleValueContainer().decode(String.self)) ?? .unknown
    }
}

/// Why the ownership check is inconclusive.
public enum AppOwnershipVerificationReason: String, Codable, CaseIterable {
    case backendVerificationRequired = "backend-verification-required"
    case verificationFailed = "verification-failed"
    case networkError = "network-error"
    case serviceError = "service-error"
    case unsupported = "unsupported"

    public init?(rawValue: String) {
        switch rawValue {
        case "backend-verification-required", "BACKEND_VERIFICATION_REQUIRED", "BackendVerificationRequired":
            self = .backendVerificationRequired
        case "verification-failed", "VERIFICATION_FAILED", "VerificationFailed":
            self = .verificationFailed
        case "network-error", "NETWORK_ERROR", "NetworkError":
            self = .networkError
        case "service-error", "SERVICE_ERROR", "ServiceError":
            self = .serviceError
        case "unsupported", "UNSUPPORTED", "Unsupported":
            self = .unsupported
        default:
            return nil
        }
    }
}

/// Play Billing choice image layout (Android)
/// Available in OpenIAP 2.1.0 / openiap-google 2.3.0 (requires Play Billing 9.1.0+).
public enum BillingChoiceImageLayoutAndroid: String, Codable, CaseIterable {
    /// Rectangular image with a 4:1 aspect ratio.
    case rectangularFourByOne = "rectangular-four-by-one"
    /// Rectangular image with a 3:1 aspect ratio.
    case rectangularThreeByOne = "rectangular-three-by-one"
    /// Rectangular image with a 2:2 aspect ratio.
    case rectangularTwoByTwo = "rectangular-two-by-two"

    public init?(rawValue: String) {
        switch rawValue {
        case "rectangular-four-by-one", "RECTANGULAR_FOUR_BY_ONE":
            self = .rectangularFourByOne
        case "rectangular-three-by-one", "RECTANGULAR_THREE_BY_ONE":
            self = .rectangularThreeByOne
        case "rectangular-two-by-two", "RECTANGULAR_TWO_BY_TWO":
            self = .rectangularTwoByTwo
        default:
            return nil
        }
    }
}

/// Choice screen renderer for Billing Choice availability (Android)
/// Available in OpenIAP 2.1.0 / openiap-google 2.3.0 (requires Play Billing 9.1.0+).
public enum BillingChoiceScreenTypeAndroid: String, Codable, CaseIterable {
    /// Unspecified choice screen type.
    case unspecified = "unspecified"
    /// Choice screen is rendered by the developer app.
    case developerRendered = "developer-rendered"
    /// Choice screen is rendered by Google Play.
    case googleRendered = "google-rendered"

    public init?(rawValue: String) {
        switch rawValue {
        case "unspecified", "UNSPECIFIED":
            self = .unspecified
        case "developer-rendered", "DEVELOPER_RENDERED":
            self = .developerRendered
        case "google-rendered", "GOOGLE_RENDERED":
            self = .googleRendered
        default:
            return nil
        }
    }
}

/// Billing program types for Google Play Billing Programs (Android)
/// Available in Google Play Billing Library 8.2.0 (External Offer and External Content Link
/// integrations require 8.2.1+), EXTERNAL_PAYMENTS added in 8.3.0,
/// BILLING_CHOICE added in OpenIAP 2.1.0 / openiap-google 2.3.0
/// (requires Play Billing 9.1.0+).
public enum BillingProgramAndroid: String, Codable, CaseIterable {
    /// No billing program. In InitConnectionConfig, it selects the standard client,
    /// and programs queued with enableBillingProgramAndroid stay.
    case unspecified = "unspecified"
    /// User Choice Billing program.
    /// User can select between Google Play Billing or alternative billing.
    /// Available in Google Play Billing Library 6.1.0+
    case userChoiceBilling = "user-choice-billing"
    /// External Content Links program.
    /// Allows linking to external content outside the app.
    /// Available in Google Play Billing Library 8.2.0+
    case externalContentLink = "external-content-link"
    /// External Offers program.
    /// Allows offering digital content purchases outside the app.
    /// Available in Google Play Billing Library 8.2.0+
    case externalOffer = "external-offer"
    /// External Payments program (Japan only).
    /// Allows presenting a side-by-side choice between Google Play Billing and developer's external payment option.
    /// Users can choose to complete the purchase on the developer's website.
    /// Available in Google Play Billing Library 8.3.0+
    case externalPayments = "external-payments"
    /// Billing Choice program.
    /// Allows presenting Google Play Billing alongside an alternative in-app billing system or external web link.
    /// Available in OpenIAP 2.1.0 / openiap-google 2.3.0 (requires Play Billing 9.1.0+).
    case billingChoice = "billing-choice"
    /// Google Play Alternative Billing Only. Use a dedicated connection, show the
    /// information dialog, and obtain a reporting token before starting checkout.
    /// Available in OpenIAP 1.4.0 / openiap-google 4.1.0.
    case alternativeBillingOnly = "alternative-billing-only"

    public init?(rawValue: String) {
        switch rawValue {
        case "unspecified", "UNSPECIFIED":
            self = .unspecified
        case "user-choice-billing", "USER_CHOICE_BILLING":
            self = .userChoiceBilling
        case "external-content-link", "EXTERNAL_CONTENT_LINK":
            self = .externalContentLink
        case "external-offer", "EXTERNAL_OFFER":
            self = .externalOffer
        case "external-payments", "EXTERNAL_PAYMENTS":
            self = .externalPayments
        case "billing-choice", "BILLING_CHOICE":
            self = .billingChoice
        case "alternative-billing-only", "ALTERNATIVE_BILLING_ONLY":
            self = .alternativeBillingOnly
        default:
            return nil
        }
    }
}

/// Launch mode for developer billing option (Android)
/// Determines how the external payment URL is launched
/// Available in Google Play Billing Library 8.3.0+
public enum DeveloperBillingLaunchModeAndroid: String, Codable, CaseIterable {
    /// Unspecified launch mode. Do not use.
    case unspecified = "unspecified"
    /// Google Play will launch the link in an external browser or eligible app.
    /// Use this when you want Play to handle launching the external payment URL.
    case launchInExternalBrowserOrApp = "launch-in-external-browser-or-app"
    /// The caller app will launch the link after Play returns control.
    /// Use this when you want to handle launching the external payment URL yourself.
    case callerWillLaunchLink = "caller-will-launch-link"

    public init?(rawValue: String) {
        switch rawValue {
        case "unspecified", "UNSPECIFIED":
            self = .unspecified
        case "launch-in-external-browser-or-app", "LAUNCH_IN_EXTERNAL_BROWSER_OR_APP":
            self = .launchInExternalBrowserOrApp
        case "caller-will-launch-link", "CALLER_WILL_LAUNCH_LINK":
            self = .callerWillLaunchLink
        default:
            return nil
        }
    }
}

/// Developer-provided billing destination type for Billing Program reporting details (Android)
/// Available in OpenIAP 2.1.0 / openiap-google 2.3.0 (requires Play Billing 9.1.0+).
public enum DeveloperBillingTypeAndroid: String, Codable, CaseIterable {
    /// Unspecified developer billing type. Do not use.
    case developerBillingTypeUnspecified = "developer-billing-type-unspecified"
    /// Developer-provided billing via native in-app experience.
    case inApp = "in-app"
    /// Developer-provided billing via external link or embedded web browsing.
    case externalLink = "external-link"

    public init?(rawValue: String) {
        switch rawValue {
        case "developer-billing-type-unspecified", "DEVELOPER_BILLING_TYPE_UNSPECIFIED":
            self = .developerBillingTypeUnspecified
        case "in-app", "IN_APP":
            self = .inApp
        case "external-link", "EXTERNAL_LINK":
            self = .externalLink
        default:
            return nil
        }
    }
}

/// Discount offer type enumeration.
/// Categorizes the type of discount or promotional offer.
public enum DiscountOfferType: String, Codable, CaseIterable {
    /// Introductory offer for new subscribers (first-time purchase discount)
    case introductory = "introductory"
    /// Promotional offer for existing or returning subscribers
    case promotional = "promotional"
    /// One-time product discount (Android only, Google Play Billing 8.0+)
    case oneTime = "one-time"

    public init?(rawValue: String) {
        switch rawValue {
        case "introductory", "INTRODUCTORY", "Introductory":
            self = .introductory
        case "promotional", "PROMOTIONAL", "Promotional":
            self = .promotional
        case "one-time", "ONE_TIME", "OneTime":
            self = .oneTime
        default:
            return nil
        }
    }
}

public enum ErrorCode: String, Codable, CaseIterable {
    case unknown = "unknown"
    case userCancelled = "user-cancelled"
    case userError = "user-error"
    case itemUnavailable = "item-unavailable"
    case remoteError = "remote-error"
    case networkError = "network-error"
    case serviceError = "service-error"
    case purchaseVerificationFailed = "purchase-verification-failed"
    case purchaseVerificationFinished = "purchase-verification-finished"
    case purchaseVerificationFinishFailed = "purchase-verification-finish-failed"
    case notPrepared = "not-prepared"
    case notEnded = "not-ended"
    case alreadyOwned = "already-owned"
    case developerError = "developer-error"
    case billingResponseJsonParseError = "billing-response-json-parse-error"
    case deferredPayment = "deferred-payment"
    case interrupted = "interrupted"
    case iapNotAvailable = "iap-not-available"
    case purchaseError = "purchase-error"
    case syncError = "sync-error"
    case transactionValidationFailed = "transaction-validation-failed"
    case activityUnavailable = "activity-unavailable"
    case alreadyPrepared = "already-prepared"
    case pending = "pending"
    case connectionClosed = "connection-closed"
    case initConnection = "init-connection"
    case serviceDisconnected = "service-disconnected"
    case serviceTimeout = "service-timeout"
    case queryProduct = "query-product"
    case skuNotFound = "sku-not-found"
    case skuOfferMismatch = "sku-offer-mismatch"
    case itemNotOwned = "item-not-owned"
    case billingUnavailable = "billing-unavailable"
    case featureNotSupported = "feature-not-supported"
    case emptySkuList = "empty-sku-list"
    /// @deprecated No store reports it. Scheduled for removal in client protocol 3.0.0.
    @available(*, deprecated, message: "No store reports it. Scheduled for removal in client protocol 3.0.0.")
    case duplicatePurchase = "duplicate-purchase"
    /// A second purchase request while one is still running. The first purchase
    /// continues; this is not a failure of it.
    case purchaseInProgress = "purchase-in-progress"

    public static let allCases: [ErrorCode] = [.unknown, .userCancelled, .userError, .itemUnavailable, .remoteError, .networkError, .serviceError, .purchaseVerificationFailed, .purchaseVerificationFinished, .purchaseVerificationFinishFailed, .notPrepared, .notEnded, .alreadyOwned, .developerError, .billingResponseJsonParseError, .deferredPayment, .interrupted, .iapNotAvailable, .purchaseError, .syncError, .transactionValidationFailed, .activityUnavailable, .alreadyPrepared, .pending, .connectionClosed, .initConnection, .serviceDisconnected, .serviceTimeout, .queryProduct, .skuNotFound, .skuOfferMismatch, .itemNotOwned, .billingUnavailable, .featureNotSupported, .emptySkuList, .duplicatePurchase, .purchaseInProgress]

    public init?(rawValue: String) {
        switch rawValue {
        case "unknown", "UNKNOWN", "Unknown":
            self = .unknown
        case "user-cancelled", "USER_CANCELLED", "UserCancelled":
            self = .userCancelled
        case "user-error", "USER_ERROR", "UserError":
            self = .userError
        case "item-unavailable", "ITEM_UNAVAILABLE", "ItemUnavailable":
            self = .itemUnavailable
        case "remote-error", "REMOTE_ERROR", "RemoteError":
            self = .remoteError
        case "network-error", "NETWORK_ERROR", "NetworkError":
            self = .networkError
        case "service-error", "SERVICE_ERROR", "ServiceError":
            self = .serviceError
        case "purchase-verification-failed", "PURCHASE_VERIFICATION_FAILED", "PurchaseVerificationFailed":
            self = .purchaseVerificationFailed
        case "purchase-verification-finished", "PURCHASE_VERIFICATION_FINISHED", "PurchaseVerificationFinished":
            self = .purchaseVerificationFinished
        case "purchase-verification-finish-failed", "PURCHASE_VERIFICATION_FINISH_FAILED", "PurchaseVerificationFinishFailed":
            self = .purchaseVerificationFinishFailed
        case "not-prepared", "NOT_PREPARED", "NotPrepared":
            self = .notPrepared
        case "not-ended", "NOT_ENDED", "NotEnded":
            self = .notEnded
        case "already-owned", "ALREADY_OWNED", "AlreadyOwned":
            self = .alreadyOwned
        case "developer-error", "DEVELOPER_ERROR", "DeveloperError":
            self = .developerError
        case "billing-response-json-parse-error", "BILLING_RESPONSE_JSON_PARSE_ERROR", "BillingResponseJsonParseError":
            self = .billingResponseJsonParseError
        case "deferred-payment", "DEFERRED_PAYMENT", "DeferredPayment":
            self = .deferredPayment
        case "interrupted", "INTERRUPTED", "Interrupted":
            self = .interrupted
        case "iap-not-available", "IAP_NOT_AVAILABLE", "IapNotAvailable":
            self = .iapNotAvailable
        case "purchase-error", "PURCHASE_ERROR", "PurchaseError":
            self = .purchaseError
        case "sync-error", "SYNC_ERROR", "SyncError":
            self = .syncError
        case "transaction-validation-failed", "TRANSACTION_VALIDATION_FAILED", "TransactionValidationFailed":
            self = .transactionValidationFailed
        case "activity-unavailable", "ACTIVITY_UNAVAILABLE", "ActivityUnavailable":
            self = .activityUnavailable
        case "already-prepared", "ALREADY_PREPARED", "AlreadyPrepared":
            self = .alreadyPrepared
        case "pending", "PENDING", "Pending":
            self = .pending
        case "connection-closed", "CONNECTION_CLOSED", "ConnectionClosed":
            self = .connectionClosed
        case "init-connection", "INIT_CONNECTION", "InitConnection":
            self = .initConnection
        case "service-disconnected", "SERVICE_DISCONNECTED", "ServiceDisconnected":
            self = .serviceDisconnected
        case "service-timeout", "SERVICE_TIMEOUT", "ServiceTimeout":
            self = .serviceTimeout
        case "query-product", "QUERY_PRODUCT", "QueryProduct":
            self = .queryProduct
        case "sku-not-found", "SKU_NOT_FOUND", "SkuNotFound":
            self = .skuNotFound
        case "sku-offer-mismatch", "SKU_OFFER_MISMATCH", "SkuOfferMismatch":
            self = .skuOfferMismatch
        case "item-not-owned", "ITEM_NOT_OWNED", "ItemNotOwned":
            self = .itemNotOwned
        case "billing-unavailable", "BILLING_UNAVAILABLE", "BillingUnavailable":
            self = .billingUnavailable
        case "feature-not-supported", "FEATURE_NOT_SUPPORTED", "FeatureNotSupported":
            self = .featureNotSupported
        case "empty-sku-list", "EMPTY_SKU_LIST", "EmptySkuList":
            self = .emptySkuList
        case "duplicate-purchase", "DUPLICATE_PURCHASE", "DuplicatePurchase":
            self = .duplicatePurchase
        case "purchase-in-progress", "PURCHASE_IN_PROGRESS", "PurchaseInProgress":
            self = .purchaseInProgress
        default:
            return nil
        }
    }

    /// Unrecognized wire values decode as `.unknown`.
    public init(from decoder: Decoder) throws {
        self = Self(rawValue: try decoder.singleValueContainer().decode(String.self)) ?? .unknown
    }
}

/// Launch mode for external link flow (Android)
/// Determines how the external URL is launched
/// Introduced in Google Play Billing Library 8.2.0. External Offer and External Content Link
/// integrations require 8.2.1+ and fresh details immediately before every redirect session.
public enum ExternalLinkLaunchModeAndroid: String, Codable, CaseIterable {
    /// Unspecified launch mode. Do not use.
    case unspecified = "unspecified"
    /// Play will launch the URL in an external browser or eligible app
    case launchInExternalBrowserOrApp = "launch-in-external-browser-or-app"
    /// Play will not launch the URL. The app handles launching the URL after Play returns control.
    case callerWillLaunchLink = "caller-will-launch-link"

    public init?(rawValue: String) {
        switch rawValue {
        case "unspecified", "UNSPECIFIED":
            self = .unspecified
        case "launch-in-external-browser-or-app", "LAUNCH_IN_EXTERNAL_BROWSER_OR_APP":
            self = .launchInExternalBrowserOrApp
        case "caller-will-launch-link", "CALLER_WILL_LAUNCH_LINK":
            self = .callerWillLaunchLink
        default:
            return nil
        }
    }
}

/// Link type for external link flow (Android)
/// Specifies the type of external link destination
/// Available in Google Play Billing Library 8.2.0+
public enum ExternalLinkTypeAndroid: String, Codable, CaseIterable {
    /// Unspecified link type. Do not use.
    case unspecified = "unspecified"
    /// The link will direct users to a digital content offer
    case linkToDigitalContentOffer = "link-to-digital-content-offer"
    /// The link will direct users to download an app
    case linkToAppDownload = "link-to-app-download"

    public init?(rawValue: String) {
        switch rawValue {
        case "unspecified", "UNSPECIFIED":
            self = .unspecified
        case "link-to-digital-content-offer", "LINK_TO_DIGITAL_CONTENT_OFFER":
            self = .linkToDigitalContentOffer
        case "link-to-app-download", "LINK_TO_APP_DOWNLOAD":
            self = .linkToAppDownload
        default:
            return nil
        }
    }
}

/// Notice types for ExternalPurchaseCustomLink (iOS 18.1+).
/// Determines the style of disclosure notice to display.
/// Reference: https://developer.apple.com/documentation/storekit/externalpurchasecustomlink/noticetype
public enum ExternalPurchaseCustomLinkNoticeTypeIOS: String, Codable, CaseIterable {
    /// Notice type indicating external purchases will be displayed in a browser
    /// or destination of the app's choice.
    case browser = "browser"

    public init?(rawValue: String) {
        switch rawValue {
        case "browser", "BROWSER", "Browser":
            self = .browser
        default:
            return nil
        }
    }
}

/// Token types for ExternalPurchaseCustomLink (iOS 18.1+).
/// Used to request different types of external purchase tokens for reporting to Apple.
/// Reference: https://developer.apple.com/documentation/storekit/externalpurchasecustomlink/token(for:)
public enum ExternalPurchaseCustomLinkTokenTypeIOS: String, Codable, CaseIterable {
    /// Acquisition reporting token for the EU custom link flow.
    case acquisition = "acquisition"
    /// Services reporting token for the EU custom link flow.
    case services = "services"
    /// Token for an in-app payment provider in Japan (iOS 26.4+) and Brazil (iOS 26.5+).
    /// Available in OpenIAP 1.4.0 / openiap-apple 4.1.0.
    case inApp = "in-app"
    /// Token for a payment on the developer's website in Japan (iOS 26.4+) and Brazil (iOS 26.5+).
    /// Available in OpenIAP 1.4.0 / openiap-apple 4.1.0.
    case linkOut = "link-out"

    public init?(rawValue: String) {
        switch rawValue {
        case "acquisition", "ACQUISITION", "Acquisition":
            self = .acquisition
        case "services", "SERVICES", "Services":
            self = .services
        case "in-app", "IN_APP", "InApp":
            self = .inApp
        case "link-out", "LINK_OUT", "LinkOut":
            self = .linkOut
        default:
            return nil
        }
    }
}

/// Outcome of openExternalPurchaseLink.
/// Available in Client Protocol 1.5.0 / openiap-apple 4.2.0 / openiap-google 4.2.0.
public enum ExternalPurchaseLinkStatus: String, Codable, CaseIterable {
    /// The user continued past the store disclosure and the link was opened
    case opened = "opened"
    /// The user dismissed the store disclosure; nothing was opened
    case cancelled = "cancelled"
    /// The store program is not enabled or the user is not eligible; nothing was shown
    case unavailable = "unavailable"

    public init?(rawValue: String) {
        switch rawValue {
        case "opened", "OPENED", "Opened":
            self = .opened
        case "cancelled", "CANCELLED", "Cancelled":
            self = .cancelled
        case "unavailable", "UNAVAILABLE", "Unavailable":
            self = .unavailable
        default:
            return nil
        }
    }
}

/// User actions on external purchase notice sheet (iOS 17.4+)
public enum ExternalPurchaseNoticeAction: String, Codable, CaseIterable {
    /// User chose to continue to external purchase
    case `continue` = "continue"
    /// User dismissed the notice sheet
    case dismissed = "dismissed"

    public init?(rawValue: String) {
        switch rawValue {
        case "continue", "CONTINUE", "Continue":
            self = .`continue`
        case "dismissed", "DISMISSED", "Dismissed":
            self = .dismissed
        default:
            return nil
        }
    }
}

public enum IapEvent: String, Codable, CaseIterable {
    case purchaseUpdated = "purchase-updated"
    case purchaseError = "purchase-error"
    case promotedProductIos = "promoted-product-ios"
    case userChoiceBillingAndroid = "user-choice-billing-android"
    /// Fired for External Payments (8.3.0+) and Google-rendered Billing Choice
    /// developer billing selections on Android. Billing Choice is available in
    /// OpenIAP 2.1.0 / openiap-google 2.3.0 (requires Play Billing 9.1.0+).
    case developerProvidedBillingAndroid = "developer-provided-billing-android"
    /// Fired when a subscription enters a billing-issue state that requires user attention.
    /// A StoreKit billing-retry subscription may no longer be a current entitlement.
    /// Cross-platform unification of StoreKit 2 Message.billingIssue (iOS 16.4+,
    /// Mac Catalyst 16.4+, visionOS 1.0+) and
    /// Play Billing 8.1+ isSuspended. NOT emitted by Amazon Appstore or the Horizon
    /// flavor, whose Billing Compatibility SDK implements only Play Billing 7.0.
    case subscriptionBillingIssue = "subscription-billing-issue"

    public init?(rawValue: String) {
        switch rawValue {
        case "purchase-updated", "PURCHASE_UPDATED", "PurchaseUpdated":
            self = .purchaseUpdated
        case "purchase-error", "PURCHASE_ERROR", "PurchaseError":
            self = .purchaseError
        case "promoted-product-ios", "PROMOTED_PRODUCT_IOS", "PromotedProductIOS":
            self = .promotedProductIos
        case "user-choice-billing-android", "USER_CHOICE_BILLING_ANDROID", "UserChoiceBillingAndroid":
            self = .userChoiceBillingAndroid
        case "developer-provided-billing-android", "DEVELOPER_PROVIDED_BILLING_ANDROID", "DeveloperProvidedBillingAndroid":
            self = .developerProvidedBillingAndroid
        case "subscription-billing-issue", "SUBSCRIPTION_BILLING_ISSUE", "SubscriptionBillingIssue":
            self = .subscriptionBillingIssue
        default:
            return nil
        }
    }
}

/// Serialization format of a public IAPKit product client payload.
public enum IapkitClientPayloadFormat: String, Codable, CaseIterable {
    case toml = "toml"
    case json = "json"
    case text = "text"

    public init?(rawValue: String) {
        switch rawValue {
        case "toml", "TOML", "Toml":
            self = .toml
        case "json", "JSON", "Json":
            self = .json
        case "text", "TEXT", "Text":
            self = .text
        default:
            return nil
        }
    }
}

/// Unified purchase states from IAPKit verification response.
public enum IapkitPurchaseState: String, Codable, CaseIterable {
    /// User is entitled to the product (purchase is complete and active).
    case entitled = "entitled"
    /// Receipt is valid but still needs server acknowledgment.
    case pendingAcknowledgment = "pending-acknowledgment"
    /// Purchase is in progress or awaiting confirmation.
    case pending = "pending"
    /// Purchase was cancelled or refunded.
    case canceled = "canceled"
    /// Subscription or entitlement has expired.
    case expired = "expired"
    /// Consumable purchase is ready to be fulfilled.
    case readyToConsume = "ready-to-consume"
    /// Consumable item has been fulfilled/consumed.
    case consumed = "consumed"
    /// Purchase state could not be determined.
    case unknown = "unknown"
    /// Purchase receipt is not authentic (fraudulent or tampered).
    case inauthentic = "inauthentic"

    public init?(rawValue: String) {
        switch rawValue {
        case "entitled", "ENTITLED":
            self = .entitled
        case "pending-acknowledgment", "PENDING_ACKNOWLEDGMENT":
            self = .pendingAcknowledgment
        case "pending", "PENDING":
            self = .pending
        case "canceled", "CANCELED":
            self = .canceled
        case "expired", "EXPIRED":
            self = .expired
        case "ready-to-consume", "READY_TO_CONSUME":
            self = .readyToConsume
        case "consumed", "CONSUMED":
            self = .consumed
        case "unknown", "UNKNOWN":
            self = .unknown
        case "inauthentic", "INAUTHENTIC":
            self = .inauthentic
        default:
            return nil
        }
    }

    /// Unrecognized wire values decode as `.unknown`.
    public init(from decoder: Decoder) throws {
        self = Self(rawValue: try decoder.singleValueContainer().decode(String.self)) ?? .unknown
    }
}

/// The purchase API family that produced a value, not the device's operating
/// system. Who charged the buyer is the `store`.
/// IOS covers every Apple platform and Android every Android store. Web is the
/// app's own hosted checkout with a payment provider such as Stripe or Paddle,
/// used where no app store bills: a browser, Linux, and desktop apps you
/// distribute yourself, Windows included. Windows is the Microsoft Store, for a
/// Windows app the Store distributes.
/// Web and Windows are available in Client Protocol 2.0.0.
public enum IapPlatform: String, Codable, CaseIterable {
    case ios = "ios"
    case android = "android"
    case web = "web"
    case windows = "windows"

    public init?(rawValue: String) {
        switch rawValue {
        case "ios", "IOS":
            self = .ios
        case "android", "ANDROID", "Android":
            self = .android
        case "web", "WEB", "Web":
            self = .web
        case "windows", "WINDOWS", "Windows":
            self = .windows
        default:
            return nil
        }
    }
}

/// Store discriminator. A store this repository ships has a case; any other provider is Unknown with its own storeId.
/// Microsoft, Stripe, and Paddle are available in Client Protocol 2.0.0.
public enum IapStore: String, Codable, CaseIterable {
    case unknown = "unknown"
    case apple = "apple"
    case google = "google"
    case horizon = "horizon"
    case amazon = "amazon"
    case microsoft = "microsoft"
    case stripe = "stripe"
    case paddle = "paddle"

    public init?(rawValue: String) {
        switch rawValue {
        case "unknown", "UNKNOWN", "Unknown":
            self = .unknown
        case "apple", "APPLE", "Apple":
            self = .apple
        case "google", "GOOGLE", "Google":
            self = .google
        case "horizon", "HORIZON", "Horizon":
            self = .horizon
        case "amazon", "AMAZON", "Amazon":
            self = .amazon
        case "microsoft", "MICROSOFT", "Microsoft":
            self = .microsoft
        case "stripe", "STRIPE", "Stripe":
            self = .stripe
        case "paddle", "PADDLE", "Paddle":
            self = .paddle
        default:
            return nil
        }
    }

    /// Unrecognized wire values decode as `.unknown`.
    public init(from decoder: Decoder) throws {
        self = Self(rawValue: try decoder.singleValueContainer().decode(String.self)) ?? .unknown
    }
}

/// High-level in-app message category (Android)
/// Available in OpenIAP 2.1.0 / openiap-google 2.3.0
/// (upstream API available since Play Billing 4.1.0).
public enum InAppMessageCategoryAndroid: String, Codable, CaseIterable {
    /// Unknown in-app message category.
    case unknownInAppMessageCategoryId = "unknown-in-app-message-category-id"
    /// Transactional billing messages, such as payment issues or pending price-change confirmations.
    case transactional = "transactional"

    public init?(rawValue: String) {
        switch rawValue {
        case "unknown-in-app-message-category-id", "UNKNOWN_IN_APP_MESSAGE_CATEGORY_ID":
            self = .unknownInAppMessageCategoryId
        case "transactional", "TRANSACTIONAL":
            self = .transactional
        default:
            return nil
        }
    }

    /// Unrecognized wire values decode as `.unknownInAppMessageCategoryId`.
    public init(from decoder: Decoder) throws {
        self = Self(rawValue: try decoder.singleValueContainer().decode(String.self)) ?? .unknownInAppMessageCategoryId
    }
}

/// Response code from Play billing in-app messages (Android)
/// Available in OpenIAP 2.1.0 / openiap-google 2.3.0
/// (upstream API available since Play Billing 4.1.0).
public enum InAppMessageResponseCodeAndroid: String, Codable, CaseIterable {
    /// Flow finished and no developer action is needed.
    case noActionNeeded = "no-action-needed"
    /// Subscription status changed and the purchase token should be checked.
    case subscriptionStatusUpdated = "subscription-status-updated"

    public init?(rawValue: String) {
        switch rawValue {
        case "no-action-needed", "NO_ACTION_NEEDED":
            self = .noActionNeeded
        case "subscription-status-updated", "SUBSCRIPTION_STATUS_UPDATED":
            self = .subscriptionStatusUpdated
        default:
            return nil
        }
    }
}

/// Payment mode for subscription offers.
/// Determines how the user pays during the offer period.
public enum PaymentMode: String, Codable, CaseIterable {
    /// Free trial period - no charge during offer
    case freeTrial = "free-trial"
    /// Pay each period at reduced price
    case payAsYouGo = "pay-as-you-go"
    /// Pay full discounted amount upfront
    case payUpFront = "pay-up-front"
    /// Unknown or unspecified payment mode
    case unknown = "unknown"

    public init?(rawValue: String) {
        switch rawValue {
        case "free-trial", "FREE_TRIAL", "FreeTrial":
            self = .freeTrial
        case "pay-as-you-go", "PAY_AS_YOU_GO", "PayAsYouGo":
            self = .payAsYouGo
        case "pay-up-front", "PAY_UP_FRONT", "PayUpFront":
            self = .payUpFront
        case "unknown", "UNKNOWN", "Unknown":
            self = .unknown
        default:
            return nil
        }
    }

    /// Unrecognized wire values decode as `.unknown`.
    public init(from decoder: Decoder) throws {
        self = Self(rawValue: try decoder.singleValueContainer().decode(String.self)) ?? .unknown
    }
}

public enum PaymentModeIOS: String, Codable, CaseIterable {
    case empty = "empty"
    case freeTrial = "free-trial"
    case payAsYouGo = "pay-as-you-go"
    case payUpFront = "pay-up-front"

    public init?(rawValue: String) {
        switch rawValue {
        case "empty", "EMPTY", "Empty":
            self = .empty
        case "free-trial", "FREE_TRIAL", "FreeTrial":
            self = .freeTrial
        case "pay-as-you-go", "PAY_AS_YOU_GO", "PayAsYouGo":
            self = .payAsYouGo
        case "pay-up-front", "PAY_UP_FRONT", "PayUpFront":
            self = .payUpFront
        default:
            return nil
        }
    }
}

public enum ProductQueryType: String, Codable, CaseIterable {
    case inApp = "in-app"
    case subs = "subs"
    case all = "all"

    public init?(rawValue: String) {
        switch rawValue {
        case "in-app", "IN_APP", "InApp":
            self = .inApp
        case "subs", "SUBS", "Subs":
            self = .subs
        case "all", "ALL", "All":
            self = .all
        default:
            return nil
        }
    }
}

/// Status code for individual products returned from queryProductDetailsAsync (Android)
/// Prior to 8.0, products that couldn't be fetched were simply not returned.
/// With 8.0+, these products are returned with a status code explaining why.
/// Available in Google Play Billing Library 8.0.0+
public enum ProductStatusAndroid: String, Codable, CaseIterable {
    /// Product was successfully fetched
    case ok = "ok"
    /// Product not found - the SKU doesn't exist in the Play Console
    case notFound = "not-found"
    /// No offers available for the user - product exists but user is not eligible for any offers
    case noOffersAvailable = "no-offers-available"
    /// Unknown error occurred while fetching the product
    case unknown = "unknown"

    public init?(rawValue: String) {
        switch rawValue {
        case "ok", "OK":
            self = .ok
        case "not-found", "NOT_FOUND":
            self = .notFound
        case "no-offers-available", "NO_OFFERS_AVAILABLE":
            self = .noOffersAvailable
        case "unknown", "UNKNOWN":
            self = .unknown
        default:
            return nil
        }
    }

    /// Unrecognized wire values decode as `.unknown`.
    public init(from decoder: Decoder) throws {
        self = Self(rawValue: try decoder.singleValueContainer().decode(String.self)) ?? .unknown
    }
}

public enum ProductType: String, Codable, CaseIterable {
    case inApp = "in-app"
    case subs = "subs"

    public init?(rawValue: String) {
        switch rawValue {
        case "in-app", "IN_APP", "InApp":
            self = .inApp
        case "subs", "SUBS", "Subs":
            self = .subs
        default:
            return nil
        }
    }
}

public enum ProductTypeIOS: String, Codable, CaseIterable {
    case consumable = "consumable"
    case nonConsumable = "non-consumable"
    case autoRenewableSubscription = "auto-renewable-subscription"
    case nonRenewingSubscription = "non-renewing-subscription"
    /// A group of independently purchasable subscriptions sold together (Apple 27+).
    case subscriptionBundle = "subscription-bundle"
    /// A group of subscriptions that are available only as one suite (Apple 27+).
    case subscriptionSuite = "subscription-suite"

    public init?(rawValue: String) {
        switch rawValue {
        case "consumable", "CONSUMABLE", "Consumable":
            self = .consumable
        case "non-consumable", "NON_CONSUMABLE", "NonConsumable":
            self = .nonConsumable
        case "auto-renewable-subscription", "AUTO_RENEWABLE_SUBSCRIPTION", "AutoRenewableSubscription":
            self = .autoRenewableSubscription
        case "non-renewing-subscription", "NON_RENEWING_SUBSCRIPTION", "NonRenewingSubscription":
            self = .nonRenewingSubscription
        case "subscription-bundle", "SUBSCRIPTION_BUNDLE", "SubscriptionBundle":
            self = .subscriptionBundle
        case "subscription-suite", "SUBSCRIPTION_SUITE", "SubscriptionSuite":
            self = .subscriptionSuite
        default:
            return nil
        }
    }
}

public enum PurchaseState: String, Codable, CaseIterable {
    case pending = "pending"
    case purchased = "purchased"
    case unknown = "unknown"

    public init?(rawValue: String) {
        switch rawValue {
        case "pending", "PENDING", "Pending":
            self = .pending
        case "purchased", "PURCHASED", "Purchased":
            self = .purchased
        case "unknown", "UNKNOWN", "Unknown":
            self = .unknown
        default:
            return nil
        }
    }

    /// Unrecognized wire values decode as `.unknown`.
    public init(from decoder: Decoder) throws {
        self = Self(rawValue: try decoder.singleValueContainer().decode(String.self)) ?? .unknown
    }
}

public enum PurchaseVerificationProvider: String, Codable, CaseIterable {
    case iapkit = "iapkit"

    public init?(rawValue: String) {
        switch rawValue {
        case "iapkit", "IAPKIT", "Iapkit":
            self = .iapkit
        default:
            return nil
        }
    }
}

/// Sub-response codes for more granular purchase error information (Android)
/// Available in Google Play Billing Library 8.0.0+
public enum SubResponseCodeAndroid: String, Codable, CaseIterable {
    /// No specific sub-response code applies
    case noApplicableSubResponseCode = "no-applicable-sub-response-code"
    /// User's payment method has insufficient funds
    case paymentDeclinedDueToInsufficientFunds = "payment-declined-due-to-insufficient-funds"
    /// User doesn't meet subscription offer eligibility requirements
    case userIneligible = "user-ineligible"

    public init?(rawValue: String) {
        switch rawValue {
        case "no-applicable-sub-response-code", "NO_APPLICABLE_SUB_RESPONSE_CODE":
            self = .noApplicableSubResponseCode
        case "payment-declined-due-to-insufficient-funds", "PAYMENT_DECLINED_DUE_TO_INSUFFICIENT_FUNDS":
            self = .paymentDeclinedDueToInsufficientFunds
        case "user-ineligible", "USER_INELIGIBLE":
            self = .userIneligible
        default:
            return nil
        }
    }
}

public enum SubscriptionBillingPlanTypeIOS: String, Codable, CaseIterable {
    /// Unknown or unsupported billing plan type.
    case unknown = "unknown"
    /// Monthly billing with a 12-month commitment.
    case monthly = "monthly"
    /// Up-front billing for the full subscription period.
    case upFront = "up-front"

    public init?(rawValue: String) {
        switch rawValue {
        case "unknown", "UNKNOWN", "Unknown":
            self = .unknown
        case "monthly", "MONTHLY", "Monthly":
            self = .monthly
        case "up-front", "UP_FRONT", "UpFront":
            self = .upFront
        default:
            return nil
        }
    }

    /// Unrecognized wire values decode as `.unknown`.
    public init(from decoder: Decoder) throws {
        self = Self(rawValue: try decoder.singleValueContainer().decode(String.self)) ?? .unknown
    }
}

public enum SubscriptionOfferTypeIOS: String, Codable, CaseIterable {
    case introductory = "introductory"
    case promotional = "promotional"
    /// Win-back offer type (iOS 18+)
    /// Used to re-engage churned subscribers with a discount or free trial.
    case winBack = "win-back"

    public init?(rawValue: String) {
        switch rawValue {
        case "introductory", "INTRODUCTORY", "Introductory":
            self = .introductory
        case "promotional", "PROMOTIONAL", "Promotional":
            self = .promotional
        case "win-back", "WIN_BACK", "WinBack":
            self = .winBack
        default:
            return nil
        }
    }
}

public enum SubscriptionPeriodIOS: String, Codable, CaseIterable {
    case day = "day"
    case week = "week"
    case month = "month"
    case year = "year"
    case empty = "empty"

    public init?(rawValue: String) {
        switch rawValue {
        case "day", "DAY", "Day":
            self = .day
        case "week", "WEEK", "Week":
            self = .week
        case "month", "MONTH", "Month":
            self = .month
        case "year", "YEAR", "Year":
            self = .year
        case "empty", "EMPTY", "Empty":
            self = .empty
        default:
            return nil
        }
    }
}

/// Subscription period unit for cross-platform use.
public enum SubscriptionPeriodUnit: String, Codable, CaseIterable {
    case day = "day"
    case week = "week"
    case month = "month"
    case year = "year"
    case unknown = "unknown"

    public init?(rawValue: String) {
        switch rawValue {
        case "day", "DAY", "Day":
            self = .day
        case "week", "WEEK", "Week":
            self = .week
        case "month", "MONTH", "Month":
            self = .month
        case "year", "YEAR", "Year":
            self = .year
        case "unknown", "UNKNOWN", "Unknown":
            self = .unknown
        default:
            return nil
        }
    }

    /// Unrecognized wire values decode as `.unknown`.
    public init(from decoder: Decoder) throws {
        self = Self(rawValue: try decoder.singleValueContainer().decode(String.self)) ?? .unknown
    }
}

/// Replacement mode for subscription changes (Android)
/// These modes determine how the subscription replacement affects billing.
/// Available in Google Play Billing Library 8.1.0+
public enum SubscriptionReplacementModeAndroid: String, Codable, CaseIterable {
    /// Unknown replacement mode. Do not use.
    case unknownReplacementMode = "unknown-replacement-mode"
    /// Replacement takes effect immediately, and the new expiration time will be prorated.
    case withTimeProration = "with-time-proration"
    /// Replacement takes effect immediately, and the billing cycle remains the same.
    case chargeProratedPrice = "charge-prorated-price"
    /// Replacement takes effect immediately, and the user is charged full price immediately.
    case chargeFullPrice = "charge-full-price"
    /// Replacement takes effect immediately, and the new price is charged at the next renewal.
    case withoutProration = "without-proration"
    /// Replacement takes effect when the old plan expires, and the new price is charged then.
    case deferred = "deferred"
    /// Keep the existing payment schedule unchanged for the item (8.1.0+)
    case keepExisting = "keep-existing"

    public init?(rawValue: String) {
        switch rawValue {
        case "unknown-replacement-mode", "UNKNOWN_REPLACEMENT_MODE":
            self = .unknownReplacementMode
        case "with-time-proration", "WITH_TIME_PRORATION":
            self = .withTimeProration
        case "charge-prorated-price", "CHARGE_PRORATED_PRICE":
            self = .chargeProratedPrice
        case "charge-full-price", "CHARGE_FULL_PRICE":
            self = .chargeFullPrice
        case "without-proration", "WITHOUT_PRORATION":
            self = .withoutProration
        case "deferred", "DEFERRED":
            self = .deferred
        case "keep-existing", "KEEP_EXISTING":
            self = .keepExisting
        default:
            return nil
        }
    }

    /// Unrecognized wire values decode as `.unknownReplacementMode`.
    public init(from decoder: Decoder) throws {
        self = Self(rawValue: try decoder.singleValueContainer().decode(String.self)) ?? .unknownReplacementMode
    }
}

// MARK: - Interfaces

public protocol ProductCommon: Codable {
    var currency: String { get }
    var debugDescription: String? { get }
    var description: String { get }
    var displayName: String? { get }
    var displayPrice: String { get }
    var id: String { get }
    var platform: IapPlatform { get }
    var price: Double? { get }
    var title: String { get }
    var type: ProductType { get }
}

public protocol PurchaseCommon: Codable {
    /// The current plan identifier. This is:
    /// - On Android: the basePlanId (e.g., "premium", "premium-year")
    /// - On iOS: the productId (e.g., "com.example.premium_monthly", "com.example.premium_yearly")
    /// - On web: the productId; null for a one-time purchase
    /// - On Windows: always null; use productId
    /// This provides a unified way to identify which specific plan/tier the user is subscribed to.
    var currentPlanId: String? { get }
    var id: String { get }
    var ids: [String]? { get }
    /// Legacy Boolean renewal hint; it cannot represent unknown. Use nullable platform renewal metadata or backend status for renewal decisions.
    var isAutoRenewing: Bool { get }
    var productId: String { get }
    var purchaseState: PurchaseState { get }
    /// Unified purchase token: iOS JWS, Android purchaseToken, Stripe Checkout Session id, or Paddle transaction id. Always null for the Microsoft Store.
    var purchaseToken: String? { get }
    var quantity: Int { get }
    /// Store where purchase was made
    var store: IapStore { get }
    /// Stable store id: apple, play, horizon, amazon, microsoft, a hosted-checkout provider such as stripe or paddle, or a community provider id.
    var storeId: String { get }
    /// Unix timestamp in milliseconds since January 1, 1970 UTC.
    var transactionDate: Double { get }
}

/// Validity shared by every store-specific purchase verification result.
public protocol VerifyPurchaseResultCommon: Codable {
    /// Whether the purchase is valid, without inspecting the concrete result variant.
    var isValid: Bool { get }
}

// MARK: - Objects

public struct ActiveSubscription: Codable {
    /// Store-reported automatic-renewal status; null when unavailable. This is not proof of entitlement.
    public var autoRenewingAndroid: Bool? = nil
    public var basePlanIdAndroid: String? = nil
    /// The current plan identifier. This is:
    /// - On Android: the basePlanId (e.g., "premium", "premium-year")
    /// - On iOS: the productId (e.g., "com.example.premium_monthly", "com.example.premium_yearly")
    /// - On web and Windows: the productId
    /// This provides a unified way to identify which specific plan/tier the user is subscribed to.
    public var currentPlanId: String? = nil
    public var daysUntilExpirationIOS: Double? = nil
    public var environmentIOS: String? = nil
    /// Payment provider environment, such as "sandbox" or "production". Hosted checkout only.
    /// Available in Client Protocol 2.0.0.
    public var environmentWeb: String? = nil
    public var expirationDateIOS: Double? = nil
    /// End of the paid period, in Unix milliseconds. Hosted checkout only.
    /// Available in Client Protocol 2.0.0.
    public var expirationDateWeb: Double? = nil
    /// When the Store license expires, in Unix milliseconds. Microsoft Store only.
    /// Available in Client Protocol 2.0.0.
    public var expirationDateWindows: Double? = nil
    public var isActive: Bool
    /// Plan that replaces the current one at the next renewal; null when none is scheduled. Hosted checkout only.
    /// Available in Client Protocol 2.0.0.
    public var pendingProductIdWeb: String? = nil
    public var productId: String
    public var purchaseToken: String? = nil
    /// Required for subscription upgrade/downgrade on Android
    public var purchaseTokenAndroid: String? = nil
    /// Renewal information from StoreKit 2 (iOS only). Contains details about subscription renewal status,
    /// pending upgrades/downgrades, and auto-renewal preferences.
    public var renewalInfoIOS: RenewalInfoIOS? = nil
    /// Unix timestamp in milliseconds since January 1, 1970 UTC; 0 on Windows, where the Store reports no purchase time.
    public var transactionDate: Double
    /// The transaction id of the purchase behind the subscription. The Microsoft
    /// Store issues no transaction id, so a Windows subscription carries the id of
    /// its `PurchaseWindows`, the 12-character product Store ID.
    public var transactionId: String
    /// Whether the subscription renews at expirationDateWeb; false once it is set to cancel. Hosted checkout only.
    /// Available in Client Protocol 2.0.0.
    public var willRenewWeb: Bool? = nil

    public init(
        autoRenewingAndroid: Bool? = nil,
        basePlanIdAndroid: String? = nil,
        currentPlanId: String? = nil,
        daysUntilExpirationIOS: Double? = nil,
        environmentIOS: String? = nil,
        environmentWeb: String? = nil,
        expirationDateIOS: Double? = nil,
        expirationDateWeb: Double? = nil,
        expirationDateWindows: Double? = nil,
        isActive: Bool,
        pendingProductIdWeb: String? = nil,
        productId: String,
        purchaseToken: String? = nil,
        purchaseTokenAndroid: String? = nil,
        renewalInfoIOS: RenewalInfoIOS? = nil,
        transactionDate: Double,
        transactionId: String,
        willRenewWeb: Bool? = nil
    ) {
        self.autoRenewingAndroid = autoRenewingAndroid
        self.basePlanIdAndroid = basePlanIdAndroid
        self.currentPlanId = currentPlanId
        self.daysUntilExpirationIOS = daysUntilExpirationIOS
        self.environmentIOS = environmentIOS
        self.environmentWeb = environmentWeb
        self.expirationDateIOS = expirationDateIOS
        self.expirationDateWeb = expirationDateWeb
        self.expirationDateWindows = expirationDateWindows
        self.isActive = isActive
        self.pendingProductIdWeb = pendingProductIdWeb
        self.productId = productId
        self.purchaseToken = purchaseToken
        self.purchaseTokenAndroid = purchaseTokenAndroid
        self.renewalInfoIOS = renewalInfoIOS
        self.transactionDate = transactionDate
        self.transactionId = transactionId
        self.willRenewWeb = willRenewWeb
    }
}

/// Advanced Commerce metadata from a transaction (iOS 18.4+).
/// Contains item details, tax information, and refund data for purchases
/// made through the Advanced Commerce API using generic SKUs.
/// Only present for transactions that use the Advanced Commerce API.
public struct AdvancedCommerceInfoIOS: Codable {
    /// Optional description
    public var description: String? = nil
    /// Optional display name
    public var displayName: String? = nil
    /// Estimated tax amount (decimal string)
    public var estimatedTax: String? = nil
    /// The items purchased as part of this transaction
    public var items: [AdvancedCommerceItemIOS]
    /// Subscription period for this transaction.
    /// Available in OpenIAP 3.1.0 / openiap-apple 3.1.0
    /// (requires iOS 18.4+, macOS 15.4+, tvOS 18.4+, watchOS 11.4+,
    /// or visionOS 2.4+).
    public var period: SubscriptionPeriodValueIOS? = nil
    /// Request reference identifier for tracking
    public var requestReferenceId: String? = nil
    /// Tax code for the transaction
    public var taxCode: String? = nil
    /// Price excluding tax (decimal string)
    public var taxExclusivePrice: String? = nil
    /// Tax rate applied (decimal string)
    public var taxRate: String? = nil

    public init(
        description: String? = nil,
        displayName: String? = nil,
        estimatedTax: String? = nil,
        items: [AdvancedCommerceItemIOS],
        period: SubscriptionPeriodValueIOS? = nil,
        requestReferenceId: String? = nil,
        taxCode: String? = nil,
        taxExclusivePrice: String? = nil,
        taxRate: String? = nil
    ) {
        self.description = description
        self.displayName = displayName
        self.estimatedTax = estimatedTax
        self.items = items
        self.period = period
        self.requestReferenceId = requestReferenceId
        self.taxCode = taxCode
        self.taxExclusivePrice = taxExclusivePrice
        self.taxRate = taxRate
    }
}

/// Details of an Advanced Commerce item (iOS 18.4+).
public struct AdvancedCommerceItemDetailsIOS: Codable {
    /// JSON representation of the item details
    public var jsonRepresentation: String? = nil

    public init(
        jsonRepresentation: String? = nil
    ) {
        self.jsonRepresentation = jsonRepresentation
    }
}

/// An item purchased through the Advanced Commerce API (iOS 18.4+).
/// Represents a developer-defined product within a generic SKU transaction.
public struct AdvancedCommerceItemIOS: Codable {
    /// The item's detail information
    public var details: AdvancedCommerceItemDetailsIOS? = nil
    /// Refunds issued for this item, if any
    public var refunds: [AdvancedCommerceRefundIOS]? = nil
    /// Date access to this item was revoked (milliseconds since epoch)
    public var revocationDate: Double? = nil

    public init(
        details: AdvancedCommerceItemDetailsIOS? = nil,
        refunds: [AdvancedCommerceRefundIOS]? = nil,
        revocationDate: Double? = nil
    ) {
        self.details = details
        self.refunds = refunds
        self.revocationDate = revocationDate
    }
}

/// Refund information for an Advanced Commerce item (iOS 18.4+).
public struct AdvancedCommerceRefundIOS: Codable {
    /// JSON representation of the refund details
    public var jsonRepresentation: String? = nil

    public init(
        jsonRepresentation: String? = nil
    ) {
        self.jsonRepresentation = jsonRepresentation
    }
}

/// App acquisition evidence; unknown must never be treated as unlicensed.
public struct AppOwnershipVerificationResult: Codable {
    public var appTransactionIOS: AppTransaction? = nil
    /// Encrypted Play Integrity evidence; collecting it does not grant a license.
    public var integrityTokenAndroid: String? = nil
    public var reason: AppOwnershipVerificationReason? = nil
    /// Signed AppTransaction evidence for Apple backend verification.
    public var signedAppTransactionIOS: String? = nil
    public var status: AppOwnershipStatus
    public var storeId: String

    public init(
        appTransactionIOS: AppTransaction? = nil,
        integrityTokenAndroid: String? = nil,
        reason: AppOwnershipVerificationReason? = nil,
        signedAppTransactionIOS: String? = nil,
        status: AppOwnershipStatus,
        storeId: String
    ) {
        self.appTransactionIOS = appTransactionIOS
        self.integrityTokenAndroid = integrityTokenAndroid
        self.reason = reason
        self.signedAppTransactionIOS = signedAppTransactionIOS
        self.status = status
        self.storeId = storeId
    }
}

public struct AppTransaction: Codable {
    public var appId: Double
    public var appTransactionId: String? = nil
    public var appVersion: String
    public var appVersionId: Double
    public var bundleId: String
    public var deviceVerification: String
    public var deviceVerificationNonce: String
    public var environment: String
    public var originalAppVersion: String
    /// Original App Store platform raw value. Xcode 27 adds the back-deployed managed
    /// acquisition-platform value.
    public var originalPlatform: String? = nil
    public var originalPurchaseDate: Double
    public var preorderDate: Double? = nil
    /// Date the app-acquisition transaction was revoked (epoch milliseconds).
    /// Available through the Xcode 27 SDK and back-deployed to Apple 16+.
    public var revocationDate: Double? = nil
    public var signedDate: Double
    /// Store channel of the original app purchase: consumer, education, enterprise,
    /// or another future StoreKit value (Apple 27+).
    public var storeType: String? = nil

    public init(
        appId: Double,
        appTransactionId: String? = nil,
        appVersion: String,
        appVersionId: Double,
        bundleId: String,
        deviceVerification: String,
        deviceVerificationNonce: String,
        environment: String,
        originalAppVersion: String,
        originalPlatform: String? = nil,
        originalPurchaseDate: Double,
        preorderDate: Double? = nil,
        revocationDate: Double? = nil,
        signedDate: Double,
        storeType: String? = nil
    ) {
        self.appId = appId
        self.appTransactionId = appTransactionId
        self.appVersion = appVersion
        self.appVersionId = appVersionId
        self.bundleId = bundleId
        self.deviceVerification = deviceVerification
        self.deviceVerificationNonce = deviceVerificationNonce
        self.environment = environment
        self.originalAppVersion = originalAppVersion
        self.originalPlatform = originalPlatform
        self.originalPurchaseDate = originalPurchaseDate
        self.preorderDate = preorderDate
        self.revocationDate = revocationDate
        self.signedDate = signedDate
        self.storeType = storeType
    }
}

/// Display information for developer-rendered Billing Choice screens (Android)
/// Available in OpenIAP 2.1.0 / openiap-google 2.3.0 (requires Play Billing 9.1.0+).
public struct BillingChoiceInfoAndroid: Codable {
    /// URL for the Play Billing choice image matching the requested layout.
    public var playBillingChoiceImageUrl: String
    /// Play Loyalty information for the user.
    public var playBillingLoyaltyInfo: String? = nil

    public init(
        playBillingChoiceImageUrl: String,
        playBillingLoyaltyInfo: String? = nil
    ) {
        self.playBillingChoiceImageUrl = playBillingChoiceImageUrl
        self.playBillingLoyaltyInfo = playBillingLoyaltyInfo
    }
}

/// Result of checking billing program availability (Android)
/// Available in Google Play Billing Library 8.2.0+
public struct BillingProgramAvailabilityResultAndroid: Codable {
    /// The billing program that was checked
    public var billingProgram: BillingProgramAndroid
    /// Billing Choice screen renderer. Populated only for available BILLING_CHOICE results.
    /// Available in OpenIAP 2.1.0 / openiap-google 2.3.0.
    public var choiceScreenType: BillingChoiceScreenTypeAndroid? = nil
    /// Whether the billing program is available for the user
    public var isAvailable: Bool
    /// Whether external-link payment is available for Billing Choice.
    /// Populated only for available BILLING_CHOICE results.
    /// Available in OpenIAP 2.1.0 / openiap-google 2.3.0.
    public var isExternalLinkAvailable: Bool? = nil

    public init(
        billingProgram: BillingProgramAndroid,
        choiceScreenType: BillingChoiceScreenTypeAndroid? = nil,
        isAvailable: Bool,
        isExternalLinkAvailable: Bool? = nil
    ) {
        self.billingProgram = billingProgram
        self.choiceScreenType = choiceScreenType
        self.isAvailable = isAvailable
        self.isExternalLinkAvailable = isExternalLinkAvailable
    }
}

/// Reporting details for transactions made outside of Google Play Billing (Android)
/// Contains the external transaction token needed for reporting
/// Available in Google Play Billing Library 8.2.0+
public struct BillingProgramReportingDetailsAndroid: Codable {
    /// The billing program that the reporting details are associated with
    public var billingProgram: BillingProgramAndroid
    /// External transaction token used to report transactions made outside of Google Play Billing.
    /// Do not cache it for a later redirect session. For External Offer, the same token may report
    /// multiple purchases made during the session that generated it.
    public var externalTransactionToken: String

    public init(
        billingProgram: BillingProgramAndroid,
        externalTransactionToken: String
    ) {
        self.billingProgram = billingProgram
        self.externalTransactionToken = externalTransactionToken
    }
}

/// Extended billing result with sub-response code (Android)
/// Available in Google Play Billing Library 8.0.0+
public struct BillingResultAndroid: Codable {
    /// Debug message from the billing library
    public var debugMessage: String? = nil
    /// The response code from the billing operation
    public var responseCode: Int
    /// Sub-response code for more granular error information (8.0+).
    /// Provides additional context when responseCode indicates an error.
    public var subResponseCode: SubResponseCodeAndroid? = nil

    public init(
        debugMessage: String? = nil,
        responseCode: Int,
        subResponseCode: SubResponseCodeAndroid? = nil
    ) {
        self.debugMessage = debugMessage
        self.responseCode = responseCode
        self.subResponseCode = subResponseCode
    }
}

/// Metadata for one auto-renewable subscription included in an Apple
/// subscription bundle (Apple 27+).
public struct BundledSubscriptionIOS: Codable {
    public var description: String
    public var displayName: String
    public var displayPrice: String
    public var id: String
    public var isFamilyShareable: Bool
    public var price: Double
    public var subscriptionGroupDisplayName: String
    public var subscriptionGroupId: String
    public var subscriptionGroupLevel: Int

    public init(
        description: String,
        displayName: String,
        displayPrice: String,
        id: String,
        isFamilyShareable: Bool,
        price: Double,
        subscriptionGroupDisplayName: String,
        subscriptionGroupId: String,
        subscriptionGroupLevel: Int
    ) {
        self.description = description
        self.displayName = displayName
        self.displayPrice = displayPrice
        self.id = id
        self.isFamilyShareable = isFamilyShareable
        self.price = price
        self.subscriptionGroupDisplayName = subscriptionGroupDisplayName
        self.subscriptionGroupId = subscriptionGroupId
        self.subscriptionGroupLevel = subscriptionGroupLevel
    }
}

/// Details provided when user selects developer billing option (Android)
/// Received via DeveloperProvidedBillingListener callback
/// Available in Google Play Billing Library 8.3.0+
public struct DeveloperProvidedBillingDetailsAndroid: Codable {
    /// External transaction token used to report transactions made through developer billing.
    /// Nullable for flows such as external payments where no token is returned.
    public var externalTransactionToken: String? = nil
    /// URI to launch for an external-link Billing Choice flow, when provided by
    /// Google Play.
    public var linkUri: String? = nil
    /// Original external transaction ID when replacing a subscription that was
    /// purchased through developer billing.
    public var originalExternalTransactionId: String? = nil
    /// Products selected for the developer billing flow.
    public var products: [DeveloperProvidedBillingProductAndroid]

    public init(
        externalTransactionToken: String? = nil,
        linkUri: String? = nil,
        originalExternalTransactionId: String? = nil,
        products: [DeveloperProvidedBillingProductAndroid]
    ) {
        self.externalTransactionToken = externalTransactionToken
        self.linkUri = linkUri
        self.originalExternalTransactionId = originalExternalTransactionId
        self.products = products
    }
}

/// Product selected for developer-provided billing (Android 9.0+).
public struct DeveloperProvidedBillingProductAndroid: Codable {
    /// Product identifier.
    public var id: String
    /// Subscription offer token, when applicable.
    public var offerToken: String? = nil
    /// Google Play product type (in-app or subscription).
    public var type: ProductType

    public init(
        id: String,
        offerToken: String? = nil,
        type: ProductType
    ) {
        self.id = id
        self.offerToken = offerToken
        self.type = type
    }
}

/// Discount amount details for one-time purchase offers (Android)
/// Available in Google Play Billing Library 8.0+
public struct DiscountAmountAndroid: Codable {
    /// Discount amount in micro-units (1,000,000 = 1 unit of currency)
    public var discountAmountMicros: String
    /// Formatted discount amount with currency sign (e.g., "$4.99")
    public var formattedDiscountAmount: String

    public init(
        discountAmountMicros: String,
        formattedDiscountAmount: String
    ) {
        self.discountAmountMicros = discountAmountMicros
        self.formattedDiscountAmount = formattedDiscountAmount
    }
}

/// Discount display information for one-time purchase offers (Android)
/// Available in Google Play Billing Library 8.0+
public struct DiscountDisplayInfoAndroid: Codable {
    /// Absolute discount amount details
    /// Only returned for fixed amount discounts
    public var discountAmount: DiscountAmountAndroid? = nil
    /// Percentage discount (e.g., 33 for 33% off)
    /// Only returned for percentage-based discounts
    public var percentageDiscount: Int? = nil

    public init(
        discountAmount: DiscountAmountAndroid? = nil,
        percentageDiscount: Int? = nil
    ) {
        self.discountAmount = discountAmount
        self.percentageDiscount = percentageDiscount
    }
}

/// Standardized one-time product discount offer.
/// Provides a platform-neutral OpenIAP shape for Google Play one-time product
/// purchase options and offers.
///
/// Currently populated only on Android (Google Play Billing 8.0+).
/// iOS does not populate this type.
///
/// @see https://openiap.dev/docs/types/discount-offer
public struct DiscountOffer: Codable {
    /// Currency code (ISO 4217, e.g., "USD")
    public var currency: String
    /// [Android] Fixed discount amount in micro-units.
    /// Only present for fixed amount discounts.
    public var discountAmountMicrosAndroid: String? = nil
    /// Formatted display price string (e.g., "$4.99")
    public var displayPrice: String
    /// [Android] Formatted discount amount including its currency sign (e.g., "$5.00").
    public var formattedDiscountAmountAndroid: String? = nil
    /// [Android] Original full price in micro-units before discount.
    /// Divide by 1,000,000 to get the actual price.
    /// Use for displaying strikethrough original price.
    public var fullPriceMicrosAndroid: String? = nil
    /// Unique identifier for the offer.
    /// - iOS: Not applicable (one-time discounts not supported)
    /// - Android: offerId from the Google Play one-time purchase option
    public var id: String? = nil
    /// [Android] Limited quantity information.
    /// Contains maximumQuantity and remainingQuantity.
    public var limitedQuantityInfoAndroid: LimitedQuantityInfoAndroid? = nil
    /// [Android] List of tags associated with this offer.
    public var offerTagsAndroid: [String]? = nil
    /// [Android] Offer token required for purchase.
    /// Must be passed to requestPurchase() when purchasing with this offer.
    public var offerTokenAndroid: String? = nil
    /// [Android] Percentage discount (e.g., 33 for 33% off).
    /// Only present for percentage-based discounts.
    public var percentageDiscountAndroid: Int? = nil
    /// [Android] Pre-order details if this is a pre-order offer.
    /// Available in Google Play Billing Library 8.1.0+
    public var preorderDetailsAndroid: PreorderDetailsAndroid? = nil
    /// Numeric price value
    public var price: Double
    /// [Android] Purchase option ID for this offer.
    /// Used to identify which purchase option the user selected.
    /// Available in Google Play Billing Library 8.0+
    public var purchaseOptionIdAndroid: String? = nil
    /// [Android] Rental details if this is a rental offer.
    public var rentalDetailsAndroid: RentalDetailsAndroid? = nil
    /// Offer category. DiscountOffer currently represents Android one-time product
    /// offers and is populated as OneTime. Introductory and Promotional are used by
    /// SubscriptionOffer.
    public var type: DiscountOfferType
    /// [Android] Valid time window for the offer.
    /// Contains startTimeMillis and endTimeMillis.
    public var validTimeWindowAndroid: ValidTimeWindowAndroid? = nil

    public init(
        currency: String,
        discountAmountMicrosAndroid: String? = nil,
        displayPrice: String,
        formattedDiscountAmountAndroid: String? = nil,
        fullPriceMicrosAndroid: String? = nil,
        id: String? = nil,
        limitedQuantityInfoAndroid: LimitedQuantityInfoAndroid? = nil,
        offerTagsAndroid: [String]? = nil,
        offerTokenAndroid: String? = nil,
        percentageDiscountAndroid: Int? = nil,
        preorderDetailsAndroid: PreorderDetailsAndroid? = nil,
        price: Double,
        purchaseOptionIdAndroid: String? = nil,
        rentalDetailsAndroid: RentalDetailsAndroid? = nil,
        type: DiscountOfferType,
        validTimeWindowAndroid: ValidTimeWindowAndroid? = nil
    ) {
        self.currency = currency
        self.discountAmountMicrosAndroid = discountAmountMicrosAndroid
        self.displayPrice = displayPrice
        self.formattedDiscountAmountAndroid = formattedDiscountAmountAndroid
        self.fullPriceMicrosAndroid = fullPriceMicrosAndroid
        self.id = id
        self.limitedQuantityInfoAndroid = limitedQuantityInfoAndroid
        self.offerTagsAndroid = offerTagsAndroid
        self.offerTokenAndroid = offerTokenAndroid
        self.percentageDiscountAndroid = percentageDiscountAndroid
        self.preorderDetailsAndroid = preorderDetailsAndroid
        self.price = price
        self.purchaseOptionIdAndroid = purchaseOptionIdAndroid
        self.rentalDetailsAndroid = rentalDetailsAndroid
        self.type = type
        self.validTimeWindowAndroid = validTimeWindowAndroid
    }
}

public struct EntitlementIOS: Codable {
    public var jsonRepresentation: String
    public var sku: String
    public var transactionId: String

    public init(
        jsonRepresentation: String,
        sku: String,
        transactionId: String
    ) {
        self.jsonRepresentation = jsonRepresentation
        self.sku = sku
        self.transactionId = transactionId
    }
}

/// Result of showing ExternalPurchaseCustomLink notice (iOS 18.1+).
public struct ExternalPurchaseCustomLinkNoticeResultIOS: Codable {
    /// Whether the user chose to continue to external purchase
    public var continued: Bool
    /// Optional error message if the presentation failed
    public var error: String? = nil

    public init(
        continued: Bool,
        error: String? = nil
    ) {
        self.continued = continued
        self.error = error
    }
}

/// Result of requesting an ExternalPurchaseCustomLink token (iOS 18.1+).
public struct ExternalPurchaseCustomLinkTokenResultIOS: Codable {
    /// Optional error message if token retrieval failed
    public var error: String? = nil
    /// The external purchase token string.
    /// Report this token to Apple's External Purchase Server API.
    public var token: String? = nil

    public init(
        error: String? = nil,
        token: String? = nil
    ) {
        self.error = error
        self.token = token
    }
}

/// Result of openExternalPurchaseLink.
/// Available in Client Protocol 1.5.0 / openiap-apple 4.2.0 / openiap-google 4.2.0.
public struct ExternalPurchaseLinkResult: Codable {
    /// Platform that produced reportToken
    public var platform: IapPlatform
    /// Token to report from your server: Play's externalTransactionToken or Apple's
    /// external purchase token. Present only when status is Opened.
    public var reportToken: String? = nil
    /// What happened to the link
    public var status: ExternalPurchaseLinkStatus

    public init(
        platform: IapPlatform,
        reportToken: String? = nil,
        status: ExternalPurchaseLinkStatus
    ) {
        self.platform = platform
        self.reportToken = reportToken
        self.status = status
    }
}

/// Result of presenting an external purchase link
public struct ExternalPurchaseLinkResultIOS: Codable {
    /// Optional error message if the presentation failed
    public var error: String? = nil
    /// Whether the user completed the external purchase flow
    public var success: Bool

    public init(
        error: String? = nil,
        success: Bool
    ) {
        self.error = error
        self.success = success
    }
}

/// Result of presenting external purchase notice sheet (iOS 17.4+)
/// Returns the token when user continues to external purchase.
public struct ExternalPurchaseNoticeResultIOS: Codable {
    /// Optional error message if the presentation failed
    public var error: String? = nil
    /// External purchase token returned when user continues (iOS 17.4+).
    /// This token should be reported to Apple's External Purchase Server API.
    /// Only present when result is Continue.
    public var externalPurchaseToken: String? = nil
    /// Notice result indicating user action
    public var result: ExternalPurchaseNoticeAction

    public init(
        error: String? = nil,
        externalPurchaseToken: String? = nil,
        result: ExternalPurchaseNoticeAction
    ) {
        self.error = error
        self.externalPurchaseToken = externalPurchaseToken
        self.result = result
    }
}

public enum FetchProductsResult {
    case all([ProductOrSubscription]?)
    case products([Product]?)
    case subscriptions([ProductSubscription]?)
}

/// Public app-facing data attached to one store product in IAPKit.
/// Never place credentials, signing keys, or server-authoritative rules here.
public struct IapkitProductClientPayload: Codable {
    public var body: String
    public var format: IapkitClientPayloadFormat
    public var updatedAt: Double
    public var version: Double

    public init(
        body: String,
        format: IapkitClientPayloadFormat,
        updatedAt: Double,
        version: Double
    ) {
        self.body = body
        self.format = format
        self.updatedAt = updatedAt
        self.version = version
    }
}

/// Result from showing Play billing in-app messages (Android)
/// Available in OpenIAP 2.1.0 / openiap-google 2.3.0
/// (upstream API available since Play Billing 4.1.0).
public struct InAppMessageResultAndroid: Codable {
    /// Purchase token returned when a subscription status changed.
    public var purchaseToken: String? = nil
    /// Response code for the in-app messaging flow.
    public var responseCode: InAppMessageResponseCodeAndroid

    public init(
        purchaseToken: String? = nil,
        responseCode: InAppMessageResponseCodeAndroid
    ) {
        self.purchaseToken = purchaseToken
        self.responseCode = responseCode
    }
}

/// Installment plan details for subscription offers (Android)
/// Contains information about the installment plan commitment.
/// Available in Google Play Billing Library 7.0+
public struct InstallmentPlanDetailsAndroid: Codable {
    /// Committed payments count after a user signs up for this subscription plan.
    /// For example, for a monthly subscription with commitmentPaymentsCount of 12,
    /// users will be charged monthly for 12 months after signup.
    public var commitmentPaymentsCount: Int
    /// Subsequent committed payments count after the subscription plan renews.
    /// For example, for a monthly subscription with subsequentCommitmentPaymentsCount of 12,
    /// users will be committed to another 12 monthly payments when the plan renews.
    /// Returns 0 if the installment plan has no subsequent commitment (reverts to normal plan).
    public var subsequentCommitmentPaymentsCount: Int

    public init(
        commitmentPaymentsCount: Int,
        subsequentCommitmentPaymentsCount: Int
    ) {
        self.commitmentPaymentsCount = commitmentPaymentsCount
        self.subsequentCommitmentPaymentsCount = subsequentCommitmentPaymentsCount
    }
}

/// Limited quantity information for one-time purchase offers (Android)
/// Available in Google Play Billing Library 8.0+
public struct LimitedQuantityInfoAndroid: Codable {
    /// Maximum quantity a user can purchase
    public var maximumQuantity: Int
    /// Remaining quantity the user can still purchase
    public var remainingQuantity: Int

    public init(
        maximumQuantity: Int,
        remainingQuantity: Int
    ) {
        self.maximumQuantity = maximumQuantity
        self.remainingQuantity = remainingQuantity
    }
}

/// New products and token of a pending subscription change on Google Play
/// (Billing Library 7.0+) or Amazon.
public struct PendingPurchaseUpdateAndroid: Codable {
    /// Product IDs of the pending change.
    public var products: [String]
    /// On Google Play, the token of the pending change; on Amazon, the current receipt ID.
    public var purchaseToken: String

    public init(
        products: [String],
        purchaseToken: String
    ) {
        self.products = products
        self.purchaseToken = purchaseToken
    }
}

/// Pre-order details for one-time purchase products (Android)
/// Available in Google Play Billing Library 8.1.0+
public struct PreorderDetailsAndroid: Codable {
    /// Pre-order presale end time in milliseconds since epoch.
    /// This is when the presale period ends and the product will be released.
    public var preorderPresaleEndTimeMillis: String
    /// Pre-order release time in milliseconds since epoch.
    /// This is when the product will be available to users who pre-ordered.
    public var preorderReleaseTimeMillis: String

    public init(
        preorderPresaleEndTimeMillis: String,
        preorderReleaseTimeMillis: String
    ) {
        self.preorderPresaleEndTimeMillis = preorderPresaleEndTimeMillis
        self.preorderReleaseTimeMillis = preorderReleaseTimeMillis
    }
}

public struct PricingPhaseAndroid: Codable {
    public var billingCycleCount: Int
    public var billingPeriod: String
    public var formattedPrice: String
    public var priceAmountMicros: String
    public var priceCurrencyCode: String
    public var recurrenceMode: Int

    public init(
        billingCycleCount: Int,
        billingPeriod: String,
        formattedPrice: String,
        priceAmountMicros: String,
        priceCurrencyCode: String,
        recurrenceMode: Int
    ) {
        self.billingCycleCount = billingCycleCount
        self.billingPeriod = billingPeriod
        self.formattedPrice = formattedPrice
        self.priceAmountMicros = priceAmountMicros
        self.priceCurrencyCode = priceCurrencyCode
        self.recurrenceMode = recurrenceMode
    }
}

public struct PricingPhasesAndroid: Codable {
    public var pricingPhaseList: [PricingPhaseAndroid]

    public init(
        pricingPhaseList: [PricingPhaseAndroid]
    ) {
        self.pricingPhaseList = pricingPhaseList
    }
}

public struct ProductAndroid: Codable, ProductCommon {
    public var currency: String
    public var debugDescription: String? = nil
    public var description: String
    /// Standardized Android one-time product purchase options and offers.
    /// Native metadata uses Android-suffixed fields.
    /// @see https://openiap.dev/docs/types/discount-offer
    public var discountOffers: [DiscountOffer]? = nil
    public var displayName: String? = nil
    public var displayPrice: String
    public var id: String
    public var nameAndroid: String
    public var platform: IapPlatform = .android
    public var price: Double? = nil
    /// Product-level status code indicating fetch result (Android 8.0+)
    /// OK = product fetched successfully
    /// NOT_FOUND = SKU doesn't exist
    /// NO_OFFERS_AVAILABLE = user not eligible for any offers
    /// Available in Google Play Billing Library 8.0.0+
    public var productStatusAndroid: ProductStatusAndroid? = nil
    /// Standardized subscription offers.
    /// Cross-platform type with Android-specific fields using suffix.
    /// @see https://openiap.dev/docs/types/subscription-offer
    public var subscriptionOffers: [SubscriptionOffer]? = nil
    public var title: String
    public var type: ProductType = .inApp

    public init(
        currency: String,
        debugDescription: String? = nil,
        description: String,
        discountOffers: [DiscountOffer]? = nil,
        displayName: String? = nil,
        displayPrice: String,
        id: String,
        nameAndroid: String,
        platform: IapPlatform = .android,
        price: Double? = nil,
        productStatusAndroid: ProductStatusAndroid? = nil,
        subscriptionOffers: [SubscriptionOffer]? = nil,
        title: String,
        type: ProductType = .inApp
    ) {
        self.currency = currency
        self.debugDescription = debugDescription
        self.description = description
        self.discountOffers = discountOffers
        self.displayName = displayName
        self.displayPrice = displayPrice
        self.id = id
        self.nameAndroid = nameAndroid
        self.platform = platform
        self.price = price
        self.productStatusAndroid = productStatusAndroid
        self.subscriptionOffers = subscriptionOffers
        self.title = title
        self.type = type
    }
}

public struct ProductIOS: Codable, ProductCommon {
    public var currency: String
    public var debugDescription: String? = nil
    public var description: String
    public var displayName: String? = nil
    public var displayNameIOS: String
    public var displayPrice: String
    public var id: String
    public var isFamilyShareableIOS: Bool
    public var jsonRepresentationIOS: String
    public var platform: IapPlatform = .ios
    public var price: Double? = nil
    /// iOS 26.4+ subscription pricing terms, including billing plan metadata for
    /// monthly subscriptions with a 12-month commitment.
    public var pricingTermsIOS: [SubscriptionPricingTermsIOS]? = nil
    /// Standardized subscription offers.
    /// Cross-platform type with iOS-specific fields using suffix.
    /// Note: iOS does not support one-time product discounts.
    /// @see https://openiap.dev/docs/types/subscription-offer
    public var subscriptionOffers: [SubscriptionOffer]? = nil
    public var title: String
    public var type: ProductType = .inApp
    public var typeIOS: ProductTypeIOS

    public init(
        currency: String,
        debugDescription: String? = nil,
        description: String,
        displayName: String? = nil,
        displayNameIOS: String,
        displayPrice: String,
        id: String,
        isFamilyShareableIOS: Bool,
        jsonRepresentationIOS: String,
        platform: IapPlatform = .ios,
        price: Double? = nil,
        pricingTermsIOS: [SubscriptionPricingTermsIOS]? = nil,
        subscriptionOffers: [SubscriptionOffer]? = nil,
        title: String,
        type: ProductType = .inApp,
        typeIOS: ProductTypeIOS
    ) {
        self.currency = currency
        self.debugDescription = debugDescription
        self.description = description
        self.displayName = displayName
        self.displayNameIOS = displayNameIOS
        self.displayPrice = displayPrice
        self.id = id
        self.isFamilyShareableIOS = isFamilyShareableIOS
        self.jsonRepresentationIOS = jsonRepresentationIOS
        self.platform = platform
        self.price = price
        self.pricingTermsIOS = pricingTermsIOS
        self.subscriptionOffers = subscriptionOffers
        self.title = title
        self.type = type
        self.typeIOS = typeIOS
    }
}

public struct ProductSubscriptionAndroid: Codable, ProductCommon {
    public var currency: String
    public var debugDescription: String? = nil
    public var description: String
    public var displayName: String? = nil
    public var displayPrice: String
    public var id: String
    public var nameAndroid: String
    public var platform: IapPlatform = .android
    public var price: Double? = nil
    /// Product-level status code indicating fetch result (Android 8.0+)
    /// OK = product fetched successfully
    /// NOT_FOUND = SKU doesn't exist
    /// NO_OFFERS_AVAILABLE = user not eligible for any offers
    /// Available in Google Play Billing Library 8.0.0+
    public var productStatusAndroid: ProductStatusAndroid? = nil
    /// Standardized subscription offers.
    /// Cross-platform type with Android-specific fields using suffix.
    /// @see https://openiap.dev/docs/types/subscription-offer
    public var subscriptionOffers: [SubscriptionOffer]
    public var title: String
    public var type: ProductType = .subs

    public init(
        currency: String,
        debugDescription: String? = nil,
        description: String,
        displayName: String? = nil,
        displayPrice: String,
        id: String,
        nameAndroid: String,
        platform: IapPlatform = .android,
        price: Double? = nil,
        productStatusAndroid: ProductStatusAndroid? = nil,
        subscriptionOffers: [SubscriptionOffer],
        title: String,
        type: ProductType = .subs
    ) {
        self.currency = currency
        self.debugDescription = debugDescription
        self.description = description
        self.displayName = displayName
        self.displayPrice = displayPrice
        self.id = id
        self.nameAndroid = nameAndroid
        self.platform = platform
        self.price = price
        self.productStatusAndroid = productStatusAndroid
        self.subscriptionOffers = subscriptionOffers
        self.title = title
        self.type = type
    }
}

public struct ProductSubscriptionIOS: Codable, ProductCommon {
    /// Subscriptions included in this Apple subscription bundle. Empty or null for
    /// every other product type (Apple 27+).
    public var bundledSubscriptionsIOS: [BundledSubscriptionIOS]? = nil
    public var currency: String
    public var debugDescription: String? = nil
    public var description: String
    public var displayName: String? = nil
    public var displayNameIOS: String
    public var displayPrice: String
    public var id: String
    public var introductoryPriceAsAmountIOS: String? = nil
    public var introductoryPriceIOS: String? = nil
    public var introductoryPriceNumberOfPeriodsIOS: String? = nil
    public var introductoryPricePaymentModeIOS: PaymentModeIOS
    public var introductoryPriceSubscriptionPeriodIOS: SubscriptionPeriodIOS? = nil
    public var isFamilyShareableIOS: Bool
    public var jsonRepresentationIOS: String
    public var platform: IapPlatform = .ios
    public var price: Double? = nil
    /// iOS 26.4+ subscription pricing terms, including billing plan metadata for
    /// monthly subscriptions with a 12-month commitment.
    public var pricingTermsIOS: [SubscriptionPricingTermsIOS]? = nil
    /// App Store subscription group identifier for intro-offer eligibility checks.
    public var subscriptionGroupIdIOS: String? = nil
    /// Standardized subscription offers.
    /// Cross-platform type with iOS-specific fields using suffix.
    /// @see https://openiap.dev/docs/types/subscription-offer
    public var subscriptionOffers: [SubscriptionOffer]? = nil
    public var subscriptionPeriodNumberIOS: String? = nil
    public var subscriptionPeriodUnitIOS: SubscriptionPeriodIOS? = nil
    public var title: String
    public var type: ProductType = .subs
    public var typeIOS: ProductTypeIOS

    public init(
        bundledSubscriptionsIOS: [BundledSubscriptionIOS]? = nil,
        currency: String,
        debugDescription: String? = nil,
        description: String,
        displayName: String? = nil,
        displayNameIOS: String,
        displayPrice: String,
        id: String,
        introductoryPriceAsAmountIOS: String? = nil,
        introductoryPriceIOS: String? = nil,
        introductoryPriceNumberOfPeriodsIOS: String? = nil,
        introductoryPricePaymentModeIOS: PaymentModeIOS,
        introductoryPriceSubscriptionPeriodIOS: SubscriptionPeriodIOS? = nil,
        isFamilyShareableIOS: Bool,
        jsonRepresentationIOS: String,
        platform: IapPlatform = .ios,
        price: Double? = nil,
        pricingTermsIOS: [SubscriptionPricingTermsIOS]? = nil,
        subscriptionGroupIdIOS: String? = nil,
        subscriptionOffers: [SubscriptionOffer]? = nil,
        subscriptionPeriodNumberIOS: String? = nil,
        subscriptionPeriodUnitIOS: SubscriptionPeriodIOS? = nil,
        title: String,
        type: ProductType = .subs,
        typeIOS: ProductTypeIOS
    ) {
        self.bundledSubscriptionsIOS = bundledSubscriptionsIOS
        self.currency = currency
        self.debugDescription = debugDescription
        self.description = description
        self.displayName = displayName
        self.displayNameIOS = displayNameIOS
        self.displayPrice = displayPrice
        self.id = id
        self.introductoryPriceAsAmountIOS = introductoryPriceAsAmountIOS
        self.introductoryPriceIOS = introductoryPriceIOS
        self.introductoryPriceNumberOfPeriodsIOS = introductoryPriceNumberOfPeriodsIOS
        self.introductoryPricePaymentModeIOS = introductoryPricePaymentModeIOS
        self.introductoryPriceSubscriptionPeriodIOS = introductoryPriceSubscriptionPeriodIOS
        self.isFamilyShareableIOS = isFamilyShareableIOS
        self.jsonRepresentationIOS = jsonRepresentationIOS
        self.platform = platform
        self.price = price
        self.pricingTermsIOS = pricingTermsIOS
        self.subscriptionGroupIdIOS = subscriptionGroupIdIOS
        self.subscriptionOffers = subscriptionOffers
        self.subscriptionPeriodNumberIOS = subscriptionPeriodNumberIOS
        self.subscriptionPeriodUnitIOS = subscriptionPeriodUnitIOS
        self.title = title
        self.type = type
        self.typeIOS = typeIOS
    }
}

/// Subscription plan sold through hosted checkout.
/// Available in Client Protocol 2.0.0.
public struct ProductSubscriptionWeb: Codable, ProductCommon {
    public var currency: String
    public var debugDescription: String? = nil
    public var description: String
    public var displayName: String? = nil
    public var displayPrice: String
    public var id: String
    public var platform: IapPlatform = .web
    public var price: Double? = nil
    /// Standardized subscription offers, such as a trial; null when the plan has none.
    public var subscriptionOffers: [SubscriptionOffer]? = nil
    /// Billing period of the plan.
    public var subscriptionPeriodWeb: SubscriptionPeriod
    /// Orders the plans of one subscription: moving to a higher tier is an upgrade. Null when plans are unordered.
    public var subscriptionTierWeb: Int? = nil
    public var title: String
    public var type: ProductType = .subs

    public init(
        currency: String,
        debugDescription: String? = nil,
        description: String,
        displayName: String? = nil,
        displayPrice: String,
        id: String,
        platform: IapPlatform = .web,
        price: Double? = nil,
        subscriptionOffers: [SubscriptionOffer]? = nil,
        subscriptionPeriodWeb: SubscriptionPeriod,
        subscriptionTierWeb: Int? = nil,
        title: String,
        type: ProductType = .subs
    ) {
        self.currency = currency
        self.debugDescription = debugDescription
        self.description = description
        self.displayName = displayName
        self.displayPrice = displayPrice
        self.id = id
        self.platform = platform
        self.price = price
        self.subscriptionOffers = subscriptionOffers
        self.subscriptionPeriodWeb = subscriptionPeriodWeb
        self.subscriptionTierWeb = subscriptionTierWeb
        self.title = title
        self.type = type
    }
}

/// Subscription add-on sold through the Microsoft Store.
/// Available in Client Protocol 2.0.0.
public struct ProductSubscriptionWindows: Codable, ProductCommon {
    public var currency: String
    public var debugDescription: String? = nil
    public var description: String
    public var displayName: String? = nil
    public var displayPrice: String
    /// The add-on's product ID in Partner Center.
    public var id: String
    public var platform: IapPlatform = .windows
    public var price: Double? = nil
    /// Store ID of the add-on, the id the Store's own APIs take.
    public var storeProductIdWindows: String
    /// Standardized subscription offers; always null for now, since the adapter does not read trials.
    public var subscriptionOffers: [SubscriptionOffer]? = nil
    /// Billing period of the subscription. A unit shorter than a day reads as Unknown.
    public var subscriptionPeriodWindows: SubscriptionPeriod
    public var title: String
    public var type: ProductType = .subs

    public init(
        currency: String,
        debugDescription: String? = nil,
        description: String,
        displayName: String? = nil,
        displayPrice: String,
        id: String,
        platform: IapPlatform = .windows,
        price: Double? = nil,
        storeProductIdWindows: String,
        subscriptionOffers: [SubscriptionOffer]? = nil,
        subscriptionPeriodWindows: SubscriptionPeriod,
        title: String,
        type: ProductType = .subs
    ) {
        self.currency = currency
        self.debugDescription = debugDescription
        self.description = description
        self.displayName = displayName
        self.displayPrice = displayPrice
        self.id = id
        self.platform = platform
        self.price = price
        self.storeProductIdWindows = storeProductIdWindows
        self.subscriptionOffers = subscriptionOffers
        self.subscriptionPeriodWindows = subscriptionPeriodWindows
        self.title = title
        self.type = type
    }
}

/// One-time product sold through hosted checkout.
/// Available in Client Protocol 2.0.0.
public struct ProductWeb: Codable, ProductCommon {
    public var currency: String
    public var debugDescription: String? = nil
    public var description: String
    public var displayName: String? = nil
    public var displayPrice: String
    public var id: String
    /// Whether finishing the purchase consumes it, so the product can be bought again.
    public var isConsumableWeb: Bool
    public var platform: IapPlatform = .web
    public var price: Double? = nil
    /// Standardized subscription offers; null for a one-time product.
    public var subscriptionOffers: [SubscriptionOffer]? = nil
    public var title: String
    public var type: ProductType = .inApp

    public init(
        currency: String,
        debugDescription: String? = nil,
        description: String,
        displayName: String? = nil,
        displayPrice: String,
        id: String,
        isConsumableWeb: Bool,
        platform: IapPlatform = .web,
        price: Double? = nil,
        subscriptionOffers: [SubscriptionOffer]? = nil,
        title: String,
        type: ProductType = .inApp
    ) {
        self.currency = currency
        self.debugDescription = debugDescription
        self.description = description
        self.displayName = displayName
        self.displayPrice = displayPrice
        self.id = id
        self.isConsumableWeb = isConsumableWeb
        self.platform = platform
        self.price = price
        self.subscriptionOffers = subscriptionOffers
        self.title = title
        self.type = type
    }
}

/// One-time add-on sold through the Microsoft Store.
/// Available in Client Protocol 2.0.0.
public struct ProductWindows: Codable, ProductCommon {
    public var currency: String
    public var debugDescription: String? = nil
    public var description: String
    public var displayName: String? = nil
    public var displayPrice: String
    /// The add-on's product ID in Partner Center.
    public var id: String
    /// Whether the add-on is a consumable; finishing its purchase reports it fulfilled, so it can be bought again.
    public var isConsumableWindows: Bool
    public var platform: IapPlatform = .windows
    public var price: Double? = nil
    /// Store ID of the add-on, the id the Store's own APIs take.
    public var storeProductIdWindows: String
    /// Standardized subscription offers; null for a one-time product.
    public var subscriptionOffers: [SubscriptionOffer]? = nil
    public var title: String
    public var type: ProductType = .inApp

    public init(
        currency: String,
        debugDescription: String? = nil,
        description: String,
        displayName: String? = nil,
        displayPrice: String,
        id: String,
        isConsumableWindows: Bool,
        platform: IapPlatform = .windows,
        price: Double? = nil,
        storeProductIdWindows: String,
        subscriptionOffers: [SubscriptionOffer]? = nil,
        title: String,
        type: ProductType = .inApp
    ) {
        self.currency = currency
        self.debugDescription = debugDescription
        self.description = description
        self.displayName = displayName
        self.displayPrice = displayPrice
        self.id = id
        self.isConsumableWindows = isConsumableWindows
        self.platform = platform
        self.price = price
        self.storeProductIdWindows = storeProductIdWindows
        self.subscriptionOffers = subscriptionOffers
        self.title = title
        self.type = type
    }
}

public struct PurchaseAndroid: Codable, PurchaseCommon {
    /// Store-reported automatic-renewal status; null when unavailable. This is not proof of entitlement.
    public var autoRenewingAndroid: Bool? = nil
    public var currentPlanId: String? = nil
    public var dataAndroid: String? = nil
    public var developerPayloadAndroid: String? = nil
    public var id: String
    public var ids: [String]? = nil
    public var isAcknowledgedAndroid: Bool? = nil
    /// Legacy Boolean renewal hint. Set false when the store cannot report renewal; keep autoRenewingAndroid null to preserve unknown.
    public var isAutoRenewing: Bool
    /// Whether the subscription is suspended (Android)
    /// A suspended subscription means the user's payment method failed and they need to fix it.
    /// Users should be directed to the subscription center to resolve the issue.
    /// Do NOT grant entitlements for suspended subscriptions.
    /// Available in Google Play Billing Library 8.1.0+
    public var isSuspendedAndroid: Bool? = nil
    public var obfuscatedAccountIdAndroid: String? = nil
    public var obfuscatedProfileIdAndroid: String? = nil
    public var packageNameAndroid: String? = nil
    /// Subscription change that is not in effect yet; null when none is pending.
    /// On Google Play (Billing Library 7.0+), when purchaseState is purchased, the requested
    /// change is still unpaid. On Amazon, it is a term change deferred to the next renewal,
    /// on the current receipt. Keep the current plan's access only while it stays active.
    /// Start the requested change only when it takes effect: on Google Play when its own token
    /// is reported as purchased, on Amazon at the next renewal.
    public var pendingPurchaseUpdateAndroid: PendingPurchaseUpdateAndroid? = nil
    public var productId: String
    public var purchaseState: PurchaseState
    public var purchaseToken: String? = nil
    public var quantity: Int
    public var signatureAndroid: String? = nil
    /// Store where purchase was made
    public var store: IapStore
    /// Stable store id: apple, play, horizon, amazon, or a community provider id.
    public var storeId: String
    /// Unix timestamp in milliseconds since January 1, 1970 UTC.
    public var transactionDate: Double
    public var transactionId: String? = nil
    /// Amazon Appstore user id (PurchaseResponse.getUserData().getUserId()).
    /// Only populated on the Amazon flavor; required for server-side Amazon RVS
    /// receipt verification (userId + receiptId). Null on Google Play and Horizon.
    public var userIdAmazon: String? = nil
    /// Amazon Appstore marketplace (PurchaseResponse.getUserData().getMarketplace()),
    /// for example "US" or "FR". Only populated on the Amazon flavor.
    public var userMarketplaceAmazon: String? = nil

    public init(
        autoRenewingAndroid: Bool? = nil,
        currentPlanId: String? = nil,
        dataAndroid: String? = nil,
        developerPayloadAndroid: String? = nil,
        id: String,
        ids: [String]? = nil,
        isAcknowledgedAndroid: Bool? = nil,
        isAutoRenewing: Bool,
        isSuspendedAndroid: Bool? = nil,
        obfuscatedAccountIdAndroid: String? = nil,
        obfuscatedProfileIdAndroid: String? = nil,
        packageNameAndroid: String? = nil,
        pendingPurchaseUpdateAndroid: PendingPurchaseUpdateAndroid? = nil,
        productId: String,
        purchaseState: PurchaseState,
        purchaseToken: String? = nil,
        quantity: Int,
        signatureAndroid: String? = nil,
        store: IapStore,
        storeId: String,
        transactionDate: Double,
        transactionId: String? = nil,
        userIdAmazon: String? = nil,
        userMarketplaceAmazon: String? = nil
    ) {
        self.autoRenewingAndroid = autoRenewingAndroid
        self.currentPlanId = currentPlanId
        self.dataAndroid = dataAndroid
        self.developerPayloadAndroid = developerPayloadAndroid
        self.id = id
        self.ids = ids
        self.isAcknowledgedAndroid = isAcknowledgedAndroid
        self.isAutoRenewing = isAutoRenewing
        self.isSuspendedAndroid = isSuspendedAndroid
        self.obfuscatedAccountIdAndroid = obfuscatedAccountIdAndroid
        self.obfuscatedProfileIdAndroid = obfuscatedProfileIdAndroid
        self.packageNameAndroid = packageNameAndroid
        self.pendingPurchaseUpdateAndroid = pendingPurchaseUpdateAndroid
        self.productId = productId
        self.purchaseState = purchaseState
        self.purchaseToken = purchaseToken
        self.quantity = quantity
        self.signatureAndroid = signatureAndroid
        self.store = store
        self.storeId = storeId
        self.transactionDate = transactionDate
        self.transactionId = transactionId
        self.userIdAmazon = userIdAmazon
        self.userMarketplaceAmazon = userMarketplaceAmazon
    }
    private enum CodingKeys: String, CodingKey {
        case autoRenewingAndroid, currentPlanId, dataAndroid, developerPayloadAndroid, id, ids, isAcknowledgedAndroid, isAutoRenewing, isSuspendedAndroid, obfuscatedAccountIdAndroid, obfuscatedProfileIdAndroid, packageNameAndroid, pendingPurchaseUpdateAndroid, productId, purchaseState, purchaseToken, quantity, signatureAndroid, store, storeId, transactionDate, transactionId, userIdAmazon, userMarketplaceAmazon
    }
}

extension PurchaseAndroid {
    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        let store = try container.decode(IapStore.self, forKey: .store)
        self.autoRenewingAndroid = try container.decodeIfPresent(Bool.self, forKey: .autoRenewingAndroid)
        self.currentPlanId = try container.decodeIfPresent(String.self, forKey: .currentPlanId)
        self.dataAndroid = try container.decodeIfPresent(String.self, forKey: .dataAndroid)
        self.developerPayloadAndroid = try container.decodeIfPresent(String.self, forKey: .developerPayloadAndroid)
        self.id = try container.decode(String.self, forKey: .id)
        self.ids = try container.decodeIfPresent([String].self, forKey: .ids)
        self.isAcknowledgedAndroid = try container.decodeIfPresent(Bool.self, forKey: .isAcknowledgedAndroid)
        self.isAutoRenewing = try container.decode(Bool.self, forKey: .isAutoRenewing)
        self.isSuspendedAndroid = try container.decodeIfPresent(Bool.self, forKey: .isSuspendedAndroid)
        self.obfuscatedAccountIdAndroid = try container.decodeIfPresent(String.self, forKey: .obfuscatedAccountIdAndroid)
        self.obfuscatedProfileIdAndroid = try container.decodeIfPresent(String.self, forKey: .obfuscatedProfileIdAndroid)
        self.packageNameAndroid = try container.decodeIfPresent(String.self, forKey: .packageNameAndroid)
        self.pendingPurchaseUpdateAndroid = try container.decodeIfPresent(PendingPurchaseUpdateAndroid.self, forKey: .pendingPurchaseUpdateAndroid)
        self.productId = try container.decode(String.self, forKey: .productId)
        self.purchaseState = try container.decode(PurchaseState.self, forKey: .purchaseState)
        self.purchaseToken = try container.decodeIfPresent(String.self, forKey: .purchaseToken)
        self.quantity = try container.decode(Int.self, forKey: .quantity)
        self.signatureAndroid = try container.decodeIfPresent(String.self, forKey: .signatureAndroid)
        self.store = store
        guard let storeId = resolveStoreId(store, try container.decodeIfPresent(String.self, forKey: .storeId)) else {
            throw DecodingError.dataCorruptedError(forKey: .storeId, in: container, debugDescription: "Invalid store identity")
        }
        self.storeId = storeId
        self.transactionDate = try container.decode(Double.self, forKey: .transactionDate)
        self.transactionId = try container.decodeIfPresent(String.self, forKey: .transactionId)
        self.userIdAmazon = try container.decodeIfPresent(String.self, forKey: .userIdAmazon)
        self.userMarketplaceAmazon = try container.decodeIfPresent(String.self, forKey: .userMarketplaceAmazon)
    }
}

public struct PurchaseError: Codable {
    public var code: ErrorCode
    public var debugMessage: String? = nil
    public var isEmptyProductList: Bool? = nil
    public var message: String
    public var productId: String? = nil
    public var productIds: [String]? = nil
    public var productType: String? = nil
    public var responseCode: Int? = nil
    public var subResponseCodeAndroid: SubResponseCodeAndroid? = nil

    public init(
        code: ErrorCode,
        debugMessage: String? = nil,
        isEmptyProductList: Bool? = nil,
        message: String,
        productId: String? = nil,
        productIds: [String]? = nil,
        productType: String? = nil,
        responseCode: Int? = nil,
        subResponseCodeAndroid: SubResponseCodeAndroid? = nil
    ) {
        self.code = code
        self.debugMessage = debugMessage
        self.isEmptyProductList = isEmptyProductList
        self.message = message
        self.productId = productId
        self.productIds = productIds
        self.productType = productType
        self.responseCode = responseCode
        self.subResponseCodeAndroid = subResponseCodeAndroid
    }
}

public struct PurchaseIOS: Codable, PurchaseCommon {
    /// Advanced Commerce API metadata (iOS 18.4+).
    /// Present only for transactions that use the Advanced Commerce API.
    /// Contains item details, tax information, and refund data for generic SKU purchases.
    public var advancedCommerceInfoIOS: AdvancedCommerceInfoIOS? = nil
    public var appAccountToken: String? = nil
    public var appBundleIdIOS: String? = nil
    /// iOS 26.4+ billing plan selected for this transaction.
    public var billingPlanTypeIOS: SubscriptionBillingPlanTypeIOS? = nil
    /// Original transaction identifier for the subscription bundle that produced
    /// this transaction (Apple 27+ SDK; back-deployed by StoreKit).
    public var bundleOriginalTransactionIdIOS: String? = nil
    /// Product identifier of the subscription bundle that produced this transaction.
    public var bundleProductIdIOS: String? = nil
    /// Subscription-group identifier of the bundle that produced this transaction.
    public var bundleSubscriptionGroupIdIOS: String? = nil
    /// Bundle transaction identifier associated with this component transaction.
    public var bundleTransactionIdIOS: String? = nil
    /// iOS 26.4+ progress information for monthly subscriptions with a 12-month commitment.
    public var commitmentInfoIOS: TransactionCommitmentInfoIOS? = nil
    public var countryCodeIOS: String? = nil
    public var currencyCodeIOS: String? = nil
    public var currencySymbolIOS: String? = nil
    public var currentPlanId: String? = nil
    public var environmentIOS: String? = nil
    public var expirationDateIOS: Double? = nil
    public var id: String
    public var ids: [String]? = nil
    /// Legacy Boolean renewal hint; use renewalInfoIOS or backend status for reported renewal state.
    public var isAutoRenewing: Bool
    public var isUpgradedIOS: Bool? = nil
    public var offerIOS: PurchaseOfferIOS? = nil
    public var originalTransactionDateIOS: Double? = nil
    public var originalTransactionIdentifierIOS: String? = nil
    /// purchased, family_shared, or the back-deployed assigned value Xcode 27 adds.
    public var ownershipTypeIOS: String? = nil
    /// Original transaction identifier replaced when moving between a standalone
    /// subscription and a subscription bundle.
    public var previousOriginalTransactionIdIOS: String? = nil
    public var productId: String
    public var purchaseState: PurchaseState
    public var purchaseToken: String? = nil
    public var quantity: Int
    public var quantityIOS: Int? = nil
    public var reasonIOS: String? = nil
    public var reasonStringRepresentationIOS: String? = nil
    public var renewalInfoIOS: RenewalInfoIOS? = nil
    public var revocationDateIOS: Double? = nil
    /// Normalized StoreKit revocation reason, including upgraded_to_bundle.
    public var revocationReasonIOS: String? = nil
    /// StoreKit revocation type, including assignment-revocation on Apple 26.4+
    /// when compiled with the Xcode 27 SDK.
    public var revocationTypeIOS: String? = nil
    /// Store where purchase was made
    public var store: IapStore
    public var storefrontCountryCodeIOS: String? = nil
    /// Stable store id: apple, play, horizon, amazon, or a community provider id.
    public var storeId: String
    public var subscriptionGroupIdIOS: String? = nil
    /// Unix timestamp in milliseconds since January 1, 1970 UTC.
    public var transactionDate: Double
    public var transactionId: String
    /// PURCHASE, RENEWAL or UPGRADE; for a revoked transaction, the revocation reason.
    public var transactionReasonIOS: String? = nil
    public var webOrderLineItemIdIOS: String? = nil

    public init(
        advancedCommerceInfoIOS: AdvancedCommerceInfoIOS? = nil,
        appAccountToken: String? = nil,
        appBundleIdIOS: String? = nil,
        billingPlanTypeIOS: SubscriptionBillingPlanTypeIOS? = nil,
        bundleOriginalTransactionIdIOS: String? = nil,
        bundleProductIdIOS: String? = nil,
        bundleSubscriptionGroupIdIOS: String? = nil,
        bundleTransactionIdIOS: String? = nil,
        commitmentInfoIOS: TransactionCommitmentInfoIOS? = nil,
        countryCodeIOS: String? = nil,
        currencyCodeIOS: String? = nil,
        currencySymbolIOS: String? = nil,
        currentPlanId: String? = nil,
        environmentIOS: String? = nil,
        expirationDateIOS: Double? = nil,
        id: String,
        ids: [String]? = nil,
        isAutoRenewing: Bool,
        isUpgradedIOS: Bool? = nil,
        offerIOS: PurchaseOfferIOS? = nil,
        originalTransactionDateIOS: Double? = nil,
        originalTransactionIdentifierIOS: String? = nil,
        ownershipTypeIOS: String? = nil,
        previousOriginalTransactionIdIOS: String? = nil,
        productId: String,
        purchaseState: PurchaseState,
        purchaseToken: String? = nil,
        quantity: Int,
        quantityIOS: Int? = nil,
        reasonIOS: String? = nil,
        reasonStringRepresentationIOS: String? = nil,
        renewalInfoIOS: RenewalInfoIOS? = nil,
        revocationDateIOS: Double? = nil,
        revocationReasonIOS: String? = nil,
        revocationTypeIOS: String? = nil,
        store: IapStore,
        storefrontCountryCodeIOS: String? = nil,
        storeId: String,
        subscriptionGroupIdIOS: String? = nil,
        transactionDate: Double,
        transactionId: String,
        transactionReasonIOS: String? = nil,
        webOrderLineItemIdIOS: String? = nil
    ) {
        self.advancedCommerceInfoIOS = advancedCommerceInfoIOS
        self.appAccountToken = appAccountToken
        self.appBundleIdIOS = appBundleIdIOS
        self.billingPlanTypeIOS = billingPlanTypeIOS
        self.bundleOriginalTransactionIdIOS = bundleOriginalTransactionIdIOS
        self.bundleProductIdIOS = bundleProductIdIOS
        self.bundleSubscriptionGroupIdIOS = bundleSubscriptionGroupIdIOS
        self.bundleTransactionIdIOS = bundleTransactionIdIOS
        self.commitmentInfoIOS = commitmentInfoIOS
        self.countryCodeIOS = countryCodeIOS
        self.currencyCodeIOS = currencyCodeIOS
        self.currencySymbolIOS = currencySymbolIOS
        self.currentPlanId = currentPlanId
        self.environmentIOS = environmentIOS
        self.expirationDateIOS = expirationDateIOS
        self.id = id
        self.ids = ids
        self.isAutoRenewing = isAutoRenewing
        self.isUpgradedIOS = isUpgradedIOS
        self.offerIOS = offerIOS
        self.originalTransactionDateIOS = originalTransactionDateIOS
        self.originalTransactionIdentifierIOS = originalTransactionIdentifierIOS
        self.ownershipTypeIOS = ownershipTypeIOS
        self.previousOriginalTransactionIdIOS = previousOriginalTransactionIdIOS
        self.productId = productId
        self.purchaseState = purchaseState
        self.purchaseToken = purchaseToken
        self.quantity = quantity
        self.quantityIOS = quantityIOS
        self.reasonIOS = reasonIOS
        self.reasonStringRepresentationIOS = reasonStringRepresentationIOS
        self.renewalInfoIOS = renewalInfoIOS
        self.revocationDateIOS = revocationDateIOS
        self.revocationReasonIOS = revocationReasonIOS
        self.revocationTypeIOS = revocationTypeIOS
        self.store = store
        self.storefrontCountryCodeIOS = storefrontCountryCodeIOS
        self.storeId = storeId
        self.subscriptionGroupIdIOS = subscriptionGroupIdIOS
        self.transactionDate = transactionDate
        self.transactionId = transactionId
        self.transactionReasonIOS = transactionReasonIOS
        self.webOrderLineItemIdIOS = webOrderLineItemIdIOS
    }
    private enum CodingKeys: String, CodingKey {
        case advancedCommerceInfoIOS, appAccountToken, appBundleIdIOS, billingPlanTypeIOS, bundleOriginalTransactionIdIOS, bundleProductIdIOS, bundleSubscriptionGroupIdIOS, bundleTransactionIdIOS, commitmentInfoIOS, countryCodeIOS, currencyCodeIOS, currencySymbolIOS, currentPlanId, environmentIOS, expirationDateIOS, id, ids, isAutoRenewing, isUpgradedIOS, offerIOS, originalTransactionDateIOS, originalTransactionIdentifierIOS, ownershipTypeIOS, previousOriginalTransactionIdIOS, productId, purchaseState, purchaseToken, quantity, quantityIOS, reasonIOS, reasonStringRepresentationIOS, renewalInfoIOS, revocationDateIOS, revocationReasonIOS, revocationTypeIOS, store, storefrontCountryCodeIOS, storeId, subscriptionGroupIdIOS, transactionDate, transactionId, transactionReasonIOS, webOrderLineItemIdIOS
    }
}

extension PurchaseIOS {
    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        let store = try container.decode(IapStore.self, forKey: .store)
        self.advancedCommerceInfoIOS = try container.decodeIfPresent(AdvancedCommerceInfoIOS.self, forKey: .advancedCommerceInfoIOS)
        self.appAccountToken = try container.decodeIfPresent(String.self, forKey: .appAccountToken)
        self.appBundleIdIOS = try container.decodeIfPresent(String.self, forKey: .appBundleIdIOS)
        self.billingPlanTypeIOS = try container.decodeIfPresent(SubscriptionBillingPlanTypeIOS.self, forKey: .billingPlanTypeIOS)
        self.bundleOriginalTransactionIdIOS = try container.decodeIfPresent(String.self, forKey: .bundleOriginalTransactionIdIOS)
        self.bundleProductIdIOS = try container.decodeIfPresent(String.self, forKey: .bundleProductIdIOS)
        self.bundleSubscriptionGroupIdIOS = try container.decodeIfPresent(String.self, forKey: .bundleSubscriptionGroupIdIOS)
        self.bundleTransactionIdIOS = try container.decodeIfPresent(String.self, forKey: .bundleTransactionIdIOS)
        self.commitmentInfoIOS = try container.decodeIfPresent(TransactionCommitmentInfoIOS.self, forKey: .commitmentInfoIOS)
        self.countryCodeIOS = try container.decodeIfPresent(String.self, forKey: .countryCodeIOS)
        self.currencyCodeIOS = try container.decodeIfPresent(String.self, forKey: .currencyCodeIOS)
        self.currencySymbolIOS = try container.decodeIfPresent(String.self, forKey: .currencySymbolIOS)
        self.currentPlanId = try container.decodeIfPresent(String.self, forKey: .currentPlanId)
        self.environmentIOS = try container.decodeIfPresent(String.self, forKey: .environmentIOS)
        self.expirationDateIOS = try container.decodeIfPresent(Double.self, forKey: .expirationDateIOS)
        self.id = try container.decode(String.self, forKey: .id)
        self.ids = try container.decodeIfPresent([String].self, forKey: .ids)
        self.isAutoRenewing = try container.decode(Bool.self, forKey: .isAutoRenewing)
        self.isUpgradedIOS = try container.decodeIfPresent(Bool.self, forKey: .isUpgradedIOS)
        self.offerIOS = try container.decodeIfPresent(PurchaseOfferIOS.self, forKey: .offerIOS)
        self.originalTransactionDateIOS = try container.decodeIfPresent(Double.self, forKey: .originalTransactionDateIOS)
        self.originalTransactionIdentifierIOS = try container.decodeIfPresent(String.self, forKey: .originalTransactionIdentifierIOS)
        self.ownershipTypeIOS = try container.decodeIfPresent(String.self, forKey: .ownershipTypeIOS)
        self.previousOriginalTransactionIdIOS = try container.decodeIfPresent(String.self, forKey: .previousOriginalTransactionIdIOS)
        self.productId = try container.decode(String.self, forKey: .productId)
        self.purchaseState = try container.decode(PurchaseState.self, forKey: .purchaseState)
        self.purchaseToken = try container.decodeIfPresent(String.self, forKey: .purchaseToken)
        self.quantity = try container.decode(Int.self, forKey: .quantity)
        self.quantityIOS = try container.decodeIfPresent(Int.self, forKey: .quantityIOS)
        self.reasonIOS = try container.decodeIfPresent(String.self, forKey: .reasonIOS)
        self.reasonStringRepresentationIOS = try container.decodeIfPresent(String.self, forKey: .reasonStringRepresentationIOS)
        self.renewalInfoIOS = try container.decodeIfPresent(RenewalInfoIOS.self, forKey: .renewalInfoIOS)
        self.revocationDateIOS = try container.decodeIfPresent(Double.self, forKey: .revocationDateIOS)
        self.revocationReasonIOS = try container.decodeIfPresent(String.self, forKey: .revocationReasonIOS)
        self.revocationTypeIOS = try container.decodeIfPresent(String.self, forKey: .revocationTypeIOS)
        self.store = store
        self.storefrontCountryCodeIOS = try container.decodeIfPresent(String.self, forKey: .storefrontCountryCodeIOS)
        guard let storeId = resolveStoreId(store, try container.decodeIfPresent(String.self, forKey: .storeId)) else {
            throw DecodingError.dataCorruptedError(forKey: .storeId, in: container, debugDescription: "Invalid store identity")
        }
        self.storeId = storeId
        self.subscriptionGroupIdIOS = try container.decodeIfPresent(String.self, forKey: .subscriptionGroupIdIOS)
        self.transactionDate = try container.decode(Double.self, forKey: .transactionDate)
        self.transactionId = try container.decode(String.self, forKey: .transactionId)
        self.transactionReasonIOS = try container.decodeIfPresent(String.self, forKey: .transactionReasonIOS)
        self.webOrderLineItemIdIOS = try container.decodeIfPresent(String.self, forKey: .webOrderLineItemIdIOS)
    }
}

public struct PurchaseOfferIOS: Codable {
    public var id: String
    public var paymentMode: String
    public var type: String

    public init(
        id: String,
        paymentMode: String,
        type: String
    ) {
        self.id = id
        self.paymentMode = paymentMode
        self.type = type
    }
}

/// Purchase the hosted-checkout server confirmed with the payment provider.
/// The store is Stripe or Paddle with the matching storeId; another payment provider is Unknown with its own storeId.
/// Available in Client Protocol 2.0.0.
public struct PurchaseWeb: Codable, PurchaseCommon {
    public var currentPlanId: String? = nil
    public var id: String
    public var ids: [String]? = nil
    /// Legacy Boolean renewal hint; true for a subscription purchase.
    public var isAutoRenewing: Bool
    /// False until finishTransaction; a finished consumable leaves the available purchases.
    public var isFinishedWeb: Bool
    public var productId: String
    public var purchaseState: PurchaseState
    /// The payment provider's checkout reference that IAPKit verifies: a Stripe Checkout Session id or a Paddle transaction id.
    public var purchaseToken: String? = nil
    public var quantity: Int
    /// Store where purchase was made
    public var store: IapStore
    /// Stable id of the payment provider behind the checkout, such as stripe or paddle.
    public var storeId: String
    /// Unix timestamp in milliseconds since January 1, 1970 UTC.
    public var transactionDate: Double
    /// Same value as id, so code reading transactionId from any purchase keeps working.
    public var transactionId: String

    public init(
        currentPlanId: String? = nil,
        id: String,
        ids: [String]? = nil,
        isAutoRenewing: Bool,
        isFinishedWeb: Bool,
        productId: String,
        purchaseState: PurchaseState,
        purchaseToken: String? = nil,
        quantity: Int,
        store: IapStore,
        storeId: String,
        transactionDate: Double,
        transactionId: String
    ) {
        self.currentPlanId = currentPlanId
        self.id = id
        self.ids = ids
        self.isAutoRenewing = isAutoRenewing
        self.isFinishedWeb = isFinishedWeb
        self.productId = productId
        self.purchaseState = purchaseState
        self.purchaseToken = purchaseToken
        self.quantity = quantity
        self.store = store
        self.storeId = storeId
        self.transactionDate = transactionDate
        self.transactionId = transactionId
    }
    private enum CodingKeys: String, CodingKey {
        case currentPlanId, id, ids, isAutoRenewing, isFinishedWeb, productId, purchaseState, purchaseToken, quantity, store, storeId, transactionDate, transactionId
    }
}

extension PurchaseWeb {
    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        let store = try container.decode(IapStore.self, forKey: .store)
        self.currentPlanId = try container.decodeIfPresent(String.self, forKey: .currentPlanId)
        self.id = try container.decode(String.self, forKey: .id)
        self.ids = try container.decodeIfPresent([String].self, forKey: .ids)
        self.isAutoRenewing = try container.decode(Bool.self, forKey: .isAutoRenewing)
        self.isFinishedWeb = try container.decode(Bool.self, forKey: .isFinishedWeb)
        self.productId = try container.decode(String.self, forKey: .productId)
        self.purchaseState = try container.decode(PurchaseState.self, forKey: .purchaseState)
        self.purchaseToken = try container.decodeIfPresent(String.self, forKey: .purchaseToken)
        self.quantity = try container.decode(Int.self, forKey: .quantity)
        self.store = store
        guard let storeId = resolveStoreId(store, try container.decodeIfPresent(String.self, forKey: .storeId)) else {
            throw DecodingError.dataCorruptedError(forKey: .storeId, in: container, debugDescription: "Invalid store identity")
        }
        self.storeId = storeId
        self.transactionDate = try container.decode(Double.self, forKey: .transactionDate)
        self.transactionId = try container.decode(String.self, forKey: .transactionId)
    }
}

/// Purchase read from the Microsoft Store on the signed-in Microsoft account.
/// The store is always Microsoft and storeId is microsoft.
/// Available in Client Protocol 2.0.0.
public struct PurchaseWindows: Codable, PurchaseCommon {
    /// Always null: a Windows plan is its add-on, so use productId.
    public var currentPlanId: String? = nil
    /// When the license expires, in Unix milliseconds; null when it never expires or its expiry is not known yet, as for a subscription just bought.
    public var expirationDateWindows: Double? = nil
    /// Identifies the purchase on this device. The Store's client API issues no transaction id:
    /// an owned add-on uses its 12-character product Store ID (the license's SKU suffix dropped), a consumable an id the adapter generates.
    public var id: String
    public var ids: [String]? = nil
    /// Legacy Boolean renewal hint; true for a subscription purchase.
    public var isAutoRenewing: Bool
    /// False until finishTransaction; true for a license read back from the Store. Finishing a consumable reports it fulfilled.
    public var isFinishedWindows: Bool
    public var productId: String
    public var purchaseState: PurchaseState
    /// Always null: the Store's client API returns no receipt.
    public var purchaseToken: String? = nil
    public var quantity: Int
    /// Store where purchase was made
    public var store: IapStore
    /// Always microsoft.
    public var storeId: String
    /// When the app saw the purchase complete, in Unix milliseconds; 0 for a purchase read back from the Store, which reports no purchase time.
    public var transactionDate: Double
    /// Always null: the Store's client API issues no transaction id.
    public var transactionId: String? = nil

    public init(
        currentPlanId: String? = nil,
        expirationDateWindows: Double? = nil,
        id: String,
        ids: [String]? = nil,
        isAutoRenewing: Bool,
        isFinishedWindows: Bool,
        productId: String,
        purchaseState: PurchaseState,
        purchaseToken: String? = nil,
        quantity: Int,
        store: IapStore,
        storeId: String,
        transactionDate: Double,
        transactionId: String? = nil
    ) {
        self.currentPlanId = currentPlanId
        self.expirationDateWindows = expirationDateWindows
        self.id = id
        self.ids = ids
        self.isAutoRenewing = isAutoRenewing
        self.isFinishedWindows = isFinishedWindows
        self.productId = productId
        self.purchaseState = purchaseState
        self.purchaseToken = purchaseToken
        self.quantity = quantity
        self.store = store
        self.storeId = storeId
        self.transactionDate = transactionDate
        self.transactionId = transactionId
    }
    private enum CodingKeys: String, CodingKey {
        case currentPlanId, expirationDateWindows, id, ids, isAutoRenewing, isFinishedWindows, productId, purchaseState, purchaseToken, quantity, store, storeId, transactionDate, transactionId
    }
}

extension PurchaseWindows {
    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        let store = try container.decode(IapStore.self, forKey: .store)
        self.currentPlanId = try container.decodeIfPresent(String.self, forKey: .currentPlanId)
        self.expirationDateWindows = try container.decodeIfPresent(Double.self, forKey: .expirationDateWindows)
        self.id = try container.decode(String.self, forKey: .id)
        self.ids = try container.decodeIfPresent([String].self, forKey: .ids)
        self.isAutoRenewing = try container.decode(Bool.self, forKey: .isAutoRenewing)
        self.isFinishedWindows = try container.decode(Bool.self, forKey: .isFinishedWindows)
        self.productId = try container.decode(String.self, forKey: .productId)
        self.purchaseState = try container.decode(PurchaseState.self, forKey: .purchaseState)
        self.purchaseToken = try container.decodeIfPresent(String.self, forKey: .purchaseToken)
        self.quantity = try container.decode(Int.self, forKey: .quantity)
        self.store = store
        guard let storeId = resolveStoreId(store, try container.decodeIfPresent(String.self, forKey: .storeId)) else {
            throw DecodingError.dataCorruptedError(forKey: .storeId, in: container, debugDescription: "Invalid store identity")
        }
        self.storeId = storeId
        self.transactionDate = try container.decode(Double.self, forKey: .transactionDate)
        self.transactionId = try container.decodeIfPresent(String.self, forKey: .transactionId)
    }
}

public struct RefundResultIOS: Codable {
    public var message: String? = nil
    public var status: String

    public init(
        message: String? = nil,
        status: String
    ) {
        self.message = message
        self.status = status
    }
}

public struct RenewalCommitmentInfoIOS: Codable {
    public var commitmentAutoRenewProductId: String
    public var commitmentAutoRenewStatus: Bool
    public var commitmentRenewalBillingPlanType: SubscriptionBillingPlanTypeIOS
    public var commitmentRenewalDate: Double
    public var commitmentRenewalPrice: Double

    public init(
        commitmentAutoRenewProductId: String,
        commitmentAutoRenewStatus: Bool,
        commitmentRenewalBillingPlanType: SubscriptionBillingPlanTypeIOS,
        commitmentRenewalDate: Double,
        commitmentRenewalPrice: Double
    ) {
        self.commitmentAutoRenewProductId = commitmentAutoRenewProductId
        self.commitmentAutoRenewStatus = commitmentAutoRenewStatus
        self.commitmentRenewalBillingPlanType = commitmentRenewalBillingPlanType
        self.commitmentRenewalDate = commitmentRenewalDate
        self.commitmentRenewalPrice = commitmentRenewalPrice
    }
}

/// Subscription renewal information from Product.SubscriptionInfo.RenewalInfo
/// https://developer.apple.com/documentation/storekit/product/subscriptioninfo/renewalinfo
public struct RenewalInfoIOS: Codable {
    public var autoRenewPreference: String? = nil
    /// Original transaction identifier for the bundle used by the next renewal.
    public var bundleOriginalTransactionId: String? = nil
    /// Product identifier for the bundle used by the next renewal.
    public var bundleProductId: String? = nil
    /// Subscription-group identifier for the bundle used by the next renewal.
    public var bundleSubscriptionGroupId: String? = nil
    /// iOS 26.4+ renewal commitment metadata for monthly subscriptions with a
    /// 12-month commitment.
    public var commitmentInfo: RenewalCommitmentInfoIOS? = nil
    /// StoreKit's raw integer expiration-reason value represented as a string.
    /// Xcode 27 adds the back-deployed unbundled case. Preserve unknown future values.
    public var expirationReason: String? = nil
    /// Grace period expiration date (milliseconds since epoch)
    /// When set, subscription is in grace period (billing issue but still has access)
    public var gracePeriodExpirationDate: Double? = nil
    /// True if subscription failed to renew due to billing issue and is retrying
    /// StoreKit exposes this directly as RenewalInfo.isInBillingRetry.
    public var isInBillingRetry: Bool? = nil
    public var jsonRepresentation: String? = nil
    /// Product ID that will be used on next renewal (when user upgrades/downgrades)
    /// If set and different from current productId, subscription will change on expiration
    public var pendingUpgradeProductId: String? = nil
    /// User's response to subscription price increase
    /// Possible values: "AGREED", "PENDING", null (no price increase)
    public var priceIncreaseStatus: String? = nil
    /// iOS 26.4+ billing plan that will renew after the current period.
    public var renewalBillingPlanType: SubscriptionBillingPlanTypeIOS? = nil
    /// Expected renewal date (milliseconds since epoch)
    /// For active subscriptions, when the next renewal/charge will occur
    public var renewalDate: Double? = nil
    /// Offer ID applied to next renewal (promotional offer, subscription offer code, etc.)
    public var renewalOfferId: String? = nil
    /// Type of offer applied to next renewal
    /// Possible values: "PROMOTIONAL", "SUBSCRIPTION_OFFER_CODE", "WIN_BACK", etc.
    public var renewalOfferType: String? = nil
    public var willAutoRenew: Bool
    /// Whether this subscription will leave its bundle and renew standalone.
    public var willUnbundle: Bool? = nil

    public init(
        autoRenewPreference: String? = nil,
        bundleOriginalTransactionId: String? = nil,
        bundleProductId: String? = nil,
        bundleSubscriptionGroupId: String? = nil,
        commitmentInfo: RenewalCommitmentInfoIOS? = nil,
        expirationReason: String? = nil,
        gracePeriodExpirationDate: Double? = nil,
        isInBillingRetry: Bool? = nil,
        jsonRepresentation: String? = nil,
        pendingUpgradeProductId: String? = nil,
        priceIncreaseStatus: String? = nil,
        renewalBillingPlanType: SubscriptionBillingPlanTypeIOS? = nil,
        renewalDate: Double? = nil,
        renewalOfferId: String? = nil,
        renewalOfferType: String? = nil,
        willAutoRenew: Bool,
        willUnbundle: Bool? = nil
    ) {
        self.autoRenewPreference = autoRenewPreference
        self.bundleOriginalTransactionId = bundleOriginalTransactionId
        self.bundleProductId = bundleProductId
        self.bundleSubscriptionGroupId = bundleSubscriptionGroupId
        self.commitmentInfo = commitmentInfo
        self.expirationReason = expirationReason
        self.gracePeriodExpirationDate = gracePeriodExpirationDate
        self.isInBillingRetry = isInBillingRetry
        self.jsonRepresentation = jsonRepresentation
        self.pendingUpgradeProductId = pendingUpgradeProductId
        self.priceIncreaseStatus = priceIncreaseStatus
        self.renewalBillingPlanType = renewalBillingPlanType
        self.renewalDate = renewalDate
        self.renewalOfferId = renewalOfferId
        self.renewalOfferType = renewalOfferType
        self.willAutoRenew = willAutoRenew
        self.willUnbundle = willUnbundle
    }
}

/// Rental details for one-time purchase products that can be rented (Android)
/// Available in Google Play Billing Library 8.0+
public struct RentalDetailsAndroid: Codable {
    /// Rental expiration period in ISO 8601 format
    /// Time after rental period ends when user can still extend
    public var rentalExpirationPeriod: String? = nil
    /// Rental period in ISO 8601 format (e.g., P7D for 7 days)
    public var rentalPeriod: String

    public init(
        rentalExpirationPeriod: String? = nil,
        rentalPeriod: String
    ) {
        self.rentalExpirationPeriod = rentalExpirationPeriod
        self.rentalPeriod = rentalPeriod
    }
}

public enum RequestPurchaseResult {
    case purchase(Purchase?)
    case purchases([Purchase]?)
}

public struct RequestVerifyPurchaseWithIapkitResult: Codable {
    /// Available in OpenIAP 2.4.0 / openiap-apple 2.4.1 / openiap-google 2.4.1.
    /// Public product payload when includeClientPayload was requested, the
    /// Apple or Google receipt is valid, and a payload exists for that product.
    public var clientPayload: IapkitProductClientPayload? = nil
    /// Available in OpenIAP 3.2.0 / openiap-apple 3.2.0 / openiap-google 3.3.0.
    /// Purchase environment returned by IAPKit. Apple, Google, Amazon, Stripe, and
    /// Paddle return `Sandbox` or `Production` when it is known; the Microsoft Store
    /// always returns `Production`. Horizon returns `Sandbox` only when this request
    /// set `sandbox`, a label Meta does not confirm. SDKs forward
    /// this string opaquely, including unknown values; apps match a store-verified
    /// environment before fulfillment.
    public var environment: String? = nil
    /// True when the purchase is valid and actionable.
    /// Only entitled, pending-acknowledgment, or ready-to-consume return true.
    /// Callers must still match productId and use the platform plus app-owned product
    /// type to choose the fulfillment path. A Microsoft Store subscription returns no
    /// productId: grant the product the request's storeProductId belongs to.
    public var isValid: Bool
    /// Available in OpenIAP 2.4.0 / openiap-apple 2.4.1 / openiap-google 2.4.1.
    /// Store-verified product identifier when the provider returns one.
    public var productId: String? = nil
    /// The current state of the purchase.
    public var state: IapkitPurchaseState
    public var store: IapStore
    /// Stable store id: apple, play, horizon, amazon, microsoft, stripe, paddle, or a community provider id.
    public var storeId: String

    public init(
        clientPayload: IapkitProductClientPayload? = nil,
        environment: String? = nil,
        isValid: Bool,
        productId: String? = nil,
        state: IapkitPurchaseState,
        store: IapStore,
        storeId: String
    ) {
        self.clientPayload = clientPayload
        self.environment = environment
        self.isValid = isValid
        self.productId = productId
        self.state = state
        self.store = store
        self.storeId = storeId
    }
    private enum CodingKeys: String, CodingKey {
        case clientPayload, environment, isValid, productId, state, store, storeId
    }
}

extension RequestVerifyPurchaseWithIapkitResult {
    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        let store = try container.decode(IapStore.self, forKey: .store)
        self.clientPayload = try container.decodeIfPresent(IapkitProductClientPayload.self, forKey: .clientPayload)
        self.environment = try container.decodeIfPresent(String.self, forKey: .environment)
        self.isValid = try container.decode(Bool.self, forKey: .isValid)
        self.productId = try container.decodeIfPresent(String.self, forKey: .productId)
        self.state = try container.decode(IapkitPurchaseState.self, forKey: .state)
        self.store = store
        guard let storeId = resolveStoreId(store, try container.decodeIfPresent(String.self, forKey: .storeId)) else {
            throw DecodingError.dataCorruptedError(forKey: .storeId, in: container, debugDescription: "Invalid store identity")
        }
        self.storeId = storeId
    }
}

/// Store-provider contract shared by the Apple and Android native bindings.
/// coreVersion names the native contract build; clientProtocolVersion names the
/// Client Protocol build. Capabilities use the conformance provider profile ids.
public struct StoreProviderDescriptor: Codable {
    public var capabilities: [String]
    public var clientProtocolVersion: String
    public var coreVersion: String
    public var platform: IapPlatform
    public var storeId: String

    public init(
        capabilities: [String],
        clientProtocolVersion: String,
        coreVersion: String,
        platform: IapPlatform,
        storeId: String
    ) {
        self.capabilities = capabilities
        self.clientProtocolVersion = clientProtocolVersion
        self.coreVersion = coreVersion
        self.platform = platform
        self.storeId = storeId
    }
}

public struct SubscriptionCommitmentInfoIOS: Codable {
    public var displayPrice: String
    public var period: SubscriptionPeriodValueIOS
    public var price: Double

    public init(
        displayPrice: String,
        period: SubscriptionPeriodValueIOS,
        price: Double
    ) {
        self.displayPrice = displayPrice
        self.period = period
        self.price = price
    }
}

/// Standardized subscription discount/promotional offer.
/// Provides a unified interface for subscription offers across iOS and Android.
///
/// Both platforms support subscription offers with different implementations:
/// - iOS: Introductory offers, promotional offers with server-side signatures
/// - Android: Offer tokens with pricing phases
///
/// @see https://openiap.dev/docs/types/subscription-offer
public struct SubscriptionOffer: Codable {
    /// [Android] Base plan identifier.
    /// Identifies which base plan this offer belongs to.
    public var basePlanIdAndroid: String? = nil
    /// Currency code (ISO 4217, e.g., "USD")
    public var currency: String? = nil
    /// Formatted display price string (e.g., "$9.99/month")
    public var displayPrice: String
    /// Unique identifier for the offer.
    /// - iOS: Discount identifier from App Store Connect
    /// - Android: offerId from the Google Play subscription offer
    public var id: String
    /// [Android] Installment plan details for this subscription offer.
    /// Only set for installment subscription plans; null for non-installment plans.
    /// Available in Google Play Billing Library 7.0+
    public var installmentPlanDetailsAndroid: InstallmentPlanDetailsAndroid? = nil
    /// [iOS] Key identifier for signature validation.
    /// Used with server-side signature generation for promotional offers.
    public var keyIdentifierIOS: String? = nil
    /// [iOS] Localized price string.
    public var localizedPriceIOS: String? = nil
    /// [iOS] Cryptographic nonce (UUID) for signature validation.
    /// Must be generated server-side for each purchase attempt.
    public var nonceIOS: String? = nil
    /// [iOS] Number of billing periods for this discount.
    public var numberOfPeriodsIOS: Int? = nil
    /// [Android] List of tags associated with this offer.
    public var offerTagsAndroid: [String]? = nil
    /// [Android] Offer token required for purchase.
    /// Must be passed to requestPurchase() when purchasing with this offer.
    public var offerTokenAndroid: String? = nil
    /// Payment mode during the offer period
    public var paymentMode: PaymentMode? = nil
    /// Subscription period for this offer
    public var period: SubscriptionPeriod? = nil
    /// Number of periods the offer applies
    public var periodCount: Int? = nil
    /// Numeric price value
    public var price: Double
    /// [Android] Pricing phases for this subscription offer.
    /// Contains detailed pricing information for each phase (trial, intro, regular).
    public var pricingPhasesAndroid: PricingPhasesAndroid? = nil
    /// [iOS] Server-generated signature for promotional offer validation.
    /// Required when applying promotional offers on iOS.
    public var signatureIOS: String? = nil
    /// [iOS] Timestamp when the signature was generated.
    /// Used for signature validation.
    public var timestampIOS: Double? = nil
    /// Type of subscription offer (Introductory or Promotional)
    public var type: DiscountOfferType

    public init(
        basePlanIdAndroid: String? = nil,
        currency: String? = nil,
        displayPrice: String,
        id: String,
        installmentPlanDetailsAndroid: InstallmentPlanDetailsAndroid? = nil,
        keyIdentifierIOS: String? = nil,
        localizedPriceIOS: String? = nil,
        nonceIOS: String? = nil,
        numberOfPeriodsIOS: Int? = nil,
        offerTagsAndroid: [String]? = nil,
        offerTokenAndroid: String? = nil,
        paymentMode: PaymentMode? = nil,
        period: SubscriptionPeriod? = nil,
        periodCount: Int? = nil,
        price: Double,
        pricingPhasesAndroid: PricingPhasesAndroid? = nil,
        signatureIOS: String? = nil,
        timestampIOS: Double? = nil,
        type: DiscountOfferType
    ) {
        self.basePlanIdAndroid = basePlanIdAndroid
        self.currency = currency
        self.displayPrice = displayPrice
        self.id = id
        self.installmentPlanDetailsAndroid = installmentPlanDetailsAndroid
        self.keyIdentifierIOS = keyIdentifierIOS
        self.localizedPriceIOS = localizedPriceIOS
        self.nonceIOS = nonceIOS
        self.numberOfPeriodsIOS = numberOfPeriodsIOS
        self.offerTagsAndroid = offerTagsAndroid
        self.offerTokenAndroid = offerTokenAndroid
        self.paymentMode = paymentMode
        self.period = period
        self.periodCount = periodCount
        self.price = price
        self.pricingPhasesAndroid = pricingPhasesAndroid
        self.signatureIOS = signatureIOS
        self.timestampIOS = timestampIOS
        self.type = type
    }
}

/// Subscription period value combining unit and count.
public struct SubscriptionPeriod: Codable {
    /// The period unit (day, week, month, year)
    public var unit: SubscriptionPeriodUnit
    /// The number of units (e.g., 1 for monthly, 3 for quarterly)
    public var value: Int

    public init(
        unit: SubscriptionPeriodUnit,
        value: Int
    ) {
        self.unit = unit
        self.value = value
    }
}

public struct SubscriptionPeriodValueIOS: Codable {
    public var unit: SubscriptionPeriodIOS
    public var value: Int

    public init(
        unit: SubscriptionPeriodIOS,
        value: Int
    ) {
        self.unit = unit
        self.value = value
    }
}

public struct SubscriptionPricingTermsIOS: Codable {
    public var billingDisplayPrice: String
    public var billingPeriod: SubscriptionPeriodValueIOS
    public var billingPlanType: SubscriptionBillingPlanTypeIOS
    public var billingPrice: Double
    public var commitmentInfo: SubscriptionCommitmentInfoIOS
    public var subscriptionOffers: [SubscriptionOffer]? = nil

    public init(
        billingDisplayPrice: String,
        billingPeriod: SubscriptionPeriodValueIOS,
        billingPlanType: SubscriptionBillingPlanTypeIOS,
        billingPrice: Double,
        commitmentInfo: SubscriptionCommitmentInfoIOS,
        subscriptionOffers: [SubscriptionOffer]? = nil
    ) {
        self.billingDisplayPrice = billingDisplayPrice
        self.billingPeriod = billingPeriod
        self.billingPlanType = billingPlanType
        self.billingPrice = billingPrice
        self.commitmentInfo = commitmentInfo
        self.subscriptionOffers = subscriptionOffers
    }
}

public struct SubscriptionStatusIOS: Codable {
    public var renewalInfo: RenewalInfoIOS? = nil
    public var state: String

    public init(
        renewalInfo: RenewalInfoIOS? = nil,
        state: String
    ) {
        self.renewalInfo = renewalInfo
        self.state = state
    }
}

public struct TransactionCommitmentInfoIOS: Codable {
    public var billingPeriodNumber: Int
    public var commitmentExpiresDate: Double
    public var commitmentPrice: Double
    public var totalBillingPeriods: Int

    public init(
        billingPeriodNumber: Int,
        commitmentExpiresDate: Double,
        commitmentPrice: Double,
        totalBillingPeriods: Int
    ) {
        self.billingPeriodNumber = billingPeriodNumber
        self.commitmentExpiresDate = commitmentExpiresDate
        self.commitmentPrice = commitmentPrice
        self.totalBillingPeriods = totalBillingPeriods
    }
}

/// User Choice Billing event details (Android)
/// Fired when a user selects alternative billing in the User Choice Billing dialog
public struct UserChoiceBillingDetails: Codable {
    /// Token that must be reported to Google Play within 24 hours
    public var externalTransactionToken: String
    /// External transaction ID of the originating subscription when the user is
    /// upgrading or downgrading a developer-billed subscription. Available in
    /// OpenIAP 2.3.0 / openiap-google 2.3.1 (requires Play Billing 9.1+).
    public var originalExternalTransactionId: String? = nil
    /// Structured product details selected in the user-choice flow, including the
    /// product type and offer token. Legacy payloads may omit this field; use
    /// products as the product-ID fallback. Available in OpenIAP 2.3.0 /
    /// openiap-google 2.3.1 (requires Play Billing 9.1+).
    public var productDetailsAndroid: [DeveloperProvidedBillingProductAndroid]? = nil
    /// List of product IDs selected by the user
    public var products: [String]

    public init(
        externalTransactionToken: String,
        originalExternalTransactionId: String? = nil,
        productDetailsAndroid: [DeveloperProvidedBillingProductAndroid]? = nil,
        products: [String]
    ) {
        self.externalTransactionToken = externalTransactionToken
        self.originalExternalTransactionId = originalExternalTransactionId
        self.productDetailsAndroid = productDetailsAndroid
        self.products = products
    }
}

/// Valid time window for when an offer is available (Android)
/// Available in Google Play Billing Library 8.0+
public struct ValidTimeWindowAndroid: Codable {
    /// End time in milliseconds since epoch
    public var endTimeMillis: String
    /// Start time in milliseconds since epoch
    public var startTimeMillis: String

    public init(
        endTimeMillis: String,
        startTimeMillis: String
    ) {
        self.endTimeMillis = endTimeMillis
        self.startTimeMillis = startTimeMillis
    }
}

public struct VerifyPurchaseResultAndroid: Codable, VerifyPurchaseResultCommon {
    public var autoRenewing: Bool
    public var betaProduct: Bool
    public var cancelDate: Double? = nil
    public var cancelReason: String? = nil
    public var deferredDate: Double? = nil
    public var deferredSku: String? = nil
    public var freeTrialEndDate: Double
    public var gracePeriodEndDate: Double
    /// Whether the purchase is valid. Uniform across every VerifyPurchaseResult
    /// variant so callers can gate entitlement without inspecting the concrete type.
    public var isValid: Bool
    public var parentProductId: String
    public var productId: String
    public var productType: String
    public var purchaseDate: Double
    public var quantity: Int
    public var receiptId: String
    public var renewalDate: Double
    public var term: String
    public var termSku: String
    public var testTransaction: Bool

    public init(
        autoRenewing: Bool,
        betaProduct: Bool,
        cancelDate: Double? = nil,
        cancelReason: String? = nil,
        deferredDate: Double? = nil,
        deferredSku: String? = nil,
        freeTrialEndDate: Double,
        gracePeriodEndDate: Double,
        isValid: Bool,
        parentProductId: String,
        productId: String,
        productType: String,
        purchaseDate: Double,
        quantity: Int,
        receiptId: String,
        renewalDate: Double,
        term: String,
        termSku: String,
        testTransaction: Bool
    ) {
        self.autoRenewing = autoRenewing
        self.betaProduct = betaProduct
        self.cancelDate = cancelDate
        self.cancelReason = cancelReason
        self.deferredDate = deferredDate
        self.deferredSku = deferredSku
        self.freeTrialEndDate = freeTrialEndDate
        self.gracePeriodEndDate = gracePeriodEndDate
        self.isValid = isValid
        self.parentProductId = parentProductId
        self.productId = productId
        self.productType = productType
        self.purchaseDate = purchaseDate
        self.quantity = quantity
        self.receiptId = receiptId
        self.renewalDate = renewalDate
        self.term = term
        self.termSku = termSku
        self.testTransaction = testTransaction
    }
}

/// Result from Meta Horizon verify_entitlement API.
/// Returns verification status and grant time for the entitlement.
public struct VerifyPurchaseResultHorizon: Codable, VerifyPurchaseResultCommon {
    /// Unix timestamp (seconds) when the entitlement was granted.
    public var grantTime: Double? = nil
    /// Whether the purchase is valid. Uniform across every VerifyPurchaseResult
    /// variant so callers can gate entitlement without inspecting the concrete type.
    public var isValid: Bool

    public init(
        grantTime: Double? = nil,
        isValid: Bool
    ) {
        self.grantTime = grantTime
        self.isValid = isValid
    }
}

public struct VerifyPurchaseResultIOS: Codable, VerifyPurchaseResultCommon {
    /// Whether the receipt is valid
    public var isValid: Bool
    /// JWS representation
    public var jwsRepresentation: String
    /// Latest transaction if available
    public var latestTransaction: Purchase? = nil
    /// Receipt data string
    public var receiptData: String

    public init(
        isValid: Bool,
        jwsRepresentation: String,
        latestTransaction: Purchase? = nil,
        receiptData: String
    ) {
        self.isValid = isValid
        self.jwsRepresentation = jwsRepresentation
        self.latestTransaction = latestTransaction
        self.receiptData = receiptData
    }
}

public struct VerifyPurchaseWithProviderError: Codable {
    public var code: String? = nil
    public var message: String

    public init(
        code: String? = nil,
        message: String
    ) {
        self.code = code
        self.message = message
    }
}

public struct VerifyPurchaseWithProviderResult: Codable {
    /// Error details if verification failed
    public var errors: [VerifyPurchaseWithProviderError]? = nil
    /// IAPKit verification result
    public var iapkit: RequestVerifyPurchaseWithIapkitResult? = nil
    public var provider: PurchaseVerificationProvider

    public init(
        errors: [VerifyPurchaseWithProviderError]? = nil,
        iapkit: RequestVerifyPurchaseWithIapkitResult? = nil,
        provider: PurchaseVerificationProvider
    ) {
        self.errors = errors
        self.iapkit = iapkit
        self.provider = provider
    }
}

public typealias VoidResult = Void

// MARK: - Input Objects

public struct AndroidSubscriptionOfferInput: Codable {
    /// Offer token
    public var offerToken: String
    /// Product SKU
    public var sku: String

    public init(
        offerToken: String,
        sku: String
    ) {
        self.offerToken = offerToken
        self.sku = sku
    }
}

/// Parameters for showing a billing program information dialog (Android)
/// Available in OpenIAP 2.1.0 / openiap-google 2.3.0 (requires Play Billing 9.1.0+).
public struct BillingProgramInformationDialogParamsAndroid: Codable {
    /// Billing program. Currently only BILLING_CHOICE is supported.
    public var billingProgram: BillingProgramAndroid
    /// External transaction token returned by the Billing Choice reporting-details flow.
    public var externalTransactionToken: String

    public init(
        billingProgram: BillingProgramAndroid = .billingChoice,
        externalTransactionToken: String
    ) {
        self.billingProgram = billingProgram
        self.externalTransactionToken = externalTransactionToken
    }
}

extension BillingProgramInformationDialogParamsAndroid {
    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        self.billingProgram = try container.decodeIfPresent(BillingProgramAndroid.self, forKey: .billingProgram) ?? .billingChoice
        self.externalTransactionToken = try container.decode(String.self, forKey: .externalTransactionToken)
    }
}

public struct DeepLinkOptions: Codable {
    /// Android package name to target (required on Android)
    public var packageNameAndroid: String?
    /// Android SKU to open (required on Android)
    public var skuAndroid: String?

    public init(
        packageNameAndroid: String? = nil,
        skuAndroid: String? = nil
    ) {
        self.packageNameAndroid = packageNameAndroid
        self.skuAndroid = skuAndroid
    }
}

/// Parameters for a developer billing option in a purchase flow (Android).
/// Used with BillingFlowParams for external payments (8.3.0+) and Billing Choice
/// (OpenIAP 2.1.0 / openiap-google 2.3.0; requires Play Billing 9.1.0+).
/// Only billingProgram is required; link fields are used when the selected program
/// links outside the app.
public struct DeveloperBillingOptionParamsAndroid: Codable {
    /// The billing program. Use EXTERNAL_PAYMENTS or BILLING_CHOICE.
    public var billingProgram: BillingProgramAndroid
    /// A pre-generated external transaction token for a Billing Choice external-link
    /// flow. Omit it when Google Play should provide the token in the callback.
    public var externalTransactionToken: String?
    /// The launch mode for the external payment link.
    /// Required only when the selected billing program links outside the app.
    public var launchMode: DeveloperBillingLaunchModeAndroid?
    /// The URI where the external payment will be processed.
    /// Required only when the selected billing program links outside the app.
    public var linkUri: String?

    public init(
        billingProgram: BillingProgramAndroid,
        externalTransactionToken: String? = nil,
        launchMode: DeveloperBillingLaunchModeAndroid? = nil,
        linkUri: String? = nil
    ) {
        self.billingProgram = billingProgram
        self.externalTransactionToken = externalTransactionToken
        self.launchMode = launchMode
        self.linkUri = linkUri
    }
}

public struct DiscountOfferInputIOS: Codable {
    /// Discount identifier
    public var identifier: String
    /// Key identifier for validation
    public var keyIdentifier: String
    /// Cryptographic nonce
    public var nonce: String
    /// Signature for validation
    public var signature: String
    /// Timestamp of discount offer
    public var timestamp: Double

    public init(identifier: String, keyIdentifier: String, nonce: String, signature: String, timestamp: Double) {
        self.identifier = identifier
        self.keyIdentifier = keyIdentifier
        self.nonce = nonce
        self.signature = signature
        self.timestamp = timestamp
    }

    private enum CodingKeys: String, CodingKey {
        case identifier, keyIdentifier, nonce, signature, timestamp
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        identifier = try container.decode(String.self, forKey: .identifier)
        keyIdentifier = try container.decode(String.self, forKey: .keyIdentifier)
        nonce = try container.decode(String.self, forKey: .nonce)
        signature = try container.decode(String.self, forKey: .signature)

        // Flexible timestamp decoding: accept Double or String
        if let timestampDouble = try? container.decode(Double.self, forKey: .timestamp) {
            timestamp = timestampDouble
        } else if let timestampString = try? container.decode(String.self, forKey: .timestamp),
                  let timestampDouble = Double(timestampString) {
            timestamp = timestampDouble
        } else {
            throw DecodingError.dataCorruptedError(
                forKey: .timestamp,
                in: container,
                debugDescription: "timestamp must be a number or numeric string"
            )
        }
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(identifier, forKey: .identifier)
        try container.encode(keyIdentifier, forKey: .keyIdentifier)
        try container.encode(nonce, forKey: .nonce)
        try container.encode(signature, forKey: .signature)
        try container.encode(timestamp, forKey: .timestamp)
    }
}

/// Apple options for openExternalPurchaseLink.
/// Available in Client Protocol 1.5.0 / openiap-apple 4.2.0.
public struct ExternalPurchaseLinkIosProps: Codable {
    /// ExternalPurchaseCustomLink token type on iOS 18.1+. Defaults to Acquisition;
    /// use LinkOut in Japan and Brazil. Ignored on iOS 17.4 to 18.0, where the
    /// notice sheet returns the token.
    public var tokenType: ExternalPurchaseCustomLinkTokenTypeIOS?

    public init(
        tokenType: ExternalPurchaseCustomLinkTokenTypeIOS? = nil
    ) {
        self.tokenType = tokenType
    }
}

/// Request for openExternalPurchaseLink.
/// On Google Play the link opens as LINK_TO_DIGITAL_CONTENT_OFFER. For another
/// link type, such as LINK_TO_APP_DOWNLOAD, call launchExternalLinkAndroid with
/// the external-offer billing program instead.
/// Available in Client Protocol 1.5.0 / openiap-apple 4.2.0 / openiap-google 4.2.0.
public struct ExternalPurchaseLinkRequest: Codable {
    /// Apple-specific options
    public var apple: ExternalPurchaseLinkIosProps?
    /// External purchase URL. On iOS 17.4 to 18.0 it must match the
    /// SKExternalPurchase link in Info.plist.
    public var url: String

    public init(
        apple: ExternalPurchaseLinkIosProps? = nil,
        url: String
    ) {
        self.apple = apple
        self.url = url
    }
}

/// Parameters for fetching Billing Choice display information (Android)
/// Available in OpenIAP 2.1.0 / openiap-google 2.3.0 (requires Play Billing 9.1.0+).
public struct GetBillingChoiceInfoParamsAndroid: Codable {
    /// Billing program. Currently only BILLING_CHOICE is supported.
    public var billingProgram: BillingProgramAndroid
    /// Desired Play Billing choice image layout.
    public var playBillingChoiceImageLayout: BillingChoiceImageLayoutAndroid
    /// BCP 47 locale tag. If omitted, Play Billing uses the user's default locale.
    public var userLocale: String?

    public init(
        billingProgram: BillingProgramAndroid = .billingChoice,
        playBillingChoiceImageLayout: BillingChoiceImageLayoutAndroid = .rectangularFourByOne,
        userLocale: String? = nil
    ) {
        self.billingProgram = billingProgram
        self.playBillingChoiceImageLayout = playBillingChoiceImageLayout
        self.userLocale = userLocale
    }
}

extension GetBillingChoiceInfoParamsAndroid {
    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        self.billingProgram = try container.decodeIfPresent(BillingProgramAndroid.self, forKey: .billingProgram) ?? .billingChoice
        self.playBillingChoiceImageLayout = try container.decodeIfPresent(BillingChoiceImageLayoutAndroid.self, forKey: .playBillingChoiceImageLayout) ?? .rectangularFourByOne
        self.userLocale = try container.decodeIfPresent(String.self, forKey: .userLocale)
    }
}

/// Parameters for showing Play billing in-app messages (Android)
/// Available in OpenIAP 2.1.0 / openiap-google 2.3.0
/// (upstream API available since Play Billing 4.1.0).
public struct InAppMessageParamsAndroid: Codable {
    /// In-app message categories to show. Defaults to transactional messages.
    public var categories: [InAppMessageCategoryAndroid]?

    public init(
        categories: [InAppMessageCategoryAndroid]? = [.transactional]
    ) {
        self.categories = categories
    }
}

extension InAppMessageParamsAndroid {
    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        self.categories = try container.decodeIfPresent([StrictInputEnum<InAppMessageCategoryAndroid>].self, forKey: .categories)?.map(\.value) ?? [.transactional]
    }
}

/// Connection initialization configuration
public struct InitConnectionConfig: Codable {
    /// Billing Choice renderer configured in Play Console. Available in OpenIAP
    /// 2.1.0 / openiap-google 2.3.0 (requires Play Billing 9.1.0+).
    /// GOOGLE_RENDERED registers the developer-provided billing listener so OpenIAP
    /// can emit the selection event. DEVELOPER_RENDERED omits that listener so the
    /// app can render its own choice screen and use the reporting/dialog/link APIs.
    /// Must match choiceScreenType returned by isBillingProgramAvailableAndroid.
    /// Defaults to GOOGLE_RENDERED.
    public var billingChoiceScreenTypeAndroid: BillingChoiceScreenTypeAndroid?
    /// Enable a specific billing program for Android (7.0+)
    /// When set, enables the specified billing program for external transactions.
    /// - USER_CHOICE_BILLING: User can select between Google Play or alternative (7.0+)
    /// - EXTERNAL_CONTENT_LINK: Link to external content (introduced in 8.2.0; use 8.2.1+)
    /// - EXTERNAL_OFFER: External offers for digital content (introduced in 8.2.0; use 8.2.1+)
    /// - EXTERNAL_PAYMENTS: Developer provided billing, Japan only (8.3.0+)
    /// - BILLING_CHOICE: Google-rendered or developer-rendered billing choice
    ///   (OpenIAP 2.1.0 / openiap-google 2.3.0; requires Play Billing 9.1.0+)
    /// - ALTERNATIVE_BILLING_ONLY: Exclusive Google Play connection for in-app alternative billing
    public var enableBillingProgramAndroid: BillingProgramAndroid?

    public init(
        billingChoiceScreenTypeAndroid: BillingChoiceScreenTypeAndroid? = .googleRendered,
        enableBillingProgramAndroid: BillingProgramAndroid? = nil
    ) {
        self.billingChoiceScreenTypeAndroid = billingChoiceScreenTypeAndroid
        self.enableBillingProgramAndroid = enableBillingProgramAndroid
    }
}

extension InitConnectionConfig {
    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        self.billingChoiceScreenTypeAndroid = try container.decodeIfPresent(BillingChoiceScreenTypeAndroid.self, forKey: .billingChoiceScreenTypeAndroid) ?? .googleRendered
        self.enableBillingProgramAndroid = try container.decodeIfPresent(BillingProgramAndroid.self, forKey: .enableBillingProgramAndroid)
    }
}

/// Parameters for launching an external link (Android)
/// Used with launchExternalLink to initiate external offer, app install, or
/// developer-rendered Billing Choice flows
/// Available in Google Play Billing Library 8.2.0+
public struct LaunchExternalLinkParamsAndroid: Codable {
    /// The billing program (EXTERNAL_CONTENT_LINK, EXTERNAL_OFFER, or BILLING_CHOICE)
    public var billingProgram: BillingProgramAndroid
    /// External transaction token for a developer-rendered Billing Choice external-link
    /// flow. Available in OpenIAP 2.1.0 / openiap-google 2.3.0
    /// (requires Play Billing 9.1.0+). Generate it with createBillingProgramReportingDetailsAndroid.
    public var externalTransactionToken: String?
    /// The external link launch mode
    public var launchMode: ExternalLinkLaunchModeAndroid
    /// The type of the external link
    public var linkType: ExternalLinkTypeAndroid
    /// The URI where the content will be accessed from
    public var linkUri: String

    public init(
        billingProgram: BillingProgramAndroid,
        externalTransactionToken: String? = nil,
        launchMode: ExternalLinkLaunchModeAndroid,
        linkType: ExternalLinkTypeAndroid,
        linkUri: String
    ) {
        self.billingProgram = billingProgram
        self.externalTransactionToken = externalTransactionToken
        self.launchMode = launchMode
        self.linkType = linkType
        self.linkUri = linkUri
    }
}

/// Standard Play Integrity request bound to a backend challenge.
public struct PlayIntegrityParamsAndroid: Codable {
    /// Google Cloud project number as decimal text, not the project ID.
    public var cloudProjectNumber: String
    /// Hash of the server challenge and request data; at most 500 UTF-8 bytes.
    public var requestHash: String

    public init(
        cloudProjectNumber: String,
        requestHash: String
    ) {
        self.cloudProjectNumber = cloudProjectNumber
        self.requestHash = requestHash
    }
}

public struct ProductRequest: Codable {
    public var skus: [String]
    public var type: ProductQueryType?

    public init(
        skus: [String],
        type: ProductQueryType? = .inApp
    ) {
        self.skus = skus
        self.type = type
    }
}

extension ProductRequest {
    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        self.skus = try container.decode([String].self, forKey: .skus)
        self.type = try container.decodeIfPresent(ProductQueryType.self, forKey: .type) ?? .inApp
    }
}

/// JWS promotional offer input for iOS 15+ (StoreKit 2, WWDC 2025).
/// New signature format using compact JWS string for promotional offers.
/// This provides a simpler alternative to the legacy signature-based promotional offers.
/// Back-deployed to iOS 15.
public struct PromotionalOfferJWSInputIOS: Codable {
    /// Compact JWS string signed by your server.
    /// The JWS should contain the promotional offer signature data.
    /// Format: header.payload.signature (base64url encoded)
    public var jws: String
    /// The promotional offer identifier from App Store Connect
    public var offerId: String

    public init(
        jws: String,
        offerId: String
    ) {
        self.jws = jws
        self.offerId = offerId
    }
}

public typealias PurchaseInput = Purchase

public struct PurchaseOptions: Codable {
    /// Also emit results through the iOS event listeners
    public var alsoPublishToEventListenerIOS: Bool?
    /// Include suspended subscriptions in the result (Android 8.1+).
    /// Suspended subscriptions have isSuspendedAndroid=true and should NOT be granted entitlements.
    /// Users should be directed to the subscription center to resolve payment issues.
    /// Default: false (only active subscriptions are returned)
    public var includeSuspendedAndroid: Bool?
    /// Limit to currently active items on iOS
    public var onlyIncludeActiveItemsIOS: Bool?

    public init(
        alsoPublishToEventListenerIOS: Bool? = nil,
        includeSuspendedAndroid: Bool? = nil,
        onlyIncludeActiveItemsIOS: Bool? = nil
    ) {
        self.alsoPublishToEventListenerIOS = alsoPublishToEventListenerIOS
        self.includeSuspendedAndroid = includeSuspendedAndroid
        self.onlyIncludeActiveItemsIOS = onlyIncludeActiveItemsIOS
    }
}

public struct PurchaseUpdatedListenerOptions: Codable {
    /// iOS only. Defaults to true. When false, listener callbacks also receive
    /// StoreKit replay events for a transaction ID that was already emitted during
    /// the current connection session. Android ignores this option.
    public var dedupeTransactionIOS: Bool?

    public init(
        dedupeTransactionIOS: Bool? = nil
    ) {
        self.dedupeTransactionIOS = dedupeTransactionIOS
    }
}

public struct RequestPurchaseAndroidProps: Codable {
    /// Developer billing option parameters for external payments and Billing Choice.
    /// Billing Choice is available in OpenIAP 2.1.0 / openiap-google 2.3.0
    /// (requires Play Billing 9.1.0+).
    public var developerBillingOption: DeveloperBillingOptionParamsAndroid?
    /// Personalized offer flag.
    /// When true, indicates the price was customized for this user.
    public var isOfferPersonalized: Bool?
    /// Obfuscated account ID
    public var obfuscatedAccountId: String?
    /// Obfuscated profile ID
    public var obfuscatedProfileId: String?
    /// Offer token for one-time purchase discounts (8.0+).
    /// Pass the offerToken from discountOffers
    /// to apply a discount offer to the purchase.
    public var offerToken: String?
    /// List of product SKUs
    public var skus: [String]

    public init(
        developerBillingOption: DeveloperBillingOptionParamsAndroid? = nil,
        isOfferPersonalized: Bool? = nil,
        obfuscatedAccountId: String? = nil,
        obfuscatedProfileId: String? = nil,
        offerToken: String? = nil,
        skus: [String]
    ) {
        self.developerBillingOption = developerBillingOption
        self.isOfferPersonalized = isOfferPersonalized
        self.obfuscatedAccountId = obfuscatedAccountId
        self.obfuscatedProfileId = obfuscatedProfileId
        self.offerToken = offerToken
        self.skus = skus
    }
}

public struct RequestPurchaseIosProps: Codable {
    /// Advanced commerce data token (iOS 15+).
    /// Used with StoreKit 2's Product.PurchaseOption.custom API for passing
    /// campaign tokens, affiliate IDs, or other attribution data.
    /// The data is formatted as JSON: {"signatureInfo": {"token": "<value>"}}
    public var advancedCommerceData: String?
    /// Auto-finish transaction (dangerous)
    public var andDangerouslyFinishTransactionAutomatically: Bool?
    /// App account token for user tracking
    public var appAccountToken: String?
    /// Purchase quantity
    public var quantity: Int?
    /// Product SKU
    public var sku: String
    /// Promotional offer to apply (subscriptions only, ignored for one-time purchases).
    /// iOS only supports promotional offers for auto-renewable subscriptions.
    public var withOffer: DiscountOfferInputIOS?

    public init(
        advancedCommerceData: String? = nil,
        andDangerouslyFinishTransactionAutomatically: Bool? = nil,
        appAccountToken: String? = nil,
        quantity: Int? = nil,
        sku: String,
        withOffer: DiscountOfferInputIOS? = nil
    ) {
        self.advancedCommerceData = advancedCommerceData
        self.andDangerouslyFinishTransactionAutomatically = andDangerouslyFinishTransactionAutomatically
        self.appAccountToken = appAccountToken
        self.quantity = quantity
        self.sku = sku
        self.withOffer = withOffer
    }
}

public struct RequestPurchaseProps: Codable {
    public var request: Request
    /// Explicit purchase type hint (defaults to in-app)
    public var type: ProductQueryType

    public init(request: Request, type: ProductQueryType? = nil) {
        switch request {
        case .purchase:
            let resolved = type ?? .inApp
            precondition(resolved == .inApp, "RequestPurchaseProps.type must be .inApp when request is purchase")
            self.type = resolved
        case .subscription:
            let resolved = type ?? .subs
            precondition(resolved == .subs, "RequestPurchaseProps.type must be .subs when request is subscription")
            self.type = resolved
        }
        self.request = request
    }

    private enum CodingKeys: String, CodingKey {
        case requestPurchase
        case requestSubscription
        case type
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        let decodedType = try container.decodeIfPresent(ProductQueryType.self, forKey: .type)
        let purchase = try container.decodeIfPresent(RequestPurchasePropsByPlatforms.self, forKey: .requestPurchase)
        let subscription = try container.decodeIfPresent(RequestSubscriptionPropsByPlatforms.self, forKey: .requestSubscription)
        guard (purchase == nil) != (subscription == nil) else {
            throw DecodingError.dataCorruptedError(forKey: .requestPurchase, in: container, debugDescription: "RequestPurchaseProps requires exactly one of requestPurchase or requestSubscription.")
        }
        if let purchase {
            let finalType = decodedType ?? .inApp
            guard finalType == .inApp else {
                throw DecodingError.dataCorruptedError(forKey: .type, in: container, debugDescription: "type must be IN_APP when requestPurchase is provided")
            }
            self.request = .purchase(purchase)
            self.type = finalType
            return
        }
        if let subscription {
            let finalType = decodedType ?? .subs
            guard finalType == .subs else {
                throw DecodingError.dataCorruptedError(forKey: .type, in: container, debugDescription: "type must be SUBS when requestSubscription is provided")
            }
            self.request = .subscription(subscription)
            self.type = finalType
            return
        }
        throw DecodingError.dataCorruptedError(forKey: .requestPurchase, in: container, debugDescription: "RequestPurchaseProps branch validation failed.")
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        switch request {
        case let .purchase(value):
            try container.encode(value, forKey: .requestPurchase)
        case let .subscription(value):
            try container.encode(value, forKey: .requestSubscription)
        }
        try container.encode(type, forKey: .type)
    }

    public enum Request {
        /// Per-platform purchase request props
        case purchase(RequestPurchasePropsByPlatforms)
        /// Per-platform subscription request props
        case subscription(RequestSubscriptionPropsByPlatforms)
    }
}

/// Platform-specific purchase request parameters.
///
/// Note: "Platforms" refers to the SDK/OS level (apple, google), not the store.
/// - apple: Uses the selected Apple-platform provider (App Store by default)
/// - google: Uses the selected Android provider (Play, Horizon, Amazon, or community)
public struct RequestPurchasePropsByPlatforms: Codable {
    /// Apple-specific purchase parameters
    public var apple: RequestPurchaseIosProps?
    /// Google-specific purchase parameters
    public var google: RequestPurchaseAndroidProps?

    public init(
        apple: RequestPurchaseIosProps? = nil,
        google: RequestPurchaseAndroidProps? = nil
    ) {
        self.apple = apple
        self.google = google
    }
}

public struct RequestSubscriptionAndroidProps: Codable {
    /// Developer billing option parameters for external payments and Billing Choice.
    /// Billing Choice is available in OpenIAP 2.1.0 / openiap-google 2.3.0
    /// (requires Play Billing 9.1.0+).
    public var developerBillingOption: DeveloperBillingOptionParamsAndroid?
    /// Personalized offer flag.
    /// When true, indicates the price was customized for this user.
    public var isOfferPersonalized: Bool?
    /// Obfuscated account ID
    public var obfuscatedAccountId: String?
    /// Obfuscated profile ID
    public var obfuscatedProfileId: String?
    /// Original external transaction ID for replacing a subscription that was
    /// purchased through developer billing. Available in OpenIAP 2.1.0 /
    /// openiap-google 2.3.0 (requires Play Billing 9.1.0+).
    public var originalExternalTransactionId: String?
    /// Purchase token for upgrades/downgrades
    public var purchaseToken: String?
    /// List of subscription SKUs
    public var skus: [String]
    /// Subscription offers
    public var subscriptionOffers: [AndroidSubscriptionOfferInput]?
    /// Product-level replacement parameters (8.1.0+)
    /// Use this instead of replacementMode for item-level replacement
    /// This singular form requires skus to contain exactly one target product.
    /// Multi-item subscription changes need a per-target replacement mapping and
    /// are rejected rather than applying one oldProductId to multiple products.
    public var subscriptionProductReplacementParams: SubscriptionProductReplacementParamsAndroid?

    public init(
        developerBillingOption: DeveloperBillingOptionParamsAndroid? = nil,
        isOfferPersonalized: Bool? = nil,
        obfuscatedAccountId: String? = nil,
        obfuscatedProfileId: String? = nil,
        originalExternalTransactionId: String? = nil,
        purchaseToken: String? = nil,
        skus: [String],
        subscriptionOffers: [AndroidSubscriptionOfferInput]? = nil,
        subscriptionProductReplacementParams: SubscriptionProductReplacementParamsAndroid? = nil
    ) {
        self.developerBillingOption = developerBillingOption
        self.isOfferPersonalized = isOfferPersonalized
        self.obfuscatedAccountId = obfuscatedAccountId
        self.obfuscatedProfileId = obfuscatedProfileId
        self.originalExternalTransactionId = originalExternalTransactionId
        self.purchaseToken = purchaseToken
        self.skus = skus
        self.subscriptionOffers = subscriptionOffers
        self.subscriptionProductReplacementParams = subscriptionProductReplacementParams
    }
}

public struct RequestSubscriptionIosProps: Codable {
    /// Advanced commerce data token (iOS 15+).
    /// Used with StoreKit 2's Product.PurchaseOption.custom API for passing
    /// campaign tokens, affiliate IDs, or other attribution data.
    /// The data is formatted as JSON: {"signatureInfo": {"token": "<value>"}}
    public var advancedCommerceData: String?
    public var andDangerouslyFinishTransactionAutomatically: Bool?
    public var appAccountToken: String?
    /// Billing plan to use when purchasing an annual subscription that offers
    /// monthly billing with a 12-month commitment (iOS 26.4+).
    public var billingPlanType: SubscriptionBillingPlanTypeIOS?
    /// Compact JWS string for overriding introductory offer eligibility
    /// (iOS 15+, WWDC 2025). When nil, the system determines eligibility.
    /// Generate the JWS on your server and pass it to StoreKit's
    /// introductoryOfferEligibility(compactJWS:) purchase option.
    public var compactJWS: String?
    /// JWS promotional offer (iOS 15+, WWDC 2025).
    /// New signature format using compact JWS string for promotional offers.
    /// Back-deployed to iOS 15.
    public var promotionalOfferJWS: PromotionalOfferJWSInputIOS?
    public var quantity: Int?
    public var sku: String
    /// Win-back offer to apply (iOS 18+)
    /// Used to re-engage churned subscribers with a discount or free trial.
    /// The offer is available when the customer is eligible and can be discovered
    /// via StoreKit Message (automatic) or subscription offer APIs.
    public var winBackOffer: WinBackOfferInputIOS?
    /// Promotional offer to apply for subscription purchases.
    /// Requires server-signed offer with nonce, timestamp, keyId, and signature.
    public var withOffer: DiscountOfferInputIOS?

    public init(
        advancedCommerceData: String? = nil,
        andDangerouslyFinishTransactionAutomatically: Bool? = nil,
        appAccountToken: String? = nil,
        billingPlanType: SubscriptionBillingPlanTypeIOS? = nil,
        compactJWS: String? = nil,
        promotionalOfferJWS: PromotionalOfferJWSInputIOS? = nil,
        quantity: Int? = nil,
        sku: String,
        winBackOffer: WinBackOfferInputIOS? = nil,
        withOffer: DiscountOfferInputIOS? = nil
    ) {
        self.advancedCommerceData = advancedCommerceData
        self.andDangerouslyFinishTransactionAutomatically = andDangerouslyFinishTransactionAutomatically
        self.appAccountToken = appAccountToken
        self.billingPlanType = billingPlanType
        self.compactJWS = compactJWS
        self.promotionalOfferJWS = promotionalOfferJWS
        self.quantity = quantity
        self.sku = sku
        self.winBackOffer = winBackOffer
        self.withOffer = withOffer
    }
}

extension RequestSubscriptionIosProps {
    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        self.advancedCommerceData = try container.decodeIfPresent(String.self, forKey: .advancedCommerceData)
        self.andDangerouslyFinishTransactionAutomatically = try container.decodeIfPresent(Bool.self, forKey: .andDangerouslyFinishTransactionAutomatically)
        self.appAccountToken = try container.decodeIfPresent(String.self, forKey: .appAccountToken)
        self.billingPlanType = try container.decodeIfPresent(StrictInputEnum<SubscriptionBillingPlanTypeIOS>.self, forKey: .billingPlanType)?.value
        self.compactJWS = try container.decodeIfPresent(String.self, forKey: .compactJWS)
        self.promotionalOfferJWS = try container.decodeIfPresent(PromotionalOfferJWSInputIOS.self, forKey: .promotionalOfferJWS)
        self.quantity = try container.decodeIfPresent(Int.self, forKey: .quantity)
        self.sku = try container.decode(String.self, forKey: .sku)
        self.winBackOffer = try container.decodeIfPresent(WinBackOfferInputIOS.self, forKey: .winBackOffer)
        self.withOffer = try container.decodeIfPresent(DiscountOfferInputIOS.self, forKey: .withOffer)
    }
}

/// Platform-specific subscription request parameters.
///
/// Note: "Platforms" refers to the SDK/OS level (apple, google), not the store.
/// - apple: Uses the selected Apple-platform provider (App Store by default)
/// - google: Uses the selected Android provider (Play, Horizon, Amazon, or community)
public struct RequestSubscriptionPropsByPlatforms: Codable {
    /// Apple-specific subscription parameters
    public var apple: RequestSubscriptionIosProps?
    /// Google-specific subscription parameters
    public var google: RequestSubscriptionAndroidProps?

    public init(
        apple: RequestSubscriptionIosProps? = nil,
        google: RequestSubscriptionAndroidProps? = nil
    ) {
        self.apple = apple
        self.google = google
    }
}

public struct RequestVerifyPurchaseWithIapkitAmazonProps: Codable {
    /// Available in OpenIAP 3.2.0 / openiap-apple 3.2.0 / openiap-google 3.3.0.
    /// Optional Amazon product id that must match the product id verified by RVS.
    public var expectedProductId: String?
    /// Amazon Appstore receipt id returned by PurchaseResponse.getReceipt().getReceiptId().
    public var receiptId: String
    /// Use Amazon RVS Cloud Sandbox for App Tester receipts.
    public var sandbox: Bool?
    /// Amazon Appstore user id returned by PurchaseResponse.getUserData().getUserId().
    public var userId: String?

    public init(
        expectedProductId: String? = nil,
        receiptId: String,
        sandbox: Bool? = nil,
        userId: String? = nil
    ) {
        self.expectedProductId = expectedProductId
        self.receiptId = receiptId
        self.sandbox = sandbox
        self.userId = userId
    }
}

public struct RequestVerifyPurchaseWithIapkitAppleProps: Codable {
    /// The JWS token returned with the purchase response.
    public var jws: String

    public init(
        jws: String
    ) {
        self.jws = jws
    }
}

public struct RequestVerifyPurchaseWithIapkitGoogleProps: Codable {
    /// The token provided to the user's device when the product or subscription was purchased.
    public var purchaseToken: String

    public init(
        purchaseToken: String
    ) {
        self.purchaseToken = purchaseToken
    }
}

public struct RequestVerifyPurchaseWithIapkitHorizonProps: Codable {
    /// Available in Client Protocol 1.6.0 / openiap-apple 4.3.0 / openiap-google 4.3.0.
    /// Marks a purchase verified from a development build: `true` makes IAPKit show
    /// it as Sandbox, and `false` clears that. When omitted, the openiap-google
    /// Horizon module sets it from whether the app is debuggable. It is the app's
    /// own dashboard label, which Meta does not confirm, and never affects whether
    /// the purchase is valid.
    /// See: https://openiap.dev/docs/types/verify-purchase-with-provider-props#request-verify-purchase-with-iapkit-horizon-props
    public var sandbox: Bool?
    /// Meta Horizon product or subscription SKU.
    public var sku: String
    /// Meta app-scoped user ID. The openiap-google Horizon module resolves the logged-in user when omitted.
    public var userId: String?

    public init(
        sandbox: Bool? = nil,
        sku: String,
        userId: String? = nil
    ) {
        self.sandbox = sandbox
        self.sku = sku
        self.userId = userId
    }
}

/// Available in Client Protocol 2.0.0.
/// Verifies a Microsoft Store add-on through the Microsoft Store collection and purchase services.
/// `purchaseKey` is required for a subscription.
/// The app makes the keys on the device: it gets service tickets from IAPKit's
/// `POST /v1/microsoft/service-tickets` and turns them into keys with
/// `store_id_keys` in the `openiap-win` crate. IAPKit verifies durables, subscriptions, and
/// developer-managed consumables, which stay `ready-to-consume` until fulfilled;
/// it does not support Store-managed consumables.
public struct RequestVerifyPurchaseWithIapkitMicrosoftProps: Codable {
    /// Microsoft Store ID key from `StoreContext.GetCustomerCollectionsIdAsync`.
    public var collectionsKey: String
    /// The add-on's product id as set in Partner Center.
    public var productId: String
    /// Microsoft Store ID key from `StoreContext.GetCustomerPurchaseIdAsync`. Required for a subscription.
    public var purchaseKey: String?
    /// The add-on's 12-character Store ID, which the Store's collection and subscription services report instead of the product id.
    public var storeProductId: String

    public init(
        collectionsKey: String,
        productId: String,
        purchaseKey: String? = nil,
        storeProductId: String
    ) {
        self.collectionsKey = collectionsKey
        self.productId = productId
        self.purchaseKey = purchaseKey
        self.storeProductId = storeProductId
    }
}

/// Available in Client Protocol 2.0.0.
/// Verifies a hosted-checkout purchase paid through Paddle.
public struct RequestVerifyPurchaseWithIapkitPaddleProps: Codable {
    /// Optional product id that must match the product the transaction paid for, as for Amazon: `PurchaseWeb.productId`.
    public var expectedProductId: String?
    /// The Paddle transaction id (`txn_…`) that paid the purchase: `PurchaseWeb.purchaseToken`.
    public var transactionId: String

    public init(
        expectedProductId: String? = nil,
        transactionId: String
    ) {
        self.expectedProductId = expectedProductId
        self.transactionId = transactionId
    }
}

/// Platform-specific verification parameters for IAPKit.
///
/// - apple: Verifies via App Store (JWS token)
/// - google: Verifies via Play Store (purchase token)
/// - horizon: Verifies via Meta Horizon (app-scoped user ID + SKU)
/// - amazon: Verifies via Amazon Appstore RVS (userId + receiptId)
/// - stripe: Verifies a Stripe Checkout Session (Client Protocol 2.0.0)
/// - paddle: Verifies a Paddle transaction (Client Protocol 2.0.0)
/// - microsoft: Verifies a Microsoft Store add-on (Client Protocol 2.0.0)
public struct RequestVerifyPurchaseWithIapkitProps: Codable {
    /// Amazon Appstore verification parameters.
    public var amazon: RequestVerifyPurchaseWithIapkitAmazonProps?
    /// API key used for the Authorization header (Bearer {apiKey}).
    public var apiKey: String?
    /// Apple App Store verification parameters.
    public var apple: RequestVerifyPurchaseWithIapkitAppleProps?
    /// Available in OpenIAP 2.3.1 / openiap-apple 2.4.0 / openiap-google 2.4.0.
    /// Base URL for the IAPKit server. Defaults to https://kit.openiap.dev.
    /// Set this to a reachable HTTP(S) origin when self-hosting or testing a local IAPKit server.
    /// The apiKey must be issued by the same IAPKit/Convex deployment as this server.
    public var baseUrl: String?
    /// Google Play Store verification parameters.
    public var google: RequestVerifyPurchaseWithIapkitGoogleProps?
    /// Meta Horizon verification parameters.
    public var horizon: RequestVerifyPurchaseWithIapkitHorizonProps?
    /// Available in OpenIAP 2.4.0 / openiap-apple 2.4.1 / openiap-google 2.4.1.
    /// Include the product's public IAPKit client payload in a valid Apple or
    /// Google verification response. Every other store accepts this option for
    /// cross-platform request compatibility but omits the payload. Defaults to
    /// false so existing response shapes and bandwidth remain unchanged.
    public var includeClientPayload: Bool?
    /// Available in Client Protocol 2.0.0.
    /// Microsoft Store verification parameters.
    public var microsoft: RequestVerifyPurchaseWithIapkitMicrosoftProps?
    /// Available in Client Protocol 2.0.0.
    /// Paddle hosted-checkout verification parameters.
    public var paddle: RequestVerifyPurchaseWithIapkitPaddleProps?
    /// Available in Client Protocol 2.0.0.
    /// Stripe hosted-checkout verification parameters.
    public var stripe: RequestVerifyPurchaseWithIapkitStripeProps?

    public init(
        amazon: RequestVerifyPurchaseWithIapkitAmazonProps? = nil,
        apiKey: String? = nil,
        apple: RequestVerifyPurchaseWithIapkitAppleProps? = nil,
        baseUrl: String? = nil,
        google: RequestVerifyPurchaseWithIapkitGoogleProps? = nil,
        horizon: RequestVerifyPurchaseWithIapkitHorizonProps? = nil,
        includeClientPayload: Bool? = nil,
        microsoft: RequestVerifyPurchaseWithIapkitMicrosoftProps? = nil,
        paddle: RequestVerifyPurchaseWithIapkitPaddleProps? = nil,
        stripe: RequestVerifyPurchaseWithIapkitStripeProps? = nil
    ) {
        self.amazon = amazon
        self.apiKey = apiKey
        self.apple = apple
        self.baseUrl = baseUrl
        self.google = google
        self.horizon = horizon
        self.includeClientPayload = includeClientPayload
        self.microsoft = microsoft
        self.paddle = paddle
        self.stripe = stripe
    }
}

/// Available in Client Protocol 2.0.0.
/// Verifies a hosted-checkout purchase paid through Stripe.
public struct RequestVerifyPurchaseWithIapkitStripeProps: Codable {
    /// The Stripe Checkout Session id (`cs_…`) the purchase was paid in: `PurchaseWeb.purchaseToken`.
    public var checkoutSessionId: String
    /// Optional product id that must match the product the session paid for, as for Amazon: `PurchaseWeb.productId`.
    public var expectedProductId: String?

    public init(
        checkoutSessionId: String,
        expectedProductId: String? = nil
    ) {
        self.checkoutSessionId = checkoutSessionId
        self.expectedProductId = expectedProductId
    }
}

/// Product-level subscription replacement parameters (Android)
/// Used with setSubscriptionProductReplacementParams in BillingFlowParams.ProductDetailsParams
/// Available in Google Play Billing Library 8.1.0+
public struct SubscriptionProductReplacementParamsAndroid: Codable {
    /// The old product ID that needs to be replaced
    public var oldProductId: String
    /// The replacement mode for this product change
    public var replacementMode: SubscriptionReplacementModeAndroid

    public init(
        oldProductId: String,
        replacementMode: SubscriptionReplacementModeAndroid
    ) {
        self.oldProductId = oldProductId
        self.replacementMode = replacementMode
    }
}

extension SubscriptionProductReplacementParamsAndroid {
    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        self.oldProductId = try container.decode(String.self, forKey: .oldProductId)
        self.replacementMode = try container.decode(StrictInputEnum<SubscriptionReplacementModeAndroid>.self, forKey: .replacementMode).value
    }
}

/// Apple app acquisition verification options. Ignored by other stores.
public struct VerifyAppOwnershipOptionsIOS: Codable {
    /// Refresh signed app transaction evidence after a user action; may prompt for authentication. Leave unset for automatic checks. Available in Client Protocol 1.0.3 / openiap-apple 4.0.3.
    public var refresh: Bool?

    public init(
        refresh: Bool? = nil
    ) {
        self.refresh = refresh
    }
}

public struct VerifyAppOwnershipProps: Codable {
    public var apple: VerifyAppOwnershipOptionsIOS?
    public var google: PlayIntegrityParamsAndroid?

    public init(
        apple: VerifyAppOwnershipOptionsIOS? = nil,
        google: PlayIntegrityParamsAndroid? = nil
    ) {
        self.apple = apple
        self.google = google
    }
}

/// Apple App Store verification parameters.
/// Used for server-side receipt validation via App Store Server API.
public struct VerifyPurchaseAppleOptions: Codable {
    /// Product SKU to validate
    public var sku: String

    public init(
        sku: String
    ) {
        self.sku = sku
    }
}

/// Google Play Store verification parameters.
/// Used for server-side receipt validation via Google Play Developer API.
///
/// ⚠️ SECURITY: Contains sensitive tokens (accessToken, purchaseToken). Do not log or persist this data.
public struct VerifyPurchaseGoogleOptions: Codable {
    /// Google OAuth2 access token for API authentication.
    /// ⚠️ Sensitive: Do not log this value.
    public var accessToken: String
    /// Whether this is a subscription purchase (affects API endpoint used)
    public var isSub: Bool?
    /// Android package name (e.g., com.example.app)
    public var packageName: String
    /// Purchase token from the purchase response.
    /// ⚠️ Sensitive: Do not log this value.
    public var purchaseToken: String
    /// Product SKU to validate
    public var sku: String

    public init(
        accessToken: String,
        isSub: Bool? = nil,
        packageName: String,
        purchaseToken: String,
        sku: String
    ) {
        self.accessToken = accessToken
        self.isSub = isSub
        self.packageName = packageName
        self.purchaseToken = purchaseToken
        self.sku = sku
    }
}

/// Meta Horizon (Quest) verification parameters.
/// Used for server-side entitlement verification via Meta's S2S API.
/// POST https://graph.oculus.com/$APP_ID/verify_entitlement
///
/// ⚠️ SECURITY: Contains sensitive token (accessToken). Do not log or persist this data.
public struct VerifyPurchaseHorizonOptions: Codable {
    /// Access token for Meta API authentication (OC|$APP_ID|$APP_SECRET or User Access Token).
    /// ⚠️ Sensitive: Do not log this value.
    public var accessToken: String
    /// The SKU for the add-on item, defined in Meta Developer Dashboard
    public var sku: String
    /// The user ID of the user whose purchase you want to verify
    public var userId: String

    public init(
        accessToken: String,
        sku: String,
        userId: String
    ) {
        self.accessToken = accessToken
        self.sku = sku
        self.userId = userId
    }
}

/// Platform-specific purchase verification parameters.
///
/// - apple: Verifies via App Store Server API
/// - google: Verifies via Google Play Developer API
/// - horizon: Verifies via Meta's S2S API (verify_entitlement endpoint)
public struct VerifyPurchaseProps: Codable {
    /// Apple App Store verification parameters.
    public var apple: VerifyPurchaseAppleOptions?
    /// Google Play Store verification parameters.
    public var google: VerifyPurchaseGoogleOptions?
    /// Meta Horizon (Quest) verification parameters.
    public var horizon: VerifyPurchaseHorizonOptions?

    public init(
        apple: VerifyPurchaseAppleOptions? = nil,
        google: VerifyPurchaseGoogleOptions? = nil,
        horizon: VerifyPurchaseHorizonOptions? = nil
    ) {
        self.apple = apple
        self.google = google
        self.horizon = horizon
    }
}

public struct VerifyPurchaseWithProviderProps: Codable {
    public var iapkit: RequestVerifyPurchaseWithIapkitProps?
    public var provider: PurchaseVerificationProvider

    public init(
        iapkit: RequestVerifyPurchaseWithIapkitProps? = nil,
        provider: PurchaseVerificationProvider
    ) {
        self.iapkit = iapkit
        self.provider = provider
    }
}

/// Win-back offer input for iOS 18+ (StoreKit 2)
/// Win-back offers are used to re-engage churned subscribers.
/// The offer is automatically presented via StoreKit Message when eligible,
/// or can be applied programmatically during purchase.
public struct WinBackOfferInputIOS: Codable {
    /// The win-back offer ID from App Store Connect
    public var offerId: String

    public init(
        offerId: String
    ) {
        self.offerId = offerId
    }
}

// MARK: - Unions

public enum Product: Codable, ProductCommon {
    case productAndroid(ProductAndroid)
    case productIos(ProductIOS)
    case productWeb(ProductWeb)
    case productWindows(ProductWindows)

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: UnionTypenameKey.self)
        let typename = try container.decodeIfPresent(String.self, forKey: .typename) ?? ""
        switch typename {
        case "ProductAndroid":
            self = .productAndroid(try ProductAndroid(from: decoder))
        case "ProductIOS":
            self = .productIos(try ProductIOS(from: decoder))
        case "ProductWeb":
            self = .productWeb(try ProductWeb(from: decoder))
        case "ProductWindows":
            self = .productWindows(try ProductWindows(from: decoder))
        default:
            let legacy = try decoder.container(keyedBy: LegacyUnionKey.self)
            if let value = try legacy.payload(ProductAndroid.self, forCase: "productAndroid") {
                self = .productAndroid(value)
            } else if let value = try legacy.payload(ProductIOS.self, forCase: "productIos") {
                self = .productIos(value)
            } else if let value = try legacy.payload(ProductWeb.self, forCase: "productWeb") {
                self = .productWeb(value)
            } else if let value = try legacy.payload(ProductWindows.self, forCase: "productWindows") {
                self = .productWindows(value)
            } else {
                throw DecodingError.dataCorruptedError(forKey: .typename, in: container, debugDescription: "Unknown __typename for Product: \(typename)")
            }
        }
    }

    public func encode(to encoder: Encoder) throws {
        switch self {
        case let .productAndroid(value):
            try value.encode(to: encoder)
            var container = encoder.container(keyedBy: UnionTypenameKey.self)
            try container.encode("ProductAndroid", forKey: .typename)
        case let .productIos(value):
            try value.encode(to: encoder)
            var container = encoder.container(keyedBy: UnionTypenameKey.self)
            try container.encode("ProductIOS", forKey: .typename)
        case let .productWeb(value):
            try value.encode(to: encoder)
            var container = encoder.container(keyedBy: UnionTypenameKey.self)
            try container.encode("ProductWeb", forKey: .typename)
        case let .productWindows(value):
            try value.encode(to: encoder)
            var container = encoder.container(keyedBy: UnionTypenameKey.self)
            try container.encode("ProductWindows", forKey: .typename)
        }
    }

    public var currency: String {
        switch self {
        case let .productAndroid(value):
            return value.currency
        case let .productIos(value):
            return value.currency
        case let .productWeb(value):
            return value.currency
        case let .productWindows(value):
            return value.currency
        }
    }

    public var debugDescription: String? {
        switch self {
        case let .productAndroid(value):
            return value.debugDescription
        case let .productIos(value):
            return value.debugDescription
        case let .productWeb(value):
            return value.debugDescription
        case let .productWindows(value):
            return value.debugDescription
        }
    }

    public var description: String {
        switch self {
        case let .productAndroid(value):
            return value.description
        case let .productIos(value):
            return value.description
        case let .productWeb(value):
            return value.description
        case let .productWindows(value):
            return value.description
        }
    }

    public var displayName: String? {
        switch self {
        case let .productAndroid(value):
            return value.displayName
        case let .productIos(value):
            return value.displayName
        case let .productWeb(value):
            return value.displayName
        case let .productWindows(value):
            return value.displayName
        }
    }

    public var displayPrice: String {
        switch self {
        case let .productAndroid(value):
            return value.displayPrice
        case let .productIos(value):
            return value.displayPrice
        case let .productWeb(value):
            return value.displayPrice
        case let .productWindows(value):
            return value.displayPrice
        }
    }

    public var id: String {
        switch self {
        case let .productAndroid(value):
            return value.id
        case let .productIos(value):
            return value.id
        case let .productWeb(value):
            return value.id
        case let .productWindows(value):
            return value.id
        }
    }

    public var platform: IapPlatform {
        switch self {
        case let .productAndroid(value):
            return value.platform
        case let .productIos(value):
            return value.platform
        case let .productWeb(value):
            return value.platform
        case let .productWindows(value):
            return value.platform
        }
    }

    public var price: Double? {
        switch self {
        case let .productAndroid(value):
            return value.price
        case let .productIos(value):
            return value.price
        case let .productWeb(value):
            return value.price
        case let .productWindows(value):
            return value.price
        }
    }

    public var title: String {
        switch self {
        case let .productAndroid(value):
            return value.title
        case let .productIos(value):
            return value.title
        case let .productWeb(value):
            return value.title
        case let .productWindows(value):
            return value.title
        }
    }

    public var type: ProductType {
        switch self {
        case let .productAndroid(value):
            return value.type
        case let .productIos(value):
            return value.type
        case let .productWeb(value):
            return value.type
        case let .productWindows(value):
            return value.type
        }
    }
}

public enum ProductOrSubscription: Codable {
    case product(Product)
    case productSubscription(ProductSubscription)

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: UnionTypenameKey.self)
        let typename = try container.decodeIfPresent(String.self, forKey: .typename) ?? ""
        switch typename {
        case "ProductAndroid", "ProductIOS", "ProductWeb", "ProductWindows":
            self = .product(try Product(from: decoder))
        case "ProductSubscriptionAndroid", "ProductSubscriptionIOS", "ProductSubscriptionWeb", "ProductSubscriptionWindows":
            self = .productSubscription(try ProductSubscription(from: decoder))
        default:
            let legacy = try decoder.container(keyedBy: LegacyUnionKey.self)
            if let value = try legacy.payload(Product.self, forCase: "product") {
                self = .product(value)
            } else if let value = try legacy.payload(ProductSubscription.self, forCase: "productSubscription") {
                self = .productSubscription(value)
            } else {
                throw DecodingError.dataCorruptedError(forKey: .typename, in: container, debugDescription: "Unknown __typename for ProductOrSubscription: \(typename)")
            }
        }
    }

    public func encode(to encoder: Encoder) throws {
        switch self {
        case let .product(value):
            try value.encode(to: encoder)
        case let .productSubscription(value):
            try value.encode(to: encoder)
        }
    }
}

public enum ProductSubscription: Codable, ProductCommon {
    case productSubscriptionAndroid(ProductSubscriptionAndroid)
    case productSubscriptionIos(ProductSubscriptionIOS)
    case productSubscriptionWeb(ProductSubscriptionWeb)
    case productSubscriptionWindows(ProductSubscriptionWindows)

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: UnionTypenameKey.self)
        let typename = try container.decodeIfPresent(String.self, forKey: .typename) ?? ""
        switch typename {
        case "ProductSubscriptionAndroid":
            self = .productSubscriptionAndroid(try ProductSubscriptionAndroid(from: decoder))
        case "ProductSubscriptionIOS":
            self = .productSubscriptionIos(try ProductSubscriptionIOS(from: decoder))
        case "ProductSubscriptionWeb":
            self = .productSubscriptionWeb(try ProductSubscriptionWeb(from: decoder))
        case "ProductSubscriptionWindows":
            self = .productSubscriptionWindows(try ProductSubscriptionWindows(from: decoder))
        default:
            let legacy = try decoder.container(keyedBy: LegacyUnionKey.self)
            if let value = try legacy.payload(ProductSubscriptionAndroid.self, forCase: "productSubscriptionAndroid") {
                self = .productSubscriptionAndroid(value)
            } else if let value = try legacy.payload(ProductSubscriptionIOS.self, forCase: "productSubscriptionIos") {
                self = .productSubscriptionIos(value)
            } else if let value = try legacy.payload(ProductSubscriptionWeb.self, forCase: "productSubscriptionWeb") {
                self = .productSubscriptionWeb(value)
            } else if let value = try legacy.payload(ProductSubscriptionWindows.self, forCase: "productSubscriptionWindows") {
                self = .productSubscriptionWindows(value)
            } else {
                throw DecodingError.dataCorruptedError(forKey: .typename, in: container, debugDescription: "Unknown __typename for ProductSubscription: \(typename)")
            }
        }
    }

    public func encode(to encoder: Encoder) throws {
        switch self {
        case let .productSubscriptionAndroid(value):
            try value.encode(to: encoder)
            var container = encoder.container(keyedBy: UnionTypenameKey.self)
            try container.encode("ProductSubscriptionAndroid", forKey: .typename)
        case let .productSubscriptionIos(value):
            try value.encode(to: encoder)
            var container = encoder.container(keyedBy: UnionTypenameKey.self)
            try container.encode("ProductSubscriptionIOS", forKey: .typename)
        case let .productSubscriptionWeb(value):
            try value.encode(to: encoder)
            var container = encoder.container(keyedBy: UnionTypenameKey.self)
            try container.encode("ProductSubscriptionWeb", forKey: .typename)
        case let .productSubscriptionWindows(value):
            try value.encode(to: encoder)
            var container = encoder.container(keyedBy: UnionTypenameKey.self)
            try container.encode("ProductSubscriptionWindows", forKey: .typename)
        }
    }

    public var currency: String {
        switch self {
        case let .productSubscriptionAndroid(value):
            return value.currency
        case let .productSubscriptionIos(value):
            return value.currency
        case let .productSubscriptionWeb(value):
            return value.currency
        case let .productSubscriptionWindows(value):
            return value.currency
        }
    }

    public var debugDescription: String? {
        switch self {
        case let .productSubscriptionAndroid(value):
            return value.debugDescription
        case let .productSubscriptionIos(value):
            return value.debugDescription
        case let .productSubscriptionWeb(value):
            return value.debugDescription
        case let .productSubscriptionWindows(value):
            return value.debugDescription
        }
    }

    public var description: String {
        switch self {
        case let .productSubscriptionAndroid(value):
            return value.description
        case let .productSubscriptionIos(value):
            return value.description
        case let .productSubscriptionWeb(value):
            return value.description
        case let .productSubscriptionWindows(value):
            return value.description
        }
    }

    public var displayName: String? {
        switch self {
        case let .productSubscriptionAndroid(value):
            return value.displayName
        case let .productSubscriptionIos(value):
            return value.displayName
        case let .productSubscriptionWeb(value):
            return value.displayName
        case let .productSubscriptionWindows(value):
            return value.displayName
        }
    }

    public var displayPrice: String {
        switch self {
        case let .productSubscriptionAndroid(value):
            return value.displayPrice
        case let .productSubscriptionIos(value):
            return value.displayPrice
        case let .productSubscriptionWeb(value):
            return value.displayPrice
        case let .productSubscriptionWindows(value):
            return value.displayPrice
        }
    }

    public var id: String {
        switch self {
        case let .productSubscriptionAndroid(value):
            return value.id
        case let .productSubscriptionIos(value):
            return value.id
        case let .productSubscriptionWeb(value):
            return value.id
        case let .productSubscriptionWindows(value):
            return value.id
        }
    }

    public var platform: IapPlatform {
        switch self {
        case let .productSubscriptionAndroid(value):
            return value.platform
        case let .productSubscriptionIos(value):
            return value.platform
        case let .productSubscriptionWeb(value):
            return value.platform
        case let .productSubscriptionWindows(value):
            return value.platform
        }
    }

    public var price: Double? {
        switch self {
        case let .productSubscriptionAndroid(value):
            return value.price
        case let .productSubscriptionIos(value):
            return value.price
        case let .productSubscriptionWeb(value):
            return value.price
        case let .productSubscriptionWindows(value):
            return value.price
        }
    }

    public var title: String {
        switch self {
        case let .productSubscriptionAndroid(value):
            return value.title
        case let .productSubscriptionIos(value):
            return value.title
        case let .productSubscriptionWeb(value):
            return value.title
        case let .productSubscriptionWindows(value):
            return value.title
        }
    }

    public var type: ProductType {
        switch self {
        case let .productSubscriptionAndroid(value):
            return value.type
        case let .productSubscriptionIos(value):
            return value.type
        case let .productSubscriptionWeb(value):
            return value.type
        case let .productSubscriptionWindows(value):
            return value.type
        }
    }
}

public enum Purchase: Codable, PurchaseCommon {
    case purchaseAndroid(PurchaseAndroid)
    case purchaseIos(PurchaseIOS)
    case purchaseWeb(PurchaseWeb)
    case purchaseWindows(PurchaseWindows)

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: UnionTypenameKey.self)
        let typename = try container.decodeIfPresent(String.self, forKey: .typename) ?? ""
        switch typename {
        case "PurchaseAndroid":
            self = .purchaseAndroid(try PurchaseAndroid(from: decoder))
        case "PurchaseIOS":
            self = .purchaseIos(try PurchaseIOS(from: decoder))
        case "PurchaseWeb":
            self = .purchaseWeb(try PurchaseWeb(from: decoder))
        case "PurchaseWindows":
            self = .purchaseWindows(try PurchaseWindows(from: decoder))
        default:
            let legacy = try decoder.container(keyedBy: LegacyUnionKey.self)
            if let value = try legacy.payload(PurchaseAndroid.self, forCase: "purchaseAndroid") {
                self = .purchaseAndroid(value)
            } else if let value = try legacy.payload(PurchaseIOS.self, forCase: "purchaseIos") {
                self = .purchaseIos(value)
            } else if let value = try legacy.payload(PurchaseWeb.self, forCase: "purchaseWeb") {
                self = .purchaseWeb(value)
            } else if let value = try legacy.payload(PurchaseWindows.self, forCase: "purchaseWindows") {
                self = .purchaseWindows(value)
            } else {
                throw DecodingError.dataCorruptedError(forKey: .typename, in: container, debugDescription: "Unknown __typename for Purchase: \(typename)")
            }
        }
    }

    public func encode(to encoder: Encoder) throws {
        switch self {
        case let .purchaseAndroid(value):
            try value.encode(to: encoder)
            var container = encoder.container(keyedBy: UnionTypenameKey.self)
            try container.encode("PurchaseAndroid", forKey: .typename)
        case let .purchaseIos(value):
            try value.encode(to: encoder)
            var container = encoder.container(keyedBy: UnionTypenameKey.self)
            try container.encode("PurchaseIOS", forKey: .typename)
        case let .purchaseWeb(value):
            try value.encode(to: encoder)
            var container = encoder.container(keyedBy: UnionTypenameKey.self)
            try container.encode("PurchaseWeb", forKey: .typename)
        case let .purchaseWindows(value):
            try value.encode(to: encoder)
            var container = encoder.container(keyedBy: UnionTypenameKey.self)
            try container.encode("PurchaseWindows", forKey: .typename)
        }
    }

    /// The current plan identifier. This is:
    /// - On Android: the basePlanId (e.g., "premium", "premium-year")
    /// - On iOS: the productId (e.g., "com.example.premium_monthly", "com.example.premium_yearly")
    /// - On web: the productId; null for a one-time purchase
    /// - On Windows: always null; use productId
    /// This provides a unified way to identify which specific plan/tier the user is subscribed to.
    public var currentPlanId: String? {
        switch self {
        case let .purchaseAndroid(value):
            return value.currentPlanId
        case let .purchaseIos(value):
            return value.currentPlanId
        case let .purchaseWeb(value):
            return value.currentPlanId
        case let .purchaseWindows(value):
            return value.currentPlanId
        }
    }

    public var id: String {
        switch self {
        case let .purchaseAndroid(value):
            return value.id
        case let .purchaseIos(value):
            return value.id
        case let .purchaseWeb(value):
            return value.id
        case let .purchaseWindows(value):
            return value.id
        }
    }

    public var ids: [String]? {
        switch self {
        case let .purchaseAndroid(value):
            return value.ids
        case let .purchaseIos(value):
            return value.ids
        case let .purchaseWeb(value):
            return value.ids
        case let .purchaseWindows(value):
            return value.ids
        }
    }

    /// Legacy Boolean renewal hint; it cannot represent unknown. Use nullable platform renewal metadata or backend status for renewal decisions.
    public var isAutoRenewing: Bool {
        switch self {
        case let .purchaseAndroid(value):
            return value.isAutoRenewing
        case let .purchaseIos(value):
            return value.isAutoRenewing
        case let .purchaseWeb(value):
            return value.isAutoRenewing
        case let .purchaseWindows(value):
            return value.isAutoRenewing
        }
    }

    public var productId: String {
        switch self {
        case let .purchaseAndroid(value):
            return value.productId
        case let .purchaseIos(value):
            return value.productId
        case let .purchaseWeb(value):
            return value.productId
        case let .purchaseWindows(value):
            return value.productId
        }
    }

    public var purchaseState: PurchaseState {
        switch self {
        case let .purchaseAndroid(value):
            return value.purchaseState
        case let .purchaseIos(value):
            return value.purchaseState
        case let .purchaseWeb(value):
            return value.purchaseState
        case let .purchaseWindows(value):
            return value.purchaseState
        }
    }

    /// Unified purchase token: iOS JWS, Android purchaseToken, Stripe Checkout Session id, or Paddle transaction id. Always null for the Microsoft Store.
    public var purchaseToken: String? {
        switch self {
        case let .purchaseAndroid(value):
            return value.purchaseToken
        case let .purchaseIos(value):
            return value.purchaseToken
        case let .purchaseWeb(value):
            return value.purchaseToken
        case let .purchaseWindows(value):
            return value.purchaseToken
        }
    }

    public var quantity: Int {
        switch self {
        case let .purchaseAndroid(value):
            return value.quantity
        case let .purchaseIos(value):
            return value.quantity
        case let .purchaseWeb(value):
            return value.quantity
        case let .purchaseWindows(value):
            return value.quantity
        }
    }

    /// Store where purchase was made
    public var store: IapStore {
        switch self {
        case let .purchaseAndroid(value):
            return value.store
        case let .purchaseIos(value):
            return value.store
        case let .purchaseWeb(value):
            return value.store
        case let .purchaseWindows(value):
            return value.store
        }
    }

    /// Stable store id: apple, play, horizon, amazon, microsoft, a hosted-checkout provider such as stripe or paddle, or a community provider id.
    public var storeId: String {
        switch self {
        case let .purchaseAndroid(value):
            return value.storeId
        case let .purchaseIos(value):
            return value.storeId
        case let .purchaseWeb(value):
            return value.storeId
        case let .purchaseWindows(value):
            return value.storeId
        }
    }

    /// Unix timestamp in milliseconds since January 1, 1970 UTC.
    public var transactionDate: Double {
        switch self {
        case let .purchaseAndroid(value):
            return value.transactionDate
        case let .purchaseIos(value):
            return value.transactionDate
        case let .purchaseWeb(value):
            return value.transactionDate
        case let .purchaseWindows(value):
            return value.transactionDate
        }
    }
}

public enum VerifyPurchaseResult: Codable, VerifyPurchaseResultCommon {
    case verifyPurchaseResultAndroid(VerifyPurchaseResultAndroid)
    case verifyPurchaseResultIos(VerifyPurchaseResultIOS)
    case verifyPurchaseResultHorizon(VerifyPurchaseResultHorizon)

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: UnionTypenameKey.self)
        let typename = try container.decodeIfPresent(String.self, forKey: .typename) ?? ""
        switch typename {
        case "VerifyPurchaseResultAndroid":
            self = .verifyPurchaseResultAndroid(try VerifyPurchaseResultAndroid(from: decoder))
        case "VerifyPurchaseResultIOS":
            self = .verifyPurchaseResultIos(try VerifyPurchaseResultIOS(from: decoder))
        case "VerifyPurchaseResultHorizon":
            self = .verifyPurchaseResultHorizon(try VerifyPurchaseResultHorizon(from: decoder))
        default:
            let legacy = try decoder.container(keyedBy: LegacyUnionKey.self)
            if let value = try legacy.payload(VerifyPurchaseResultAndroid.self, forCase: "verifyPurchaseResultAndroid") {
                self = .verifyPurchaseResultAndroid(value)
            } else if let value = try legacy.payload(VerifyPurchaseResultIOS.self, forCase: "verifyPurchaseResultIos") {
                self = .verifyPurchaseResultIos(value)
            } else if let value = try legacy.payload(VerifyPurchaseResultHorizon.self, forCase: "verifyPurchaseResultHorizon") {
                self = .verifyPurchaseResultHorizon(value)
            } else {
                throw DecodingError.dataCorruptedError(forKey: .typename, in: container, debugDescription: "Unknown __typename for VerifyPurchaseResult: \(typename)")
            }
        }
    }

    public func encode(to encoder: Encoder) throws {
        switch self {
        case let .verifyPurchaseResultAndroid(value):
            try value.encode(to: encoder)
            var container = encoder.container(keyedBy: UnionTypenameKey.self)
            try container.encode("VerifyPurchaseResultAndroid", forKey: .typename)
        case let .verifyPurchaseResultIos(value):
            try value.encode(to: encoder)
            var container = encoder.container(keyedBy: UnionTypenameKey.self)
            try container.encode("VerifyPurchaseResultIOS", forKey: .typename)
        case let .verifyPurchaseResultHorizon(value):
            try value.encode(to: encoder)
            var container = encoder.container(keyedBy: UnionTypenameKey.self)
            try container.encode("VerifyPurchaseResultHorizon", forKey: .typename)
        }
    }

    /// Whether the purchase is valid, without inspecting the concrete result variant.
    public var isValid: Bool {
        switch self {
        case let .verifyPurchaseResultAndroid(value):
            return value.isValid
        case let .verifyPurchaseResultIos(value):
            return value.isValid
        case let .verifyPurchaseResultHorizon(value):
            return value.isValid
        }
    }
}

// MARK: - Root Operations

/// GraphQL root mutation operations.
public protocol MutationResolver {
    /// Acknowledge a non-consumable purchase. Required within 3 days or Google auto-refunds.
    /// See: https://openiap.dev/docs/apis/android/acknowledge-purchase-android
    func acknowledgePurchaseAndroid(_ purchaseToken: String) async throws -> Bool
    /// Present the refund request sheet (iOS 15+). See also Features → Refund.
    /// See: https://openiap.dev/docs/apis/ios/begin-refund-request-ios
    func beginRefundRequestIOS(_ sku: String) async throws -> String?
    /// Clear pending transactions in the queue (sandbox helper).
    /// See: https://openiap.dev/docs/apis/ios/clear-transaction-ios
    func clearTransactionIOS() async throws -> Bool
    /// Consume a consumable purchase so it can be re-bought.
    /// See: https://openiap.dev/docs/apis/android/consume-purchase-android
    func consumePurchaseAndroid(_ purchaseToken: String) async throws -> Bool
    /// Create the reporting details and external transaction token required by a billing program.
    /// Introduced in Play Billing 8.2.0. External Offer and External Content Link integrations
    /// must use 8.2.1+ and create fresh details immediately before every redirect session;
    /// do not cache the token for a later redirect. The same token may report multiple purchases
    /// made during one External Offer session.
    /// Replaces the deprecated createExternalOfferReportingDetailsAsync API.
    /// Returns external transaction token needed for reporting external transactions.
    /// developerBillingType is optional. When program is BILLING_CHOICE and developerBillingType is omitted,
    /// native Android defaults it to IN_APP.
    /// For ALTERNATIVE_BILLING_ONLY, call after the information dialog succeeds; developerBillingType is ignored.
    /// The Billing Choice extension is available in OpenIAP 2.1.0 /
    /// openiap-google 2.3.0 (requires Play Billing 9.1.0+).
    /// Throws OpenIapError.NotPrepared if billing client not ready.
    /// See: https://openiap.dev/docs/apis/android/create-billing-program-reporting-details-android
    func createBillingProgramReportingDetailsAndroid(program: BillingProgramAndroid, developerBillingType: DeveloperBillingTypeAndroid?) async throws -> BillingProgramReportingDetailsAndroid
    /// Open the platform's subscription management UI.
    /// See: https://openiap.dev/docs/apis/deep-link-to-subscriptions
    func deepLinkToSubscriptions(_ options: DeepLinkOptions?) async throws -> Void
    /// Close the store connection and release resources.
    /// See: https://openiap.dev/docs/apis/end-connection
    func endConnection() async throws -> Bool
    /// Complete a transaction after server-side verification. Required on Android within 3 days.
    /// See: https://openiap.dev/docs/apis/finish-transaction
    func finishTransaction(purchase: PurchaseInput, isConsumable: Bool?) async throws -> Void
    /// Initialize the store connection. Call before any IAP API.
    /// See: https://openiap.dev/docs/apis/init-connection
    func initConnection(_ config: InitConnectionConfig?) async throws -> Bool
    /// Check whether a billing program (e.g., External Payments) is available for the current user.
    /// Replaces the deprecated isExternalOfferAvailableAsync API.
    /// Introduced in Google Play Billing Library 8.2.0. External Offer and External
    /// Content Link integrations must use 8.2.1+ because 8.2.1 fixes this API.
    /// Returns availability result with isAvailable flag.
    /// For ALTERNATIVE_BILLING_ONLY, connect with that program before checking.
    /// Throws OpenIapError.NotPrepared if billing client not ready.
    /// See: https://openiap.dev/docs/apis/android/is-billing-program-available-android
    func isBillingProgramAvailableAndroid(_ program: BillingProgramAndroid) async throws -> BillingProgramAvailabilityResultAndroid
    /// Launch an external content/offer link from inside the Billing Programs flow (introduced in
    /// Play Billing 8.2.0; External Offer and External Content Link require 8.2.1+),
    /// including developer-rendered Billing Choice external-link flows.
    /// Billing Choice availability: OpenIAP 2.1.0 / openiap-google 2.3.0
    /// (requires Play Billing 9.1.0+).
    /// Replaces the deprecated showExternalOfferInformationDialog API.
    /// Shows Play Store dialog and optionally launches external URL.
    /// Throws OpenIapError.NotPrepared if billing client not ready.
    /// See: https://openiap.dev/docs/apis/android/launch-external-link-android
    func launchExternalLinkAndroid(_ params: LaunchExternalLinkParamsAndroid) async throws -> Bool
    /// Show the store's required disclosure, open the external purchase link only
    /// after the user continues, and return the token to report from your server.
    /// The disclosure cannot be skipped. Unavailable and Cancelled are results, not
    /// errors.
    /// Available in Client Protocol 1.5.0 / openiap-apple 4.2.0 / openiap-google 4.2.0
    /// (requires iOS 17.4+ or Play Billing 8.2.1+).
    /// See: https://openiap.dev/docs/apis/open-external-purchase-link
    func openExternalPurchaseLink(_ request: ExternalPurchaseLinkRequest) async throws -> ExternalPurchaseLinkResult
    /// Open the platform's offer/promo code redemption flow.
    /// Resolves the redeemed purchase only when the store reports it synchronously;
    /// every other path resolves null, so reconcile through the purchase listeners.
    /// Throws when a redemption flow exists but cannot be opened.
    /// Available in OpenIAP 3.3.0 / openiap-apple 3.3.0 / openiap-google 3.4.0.
    /// See: https://openiap.dev/docs/apis/open-redeem-offer-code
    func openRedeemOfferCode() async throws -> Purchase?
    /// Present an external purchase link, StoreKit External (iOS 16+).
    /// See: https://openiap.dev/docs/apis/ios/present-external-purchase-link-ios
    /// @deprecated Use openExternalPurchaseLink instead. Scheduled for removal in client protocol 3.0.0.
    @available(*, deprecated, message: "Use openExternalPurchaseLink instead. Scheduled for removal in client protocol 3.0.0.")
    func presentExternalPurchaseLinkIOS(_ url: String) async throws -> ExternalPurchaseLinkResultIOS
    /// Present the external purchase notice sheet (iOS 17.4+).
    /// Uses ExternalPurchase.presentNoticeSheet() which returns a token when the user continues.
    /// Reference: https://developer.apple.com/documentation/storekit/externalpurchase/presentnoticesheet()
    /// See: https://openiap.dev/docs/apis/ios/present-external-purchase-notice-sheet-ios
    /// @deprecated Use openExternalPurchaseLink instead. Scheduled for removal in client protocol 3.0.0.
    @available(*, deprecated, message: "Use openExternalPurchaseLink instead. Scheduled for removal in client protocol 3.0.0.")
    func presentExternalPurchaseNoticeSheetIOS() async throws -> ExternalPurchaseNoticeResultIOS
    /// Initiate a purchase or subscription flow; rely on events for final state.
    /// Providers emit one canonical purchase-error event before returning or throwing a request failure.
    /// See: https://openiap.dev/docs/apis/request-purchase
    func requestPurchase(_ params: RequestPurchaseProps) async throws -> RequestPurchaseResult?
    /// Restore non-consumable and active subscription purchases.
    /// See: https://openiap.dev/docs/apis/restore-purchases
    func restorePurchases() async throws -> Void
    /// Show the Google Play Alternative Billing Only information dialog before each checkout attempt.
    /// Continue only when responseCode is OK (0).
    /// See: https://openiap.dev/docs/features/external-purchase#alternative-billing-only
    /// Available in OpenIAP 1.4.0 / openiap-google 4.1.0.
    func showAlternativeBillingOnlyInformationDialogAndroid() async throws -> BillingResultAndroid
    /// Show Google's mandatory information dialog before a developer-rendered,
    /// in-app Billing Choice screen.
    /// OpenIAP availability: 2.1.0 / openiap-google 2.3.0 (requires Play Billing 9.1.0+).
    /// Throws OpenIapError.NotPrepared if billing client not ready.
    /// See: https://openiap.dev/docs/apis/android/show-billing-program-information-dialog-android
    func showBillingProgramInformationDialogAndroid(_ params: BillingProgramInformationDialogParamsAndroid) async throws -> BillingResultAndroid
    /// Present the disclosure sheet required before linking out via ExternalPurchaseCustomLink (iOS 18.1+).
    /// Call this after a deliberate customer interaction before linking out to external purchases.
    /// Reference: https://developer.apple.com/documentation/storekit/externalpurchasecustomlink/shownotice(type:)
    /// See: https://openiap.dev/docs/apis/ios/show-external-purchase-custom-link-notice-ios
    /// Parameter noticeType: Notice type determining the style of disclosure
    func showExternalPurchaseCustomLinkNoticeIOS(_ noticeType: ExternalPurchaseCustomLinkNoticeTypeIOS) async throws -> ExternalPurchaseCustomLinkNoticeResultIOS
    /// Overlay Play billing in-app messages, such as payment issues or subscription price-change confirmations.
    /// OpenIAP availability: 2.1.0 / openiap-google 2.3.0
    /// (upstream API available since Play Billing 4.1.0).
    /// Returns a response code and, when the subscription status changes, the related purchase token.
    /// Throws OpenIapError.NotPrepared if billing client not ready.
    /// See: https://openiap.dev/docs/apis/android/show-in-app-messages-android
    func showInAppMessagesAndroid(_ params: InAppMessageParamsAndroid?) async throws -> InAppMessageResultAndroid
    /// Present the manage-subscriptions sheet and return changed purchases (iOS 15+).
    /// See: https://openiap.dev/docs/apis/ios/show-manage-subscriptions-ios
    func showManageSubscriptionsIOS() async throws -> [PurchaseIOS]
    /// Force sync transactions with the App Store (iOS 15+).
    /// See: https://openiap.dev/docs/apis/ios/sync-ios
    func syncIOS() async throws -> Bool
    /// Verify a purchase against your own backend. Every VerifyPurchaseResult
    /// variant exposes isValid, so entitlement can be gated without inspecting the
    /// concrete type. Variants add their own metadata on top: IOS carries
    /// receipt/JWS fields, Android carries Play Store receipt fields, and Horizon
    /// carries grantTime.
    /// See: https://openiap.dev/docs/features/validation#verify-purchase
    func verifyPurchase(_ options: VerifyPurchaseProps) async throws -> VerifyPurchaseResult
    /// Verify via a managed provider without standing up your own server. The
    /// PurchaseVerificationProvider enum currently exposes only IAPKit; platform
    /// availability may differ by implementation.
    /// See: https://openiap.dev/docs/features/validation#verify-purchase-with-provider
    func verifyPurchaseWithProvider(_ options: VerifyPurchaseWithProviderProps) async throws -> VerifyPurchaseWithProviderResult
}

public extension MutationResolver {
    func showAlternativeBillingOnlyInformationDialogAndroid() async throws -> BillingResultAndroid {
        throw CocoaError(.featureUnsupported)
    }
}

/// GraphQL root query operations.
public protocol QueryResolver {
    /// Whether this device allows purchases (StoreKit AppStore.canMakePayments).
    /// False while Screen Time or MDM blocks purchases; requestPurchase then
    /// rejects with iap-not-available. Reads the current value on every call and
    /// needs no connection, so check it before showing purchase UI.
    /// Available in Client Protocol 1.8.0 / openiap-apple 4.5.0.
    /// Reference: https://developer.apple.com/documentation/storekit/appstore/canmakepayments
    /// See: https://openiap.dev/docs/apis/ios/can-make-payments-ios
    func canMakePaymentsIOS() async throws -> Bool
    /// Check eligibility for the external purchase notice sheet (iOS 17.4+).
    /// Uses ExternalPurchase.canPresent.
    /// See: https://openiap.dev/docs/apis/ios/can-present-external-purchase-notice-ios
    /// @deprecated Use isExternalPurchaseLinkAvailable instead. Scheduled for removal in client protocol 3.0.0.
    @available(*, deprecated, message: "Use isExternalPurchaseLinkAvailable instead. Scheduled for removal in client protocol 3.0.0.")
    func canPresentExternalPurchaseNoticeIOS() async throws -> Bool
    /// Get the user's current entitlement for a product, using StoreKit 2 (iOS 15+).
    /// See: https://openiap.dev/docs/apis/ios/current-entitlement-ios
    func currentEntitlementIOS(_ sku: String) async throws -> PurchaseIOS?
    /// Fetch products or subscriptions from the store.
    /// See: https://openiap.dev/docs/apis/fetch-products
    func fetchProducts(_ params: ProductRequest) async throws -> FetchProductsResult
    /// Get details of all currently active subscriptions (filters by subscriptionIds when provided).
    /// See: https://openiap.dev/docs/apis/get-active-subscriptions
    func getActiveSubscriptions(_ subscriptionIds: [String]?) async throws -> [ActiveSubscription]
    /// List every StoreKit transaction (finished + unfinished) for the current user.
    /// Requires the SKIncludeConsumableInAppPurchaseHistory Info.plist key in the host app
    /// for finished consumables to be included (iOS 18+).
    /// Unlike getAvailablePurchases, always returns the iOS-specific PurchaseIOS shape.
    /// See: https://openiap.dev/docs/apis/ios/get-all-transactions-ios
    func getAllTransactionsIOS() async throws -> [PurchaseIOS]
    /// Fetch the app transaction (iOS 16+).
    /// See: https://openiap.dev/docs/apis/ios/get-app-transaction-ios
    func getAppTransactionIOS() async throws -> AppTransaction?
    /// List active purchases for the current user.
    /// See: https://openiap.dev/docs/apis/get-available-purchases
    func getAvailablePurchases(_ options: PurchaseOptions?) async throws -> [Purchase]
    /// Fetch Play Billing assets and loyalty text for developer-rendered Billing Choice screens.
    /// OpenIAP availability: 2.1.0 / openiap-google 2.3.0 (requires Play Billing 9.1.0+).
    /// Throws OpenIapError.NotPrepared if billing client is not ready.
    /// See: https://openiap.dev/docs/apis/android/get-billing-choice-info-android
    func getBillingChoiceInfoAndroid(_ params: GetBillingChoiceInfoParamsAndroid) async throws -> BillingChoiceInfoAndroid
    /// Fetch a token for Apple's External Purchase Server reporting API (iOS 18.1+).
    /// Use this token to report transactions made through ExternalPurchaseCustomLink.
    /// Reference: https://developer.apple.com/documentation/storekit/externalpurchasecustomlink/token(for:)
    /// See: https://openiap.dev/docs/apis/ios/get-external-purchase-custom-link-token-ios
    /// Parameter tokenType: Use acquisition and services for the EU flow, or in-app and link-out for Japan (iOS 26.4+) and Brazil (iOS 26.5+).
    func getExternalPurchaseCustomLinkTokenIOS(_ tokenType: ExternalPurchaseCustomLinkTokenTypeIOS) async throws -> ExternalPurchaseCustomLinkTokenResultIOS
    /// List unfinished StoreKit transactions in the queue.
    /// See: https://openiap.dev/docs/apis/ios/get-pending-transactions-ios
    func getPendingTransactionsIOS() async throws -> [PurchaseIOS]
    /// Read the App Store-promoted product, if any (iOS 15+).
    /// OpenIAP consumes PurchaseIntent.intents on iOS 16.4+ and uses the
    /// StoreKit 1 observer only on iOS 15–16.3. When PurchaseIntent carries an
    /// externally redeemed win-back offer, OpenIAP preserves it for the next
    /// matching requestPurchase unless the caller supplies an explicit win-back or
    /// promotional offer.
    /// See: https://openiap.dev/docs/apis/ios/get-promoted-product-ios
    func getPromotedProductIOS() async throws -> ProductIOS?
    /// Get base64-encoded receipt data (legacy validation).
    /// See: https://openiap.dev/docs/apis/ios/get-receipt-data-ios
    func getReceiptDataIOS() async throws -> String?
    /// Return the store-authoritative country code: ISO 3166-1 alpha-3 on Apple
    /// platforms and alpha-2 on Android. The operation fails when the store cannot
    /// provide a value; implementations must not synthesize a locale fallback.
    /// See: https://openiap.dev/docs/apis/get-storefront
    func getStorefront() async throws -> String
    /// Return the JWS string for a transaction (StoreKit 2).
    /// See: https://openiap.dev/docs/apis/ios/get-transaction-jws-ios
    func getTransactionJwsIOS(_ sku: String) async throws -> String?
    /// Check whether the user has any active subscription.
    /// See: https://openiap.dev/docs/apis/has-active-subscriptions
    func hasActiveSubscriptions(_ subscriptionIds: [String]?) async throws -> Bool
    /// Check eligibility for the custom-link variant of external purchase (iOS 18.1+).
    /// Returns true if the app can use custom external purchase links.
    /// Reference: https://developer.apple.com/documentation/storekit/externalpurchasecustomlink/iseligible
    /// See: https://openiap.dev/docs/apis/ios/is-eligible-for-external-purchase-custom-link-ios
    /// @deprecated Use isExternalPurchaseLinkAvailable instead. Scheduled for removal in client protocol 3.0.0.
    @available(*, deprecated, message: "Use isExternalPurchaseLinkAvailable instead. Scheduled for removal in client protocol 3.0.0.")
    func isEligibleForExternalPurchaseCustomLinkIOS() async throws -> Bool
    /// Check intro-offer eligibility for a subscription group.
    /// See: https://openiap.dev/docs/apis/ios/is-eligible-for-intro-offer-ios
    func isEligibleForIntroOfferIOS(_ groupID: String) async throws -> Bool
    /// Whether this device and storefront may link out to an external purchase
    /// with openExternalPurchaseLink. Returns false instead of throwing when the
    /// store program is not enabled or the user is not eligible.
    /// Available in Client Protocol 1.5.0 / openiap-apple 4.2.0 / openiap-google 4.2.0
    /// (requires iOS 17.4+ or Play Billing 8.2.1+).
    /// See: https://openiap.dev/docs/apis/is-external-purchase-link-available
    func isExternalPurchaseLinkAvailable() async throws -> Bool
    /// Check whether a transaction's JWS verification passed (StoreKit 2).
    /// See: https://openiap.dev/docs/apis/ios/is-transaction-verified-ios
    func isTransactionVerifiedIOS(_ sku: String) async throws -> Bool
    /// Get the latest verified transaction for a product, using StoreKit 2.
    /// See: https://openiap.dev/docs/apis/ios/latest-transaction-ios
    func latestTransactionIOS(_ sku: String) async throws -> PurchaseIOS?
    /// Get subscription status objects from StoreKit 2 (iOS 15+).
    /// See: https://openiap.dev/docs/apis/ios/subscription-status-ios
    func subscriptionStatusIOS(_ sku: String) async throws -> [SubscriptionStatusIOS]
    /// Verify app acquisition independently of in-app purchases.
    /// An integrity token requires backend verification; it is not a license verdict.
    /// Available in Client Protocol 1.0.1 / openiap-apple 4.0.1 / openiap-google 4.0.1.
    /// See: https://openiap.dev/docs/apis/verify-app-ownership
    func verifyAppOwnership(_ options: VerifyAppOwnershipProps?) async throws -> AppOwnershipVerificationResult
}

public extension QueryResolver {
    func canMakePaymentsIOS() async throws -> Bool {
        throw CocoaError(.featureUnsupported)
    }
    func verifyAppOwnership(_ options: VerifyAppOwnershipProps?) async throws -> AppOwnershipVerificationResult {
        throw CocoaError(.featureUnsupported)
    }
}

/// GraphQL root subscription operations.
public protocol SubscriptionResolver {
    /// Fires when a user selects developer billing in an External Payments or
    /// Billing Choice flow (Android only). The payload can contain an external
    /// transaction token, link URI, original transaction ID, and selected products.
    /// Billing Choice payload fields are available in OpenIAP 2.1.0 /
    /// openiap-google 2.3.0 (requires Play Billing 9.1.0+).
    func developerProvidedBillingAndroid() async throws -> DeveloperProvidedBillingDetailsAndroid
    /// Fires when the App Store surfaces a promoted product (iOS only).
    /// A win-back offer attached to PurchaseIntent is preserved for the next
    /// matching requestPurchase unless the caller supplies an explicit win-back or
    /// promotional offer.
    func promotedProductIOS() async throws -> String
    /// Fires when a purchase fails or is cancelled
    func purchaseError() async throws -> PurchaseError
    /// Fires when a purchase completes successfully or a pending purchase resolves
    /// Options can opt iOS listeners into duplicate StoreKit transaction replays
    /// for diagnostics; default listeners receive one event per transaction ID
    /// during a single connection session.
    func purchaseUpdated(_ options: PurchaseUpdatedListenerOptions?) async throws -> Purchase
    /// Fires when a subscription enters a billing-issue state that needs user action
    /// (payment method failed, card expired, etc.). Cross-platform unification:
    ///
    /// - iOS 16.4+ / Mac Catalyst 16.4+ / visionOS 1.0+: delivered via StoreKit 2
    ///   `Message.Reason.billingIssue`.
    /// - Android (Play flavor, Billing 8.1+): emitted when `isSuspended == true` is first detected
    ///   on a previously healthy subscription. Requires Google Play Billing Library 8.1.0 or newer.
    /// - Android (Horizon flavor): NOT emitted. The Horizon Billing Compatibility SDK implements
    ///   the Play Billing 7.0 API surface which does not expose a suspended-subscription signal.
    /// - Android (Amazon flavor): NOT emitted. Amazon Appstore IAP does not expose an
    ///   equivalent subscription billing-issue signal.
    ///
    /// Listeners should not assume the event will fire on every store. Direct users to the
    /// platform subscription management UI (`deepLinkToSubscriptions`) to resolve the issue.
    func subscriptionBillingIssue() async throws -> Purchase
    /// Fires when a user selects alternative billing in the User Choice Billing dialog (Android only)
    /// Only triggered when the user selects alternative billing instead of Google Play billing
    func userChoiceBillingAndroid() async throws -> UserChoiceBillingDetails
}

// MARK: - Root Operation Helpers

// MARK: - Mutation Helpers

public typealias MutationAcknowledgePurchaseAndroidHandler = (_ purchaseToken: String) async throws -> Bool
public typealias MutationBeginRefundRequestIOSHandler = (_ sku: String) async throws -> String?
public typealias MutationClearTransactionIOSHandler = () async throws -> Bool
public typealias MutationConsumePurchaseAndroidHandler = (_ purchaseToken: String) async throws -> Bool
public typealias MutationCreateBillingProgramReportingDetailsAndroidHandler = (_ program: BillingProgramAndroid, _ developerBillingType: DeveloperBillingTypeAndroid?) async throws -> BillingProgramReportingDetailsAndroid
public typealias MutationDeepLinkToSubscriptionsHandler = (_ options: DeepLinkOptions?) async throws -> Void
public typealias MutationEndConnectionHandler = () async throws -> Bool
public typealias MutationFinishTransactionHandler = (_ purchase: PurchaseInput, _ isConsumable: Bool?) async throws -> Void
public typealias MutationInitConnectionHandler = (_ config: InitConnectionConfig?) async throws -> Bool
public typealias MutationIsBillingProgramAvailableAndroidHandler = (_ program: BillingProgramAndroid) async throws -> BillingProgramAvailabilityResultAndroid
public typealias MutationLaunchExternalLinkAndroidHandler = (_ params: LaunchExternalLinkParamsAndroid) async throws -> Bool
public typealias MutationOpenExternalPurchaseLinkHandler = (_ request: ExternalPurchaseLinkRequest) async throws -> ExternalPurchaseLinkResult
public typealias MutationOpenRedeemOfferCodeHandler = () async throws -> Purchase?
public typealias MutationPresentExternalPurchaseLinkIOSHandler = (_ url: String) async throws -> ExternalPurchaseLinkResultIOS
public typealias MutationPresentExternalPurchaseNoticeSheetIOSHandler = () async throws -> ExternalPurchaseNoticeResultIOS
public typealias MutationRequestPurchaseHandler = (_ params: RequestPurchaseProps) async throws -> RequestPurchaseResult?
public typealias MutationRestorePurchasesHandler = () async throws -> Void
public typealias MutationShowAlternativeBillingOnlyInformationDialogAndroidHandler = () async throws -> BillingResultAndroid
public typealias MutationShowBillingProgramInformationDialogAndroidHandler = (_ params: BillingProgramInformationDialogParamsAndroid) async throws -> BillingResultAndroid
public typealias MutationShowExternalPurchaseCustomLinkNoticeIOSHandler = (_ noticeType: ExternalPurchaseCustomLinkNoticeTypeIOS) async throws -> ExternalPurchaseCustomLinkNoticeResultIOS
public typealias MutationShowInAppMessagesAndroidHandler = (_ params: InAppMessageParamsAndroid?) async throws -> InAppMessageResultAndroid
public typealias MutationShowManageSubscriptionsIOSHandler = () async throws -> [PurchaseIOS]
public typealias MutationSyncIOSHandler = () async throws -> Bool
public typealias MutationVerifyPurchaseHandler = (_ options: VerifyPurchaseProps) async throws -> VerifyPurchaseResult
public typealias MutationVerifyPurchaseWithProviderHandler = (_ options: VerifyPurchaseWithProviderProps) async throws -> VerifyPurchaseWithProviderResult

public struct MutationHandlers {
    public var acknowledgePurchaseAndroid: MutationAcknowledgePurchaseAndroidHandler?
    public var beginRefundRequestIOS: MutationBeginRefundRequestIOSHandler?
    public var clearTransactionIOS: MutationClearTransactionIOSHandler?
    public var consumePurchaseAndroid: MutationConsumePurchaseAndroidHandler?
    public var createBillingProgramReportingDetailsAndroid: MutationCreateBillingProgramReportingDetailsAndroidHandler?
    public var deepLinkToSubscriptions: MutationDeepLinkToSubscriptionsHandler?
    public var endConnection: MutationEndConnectionHandler?
    public var finishTransaction: MutationFinishTransactionHandler?
    public var initConnection: MutationInitConnectionHandler?
    public var isBillingProgramAvailableAndroid: MutationIsBillingProgramAvailableAndroidHandler?
    public var launchExternalLinkAndroid: MutationLaunchExternalLinkAndroidHandler?
    public var openExternalPurchaseLink: MutationOpenExternalPurchaseLinkHandler?
    public var openRedeemOfferCode: MutationOpenRedeemOfferCodeHandler?
    @available(*, deprecated, message: "Use openExternalPurchaseLink instead. Scheduled for removal in client protocol 3.0.0.")
    public var presentExternalPurchaseLinkIOS: MutationPresentExternalPurchaseLinkIOSHandler?
    @available(*, deprecated, message: "Use openExternalPurchaseLink instead. Scheduled for removal in client protocol 3.0.0.")
    public var presentExternalPurchaseNoticeSheetIOS: MutationPresentExternalPurchaseNoticeSheetIOSHandler?
    public var requestPurchase: MutationRequestPurchaseHandler?
    public var restorePurchases: MutationRestorePurchasesHandler?
    public var showAlternativeBillingOnlyInformationDialogAndroid: MutationShowAlternativeBillingOnlyInformationDialogAndroidHandler?
    public var showBillingProgramInformationDialogAndroid: MutationShowBillingProgramInformationDialogAndroidHandler?
    public var showExternalPurchaseCustomLinkNoticeIOS: MutationShowExternalPurchaseCustomLinkNoticeIOSHandler?
    public var showInAppMessagesAndroid: MutationShowInAppMessagesAndroidHandler?
    public var showManageSubscriptionsIOS: MutationShowManageSubscriptionsIOSHandler?
    public var syncIOS: MutationSyncIOSHandler?
    public var verifyPurchase: MutationVerifyPurchaseHandler?
    public var verifyPurchaseWithProvider: MutationVerifyPurchaseWithProviderHandler?

    public init(
        acknowledgePurchaseAndroid: MutationAcknowledgePurchaseAndroidHandler? = nil,
        beginRefundRequestIOS: MutationBeginRefundRequestIOSHandler? = nil,
        clearTransactionIOS: MutationClearTransactionIOSHandler? = nil,
        consumePurchaseAndroid: MutationConsumePurchaseAndroidHandler? = nil,
        createBillingProgramReportingDetailsAndroid: MutationCreateBillingProgramReportingDetailsAndroidHandler? = nil,
        deepLinkToSubscriptions: MutationDeepLinkToSubscriptionsHandler? = nil,
        endConnection: MutationEndConnectionHandler? = nil,
        finishTransaction: MutationFinishTransactionHandler? = nil,
        initConnection: MutationInitConnectionHandler? = nil,
        isBillingProgramAvailableAndroid: MutationIsBillingProgramAvailableAndroidHandler? = nil,
        launchExternalLinkAndroid: MutationLaunchExternalLinkAndroidHandler? = nil,
        openExternalPurchaseLink: MutationOpenExternalPurchaseLinkHandler? = nil,
        openRedeemOfferCode: MutationOpenRedeemOfferCodeHandler? = nil,
        presentExternalPurchaseLinkIOS: MutationPresentExternalPurchaseLinkIOSHandler? = nil,
        presentExternalPurchaseNoticeSheetIOS: MutationPresentExternalPurchaseNoticeSheetIOSHandler? = nil,
        requestPurchase: MutationRequestPurchaseHandler? = nil,
        restorePurchases: MutationRestorePurchasesHandler? = nil,
        showAlternativeBillingOnlyInformationDialogAndroid: MutationShowAlternativeBillingOnlyInformationDialogAndroidHandler? = nil,
        showBillingProgramInformationDialogAndroid: MutationShowBillingProgramInformationDialogAndroidHandler? = nil,
        showExternalPurchaseCustomLinkNoticeIOS: MutationShowExternalPurchaseCustomLinkNoticeIOSHandler? = nil,
        showInAppMessagesAndroid: MutationShowInAppMessagesAndroidHandler? = nil,
        showManageSubscriptionsIOS: MutationShowManageSubscriptionsIOSHandler? = nil,
        syncIOS: MutationSyncIOSHandler? = nil,
        verifyPurchase: MutationVerifyPurchaseHandler? = nil,
        verifyPurchaseWithProvider: MutationVerifyPurchaseWithProviderHandler? = nil
    ) {
        self.acknowledgePurchaseAndroid = acknowledgePurchaseAndroid
        self.beginRefundRequestIOS = beginRefundRequestIOS
        self.clearTransactionIOS = clearTransactionIOS
        self.consumePurchaseAndroid = consumePurchaseAndroid
        self.createBillingProgramReportingDetailsAndroid = createBillingProgramReportingDetailsAndroid
        self.deepLinkToSubscriptions = deepLinkToSubscriptions
        self.endConnection = endConnection
        self.finishTransaction = finishTransaction
        self.initConnection = initConnection
        self.isBillingProgramAvailableAndroid = isBillingProgramAvailableAndroid
        self.launchExternalLinkAndroid = launchExternalLinkAndroid
        self.openExternalPurchaseLink = openExternalPurchaseLink
        self.openRedeemOfferCode = openRedeemOfferCode
        self.presentExternalPurchaseLinkIOS = presentExternalPurchaseLinkIOS
        self.presentExternalPurchaseNoticeSheetIOS = presentExternalPurchaseNoticeSheetIOS
        self.requestPurchase = requestPurchase
        self.restorePurchases = restorePurchases
        self.showAlternativeBillingOnlyInformationDialogAndroid = showAlternativeBillingOnlyInformationDialogAndroid
        self.showBillingProgramInformationDialogAndroid = showBillingProgramInformationDialogAndroid
        self.showExternalPurchaseCustomLinkNoticeIOS = showExternalPurchaseCustomLinkNoticeIOS
        self.showInAppMessagesAndroid = showInAppMessagesAndroid
        self.showManageSubscriptionsIOS = showManageSubscriptionsIOS
        self.syncIOS = syncIOS
        self.verifyPurchase = verifyPurchase
        self.verifyPurchaseWithProvider = verifyPurchaseWithProvider
    }
}

// MARK: - Query Helpers

public typealias QueryCanMakePaymentsIOSHandler = () async throws -> Bool
public typealias QueryCanPresentExternalPurchaseNoticeIOSHandler = () async throws -> Bool
public typealias QueryCurrentEntitlementIOSHandler = (_ sku: String) async throws -> PurchaseIOS?
public typealias QueryFetchProductsHandler = (_ params: ProductRequest) async throws -> FetchProductsResult
public typealias QueryGetActiveSubscriptionsHandler = (_ subscriptionIds: [String]?) async throws -> [ActiveSubscription]
public typealias QueryGetAllTransactionsIOSHandler = () async throws -> [PurchaseIOS]
public typealias QueryGetAppTransactionIOSHandler = () async throws -> AppTransaction?
public typealias QueryGetAvailablePurchasesHandler = (_ options: PurchaseOptions?) async throws -> [Purchase]
public typealias QueryGetBillingChoiceInfoAndroidHandler = (_ params: GetBillingChoiceInfoParamsAndroid) async throws -> BillingChoiceInfoAndroid
public typealias QueryGetExternalPurchaseCustomLinkTokenIOSHandler = (_ tokenType: ExternalPurchaseCustomLinkTokenTypeIOS) async throws -> ExternalPurchaseCustomLinkTokenResultIOS
public typealias QueryGetPendingTransactionsIOSHandler = () async throws -> [PurchaseIOS]
public typealias QueryGetPromotedProductIOSHandler = () async throws -> ProductIOS?
public typealias QueryGetReceiptDataIOSHandler = () async throws -> String?
public typealias QueryGetStorefrontHandler = () async throws -> String
public typealias QueryGetTransactionJwsIOSHandler = (_ sku: String) async throws -> String?
public typealias QueryHasActiveSubscriptionsHandler = (_ subscriptionIds: [String]?) async throws -> Bool
public typealias QueryIsEligibleForExternalPurchaseCustomLinkIOSHandler = () async throws -> Bool
public typealias QueryIsEligibleForIntroOfferIOSHandler = (_ groupID: String) async throws -> Bool
public typealias QueryIsExternalPurchaseLinkAvailableHandler = () async throws -> Bool
public typealias QueryIsTransactionVerifiedIOSHandler = (_ sku: String) async throws -> Bool
public typealias QueryLatestTransactionIOSHandler = (_ sku: String) async throws -> PurchaseIOS?
public typealias QuerySubscriptionStatusIOSHandler = (_ sku: String) async throws -> [SubscriptionStatusIOS]
public typealias QueryVerifyAppOwnershipHandler = (_ options: VerifyAppOwnershipProps?) async throws -> AppOwnershipVerificationResult

public struct QueryHandlers {
    public var canMakePaymentsIOS: QueryCanMakePaymentsIOSHandler?
    @available(*, deprecated, message: "Use isExternalPurchaseLinkAvailable instead. Scheduled for removal in client protocol 3.0.0.")
    public var canPresentExternalPurchaseNoticeIOS: QueryCanPresentExternalPurchaseNoticeIOSHandler?
    public var currentEntitlementIOS: QueryCurrentEntitlementIOSHandler?
    public var fetchProducts: QueryFetchProductsHandler?
    public var getActiveSubscriptions: QueryGetActiveSubscriptionsHandler?
    public var getAllTransactionsIOS: QueryGetAllTransactionsIOSHandler?
    public var getAppTransactionIOS: QueryGetAppTransactionIOSHandler?
    public var getAvailablePurchases: QueryGetAvailablePurchasesHandler?
    public var getBillingChoiceInfoAndroid: QueryGetBillingChoiceInfoAndroidHandler?
    public var getExternalPurchaseCustomLinkTokenIOS: QueryGetExternalPurchaseCustomLinkTokenIOSHandler?
    public var getPendingTransactionsIOS: QueryGetPendingTransactionsIOSHandler?
    public var getPromotedProductIOS: QueryGetPromotedProductIOSHandler?
    public var getReceiptDataIOS: QueryGetReceiptDataIOSHandler?
    public var getStorefront: QueryGetStorefrontHandler?
    public var getTransactionJwsIOS: QueryGetTransactionJwsIOSHandler?
    public var hasActiveSubscriptions: QueryHasActiveSubscriptionsHandler?
    @available(*, deprecated, message: "Use isExternalPurchaseLinkAvailable instead. Scheduled for removal in client protocol 3.0.0.")
    public var isEligibleForExternalPurchaseCustomLinkIOS: QueryIsEligibleForExternalPurchaseCustomLinkIOSHandler?
    public var isEligibleForIntroOfferIOS: QueryIsEligibleForIntroOfferIOSHandler?
    public var isExternalPurchaseLinkAvailable: QueryIsExternalPurchaseLinkAvailableHandler?
    public var isTransactionVerifiedIOS: QueryIsTransactionVerifiedIOSHandler?
    public var latestTransactionIOS: QueryLatestTransactionIOSHandler?
    public var subscriptionStatusIOS: QuerySubscriptionStatusIOSHandler?
    public var verifyAppOwnership: QueryVerifyAppOwnershipHandler?

    public init(
        canPresentExternalPurchaseNoticeIOS: QueryCanPresentExternalPurchaseNoticeIOSHandler? = nil,
        currentEntitlementIOS: QueryCurrentEntitlementIOSHandler? = nil,
        fetchProducts: QueryFetchProductsHandler? = nil,
        getActiveSubscriptions: QueryGetActiveSubscriptionsHandler? = nil,
        getAllTransactionsIOS: QueryGetAllTransactionsIOSHandler? = nil,
        getAppTransactionIOS: QueryGetAppTransactionIOSHandler? = nil,
        getAvailablePurchases: QueryGetAvailablePurchasesHandler? = nil,
        getBillingChoiceInfoAndroid: QueryGetBillingChoiceInfoAndroidHandler? = nil,
        getExternalPurchaseCustomLinkTokenIOS: QueryGetExternalPurchaseCustomLinkTokenIOSHandler? = nil,
        getPendingTransactionsIOS: QueryGetPendingTransactionsIOSHandler? = nil,
        getPromotedProductIOS: QueryGetPromotedProductIOSHandler? = nil,
        getReceiptDataIOS: QueryGetReceiptDataIOSHandler? = nil,
        getStorefront: QueryGetStorefrontHandler? = nil,
        getTransactionJwsIOS: QueryGetTransactionJwsIOSHandler? = nil,
        hasActiveSubscriptions: QueryHasActiveSubscriptionsHandler? = nil,
        isEligibleForExternalPurchaseCustomLinkIOS: QueryIsEligibleForExternalPurchaseCustomLinkIOSHandler? = nil,
        isEligibleForIntroOfferIOS: QueryIsEligibleForIntroOfferIOSHandler? = nil,
        isExternalPurchaseLinkAvailable: QueryIsExternalPurchaseLinkAvailableHandler? = nil,
        isTransactionVerifiedIOS: QueryIsTransactionVerifiedIOSHandler? = nil,
        latestTransactionIOS: QueryLatestTransactionIOSHandler? = nil,
        subscriptionStatusIOS: QuerySubscriptionStatusIOSHandler? = nil,
        verifyAppOwnership: QueryVerifyAppOwnershipHandler? = nil
    ) {
        self.canPresentExternalPurchaseNoticeIOS = canPresentExternalPurchaseNoticeIOS
        self.currentEntitlementIOS = currentEntitlementIOS
        self.fetchProducts = fetchProducts
        self.getActiveSubscriptions = getActiveSubscriptions
        self.getAllTransactionsIOS = getAllTransactionsIOS
        self.getAppTransactionIOS = getAppTransactionIOS
        self.getAvailablePurchases = getAvailablePurchases
        self.getBillingChoiceInfoAndroid = getBillingChoiceInfoAndroid
        self.getExternalPurchaseCustomLinkTokenIOS = getExternalPurchaseCustomLinkTokenIOS
        self.getPendingTransactionsIOS = getPendingTransactionsIOS
        self.getPromotedProductIOS = getPromotedProductIOS
        self.getReceiptDataIOS = getReceiptDataIOS
        self.getStorefront = getStorefront
        self.getTransactionJwsIOS = getTransactionJwsIOS
        self.hasActiveSubscriptions = hasActiveSubscriptions
        self.isEligibleForExternalPurchaseCustomLinkIOS = isEligibleForExternalPurchaseCustomLinkIOS
        self.isEligibleForIntroOfferIOS = isEligibleForIntroOfferIOS
        self.isExternalPurchaseLinkAvailable = isExternalPurchaseLinkAvailable
        self.isTransactionVerifiedIOS = isTransactionVerifiedIOS
        self.latestTransactionIOS = latestTransactionIOS
        self.subscriptionStatusIOS = subscriptionStatusIOS
        self.verifyAppOwnership = verifyAppOwnership
    }
}

// MARK: - Subscription Helpers

public typealias SubscriptionDeveloperProvidedBillingAndroidHandler = () async throws -> DeveloperProvidedBillingDetailsAndroid
public typealias SubscriptionPromotedProductIOSHandler = () async throws -> String
public typealias SubscriptionPurchaseErrorHandler = () async throws -> PurchaseError
public typealias SubscriptionPurchaseUpdatedHandler = (_ options: PurchaseUpdatedListenerOptions?) async throws -> Purchase
public typealias SubscriptionSubscriptionBillingIssueHandler = () async throws -> Purchase
public typealias SubscriptionUserChoiceBillingAndroidHandler = () async throws -> UserChoiceBillingDetails

public struct SubscriptionHandlers {
    public var developerProvidedBillingAndroid: SubscriptionDeveloperProvidedBillingAndroidHandler?
    public var promotedProductIOS: SubscriptionPromotedProductIOSHandler?
    public var purchaseError: SubscriptionPurchaseErrorHandler?
    public var purchaseUpdated: SubscriptionPurchaseUpdatedHandler?
    public var subscriptionBillingIssue: SubscriptionSubscriptionBillingIssueHandler?
    public var userChoiceBillingAndroid: SubscriptionUserChoiceBillingAndroidHandler?

    public init(
        developerProvidedBillingAndroid: SubscriptionDeveloperProvidedBillingAndroidHandler? = nil,
        promotedProductIOS: SubscriptionPromotedProductIOSHandler? = nil,
        purchaseError: SubscriptionPurchaseErrorHandler? = nil,
        purchaseUpdated: SubscriptionPurchaseUpdatedHandler? = nil,
        subscriptionBillingIssue: SubscriptionSubscriptionBillingIssueHandler? = nil,
        userChoiceBillingAndroid: SubscriptionUserChoiceBillingAndroidHandler? = nil
    ) {
        self.developerProvidedBillingAndroid = developerProvidedBillingAndroid
        self.promotedProductIOS = promotedProductIOS
        self.purchaseError = purchaseError
        self.purchaseUpdated = purchaseUpdated
        self.subscriptionBillingIssue = subscriptionBillingIssue
        self.userChoiceBillingAndroid = userChoiceBillingAndroid
    }
}
