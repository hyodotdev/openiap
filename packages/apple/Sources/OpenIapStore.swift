import Foundation
import Combine
import StoreKit

/// Convenience store for OpenIapModule with managed listeners and state
/// Requires explicit initConnection() and endConnection() calls
/// - SeeAlso: https://developer.apple.com/documentation/storekit/in-app_purchase
@available(iOS 15.0, macOS 14.0, tvOS 16.0, watchOS 8.0, *)
@MainActor
public final class OpenIapStore: ObservableObject {

    // MARK: - Published Properties

    @Published public private(set) var isConnected: Bool = false
    @Published public private(set) var products: [OpenIAP.Product] = []
    @Published public private(set) var subscriptions: [OpenIAP.ProductSubscription] = []
    @Published public private(set) var availablePurchases: [OpenIAP.Purchase] = []
    @Published public private(set) var currentPurchase: OpenIAP.Purchase?
    @Published public private(set) var currentPurchaseError: PurchaseError?
    @Published public private(set) var currentSubscriptionBillingIssue: OpenIAP.Purchase?
    @Published public private(set) var activeSubscriptions: [ActiveSubscription] = []
    @Published public private(set) var promotedProduct: String?

    public var iosProducts: [ProductIOS] { products.compactMap { $0.asIOS() } }
    public var iosSubscriptionProducts: [ProductSubscriptionIOS] { subscriptions.compactMap { $0.asIOS() } }
    public var iosAvailablePurchases: [PurchaseIOS] { availablePurchases.compactMap { $0.asIOS() } }
    public var iosCurrentPurchase: PurchaseIOS? { currentPurchase?.asIOS() }

    // MARK: - UI Status Management

    @Published public var status: IapStatus = IapStatus()

    // MARK: - Private Properties

    private let module: OpenIapModuleProtocol
    private var listenerTokens: [Subscription] = []
    private var listenerGeneration: UInt64 = 0
    private var purchaseRefreshTask: Task<Void, Never>?
    private var endConnectionTask: (id: UUID, task: Task<Void, Error>)?
    private var connectionTask: (id: UUID, task: Task<Void, Error>)?

    // MARK: - Callbacks

    public var onPurchaseSuccess: ((OpenIAP.Purchase) -> Void)?
    public var onPurchaseError: ((PurchaseError) -> Void)?
    public var onPromotedProduct: ((String) -> Void)?
    public var onSubscriptionBillingIssue: ((OpenIAP.Purchase) -> Void)?

    // MARK: - Initialization

    public init(
        onPurchaseSuccess: ((OpenIAP.Purchase) -> Void)? = nil,
        onPurchaseError: ((PurchaseError) -> Void)? = nil,
        onPromotedProduct: ((String) -> Void)? = nil,
        module: OpenIapModuleProtocol = OpenIapModule.shared
    ) {
        self.onPurchaseSuccess = onPurchaseSuccess
        self.onPurchaseError = onPurchaseError
        self.onPromotedProduct = onPromotedProduct
        self.onSubscriptionBillingIssue = nil
        self.module = module
        setupListeners()
    }

    public convenience init(
        onPurchaseSuccess: ((OpenIAP.Purchase) -> Void)? = nil,
        onPurchaseError: ((PurchaseError) -> Void)? = nil,
        onPromotedProduct: ((String) -> Void)? = nil,
        onSubscriptionBillingIssue: @escaping (OpenIAP.Purchase) -> Void,
        module: OpenIapModuleProtocol = OpenIapModule.shared
    ) {
        self.init(
            onPurchaseSuccess: onPurchaseSuccess,
            onPurchaseError: onPurchaseError,
            onPromotedProduct: onPromotedProduct,
            module: module
        )
        self.onSubscriptionBillingIssue = onSubscriptionBillingIssue
    }

    deinit {
        purchaseRefreshTask?.cancel()
        for token in listenerTokens { module.removeListener(token) }
    }

    // MARK: - Listener Management

    private func setupListeners() {
        guard listenerTokens.isEmpty else { return }
        let generation = listenerGeneration

        let purchaseUpdate = module.purchaseUpdatedListener({ [weak self] purchase in
            Task { @MainActor in
                guard let self, self.listenerGeneration == generation else { return }
                self.handlePurchaseUpdate(purchase)
            }
        }, options: nil)
        listenerTokens.append(purchaseUpdate)

        let purchaseError = module.purchaseErrorListener { [weak self] error in
            Task { @MainActor in
                guard let self, self.listenerGeneration == generation else { return }
                self.handlePurchaseError(error)
            }
        }
        listenerTokens.append(purchaseError)

        let billingIssue = module.subscriptionBillingIssueListener { [weak self] purchase in
            Task { @MainActor in
                guard let self, self.listenerGeneration == generation else { return }
                self.handleSubscriptionBillingIssue(purchase)
            }
        }
        listenerTokens.append(billingIssue)

        #if os(iOS)
        let promoted = module.promotedProductListenerIOS { [weak self] productId in
            Task { @MainActor in
                guard let self, self.listenerGeneration == generation else { return }
                self.handlePromotedProduct(productId)
            }
        }
        listenerTokens.append(promoted)
        #endif
    }

    private func clearListeners() {
        listenerGeneration &+= 1
        purchaseRefreshTask?.cancel()
        purchaseRefreshTask = nil
        status.loadings.initConnection = false
        status.loadings.restorePurchases = false
        for token in listenerTokens { module.removeListener(token) }
        listenerTokens.removeAll()
    }

    // MARK: - Connection Management

    public func initConnection() async throws {
        try Task.checkCancellation()
        let task = enqueueConnectionOperation { [self] in
            setupListeners()
            status.loadings.initConnection = true
            defer { status.loadings.initConnection = false }
            isConnected = try await module.initConnection()
        }
        try await withTaskCancellationHandler {
            try await task.value
            try Task.checkCancellation()
        } onCancel: {
            task.cancel()
        }
    }

    public func endConnection() async throws {
        if let endConnectionTask, endConnectionTask.id == connectionTask?.id {
            return try await endConnectionTask.task.value
        }
        purchaseRefreshTask?.cancel()
        purchaseRefreshTask = nil
        let id = UUID()
        let task = enqueueConnectionOperation(id: id) { [self] in
            defer {
                if endConnectionTask?.id == id { endConnectionTask = nil }
            }
            guard try await module.endConnection() else {
                throw PurchaseError(code: .notEnded, message: "Store teardown did not complete")
            }
            clearListeners()
            isConnected = false
        }
        endConnectionTask = (id, task)
        try await task.value
    }

    private func enqueueConnectionOperation(
        id: UUID = UUID(),
        _ operation: @escaping @MainActor @Sendable () async throws -> Void
    ) -> Task<Void, Error> {
        let previous = connectionTask?.task
        let task = Task { @MainActor in
            defer {
                if connectionTask?.id == id { connectionTask = nil }
            }
            if let previous { _ = try? await previous.value }
            try Task.checkCancellation()
            try await operation()
        }
        connectionTask = (id, task)
        return task
    }

    // MARK: - Event Handlers

    private func handlePurchaseUpdate(_ purchase: OpenIAP.Purchase) {
        currentPurchase = purchase
        currentPurchaseError = nil

        if let ios = purchase.asIOS() {
            status.loadings.purchasing.remove(ios.productId)
            status.lastPurchaseResult = PurchaseResultData(
                productId: ios.productId,
                transactionId: ios.transactionId,
                timestamp: Date(timeIntervalSince1970: ios.transactionDate / 1000),
                message: "Purchase successful"
            )
            availablePurchases = deduplicatePurchases(availablePurchases + [purchase])
        }

        onPurchaseSuccess?(purchase)

        guard let ios = purchase.asIOS() else { return }
        let shouldRefresh = ios.expirationDateIOS != nil
            || ios.isAutoRenewing
            || (ios.subscriptionGroupIdIOS?.isEmpty == false)
        guard shouldRefresh else { return }

        // Optimistic fast path; the provider refresh below replaces it with the authoritative list.
        // A refunded or replaced transaction only removes its earlier copy.
        activeSubscriptions.removeAll { $0.transactionId == ios.transactionId }
        if let expirationDate = ios.expirationDateIOS, ios.revocationDateIOS == nil, ios.isUpgradedIOS != true {
            let isActive = StoreKitTypesBridge.isWithinAccessPeriodIOS(
                expirationDate: expirationDate,
                renewalInfo: ios.renewalInfoIOS
            )

            let newSubscription = ActiveSubscription(
                autoRenewingAndroid: nil,
                currentPlanId: ios.productId,
                daysUntilExpirationIOS: nil,
                environmentIOS: ios.environmentIOS,
                expirationDateIOS: expirationDate,
                isActive: isActive,
                productId: ios.productId,
                purchaseToken: ios.purchaseToken,
                renewalInfoIOS: ios.renewalInfoIOS,
                transactionDate: ios.transactionDate,
                transactionId: ios.transactionId
            )

            activeSubscriptions.append(newSubscription)
        }

        guard endConnectionTask == nil else { return }
        purchaseRefreshTask?.cancel()
        let generation = listenerGeneration
        let module = module
        // Known gap: a non-subscription purchase during a refresh does not restart it.
        purchaseRefreshTask = Task { [weak self] in
            guard !Task.isCancelled, self?.listenerGeneration == generation else { return }
            do {
                let purchases = try await module.getAvailablePurchases(nil)
                guard !Task.isCancelled, self?.listenerGeneration == generation else { return }
                self?.availablePurchases = self?.deduplicatePurchases(purchases) ?? []
                let subscriptions = try await module.getActiveSubscriptions(nil)
                guard !Task.isCancelled, self?.listenerGeneration == generation else { return }
                self?.activeSubscriptions = subscriptions
            } catch {
                guard !Task.isCancelled, self?.listenerGeneration == generation else { return }
                OpenIapLog.error("Failed to refresh purchases: \(error)")
            }
        }
    }

    private func handlePurchaseError(_ error: PurchaseError) {
        currentPurchase = nil
        currentPurchaseError = error
        if let productId = error.productId {
            status.loadings.purchasing.remove(productId)
        }
        recordLastError(error)
        onPurchaseError?(error)
    }

    private func recordLastError(_ error: PurchaseError) {
        status.lastError = ErrorData(
            code: error.code.rawValue,
            message: error.message,
            productId: error.productId
        )
    }

    private func handlePromotedProduct(_ productId: String) {
        promotedProduct = productId
        onPromotedProduct?(productId)
    }

    private func handleSubscriptionBillingIssue(_ purchase: OpenIAP.Purchase) {
        currentSubscriptionBillingIssue = purchase
        onSubscriptionBillingIssue?(purchase)
    }

    // MARK: - Product Management

    public func fetchProducts(skus: [String], type: ProductQueryType = .all) async throws {
        let generation = listenerGeneration
        status.loadings.fetchProducts = true
        defer { status.loadings.fetchProducts = false }

        let request = ProductRequest(skus: skus, type: type)
        let result: FetchProductsResult
        do {
            result = try await module.fetchProducts(request)
        } catch let error as PurchaseError {
            if listenerGeneration == generation { recordLastError(error) }
            throw error
        }
        switch result {
        case .products(let list):
            products = list ?? []
            subscriptions = []
        case .subscriptions(let list):
            subscriptions = list ?? []
            products = []
        case .all(let items):
            let allItems = items ?? []
            // Extract Product and ProductSubscription from ProductOrSubscription union
            products = allItems.compactMap { item in
                if case .product(let product) = item {
                    return product
                }
                return nil
            }
            subscriptions = allItems.compactMap { item in
                if case .productSubscription(.productSubscriptionIos(let subscription)) = item {
                    return .productSubscriptionIos(subscription)
                }
                return nil
            }
        }
    }

    // MARK: - Purchase Management

    public func getAvailablePurchases(options: PurchaseOptions? = nil) async throws {
        let generation = listenerGeneration
        status.loadings.restorePurchases = true
        defer {
            if listenerGeneration == generation { status.loadings.restorePurchases = false }
        }

        let purchases = try await module.getAvailablePurchases(options)
        guard !Task.isCancelled, listenerGeneration == generation else { throw CancellationError() }
        availablePurchases = deduplicatePurchases(purchases)

        OpenIapLog.debug("🧾 availablePurchases: \(purchases.count) total → \(availablePurchases.count) active")

        // Show renewal info details for active subscriptions
        let withRenewalInfo = availablePurchases.compactMap { $0.asIOS() }.filter { $0.renewalInfoIOS != nil }
        for purchase in withRenewalInfo {
            if let info = purchase.renewalInfoIOS {
                OpenIapLog.debug("   📋 \(purchase.productId) renewalInfo:")
                OpenIapLog.debug("      • willAutoRenew: \(info.willAutoRenew)")
                OpenIapLog.debug("      • autoRenewPreference: \(info.autoRenewPreference ?? "nil")")
                if let pendingUpgrade = info.pendingUpgradeProductId {
                    OpenIapLog.debug("      • pendingUpgradeProductId: \(pendingUpgrade) ⚠️ UPGRADE PENDING")
                }
                if let expirationReason = info.expirationReason {
                    OpenIapLog.debug("      • expirationReason: \(expirationReason)")
                }
                if let renewalDate = info.renewalDate {
                    let date = Date(timeIntervalSince1970: renewalDate / 1000)
                    OpenIapLog.debug("      • renewalDate: \(date)")
                }
                if let gracePeriod = info.gracePeriodExpirationDate {
                    let date = Date(timeIntervalSince1970: gracePeriod / 1000)
                    OpenIapLog.debug("      • gracePeriodExpirationDate: \(date)")
                }
                if let offerId = info.renewalOfferId {
                    OpenIapLog.debug("      • renewalOfferId: \(offerId)")
                }
                if let offerType = info.renewalOfferType {
                    OpenIapLog.debug("      • renewalOfferType: \(offerType)")
                }
            }
        }
    }

    public func restorePurchases() async throws {
        status.loadings.restorePurchases = true
        defer { status.loadings.restorePurchases = false }

        try await module.restorePurchases()
        let purchases = try await module.getAvailablePurchases(
            PurchaseOptions(onlyIncludeActiveItemsIOS: true)
        )
        availablePurchases = deduplicatePurchases(purchases)
    }

    public func getAllTransactionsIOS() async throws -> [PurchaseIOS] {
        try await module.getAllTransactionsIOS()
    }

    public func requestPurchase(
        sku: String,
        type: ProductQueryType = .inApp,
        autoFinish: Bool? = nil,
        quantity: Int? = nil,
        appAccountToken: String? = nil,
        withOffer: DiscountOfferInputIOS? = nil,
        advancedCommerceData: String? = nil,
        billingPlanType: SubscriptionBillingPlanTypeIOS? = nil
    ) async throws -> OpenIAP.Purchase? {
        switch type {
        case .subs:
            let iosProps = RequestSubscriptionIosProps(
                advancedCommerceData: advancedCommerceData,
                andDangerouslyFinishTransactionAutomatically: autoFinish,
                appAccountToken: appAccountToken,
                billingPlanType: billingPlanType,
                quantity: quantity,
                sku: sku,
                withOffer: withOffer
            )
            let request = RequestPurchaseProps(
                request: .subscription(RequestSubscriptionPropsByPlatforms(apple: iosProps)),
                type: .subs
            )
            return try await requestPurchase(request)
        case .inApp:
            let iosProps = RequestPurchaseIosProps(
                advancedCommerceData: advancedCommerceData,
                andDangerouslyFinishTransactionAutomatically: autoFinish,
                appAccountToken: appAccountToken,
                quantity: quantity,
                sku: sku,
                withOffer: withOffer
            )
            let request = RequestPurchaseProps(
                request: .purchase(RequestPurchasePropsByPlatforms(apple: iosProps)),
                type: .inApp
            )
            return try await requestPurchase(request)
        case .all:
            throw PurchaseError.make(
                code: .developerError,
                message: "Product type all is only supported for product queries."
            )
        }
    }

    public func requestPurchase(_ params: RequestPurchaseProps) async throws -> OpenIAP.Purchase? {
        try OpenIapModule.validateIOSPurchaseProps(params)
        clearCurrentPurchase()
        clearCurrentPurchaseError()

        let purchaseSku = params.purchaseSku
        if let sku = purchaseSku {
            status.loadings.purchasing.insert(sku)
        }
        defer {
            if let sku = purchaseSku {
                status.loadings.purchasing.remove(sku)
            }
        }

        let result = try await module.requestPurchase(params)
        switch result {
        case .purchase(let purchase?):
            currentPurchase = purchase
            return purchase
        case .purchase(nil):
            return nil
        case .purchases(let purchases?):
            availablePurchases = deduplicatePurchases(purchases)
            currentPurchase = purchases.first
            return purchases.first
        case .purchases(nil):
            return nil
        case .none:
            return nil
        @unknown default:
            return nil
        }
    }

    public func finishTransaction(purchase: PurchaseIOS, isConsumable: Bool = false) async throws {
        try await finishTransaction(purchase: .purchaseIos(purchase), isConsumable: isConsumable)
    }

    public func finishTransaction(purchase: Purchase, isConsumable: Bool = false) async throws {
        guard let ios = purchase.asIOS() else {
            throw PurchaseError(code: .featureNotSupported, message: "Finishing only supported for iOS purchases", productId: nil)
        }
        try await module.finishTransaction(purchase: purchase, isConsumable: isConsumable)
        if currentPurchase?.transactionId == ios.transactionId {
            clearCurrentPurchase()
        }
        status.lastPurchaseResult = nil
    }

    public func getActiveSubscriptions(subscriptionIds: [String]? = nil) async throws {
        let generation = listenerGeneration
        let subs = try await module.getActiveSubscriptions(subscriptionIds)
        guard !Task.isCancelled, listenerGeneration == generation else { throw CancellationError() }
        activeSubscriptions = subs
        OpenIapLog.debug("📊 activeSubscriptions: \(activeSubscriptions.count) subscriptions")

        // Show renewal info details
        for sub in activeSubscriptions where sub.renewalInfoIOS != nil {
            if let info = sub.renewalInfoIOS {
                OpenIapLog.debug("   📋 \(sub.productId) renewalInfo:")
                OpenIapLog.debug("      • willAutoRenew: \(info.willAutoRenew)")
                if let pendingUpgrade = info.pendingUpgradeProductId {
                    OpenIapLog.debug("      • pendingUpgradeProductId: \(pendingUpgrade) ⚠️ UPGRADE PENDING")
                }
            }
        }
    }

    public func hasActiveSubscriptions(subscriptionIds: [String]? = nil) async throws -> Bool {
        try await module.hasActiveSubscriptions(subscriptionIds)
    }

    public func refreshPurchases(forceSync: Bool = false) async throws {
        try await getAvailablePurchases()

        guard forceSync else { return }

        status.loadings.restorePurchases = true
        defer { status.loadings.restorePurchases = false }

        _ = try await module.syncIOS()
        try await getAvailablePurchases()
    }

    // MARK: - Validation & Metadata

    public func verifyPurchase(sku: String) async throws -> VerifyPurchaseResultIOS {
        let result = try await module.verifyPurchase(VerifyPurchaseProps(apple: VerifyPurchaseAppleOptions(sku: sku)))
        if case let .verifyPurchaseResultIos(iosResult) = result {
            return iosResult
        }
        throw PurchaseError(
            code: .featureNotSupported,
            message: "Android receipt validation is not available on Apple platforms",
            productId: sku
        )
    }

    public func verifyPurchaseWithProvider(_ props: VerifyPurchaseWithProviderProps) async throws -> RequestVerifyPurchaseWithIapkitResult? {
        let result = try await module.verifyPurchaseWithProvider(props)
        return result.iapkit
    }

    public func getPromotedProductIOS() async throws -> ProductIOS? {
        try await module.getPromotedProductIOS()
    }

    public func getPendingTransactionsIOS() async throws -> [PurchaseIOS] {
        try await module.getPendingTransactionsIOS()
    }

    public func getReceiptDataIOS() async throws -> String? {
        try await module.getReceiptDataIOS()
    }

    public func getTransactionJwsIOS(sku: String) async throws -> String? {
        try await module.getTransactionJwsIOS(sku: sku)
    }

    public func getStorefront() async throws -> String {
        try await module.getStorefront()
    }

    public func canMakePaymentsIOS() async throws -> Bool {
        try await module.canMakePaymentsIOS()
    }

    @available(iOS 16.0, macOS 14.0, tvOS 16.0, watchOS 9.0, *)
    public func getAppTransactionIOS() async throws -> AppTransaction? {
        try await module.getAppTransactionIOS()
    }

    public func verifyAppOwnership(_ options: VerifyAppOwnershipProps? = nil) async throws -> AppOwnershipVerificationResult {
        try await module.verifyAppOwnership(options)
    }

    public func isEligibleForIntroOfferIOS(groupID: String) async throws -> Bool {
        try await module.isEligibleForIntroOfferIOS(groupID: groupID)
    }

    public func subscriptionStatusIOS(sku: String) async throws -> [SubscriptionStatusIOS] {
        try await module.subscriptionStatusIOS(sku: sku)
    }

    public func currentEntitlementIOS(sku: String) async throws -> PurchaseIOS? {
        try await module.currentEntitlementIOS(sku: sku)
    }

    public func latestTransactionIOS(sku: String) async throws -> PurchaseIOS? {
        try await module.latestTransactionIOS(sku: sku)
    }

    // tvOS: beginRefundRequest API not available on tvOS
    #if !os(tvOS)
    public func beginRefundRequestIOS(sku: String) async throws -> String? {
        try await module.beginRefundRequestIOS(sku: sku)
    }
    #endif // !os(tvOS)

    public func isTransactionVerifiedIOS(sku: String) async throws -> Bool {
        try await module.isTransactionVerifiedIOS(sku: sku)
    }

    public func syncIOS() async throws -> Bool {
        try await module.syncIOS()
    }

    /// Open the offer/promo code redemption flow (App Store offer code
    /// redemption sheet). Resolves the redeemed purchase when StoreKit reports
    /// it synchronously; otherwise nil after presentation.
    public func openRedeemOfferCode() async throws -> PurchaseIOS? {
        try await module.openRedeemOfferCode()
    }

    // tvOS: showManageSubscriptions not available on tvOS (subscriptions managed in Settings > Accounts)
    // tvOS: deepLinkToSubscriptions not available on tvOS (no window scene UI)
    #if !os(tvOS)

    public func showManageSubscriptionsIOS() async throws {
        _ = try await showManageSubscriptionsResultIOS()
    }

    public func showManageSubscriptionsResultIOS() async throws -> [PurchaseIOS] {
        try await module.showManageSubscriptionsIOS()
    }

    public func deepLinkToSubscriptions(_ options: DeepLinkOptions? = nil) async throws {
        try await module.deepLinkToSubscriptions(options)
    }

    #endif // !os(tvOS)

    public func isExternalPurchaseLinkAvailable() async throws -> Bool {
        try await module.isExternalPurchaseLinkAvailable()
    }

    public func openExternalPurchaseLink(_ request: ExternalPurchaseLinkRequest) async throws -> ExternalPurchaseLinkResult {
        try await module.openExternalPurchaseLink(request)
    }

    @available(*, deprecated, message: "Use isExternalPurchaseLinkAvailable instead. Scheduled for removal in client protocol 3.0.0.")
    public func canPresentExternalPurchaseNoticeIOS() async throws -> Bool {
        try await module.canPresentExternalPurchaseNoticeIOS()
    }

    @available(*, deprecated, message: "Use openExternalPurchaseLink instead. Scheduled for removal in client protocol 3.0.0.")
    public func presentExternalPurchaseNoticeSheetIOS() async throws -> ExternalPurchaseNoticeResultIOS {
        try await module.presentExternalPurchaseNoticeSheetIOS()
    }

    @available(*, deprecated, message: "Use openExternalPurchaseLink instead. Scheduled for removal in client protocol 3.0.0.")
    public func presentExternalPurchaseLinkIOS(_ url: String) async throws -> ExternalPurchaseLinkResultIOS {
        try await module.presentExternalPurchaseLinkIOS(url)
    }

    @available(*, deprecated, message: "Use isExternalPurchaseLinkAvailable instead. Scheduled for removal in client protocol 3.0.0.")
    public func isEligibleForExternalPurchaseCustomLinkIOS() async throws -> Bool {
        try await module.isEligibleForExternalPurchaseCustomLinkIOS()
    }

    public func getExternalPurchaseCustomLinkTokenIOS(
        _ tokenType: ExternalPurchaseCustomLinkTokenTypeIOS
    ) async throws -> ExternalPurchaseCustomLinkTokenResultIOS {
        try await module.getExternalPurchaseCustomLinkTokenIOS(tokenType)
    }

    public func showExternalPurchaseCustomLinkNoticeIOS(
        _ noticeType: ExternalPurchaseCustomLinkNoticeTypeIOS
    ) async throws -> ExternalPurchaseCustomLinkNoticeResultIOS {
        try await module.showExternalPurchaseCustomLinkNoticeIOS(noticeType)
    }

    public func clearTransactionIOS() async throws {
        _ = try await clearTransactionResultIOS()
    }

    public func clearTransactionResultIOS() async throws -> Bool {
        try await module.clearTransactionIOS()
    }

    public func resetEphemeralState() {
        currentPurchase = nil
        currentPurchaseError = nil
        currentSubscriptionBillingIssue = nil
        status.reset()
    }

    // MARK: - Private Helpers

    private func clearCurrentPurchase() {
        currentPurchase = nil
    }

    private func clearCurrentPurchaseError() {
        currentPurchaseError = nil
    }

    private func deduplicatePurchases(_ purchases: [OpenIAP.Purchase]) -> [OpenIAP.Purchase] {
        var nonSubscriptionPurchases: [OpenIAP.Purchase] = []
        var latestSubscriptionByProduct: [String: OpenIAP.Purchase] = [:]
        var skippedInactive = 0

        for purchase in purchases {
            guard let iosPurchase = purchase.asIOS(), iosPurchase.store == .apple else {
                nonSubscriptionPurchases.append(purchase)
                continue
            }

            let isSubscription = iosPurchase.expirationDateIOS != nil
                || iosPurchase.isAutoRenewing
                || (iosPurchase.subscriptionGroupIdIOS?.isEmpty == false)

            if isSubscription == false {
                // A replayed transaction replaces its earlier copy.
                if let index = nonSubscriptionPurchases.firstIndex(where: {
                    $0.asIOS()?.transactionId == iosPurchase.transactionId
                }) {
                    nonSubscriptionPurchases[index] = purchase
                } else {
                    nonSubscriptionPurchases.append(purchase)
                }
                continue
            }

            let isActive: Bool
            if let expiry = iosPurchase.expirationDateIOS {
                isActive = StoreKitTypesBridge.isWithinAccessPeriodIOS(
                    expirationDate: expiry,
                    renewalInfo: iosPurchase.renewalInfoIOS
                )
            } else {
                isActive = iosPurchase.isAutoRenewing
                    || iosPurchase.purchaseState == .purchased
            }

            // A refunded or replaced subscription keeps its future expiry.
            guard isActive, iosPurchase.purchaseState == .purchased,
                  iosPurchase.revocationDateIOS == nil, iosPurchase.isUpgradedIOS != true else {
                if latestSubscriptionByProduct[iosPurchase.productId]?.asIOS()?.transactionId == iosPurchase.transactionId {
                    latestSubscriptionByProduct[iosPurchase.productId] = nil
                }
                skippedInactive += 1
                continue
            }

            if let existing = latestSubscriptionByProduct[iosPurchase.productId], let existingIos = existing.asIOS() {
                let shouldReplace = shouldReplaceSubscription(existing: existingIos, candidate: iosPurchase)
                if shouldReplace {
                    latestSubscriptionByProduct[iosPurchase.productId] = purchase
                }
            } else {
                latestSubscriptionByProduct[iosPurchase.productId] = purchase
            }
        }

        if skippedInactive > 0 {
            OpenIapLog.debug("   ↳ filtered out \(skippedInactive) inactive subscriptions")
        }

        let allPurchases = nonSubscriptionPurchases + Array(latestSubscriptionByProduct.values)
        return allPurchases.sorted { lhs, rhs in
            (lhs.asIOS()?.transactionDate ?? 0) > (rhs.asIOS()?.transactionDate ?? 0)
        }
    }

    private func shouldReplaceSubscription(existing: PurchaseIOS, candidate: PurchaseIOS) -> Bool {
        let existingDate = existing.transactionDate
        let candidateDate = candidate.transactionDate
        if candidateDate > existingDate { return true }
        if candidateDate < existingDate { return false }

        if existing.isAutoRenewing != candidate.isAutoRenewing {
            return candidate.isAutoRenewing == false
        }

        let existingRevocation = existing.revocationDateIOS ?? 0
        let candidateRevocation = candidate.revocationDateIOS ?? 0
        if candidateRevocation != existingRevocation {
            return candidateRevocation > existingRevocation
        }

        let existingExpiration = existing.expirationDateIOS ?? 0
        let candidateExpiration = candidate.expirationDateIOS ?? 0
        if candidateExpiration != existingExpiration {
            return candidateExpiration > existingExpiration
        }

        return false
    }
}

// MARK: - Internal Helpers

@available(iOS 15.0, macOS 14.0, tvOS 16.0, watchOS 8.0, *)
private extension OpenIAP.Product {
    func asIOS() -> ProductIOS? {
        switch self {
        case .productIos(let product):
            return product
        default:
            return nil
        }
    }
}

@available(iOS 15.0, macOS 14.0, tvOS 16.0, watchOS 8.0, *)
private extension OpenIAP.ProductSubscription {
    func asIOS() -> ProductSubscriptionIOS? {
        switch self {
        case .productSubscriptionIos(let product):
            return product
        default:
            return nil
        }
    }
}

@available(iOS 15.0, macOS 14.0, tvOS 16.0, watchOS 8.0, *)
private extension OpenIAP.Purchase {
    func asIOS() -> PurchaseIOS? {
        switch self {
        case .purchaseIos(let purchase):
            return purchase
        default:
            return nil
        }
    }

    var transactionId: String {
        switch self {
        case .purchaseIos(let purchase):
            return purchase.transactionId
        default:
            return ""
        }
    }
}

@available(iOS 15.0, macOS 14.0, tvOS 16.0, watchOS 8.0, *)
enum OpenIapStorePurchaseRequestResolver {
    static func sku(from params: RequestPurchaseProps) -> String? {
        switch params.request {
        case .purchase(let platforms):
            return platforms.apple?.sku
        case .subscription(let platforms):
            return platforms.apple?.sku
        }
    }
}

private extension RequestPurchaseProps {
    var purchaseSku: String? {
        OpenIapStorePurchaseRequestResolver.sku(from: self)
    }
}

// MARK: - Nested UI Status Types

@available(iOS 15.0, macOS 14.0, tvOS 16.0, watchOS 8.0, *)
public extension OpenIapStore {
    struct IapStatus {
        public var loadings: LoadingStates = LoadingStates()
        public var lastPurchaseResult: PurchaseResultData?
        public var lastError: ErrorData?
        @available(*, deprecated, message: "OpenIapStore never sets this; it will be removed in the next major release.")
        public var currentOperation: IapOperation?
        @available(*, deprecated, message: "OpenIapStore never sets this; it will be removed in the next major release.")
        public var operationHistory: [IapOperation] = []

        public init() {}

        public func isPurchasing(_ productId: String) -> Bool {
            loadings.purchasing.contains(productId)
        }

        public var isLoading: Bool {
            loadings.initConnection || loadings.fetchProducts || loadings.restorePurchases || !loadings.purchasing.isEmpty
        }

        @available(*, deprecated, message: "OpenIapStore never sets this; it will be removed in the next major release.")
        public mutating func addToHistory(_ operation: IapOperation) {
            operationHistory.insert(operation, at: 0)
            if operationHistory.count > 10 {
                operationHistory.removeLast()
            }
        }

        public mutating func reset() {
            self = IapStatus()
        }
    }

    struct LoadingStates {
        public var initConnection: Bool = false
        public var fetchProducts: Bool = false
        public var restorePurchases: Bool = false
        public var purchasing: Set<String> = []

        public init() {}
    }

    struct PurchaseResultData {
        public let productId: String
        public let transactionId: String
        public let timestamp: Date
        public let message: String

        public init(productId: String, transactionId: String, timestamp: Date = Date(), message: String) {
            self.productId = productId
            self.transactionId = transactionId
            self.timestamp = timestamp
            self.message = message
        }
    }

    struct ErrorData {
        public let code: String
        public let message: String
        public let productId: String?

        public init(code: String, message: String, productId: String?) {
            self.code = code
            self.message = message
            self.productId = productId
        }
    }

    @available(*, deprecated, message: "OpenIapStore never sets this; it will be removed in the next major release.")
    enum IapOperation: String {
        case initConnection
        case fetchProducts
        case restorePurchases
        case requestPurchase
        case finishTransaction
        case verifyPurchase
        case custom
    }
}
