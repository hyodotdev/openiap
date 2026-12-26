import Foundation
import StoreKit

// MARK: - Objective-C Bridge for Kotlin Multiplatform
// SeeAlso: https://developer.apple.com/documentation/storekit/in-app_purchase

@available(iOS 15.0, macOS 14.0, tvOS 16.0, watchOS 8.0, *)
@objc public extension OpenIapModule {

    // MARK: - Connection Management

    @objc func initConnectionWithCompletion(_ completion: @escaping (Bool, Error?) -> Void) {
        Task {
            do {
                let result = try await initConnection()
                completion(result, nil)
            } catch {
                completion(false, error)
            }
        }
    }

    @objc func endConnectionWithCompletion(_ completion: @escaping (Bool, Error?) -> Void) {
        Task {
            do {
                let result = try await endConnection()
                completion(result, nil)
            } catch {
                completion(false, error)
            }
        }
    }

    // MARK: - Product Management

    @objc func fetchProductsWithSkus(
        _ skus: [String],
        type: String?,
        completion: @escaping ([Any]?, Error?) -> Void
    ) {
        Task {
            do {
                let productType = type.flatMap { ProductQueryType(rawValue: $0) }
                let request = ProductRequest(skus: skus, type: productType)
                let result = try await fetchProducts(request)
                completion(OpenIapSerialization.products(result), nil)
            } catch {
                completion(nil, error)
            }
        }
    }

    @objc func getPromotedProductIOSWithCompletion(_ completion: @escaping (Any?, Error?) -> Void) {
        Task {
            do {
                let product = try await getPromotedProductIOS()
                if let productIOS = product {
                    // Convert ProductIOS to dictionary
                    let dictionary = OpenIapSerialization.encode(productIOS)
                    completion(dictionary, nil)
                } else {
                    completion(nil, nil)
                }
            } catch {
                completion(nil, error)
            }
        }
    }

    // MARK: - Purchase Management

    @objc func requestPurchaseWithSku(
        _ sku: String,
        quantity: Int,
        type: String?,
        completion: @escaping (Any?, Error?) -> Void
    ) {
        Task {
            do {
                let props: RequestPurchaseProps
                // A "subs" purchase must reach the provider as a subscription request.
                if type.flatMap({ ProductQueryType(rawValue: $0) }) == .subs {
                    props = RequestPurchaseProps(
                        request: .subscription(
                            RequestSubscriptionPropsByPlatforms(
                                apple: RequestSubscriptionIosProps(quantity: quantity, sku: sku)
                            )
                        ),
                        type: .subs
                    )
                } else {
                    let iosProps = RequestPurchaseIosProps(
                        andDangerouslyFinishTransactionAutomatically: nil,
                        appAccountToken: nil,
                        quantity: quantity,
                        sku: sku,
                        withOffer: nil
                    )
                    props = RequestPurchaseProps(
                        request: .purchase(
                            RequestPurchasePropsByPlatforms(apple: iosProps)
                        ),
                        type: .inApp
                    )
                }

                let result = try await requestPurchase(props)

                switch result {
                case .purchase(let purchase):
                    if let purchase = purchase {
                        let dictionary = OpenIapSerialization.purchase(purchase)
                        completion(dictionary, nil)
                    } else {
                        completion(nil, nil)
                    }
                case .purchases(let purchases):
                    if let firstPurchase = purchases?.first {
                        let dictionary = OpenIapSerialization.purchase(firstPurchase)
                        completion(dictionary, nil)
                    } else {
                        completion(nil, nil)
                    }
                case .none:
                    completion(nil, nil)
                }
            } catch {
                completion(nil, error)
            }
        }
    }

    @objc func requestPurchaseWithJSON(
        _ payloadJSON: String,
        completion: @escaping (Any?, Error?) -> Void
    ) {
        do {
            guard let payload = try JSONSerialization.jsonObject(with: Data(payloadJSON.utf8)) as? [String: Any] else {
                throw PurchaseError.make(code: .developerError, message: "Purchase request must be a dictionary")
            }
            requestPurchaseWithPayload(payload, completion: completion)
        } catch { completion(nil, error) }
    }

    @objc func requestPurchaseWithPayload(
        _ payload: [String: Any],
        completion: @escaping (Any?, Error?) -> Void
    ) {
        Task {
            do {
                let props = try OpenIapSerialization.requestPurchaseProps(from: payload)
                let result = try await requestPurchase(props)

                switch result {
                case .purchase(let purchase):
                    if let purchase = purchase {
                        completion(OpenIapSerialization.purchase(purchase), nil)
                    } else {
                        completion(nil, nil)
                    }
                case .purchases(let purchases):
                    if let firstPurchase = purchases?.first {
                        completion(OpenIapSerialization.purchase(firstPurchase), nil)
                    } else {
                        completion(nil, nil)
                    }
                case .none:
                    completion(nil, nil)
                }
            } catch {
                completion(nil, error)
            }
        }
    }

    /// Extended subscription request with iOS 15+ / iOS 18+ options
    /// - Parameters:
    ///   - sku: The product SKU
    ///   - offer: Signature-based promotional offer (DiscountOfferInputIOS)
    ///   - compactJWS: JWS for introductory offer eligibility override (iOS 15+, WWDC 2025)
    ///   - promotionalOfferJWS: JWS promotional offer dict with "offerId" and "jws" keys (iOS 15+, WWDC 2025)
    ///   - winBackOfferId: Win-back offer ID (iOS 18+)
    ///   - billingPlanType: Billing plan type ("monthly" or "up-front", iOS 26.4+)
    ///   - completion: Completion handler
    @objc func requestSubscriptionWithSku(
        _ sku: String,
        offer: [String: Any]?,
        compactJWS: String?,
        promotionalOfferJWS: [String: Any]?,
        winBackOfferId: String?,
        billingPlanType: String?,
        completion: @escaping (Any?, Error?) -> Void
    ) {
        Task {
            do {
                // A malformed offer must fail: dropping it would buy at full price.
                let discountOffer: DiscountOfferInputIOS?
                if let offer {
                    guard let parsedOffer = OpenIapSerialization.discountOffer(from: offer) else {
                        completion(
                            nil,
                            PurchaseError.make(
                                code: .developerError,
                                productId: sku,
                                message: "offer must include identifier, keyIdentifier, nonce, signature, and timestamp."
                            )
                        )
                        return
                    }
                    discountOffer = parsedOffer
                } else {
                    discountOffer = nil
                }

                // Parse JWS promotional offer (iOS 15+, WWDC 2025)
                let jwsOffer: PromotionalOfferJWSInputIOS?
                if let promotionalOfferJWS {
                    guard let offerId = promotionalOfferJWS["offerId"] as? String, !offerId.isEmpty,
                        let jws = promotionalOfferJWS["jws"] as? String, !jws.isEmpty else {
                        completion(
                            nil,
                            PurchaseError.make(
                                code: .developerError,
                                productId: sku,
                                message: "promotionalOfferJWS must include offerId and jws."
                            )
                        )
                        return
                    }
                    jwsOffer = PromotionalOfferJWSInputIOS(jws: jws, offerId: offerId)
                } else {
                    jwsOffer = nil
                }

                // Parse win-back offer (iOS 18+)
                let winBack: WinBackOfferInputIOS? = if let offerId = winBackOfferId {
                    WinBackOfferInputIOS(offerId: offerId)
                } else {
                    nil
                }

                let billingPlan: SubscriptionBillingPlanTypeIOS?
                if let billingPlanType {
                    guard let parsedBillingPlan = SubscriptionBillingPlanTypeIOS(rawValue: billingPlanType),
                        parsedBillingPlan != .unknown else {
                        completion(
                            nil,
                            PurchaseError.make(
                                code: .developerError,
                                productId: sku,
                                message: "billingPlanType must be \"monthly\" or \"up-front\"."
                            )
                        )
                        return
                    }
                    billingPlan = parsedBillingPlan
                } else {
                    billingPlan = nil
                }

                let iosProps = RequestSubscriptionIosProps(
                    andDangerouslyFinishTransactionAutomatically: nil,
                    appAccountToken: nil,
                    billingPlanType: billingPlan,
                    compactJWS: compactJWS,
                    promotionalOfferJWS: jwsOffer,
                    sku: sku,
                    winBackOffer: winBack,
                    withOffer: discountOffer
                )
                let props = RequestPurchaseProps(
                    request: .subscription(
                        RequestSubscriptionPropsByPlatforms(apple: iosProps)
                    ),
                    type: .subs
                )

                let result = try await requestPurchase(props)

                switch result {
                case .purchase(let purchase):
                    if let purchase = purchase {
                        let dictionary = OpenIapSerialization.purchase(purchase)
                        completion(dictionary, nil)
                    } else {
                        completion(nil, nil)
                    }
                case .purchases(let purchases):
                    if let firstPurchase = purchases?.first {
                        let dictionary = OpenIapSerialization.purchase(firstPurchase)
                        completion(dictionary, nil)
                    } else {
                        completion(nil, nil)
                    }
                case .none:
                    completion(nil, nil)
                }
            } catch {
                completion(nil, error)
            }
        }
    }

    @objc func restorePurchasesWithCompletion(_ completion: @escaping (Error?) -> Void) {
        Task {
            do {
                try await restorePurchases()
                completion(nil)
            } catch {
                completion(error)
            }
        }
    }

    @objc func getAvailablePurchasesWithCompletion(_ completion: @escaping ([Any]?, Error?) -> Void) {
        Task {
            do {
                let purchases = try await getAvailablePurchases(nil)
                let dictionaries = try OpenIapSerialization.purchasesRequired(purchases)
                completion(dictionaries, nil)
            } catch {
                completion(nil, error)
            }
        }
    }

    @objc func getAvailablePurchasesWithOptions(
        _ options: [String: Any]?,
        completion: @escaping ([Any]?, Error?) -> Void
    ) {
        Task {
            do {
                let purchaseOptions = try options.map { try OpenIapSerialization.purchaseOptions(from: $0) }
                let purchases = try await getAvailablePurchases(purchaseOptions)
                let dictionaries = try OpenIapSerialization.purchasesRequired(purchases)
                completion(dictionaries, nil)
            } catch {
                completion(nil, error)
            }
        }
    }

    @objc func getAllTransactionsIOSWithCompletion(_ completion: @escaping ([Any]?, Error?) -> Void) {
        Task {
            do {
                let transactions = try await getAllTransactionsIOS()
                let dictionaries = try transactions.map { try OpenIapSerialization.encodeRequired($0) }
                completion(dictionaries, nil)
            } catch {
                completion(nil, error)
            }
        }
    }

    @objc func syncIOSWithCompletion(_ completion: @escaping (Bool, Error?) -> Void) {
        Task {
            do {
                let result = try await syncIOS()
                completion(result, nil)
            } catch {
                completion(false, error)
            }
        }
    }

    @objc func deepLinkToSubscriptionsWithCompletion(_ completion: @escaping (Error?) -> Void) {
        Task {
            do {
                try await deepLinkToSubscriptions(nil)
                completion(nil)
            } catch {
                completion(error)
            }
        }
    }

    // MARK: - Transaction Management

    @objc func finishTransactionWithPurchaseJSON(
        _ purchaseJSON: String,
        isConsumable: Bool,
        completion: @escaping (Error?) -> Void
    ) {
        Task {
            do {
                let object = try JSONSerialization.jsonObject(with: Data(purchaseJSON.utf8))
                let purchase = try OpenIapSerialization.purchaseInput(from: object)
                try await finishTransaction(purchase: purchase, isConsumable: isConsumable)
                completion(nil)
            } catch { completion(error) }
        }
    }

    @objc func finishTransactionWithPurchaseId(
        _ purchaseId: String,
        productId: String,
        isConsumable: Bool,
        completion: @escaping (Error?) -> Void
    ) {
        Task {
            do {
                if storeId != StoreIds.Apple {
                    let owned = try await getAvailablePurchases(nil)
                    guard let purchase = owned.first(where: { $0.id == purchaseId && $0.productId == productId }) else {
                        throw PurchaseError.make(code: .itemNotOwned, message: "Provider purchase was not found. Pass the full purchase to finishTransactionWithPurchaseJSON.")
                    }
                    try await finishTransaction(purchase: purchase, isConsumable: isConsumable)
                    completion(nil)
                    return
                }
                OpenIapLog.debug("finishTransaction bridge start id=\(purchaseId) product=\(productId)")
                let minimalPurchase = PurchaseIOS(
                    appAccountToken: nil,
                    appBundleIdIOS: nil,
                    countryCodeIOS: nil,
                    currencyCodeIOS: nil,
                    currencySymbolIOS: nil,
                    currentPlanId: nil,
                    environmentIOS: nil,
                    expirationDateIOS: nil,
                    id: purchaseId,
                    ids: nil,
                    isAutoRenewing: false,
                    isUpgradedIOS: nil,
                    offerIOS: nil,
                    originalTransactionDateIOS: nil,
                    originalTransactionIdentifierIOS: nil,
                    ownershipTypeIOS: nil,
                    productId: productId,
                    purchaseState: .purchased,
                    purchaseToken: nil,
                    quantity: 1,
                    quantityIOS: nil,
                    reasonIOS: nil,
                    reasonStringRepresentationIOS: nil,
                    revocationDateIOS: nil,
                    revocationReasonIOS: nil,
                    store: .apple,
                    storefrontCountryCodeIOS: nil,

                    storeId: "apple",
                    subscriptionGroupIdIOS: nil,
                    transactionDate: Date().milliseconds,
                    transactionId: purchaseId,
                    transactionReasonIOS: nil,
                    webOrderLineItemIdIOS: nil
                )
                let purchaseInput = Purchase.purchaseIos(minimalPurchase)
                try await finishTransaction(purchase: purchaseInput, isConsumable: isConsumable)
                OpenIapLog.debug("finishTransaction bridge complete id=\(purchaseId)")
                completion(nil)
            } catch {
                OpenIapLog.error("finishTransaction bridge error id=\(purchaseId): \(error.localizedDescription)")
                completion(error)
            }
        }
    }

    @objc func getPendingTransactionsIOSWithCompletion(_ completion: @escaping ([Any]?, Error?) -> Void) {
        Task {
            do {
                let transactions = try await getPendingTransactionsIOS()
                // Convert [PurchaseIOS] to dictionaries directly
                let dictionaries = try transactions.map { try OpenIapSerialization.encodeRequired($0) }
                completion(dictionaries, nil)
            } catch {
                completion(nil, error)
            }
        }
    }

    @objc func clearTransactionIOSWithCompletion(_ completion: @escaping (Bool, Error?) -> Void) {
        Task {
            do {
                let result = try await clearTransactionIOS()
                completion(result, nil)
            } catch {
                completion(false, error)
            }
        }
    }

    // MARK: - Validation

    @objc func getReceiptDataIOSWithCompletion(_ completion: @escaping (String?, Error?) -> Void) {
        Task {
            do {
                let receipt = try await getReceiptDataIOS()
                completion(receipt, nil)
            } catch {
                completion(nil, error)
            }
        }
    }

    @objc func verifyPurchaseWithSku(
        _ sku: String,
        completion: @escaping ([String: Any]?, Error?) -> Void
    ) {
        Task {
            do {
                let props = VerifyPurchaseProps(apple: VerifyPurchaseAppleOptions(sku: sku))
                let result = try await verifyPurchase(props)

                if case let .verifyPurchaseResultIos(iosResult) = result {
                    let dictionary = OpenIapSerialization.encode(iosResult)
                    completion(dictionary, nil)
                } else {
                    let error = PurchaseError(
                        code: .featureNotSupported,
                        message: "verifyPurchase did not return an iOS result"
                    )
                    completion(nil, error)
                }
            } catch {
                completion(nil, error)
            }
        }
    }

    /// Verify purchase with external provider (e.g., IAPKit)
    /// - Parameters:
    ///   - provider: The provider name (currently only "iapkit" is supported)
    ///   - apiKey: Optional API key for the provider
    ///   - jws: JWS token from StoreKit 2 purchase (for Apple verification)
    ///   - completion: Callback with verification result dictionary or error
    @objc func verifyPurchaseWithProviderObjC(
        provider: String,
        apiKey: String?,
        jws: String?,
        completion: @escaping ([String: Any]?, Error?) -> Void
    ) {
        verifyPurchaseWithProviderObjC(
            provider: provider,
            apiKey: apiKey,
            baseUrl: nil,
            jws: jws,
            completion: completion
        )
    }

    /// Verify purchase with external provider using a custom IAPKit server.
    /// - Parameters:
    ///   - provider: The provider name (currently only "iapkit" is supported)
    ///   - apiKey: Optional API key for the provider
    ///   - baseUrl: Optional IAPKit server base URL; defaults to the hosted service
    ///   - jws: JWS token from StoreKit 2 purchase (for Apple verification)
    ///   - completion: Callback with verification result dictionary or error
    @objc(verifyPurchaseWithProviderObjCWithProvider:apiKey:baseUrl:jws:completion:)
    func verifyPurchaseWithProviderObjC(
        provider: String,
        apiKey: String?,
        baseUrl: String?,
        jws: String?,
        completion: @escaping ([String: Any]?, Error?) -> Void
    ) {
        verifyPurchaseWithProviderObjC(
            provider: provider,
            apiKey: apiKey,
            baseUrl: baseUrl,
            jws: jws,
            includeClientPayload: false,
            completion: completion
        )
    }

    /// Verify purchase with external provider and optionally return the
    /// product's public IAPKit client payload. This is an additive selector;
    /// the published selectors above continue to omit payload bodies.
    @objc(verifyPurchaseWithProviderObjCWithProvider:apiKey:baseUrl:jws:includeClientPayload:completion:)
    func verifyPurchaseWithProviderObjC(
        provider: String,
        apiKey: String?,
        baseUrl: String?,
        jws: String?,
        includeClientPayload: Bool,
        completion: @escaping ([String: Any]?, Error?) -> Void
    ) {
        Task {
            do {
                guard let providerEnum = PurchaseVerificationProvider(rawValue: provider) else {
                    throw PurchaseError(code: .featureNotSupported, message: "Provider '\(provider)' is not supported")
                }

                var appleProps: RequestVerifyPurchaseWithIapkitAppleProps?
                if let jws = jws, !jws.isEmpty {
                    appleProps = RequestVerifyPurchaseWithIapkitAppleProps(jws: jws)
                }

                let iapkitProps = RequestVerifyPurchaseWithIapkitProps(
                    apiKey: apiKey,
                    apple: appleProps,
                    baseUrl: baseUrl,
                    google: nil,
                    includeClientPayload: includeClientPayload ? true : nil
                )

                let props = VerifyPurchaseWithProviderProps(
                    iapkit: iapkitProps,
                    provider: providerEnum
                )

                let result = try await verifyPurchaseWithProvider(props)
                let dictionary = result.iapkit.map { OpenIapSerialization.encode($0) }
                completion(dictionary, nil)
            } catch {
                completion(nil, error)
            }
        }
    }

    /// Verify purchase with external provider using the generated OpenIAP payload shape.
    /// - Parameters:
    ///   - payload: VerifyPurchaseWithProviderProps encoded as NSDictionary
    ///   - completion: Callback with full verification result dictionary or error
    @objc(verifyPurchaseWithProviderObjCWithPayload:completion:)
    func verifyPurchaseWithProviderPayloadObjC(
        payload: NSDictionary,
        completion: @escaping ([String: Any]?, Error?) -> Void
    ) {
        Task {
            do {
                guard JSONSerialization.isValidJSONObject(payload) else {
                    throw PurchaseError(code: .developerError, message: "Invalid verification payload")
                }

                let data = try JSONSerialization.data(withJSONObject: payload, options: [])
                let props = try JSONDecoder().decode(VerifyPurchaseWithProviderProps.self, from: data)
                let result = try await verifyPurchaseWithProvider(props)
                let dictionary = OpenIapSerialization.encode(result)
                completion(dictionary, nil)
            } catch {
                completion(nil, error)
            }
        }
    }

    // MARK: - Store Information

    @objc func getStorefrontWithCompletion(_ completion: @escaping (String?, Error?) -> Void) {
        Task {
            do {
                let storefront = try await getStorefront()
                completion(storefront, nil)
            } catch {
                completion(nil, error)
            }
        }
    }

    @objc func canMakePaymentsIOSWithCompletion(_ completion: @escaping (Bool, Error?) -> Void) {
        Task {
            do {
                let canMakePayments = try await canMakePaymentsIOS()
                completion(canMakePayments, nil)
            } catch {
                completion(false, error)
            }
        }
    }

    // MARK: - Subscription Management

    @objc func getActiveSubscriptionsWithCompletion(_ completion: @escaping ([Any]?, Error?) -> Void) {
        getActiveSubscriptionsWithSubscriptionIds(nil, completion: completion)
    }

    @objc func getActiveSubscriptionsWithSubscriptionIds(_ subscriptionIds: [String]?, completion: @escaping ([Any]?, Error?) -> Void) {
        Task {
            do {
                let subscriptions = try await getActiveSubscriptions(subscriptionIds)
                let dictionaries = try subscriptions.map { try OpenIapSerialization.encodeRequired($0) }
                completion(dictionaries, nil)
            } catch {
                completion(nil, error)
            }
        }
    }

    @objc func hasActiveSubscriptionsWithCompletion(_ completion: @escaping (Bool, Error?) -> Void) {
        hasActiveSubscriptionsWithSubscriptionIds(nil, completion: completion)
    }

    @objc func hasActiveSubscriptionsWithSubscriptionIds(_ subscriptionIds: [String]?, completion: @escaping (Bool, Error?) -> Void) {
        Task {
            do {
                let hasActive = try await hasActiveSubscriptions(subscriptionIds)
                completion(hasActive, nil)
            } catch {
                completion(false, error)
            }
        }
    }

    @objc func subscriptionStatusIOSWithSku(_ sku: String, completion: @escaping ([Any]?, Error?) -> Void) {
        Task {
            do {
                let statuses = try await subscriptionStatusIOS(sku: sku)
                let dictionaries = statuses.map { OpenIapSerialization.encode($0) }
                completion(dictionaries, nil)
            } catch {
                completion(nil, error)
            }
        }
    }

    @objc func currentEntitlementIOSWithSku(_ sku: String, completion: @escaping (Any?, Error?) -> Void) {
        Task {
            do {
                let purchase = try await currentEntitlementIOS(sku: sku)
                if let purchaseIOS = purchase {
                    let dictionary = OpenIapSerialization.encode(purchaseIOS)
                    completion(dictionary, nil)
                } else {
                    completion(nil, nil)
                }
            } catch {
                completion(nil, error)
            }
        }
    }

    @objc func latestTransactionIOSWithSku(_ sku: String, completion: @escaping (Any?, Error?) -> Void) {
        Task {
            do {
                let purchase = try await latestTransactionIOS(sku: sku)
                if let purchaseIOS = purchase {
                    let dictionary = OpenIapSerialization.encode(purchaseIOS)
                    completion(dictionary, nil)
                } else {
                    completion(nil, nil)
                }
            } catch {
                completion(nil, error)
            }
        }
    }

    @objc func beginRefundRequestIOSWithSku(_ sku: String, completion: @escaping (String?, Error?) -> Void) {
        Task {
            do {
                let result = try await beginRefundRequestIOS(sku: sku)
                completion(result, nil)
            } catch {
                completion(nil, error)
            }
        }
    }

    @objc func isEligibleForIntroOfferIOSWithGroupID(_ groupID: String, completion: @escaping (Bool, Error?) -> Void) {
        Task {
            do {
                let isEligible = try await isEligibleForIntroOfferIOS(groupID: groupID)
                completion(isEligible, nil)
            } catch {
                completion(false, error)
            }
        }
    }

    @objc func isTransactionVerifiedIOSWithSku(_ sku: String, completion: @escaping (Bool, Error?) -> Void) {
        Task {
            do {
                let isVerified = try await isTransactionVerifiedIOS(sku: sku)
                completion(isVerified, nil)
            } catch {
                completion(false, error)
            }
        }
    }

    @objc func getTransactionJwsIOSWithSku(_ sku: String, completion: @escaping (String?, Error?) -> Void) {
        Task {
            do {
                let jws = try await getTransactionJwsIOS(sku: sku)
                completion(jws, nil)
            } catch {
                completion(nil, error)
            }
        }
    }

    @available(iOS 16.0, macOS 14.0, tvOS 16.0, watchOS 9.0, *)
    @objc func getAppTransactionIOSWithCompletion(_ completion: @escaping (Any?, Error?) -> Void) {
        Task {
            do {
                let transaction = try await getAppTransactionIOS()
                if let appTransaction = transaction {
                    let dictionary = OpenIapSerialization.encode(appTransaction)
                    completion(dictionary, nil)
                } else {
                    completion(nil, nil)
                }
            } catch {
                completion(nil, error)
            }
        }
    }

    @objc func verifyAppOwnershipWithOptions(_ options: NSDictionary?, completion: @escaping (Any?, Error?) -> Void) {
        Task {
            do {
                let props = try options.map { try OpenIapSerialization.decode(object: $0, as: VerifyAppOwnershipProps.self) }
                let result = try await verifyAppOwnership(props)
                completion(OpenIapSerialization.encode(result), nil)
            } catch {
                completion(nil, error)
            }
        }
    }

    // MARK: - UI

    @objc func openRedeemOfferCodeWithCompletion(_ completion: @escaping (Any?, Error?) -> Void) {
        Task {
            do {
                let result = try await openRedeemOfferCode()
                completion(result.map { OpenIapSerialization.encode($0) }, nil)
            } catch {
                completion(nil, error)
            }
        }
    }

    // tvOS: showManageSubscriptions requires window scene UI not available on tvOS (subscriptions managed in Settings)
    #if !os(tvOS)

    @objc func showManageSubscriptionsIOSWithCompletion(_ completion: @escaping ([Any]?, Error?) -> Void) {
        Task {
            do {
                let purchases = try await showManageSubscriptionsIOS()
                // Convert [PurchaseIOS] to dictionaries directly
                let dictionaries = purchases.map { OpenIapSerialization.encode($0) }
                completion(dictionaries, nil)
            } catch {
                completion(nil, error)
            }
        }
    }
    #endif // !os(tvOS)

    @available(iOS 16.0, macOS 14.0, *)
    @available(*, deprecated, message: "Use openExternalPurchaseLink instead. Scheduled for removal in client protocol 3.0.0.")
    @objc func presentExternalPurchaseLinkIOSWithUrl(_ url: String, completion: @escaping (Any?, Error?) -> Void) {
        Task {
            do {
                let result = try await presentExternalPurchaseLinkIOS(url)
                let dictionary = OpenIapSerialization.encode(result)
                completion(dictionary, nil)
            } catch {
                completion(nil, error)
            }
        }
    }

    @available(iOS 17.4, macOS 14.4, *)
    @available(*, deprecated, message: "Use openExternalPurchaseLink instead. Scheduled for removal in client protocol 3.0.0.")
    @objc func presentExternalPurchaseNoticeSheetIOSWithCompletion(_ completion: @escaping (Any?, Error?) -> Void) {
        Task {
            do {
                let result = try await presentExternalPurchaseNoticeSheetIOS()
                let dictionary = OpenIapSerialization.encode(result)
                completion(dictionary, nil)
            } catch {
                completion(nil, error)
            }
        }
    }

    @available(iOS 17.4, macOS 14.4, *)
    @available(*, deprecated, message: "Use isExternalPurchaseLinkAvailable instead. Scheduled for removal in client protocol 3.0.0.")
    @objc func canPresentExternalPurchaseNoticeIOSWithCompletion(_ completion: @escaping (Bool, Error?) -> Void) {
        Task {
            do {
                let canPresent = try await canPresentExternalPurchaseNoticeIOS()
                completion(canPresent, nil)
            } catch {
                completion(false, error)
            }
        }
    }

    // MARK: - ExternalPurchaseCustomLink (iOS 18.1+)

    @available(iOS 18.1, macOS 15.1, tvOS 18.1, watchOS 11.1, visionOS 2.1, *)
    @available(*, deprecated, message: "Use isExternalPurchaseLinkAvailable instead. Scheduled for removal in client protocol 3.0.0.")
    @objc func isEligibleForExternalPurchaseCustomLinkIOSWithCompletion(_ completion: @escaping (Bool, Error?) -> Void) {
        Task {
            do {
                let isEligible = try await isEligibleForExternalPurchaseCustomLinkIOS()
                completion(isEligible, nil)
            } catch {
                completion(false, error)
            }
        }
    }

    @available(iOS 18.1, macOS 15.1, tvOS 18.1, watchOS 11.1, visionOS 2.1, *)
    @objc func getExternalPurchaseCustomLinkTokenIOSWithTokenType(
        _ tokenTypeString: String,
        completion: @escaping (Any?, Error?) -> Void
    ) {
        Task {
            do {
                guard let tokenType = ExternalPurchaseCustomLinkTokenTypeIOS(rawValue: tokenTypeString) else {
                    let error = PurchaseError(
                        code: .developerError,
                        message: "Invalid token type: \(tokenTypeString)"
                    )
                    throw error
                }
                let result = try await getExternalPurchaseCustomLinkTokenIOS(tokenType)
                let dictionary = OpenIapSerialization.encode(result)
                completion(dictionary, nil)
            } catch {
                completion(nil, error)
            }
        }
    }

    @available(iOS 18.1, macOS 15.1, tvOS 18.1, watchOS 11.1, visionOS 2.1, *)
    @objc func showExternalPurchaseCustomLinkNoticeIOSWithNoticeType(
        _ noticeTypeString: String,
        completion: @escaping (Any?, Error?) -> Void
    ) {
        Task {
            do {
                guard let noticeType = ExternalPurchaseCustomLinkNoticeTypeIOS(rawValue: noticeTypeString) else {
                    let error = PurchaseError(
                        code: .developerError,
                        message: "Invalid notice type: \(noticeTypeString). Use 'browser'"
                    )
                    throw error
                }
                let result = try await showExternalPurchaseCustomLinkNoticeIOS(noticeType)
                let dictionary = OpenIapSerialization.encode(result)
                completion(dictionary, nil)
            } catch {
                completion(nil, error)
            }
        }
    }

    // MARK: - External Purchase Link

    @objc func isExternalPurchaseLinkAvailableWithCompletion(_ completion: @escaping (Bool, Error?) -> Void) {
        Task {
            do {
                completion(try await isExternalPurchaseLinkAvailable(), nil)
            } catch {
                completion(false, error)
            }
        }
    }

    @objc func openExternalPurchaseLinkWithRequest(_ request: NSDictionary, completion: @escaping (Any?, Error?) -> Void) {
        Task {
            do {
                let props = try OpenIapSerialization.decode(object: request, as: ExternalPurchaseLinkRequest.self)
                let result = try await openExternalPurchaseLink(props)
                completion(OpenIapSerialization.encode(result), nil)
            } catch {
                completion(nil, error)
            }
        }
    }

    // MARK: - Event Listeners

    @objc func addPurchaseUpdatedListener(_ callback: @escaping (NSDictionary) -> Void) -> NSObject {
        addPurchaseUpdatedListener(callback, dedupeTransactionIOS: true)
    }

    @objc(addPurchaseUpdatedListener:dedupeTransactionIOS:)
    func addPurchaseUpdatedListener(
        _ callback: @escaping (NSDictionary) -> Void,
        dedupeTransactionIOS: Bool
    ) -> NSObject {
        let options = PurchaseUpdatedListenerOptions(
            dedupeTransactionIOS: dedupeTransactionIOS
        )
        let subscription = purchaseUpdatedListener({ purchase in
            let dictionary = OpenIapSerialization.purchase(purchase)
            callback(dictionary as NSDictionary)
        }, options: options)
        return subscription as NSObject
    }

    @objc func addPurchaseErrorListener(_ callback: @escaping (NSDictionary) -> Void) -> NSObject {
        let subscription = purchaseErrorListener { error in
            let dictionary = OpenIapSerialization.encode(error)
            callback(dictionary as NSDictionary)
        }
        return subscription as NSObject
    }

    @objc func addPromotedProductListener(_ callback: @escaping (String?) -> Void) -> NSObject {
        let subscription = promotedProductListenerIOS { sku in
            callback(sku)
        }
        return subscription as NSObject
    }

    @objc func addSubscriptionBillingIssueListener(_ callback: @escaping (NSDictionary) -> Void) -> NSObject {
        let subscription = subscriptionBillingIssueListener { purchase in
            let dictionary = OpenIapSerialization.purchase(purchase)
            callback(dictionary as NSDictionary)
        }
        return subscription as NSObject
    }

    @objc func removeListener(_ subscription: NSObject) {
        if let sub = subscription as? Subscription {
            removeListener(sub)
        }
    }

    @objc func removeAllListenersObjC() {
        removeAllListeners()
    }
}
