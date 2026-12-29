import XCTest
@testable import OpenIAP

@available(iOS 15.0, macOS 14.0, *)
final class VerifyPurchaseTests: XCTestCase {
    @MainActor
    func testStoreIgnoresAProductFetchFailureAfterEndConnection() async throws {
        let module = FakeOpenIapModule(
            validateResult: .verifyPurchaseResultIos(
                VerifyPurchaseResultIOS(isValid: true, jwsRepresentation: "", receiptData: "")
            )
        )
        let store = OpenIapStore(module: module)
        module.onFetchProducts = { throw PurchaseError.make(code: .queryProduct) }
        do {
            try await store.fetchProducts(skus: ["sku"], type: .inApp)
            XCTFail("The fetch must fail")
        } catch let error as PurchaseError { XCTAssertEqual(error.code, .queryProduct) }
        XCTAssertEqual(store.status.lastError?.code, ErrorCode.queryProduct.rawValue)

        store.status.lastError = nil
        module.onFetchProducts = {
            try await store.endConnection()
            throw PurchaseError.make(code: .queryProduct)
        }
        do {
            try await store.fetchProducts(skus: ["sku"], type: .inApp)
            XCTFail("The fetch must fail")
        } catch let error as PurchaseError { XCTAssertEqual(error.code, .queryProduct) }
        XCTAssertNil(store.status.lastError)
    }


    @MainActor
    func testVerifyPurchaseReturnsIOSResult() async throws {
        let iosResult = VerifyPurchaseResultIOS(
            isValid: true,
            jwsRepresentation: "jws-token",
            latestTransaction: nil,
            receiptData: "base64-receipt"
        )
        let module = FakeOpenIapModule(validateResult: .verifyPurchaseResultIos(iosResult))
        let store = OpenIapStore(module: module)

        let result = try await store.verifyPurchase(sku: "test.sku")

        XCTAssertTrue(result.isValid)
        XCTAssertEqual("jws-token", result.jwsRepresentation)
        XCTAssertEqual("base64-receipt", result.receiptData)
    }

    @MainActor
    func testVerifyPurchaseThrowsForAndroidVariant() async {
        let androidPayload = VerifyPurchaseResultAndroid(
            autoRenewing: false,
            betaProduct: false,
            cancelDate: nil,
            cancelReason: nil,
            deferredDate: nil,
            deferredSku: nil,
            freeTrialEndDate: 0,
            gracePeriodEndDate: 0,
            isValid: true,
            parentProductId: "parent",
            productId: "android.sku",
            productType: "subs",
            purchaseDate: 0,
            quantity: 1,
            receiptId: "receipt-123",
            renewalDate: 0,
            term: "P1M",
            termSku: "plan-monthly",
            testTransaction: false
        )
        let module = FakeOpenIapModule(validateResult: .verifyPurchaseResultAndroid(androidPayload))
        let store = OpenIapStore(module: module)

        do {
            _ = try await store.verifyPurchase(sku: "android.sku")
            XCTFail("Expected featureNotSupported when Android result is returned on Apple platform")
        } catch let error as PurchaseError {
            XCTAssertEqual(.featureNotSupported, error.code)
        } catch {
            XCTFail("Unexpected error type: \(error)")
        }
    }

    @MainActor
    func testStorefrontUsesUnifiedProtocolMethod() async throws {
        let iosResult = VerifyPurchaseResultIOS(
            isValid: true,
            jwsRepresentation: "jws-token",
            latestTransaction: nil,
            receiptData: "base64-receipt"
        )
        let module = FakeOpenIapModule(validateResult: .verifyPurchaseResultIos(iosResult))
        let store = OpenIapStore(module: module)

        let storefront = try await store.getStorefront()
        XCTAssertEqual("US", storefront)
        XCTAssertEqual(1, module.getStorefrontCallCount)
    }

    @MainActor
    func testStoreForwardsTransactionAndSubscriptionManagementResults() async throws {
        let purchase = makePurchase(id: "transaction-1")
        let module = FakeOpenIapModule(
            validateResult: .verifyPurchaseResultIos(makeVerifyPurchaseResult()),
            allTransactionsResult: [purchase],
            manageSubscriptionsResult: [purchase],
            presentCodeResult: nil,
            clearTransactionResult: false
        )
        let store = OpenIapStore(module: module)

        let allTransactions = try await store.getAllTransactionsIOS()
        XCTAssertEqual(allTransactions.map(\.id), ["transaction-1"])

        let changedTransactions = try await store.showManageSubscriptionsResultIOS()
        XCTAssertEqual(changedTransactions.map(\.id), ["transaction-1"])

        let redeemedPurchase = try await store.openRedeemOfferCode()
        let clearedTransactions = try await store.clearTransactionResultIOS()
        XCTAssertNil(redeemedPurchase)
        XCTAssertFalse(clearedTransactions)

        try await store.showManageSubscriptionsIOS()
        try await store.clearTransactionIOS()

        let options = DeepLinkOptions(packageNameAndroid: "dev.hyo.app", skuAndroid: "premium")
        try await store.deepLinkToSubscriptions(options)
        XCTAssertEqual(module.deepLinkCallCount, 1)
        XCTAssertEqual(module.lastDeepLinkOptions?.packageNameAndroid, "dev.hyo.app")
        XCTAssertEqual(module.lastDeepLinkOptions?.skuAndroid, "premium")
    }

    @MainActor
    func testRestorePurchasesRefreshesStoreState() async throws {
        let purchase = makePurchase(id: "restored-transaction")
        let module = FakeOpenIapModule(
            validateResult: .verifyPurchaseResultIos(makeVerifyPurchaseResult()),
            availablePurchasesResult: [.purchaseIos(purchase)]
        )
        let store = OpenIapStore(module: module)

        try await store.restorePurchases()

        XCTAssertEqual(module.restorePurchasesCallCount, 1)
        XCTAssertEqual(module.lastPurchaseOptions?.onlyIncludeActiveItemsIOS, true)
        XCTAssertEqual(store.iosAvailablePurchases.map(\.id), ["restored-transaction"])
        XCTAssertFalse(store.status.loadings.restorePurchases)
    }

    @MainActor
    func testRestoreKeepsAnExpiredSubscriptionOnlyDuringBillingGrace() async throws {
        let now = Date().timeIntervalSince1970 * 1000
        let hour: Double = 3_600_000
        let module = FakeOpenIapModule(
            validateResult: .verifyPurchaseResultIos(makeVerifyPurchaseResult()),
            availablePurchasesResult: [
                makePurchase(id: "grace", productId: "a", expirationDate: now - hour, gracePeriodEnd: now + hour),
                makePurchase(id: "grace-over", productId: "b", expirationDate: now - 2 * hour, gracePeriodEnd: now - hour),
                makePurchase(id: "expired", productId: "c", expirationDate: now - hour),
                makePurchase(id: "active", productId: "d", expirationDate: now + hour)
            ].map { .purchaseIos($0) }
        )
        let store = OpenIapStore(module: module)

        try await store.restorePurchases()

        XCTAssertEqual(Set(store.iosAvailablePurchases.map(\.id)), ["grace", "active"])
    }

    @MainActor
    func testRestoreDropsRefundedAndReplacedSubscriptions() async throws {
        let now = Date().timeIntervalSince1970 * 1000
        let hour: Double = 3_600_000
        var refunded = makePurchase(id: "refunded", productId: "a", expirationDate: now + hour)
        refunded.revocationDateIOS = now - hour
        var replaced = makePurchase(id: "replaced", productId: "b", expirationDate: now + hour)
        replaced.isUpgradedIOS = true
        let module = FakeOpenIapModule(
            validateResult: .verifyPurchaseResultIos(makeVerifyPurchaseResult()),
            availablePurchasesResult: [
                refunded, replaced, makePurchase(id: "active", productId: "c", expirationDate: now + hour)
            ].map { .purchaseIos($0) }
        )
        let store = OpenIapStore(module: module)

        try await store.restorePurchases()

        XCTAssertEqual(store.iosAvailablePurchases.map(\.id), ["active"])
    }

    @MainActor
    func testRefundedAndReplacedCopiesRemoveTheSubscriptionTheyUpdate() async throws {
        let expiry = Date().timeIntervalSince1970 * 1000 + 3_600_000
        let owned = ["a", "b", "c"].map { makePurchase(id: $0, productId: $0, expirationDate: expiry) }
        let module = FakeOpenIapModule(
            validateResult: .verifyPurchaseResultIos(makeVerifyPurchaseResult()),
            availablePurchasesResult: owned.map { .purchaseIos($0) }
        )
        // Only the copies themselves can correct the lists.
        module.onGetActiveSubscriptions = { throw PurchaseError.make(code: .networkError) }
        let store = OpenIapStore(module: module)
        owned.forEach { module.emitPurchaseUpdate(.purchaseIos($0)) }
        await waitUntil { store.activeSubscriptions.count == 3 }
        module.onGetAvailablePurchases = { throw PurchaseError.make(code: .networkError) }

        var refunded = owned[0]
        refunded.revocationDateIOS = 1
        var replaced = owned[1]
        replaced.isUpgradedIOS = true
        var handled = 0
        store.onPurchaseSuccess = { _ in handled += 1 }
        [refunded, replaced].forEach { module.emitPurchaseUpdate(.purchaseIos($0)) }
        await waitUntil { handled == 2 }
        await Task.yield()

        XCTAssertEqual(store.iosAvailablePurchases.map(\.id), ["c"])
        XCTAssertEqual(store.activeSubscriptions.map(\.transactionId), ["c"])
    }

    @MainActor
    private func waitUntil(_ condition: () -> Bool) async {
        for _ in 0..<200 where !condition() {
            try? await Task.sleep(nanoseconds: 5_000_000)
        }
        XCTAssertTrue(condition())
    }

    @MainActor
    func testRestoreListsAReplayedOneTimePurchaseOnce() async throws {
        let module = FakeOpenIapModule(
            validateResult: .verifyPurchaseResultIos(makeVerifyPurchaseResult()),
            availablePurchasesResult: ["coins-1", "coins-2", "coins-1"].map { id in
                .purchaseIos(makePurchase(id: id, productId: "coins", expirationDate: nil))
            }
        )
        let store = OpenIapStore(module: module)

        try await store.restorePurchases()

        XCTAssertEqual(store.iosAvailablePurchases.map(\.id).sorted(), ["coins-1", "coins-2"])
    }

    @MainActor
    func testConveniencePurchaseUsesCanonicalAppleField() async throws {
        let module = FakeOpenIapModule(
            validateResult: .verifyPurchaseResultIos(makeVerifyPurchaseResult())
        )
        let store = OpenIapStore(module: module)

        _ = try await store.requestPurchase(sku: "dev.hyo.coins", type: .inApp)

        guard case let .purchase(platforms)? = module.lastRequestPurchaseProps?.request else {
            return XCTFail("Expected the purchase union branch")
        }
        XCTAssertEqual(platforms.apple?.sku, "dev.hyo.coins")
    }

    @MainActor
    func testConvenienceSubscriptionUsesCanonicalAppleField() async throws {
        let module = FakeOpenIapModule(
            validateResult: .verifyPurchaseResultIos(makeVerifyPurchaseResult())
        )
        let store = OpenIapStore(module: module)

        _ = try await store.requestPurchase(sku: "dev.hyo.premium", type: .subs)

        guard case let .subscription(platforms)? = module.lastRequestPurchaseProps?.request else {
            return XCTFail("Expected the subscription union branch")
        }
        XCTAssertEqual(platforms.apple?.sku, "dev.hyo.premium")
    }

    @MainActor
    func testConveniencePurchaseRejectsQueryOnlyAllType() async {
        let module = FakeOpenIapModule(
            validateResult: .verifyPurchaseResultIos(makeVerifyPurchaseResult())
        )
        let store = OpenIapStore(module: module)

        do {
            _ = try await store.requestPurchase(sku: "dev.hyo.coins", type: .all)
            XCTFail("Expected query-only type to be rejected")
        } catch let error as PurchaseError {
            XCTAssertEqual(error.code, .developerError)
        } catch {
            XCTFail("Unexpected error: \(error)")
        }
        XCTAssertNil(module.lastRequestPurchaseProps)
    }

    @MainActor
    func testPurchaseRejectsMutatedQueryOnlyTypeBeforeModuleDispatch() async {
        let module = FakeOpenIapModule(
            validateResult: .verifyPurchaseResultIos(makeVerifyPurchaseResult())
        )
        let store = OpenIapStore(module: module)
        var props = RequestPurchaseProps(
            request: .purchase(RequestPurchasePropsByPlatforms(
                apple: RequestPurchaseIosProps(sku: "dev.hyo.coins")
            ))
        )
        props.type = .all

        do {
            _ = try await store.requestPurchase(props)
            XCTFail("Expected mutated query-only type to be rejected")
        } catch let error as PurchaseError {
            XCTAssertEqual(error.code, .developerError)
        } catch {
            XCTFail("Unexpected error: \(error)")
        }
        XCTAssertNil(module.lastRequestPurchaseProps)
    }

    func testStoreSkuResolverUsesCanonicalAppleAcrossUnionBranches() {
        let purchase = RequestPurchaseProps(
            request: .purchase(RequestPurchasePropsByPlatforms(
                apple: RequestPurchaseIosProps(sku: "dev.hyo.purchase.apple")
            ))
        )
        let subscription = RequestPurchaseProps(
            request: .subscription(RequestSubscriptionPropsByPlatforms(
                apple: RequestSubscriptionIosProps(sku: "dev.hyo.subscription.apple")
            ))
        )

        XCTAssertEqual(
            OpenIapStorePurchaseRequestResolver.sku(from: purchase),
            "dev.hyo.purchase.apple"
        )
        XCTAssertEqual(
            OpenIapStorePurchaseRequestResolver.sku(from: subscription),
            "dev.hyo.subscription.apple"
        )
    }

    @MainActor
    func testStorePublishesSubscriptionBillingIssue() async {
        let purchase = makePurchase(id: "billing-issue-transaction")
        let callback = expectation(description: "subscription billing issue callback")
        var callbackPurchaseId: String?
        let module = FakeOpenIapModule(
            validateResult: .verifyPurchaseResultIos(makeVerifyPurchaseResult())
        )
        let store = OpenIapStore(
            onSubscriptionBillingIssue: { issue in
                callbackPurchaseId = issue.id
                callback.fulfill()
            },
            module: module
        )

        module.emitSubscriptionBillingIssue(.purchaseIos(purchase))
        await fulfillment(of: [callback], timeout: 1.0)

        XCTAssertEqual(callbackPurchaseId, "billing-issue-transaction")
        XCTAssertEqual(store.currentSubscriptionBillingIssue?.id, "billing-issue-transaction")
    }

    func testChangedPurchasesReturnsOnlyAddedOrModifiedTransactions() {
        let unchanged = makePurchase(id: "unchanged")
        let previousChanged = makePurchase(id: "changed", isAutoRenewing: false)
        let currentChanged = makePurchase(id: "changed", isAutoRenewing: true)
        let added = makePurchase(id: "added")

        let result = OpenIapStoreKitModule.changedPurchasesIOS(
            [unchanged, currentChanged, added],
            comparedTo: [unchanged, previousChanged]
        )

        XCTAssertEqual(result.map(\.id), ["changed", "added"])
    }

    func testVerifiedPurchaseValidityRejectsRevokedUpgradedAndExpiredOutsideGrace() async throws {
        let now = Date(timeIntervalSince1970: 1_000_000)
        let past = now.addingTimeInterval(-60)
        let future = now.addingTimeInterval(60)

        func isValid(
            revoked: Date?,
            expires: Date?,
            inGrace: Bool,
            upgraded: Bool = false
        ) async throws -> Bool {
            try await StoreKitTypesBridge.isVerifiedPurchaseValidIOS(
                revocationDate: revoked,
                isUpgraded: upgraded,
                expirationDate: expires,
                now: now,
                isInBillingGrace: inGrace
            )
        }

        let oneTime = try await isValid(revoked: nil, expires: nil, inGrace: false)
        let activeSubscription = try await isValid(revoked: nil, expires: future, inGrace: false)
        let expiredInGrace = try await isValid(revoked: nil, expires: past, inGrace: true)
        let revoked = try await isValid(revoked: past, expires: nil, inGrace: false)
        let revokedInGrace = try await isValid(revoked: past, expires: past, inGrace: true)
        let expired = try await isValid(revoked: nil, expires: past, inGrace: false)
        let expiresNow = try await isValid(revoked: nil, expires: now, inGrace: false)
        // After an in-group upgrade, Transaction.latest(for:) can still return the old tier.
        let upgradedAway = try await isValid(revoked: nil, expires: future, inGrace: false, upgraded: true)
        XCTAssertTrue(oneTime)
        XCTAssertTrue(activeSubscription)
        XCTAssertTrue(expiredInGrace)
        XCTAssertFalse(revoked)
        XCTAssertFalse(revokedInGrace)
        XCTAssertFalse(expired)
        XCTAssertFalse(expiresNow)
        XCTAssertFalse(upgradedAway)
    }

    func testVerifiedPurchaseValidityChecksGraceOnlyAfterExpiry() async throws {
        let now = Date(timeIntervalSince1970: 1_000_000)
        var graceChecks = 0
        func grace() async -> Bool {
            graceChecks += 1
            return true
        }

        _ = try await StoreKitTypesBridge.isVerifiedPurchaseValidIOS(
            revocationDate: nil,
            isUpgraded: false,
            expirationDate: now.addingTimeInterval(60),
            now: now,
            isInBillingGrace: await grace()
        )
        _ = try await StoreKitTypesBridge.isVerifiedPurchaseValidIOS(
            revocationDate: now,
            isUpgraded: false,
            expirationDate: now.addingTimeInterval(-60),
            now: now,
            isInBillingGrace: await grace()
        )
        XCTAssertEqual(graceChecks, 0)
    }

    func testVerifiedPurchaseValidityPropagatesAFailedGraceLookup() async {
        struct LookupFailed: Error {}
        let now = Date(timeIntervalSince1970: 1_000_000)
        func grace() async throws -> Bool { throw LookupFailed() }

        do {
            _ = try await StoreKitTypesBridge.isVerifiedPurchaseValidIOS(
                revocationDate: nil,
                isUpgraded: false,
                expirationDate: now.addingTimeInterval(-60),
                now: now,
                isInBillingGrace: try await grace()
            )
            XCTFail("An expired subscription whose grace lookup failed must not read as lapsed")
        } catch {
            XCTAssertTrue(error is LookupFailed)
        }
    }

    private func makeVerifyPurchaseResult() -> VerifyPurchaseResultIOS {
        VerifyPurchaseResultIOS(
            isValid: true,
            jwsRepresentation: "jws-token",
            latestTransaction: nil,
            receiptData: "base64-receipt"
        )
    }

    private func makePurchase(
        id: String,
        isAutoRenewing: Bool = false,
        productId: String = "premium",
        expirationDate: Double? = nil,
        gracePeriodEnd: Double? = nil
    ) -> PurchaseIOS {
        PurchaseIOS(
            expirationDateIOS: expirationDate,
            id: id,
            isAutoRenewing: isAutoRenewing,
            productId: productId,
            purchaseState: .purchased,
            quantity: 1,
            renewalInfoIOS: gracePeriodEnd.map {
                RenewalInfoIOS(gracePeriodExpirationDate: $0, willAutoRenew: true)
            },
            store: .apple,
            storeId: "apple",
            transactionDate: 1,
            transactionId: id
        )
    }
}

@available(iOS 15.0, macOS 14.0, *)
private final class FakeOpenIapModule: OpenIapModuleProtocol {
    private let validateResult: VerifyPurchaseResult
    private let providerResult: VerifyPurchaseWithProviderResult
    private let availablePurchasesResult: [Purchase]
    private let allTransactionsResult: [PurchaseIOS]
    private let manageSubscriptionsResult: [PurchaseIOS]
    private let presentCodeResult: PurchaseIOS?
    private let clearTransactionResult: Bool
    private var subscriptionBillingIssueHandler: SubscriptionBillingIssueListener?
    private(set) var getStorefrontCallCount = 0
    private(set) var restorePurchasesCallCount = 0
    private(set) var deepLinkCallCount = 0
    private(set) var lastDeepLinkOptions: DeepLinkOptions?
    private(set) var lastPurchaseOptions: PurchaseOptions?
    private(set) var lastRequestPurchaseProps: RequestPurchaseProps?
    var onFetchProducts: (() async throws -> Void)?
    var onGetAvailablePurchases: (() throws -> Void)?
    var onGetActiveSubscriptions: (() throws -> Void)?
    private var purchaseUpdatedHandler: PurchaseUpdatedListener?

    init(
        validateResult: VerifyPurchaseResult,
        providerResult: VerifyPurchaseWithProviderResult = VerifyPurchaseWithProviderResult(
            iapkit: nil,
            provider: .iapkit
        ),
        availablePurchasesResult: [Purchase] = [],
        allTransactionsResult: [PurchaseIOS] = [],
        manageSubscriptionsResult: [PurchaseIOS] = [],
        presentCodeResult: PurchaseIOS? = nil,
        clearTransactionResult: Bool = true
    ) {
        self.validateResult = validateResult
        self.providerResult = providerResult
        self.availablePurchasesResult = availablePurchasesResult
        self.allTransactionsResult = allTransactionsResult
        self.manageSubscriptionsResult = manageSubscriptionsResult
        self.presentCodeResult = presentCodeResult
        self.clearTransactionResult = clearTransactionResult
    }

    // MARK: - Connection Management
    func initConnection() async throws -> Bool { true }
    func endConnection() async throws -> Bool { true }

    // MARK: - Product Management
    func fetchProducts(_ params: ProductRequest) async throws -> FetchProductsResult {
        try await onFetchProducts?()
        return .products(nil)
    }
    func getPromotedProductIOS() async throws -> ProductIOS? { nil }

    // MARK: - Purchase Management
    func requestPurchase(_ params: RequestPurchaseProps) async throws -> RequestPurchaseResult? {
        lastRequestPurchaseProps = params
        return nil
    }
    func restorePurchases() async throws -> Void { restorePurchasesCallCount += 1 }
    func getAvailablePurchases(_ options: PurchaseOptions?) async throws -> [Purchase] {
        lastPurchaseOptions = options
        try onGetAvailablePurchases?()
        return availablePurchasesResult
    }
    func getAllTransactionsIOS() async throws -> [PurchaseIOS] { allTransactionsResult }

    // MARK: - Transaction Management
    func finishTransaction(purchase: PurchaseInput, isConsumable: Bool?) async throws -> Void { () }
    func getPendingTransactionsIOS() async throws -> [PurchaseIOS] { [] }
    func clearTransactionIOS() async throws -> Bool { clearTransactionResult }
    func isTransactionVerifiedIOS(sku: String) async throws -> Bool { false }
    func getTransactionJwsIOS(sku: String) async throws -> String? { nil }
    func currentEntitlementIOS(sku: String) async throws -> PurchaseIOS? { nil }
    func latestTransactionIOS(sku: String) async throws -> PurchaseIOS? { nil }

    // MARK: - Validation
    func getReceiptDataIOS() async throws -> String? { "receipt" }
    func verifyPurchase(_ props: VerifyPurchaseProps) async throws -> VerifyPurchaseResult {
        validateResult
    }

    func verifyPurchaseWithProvider(_ props: VerifyPurchaseWithProviderProps) async throws -> VerifyPurchaseWithProviderResult {
        providerResult
    }

    // MARK: - Store Information
    func getStorefront() async throws -> String {
        getStorefrontCallCount += 1
        return "US"
    }
    func getAppTransactionIOS() async throws -> AppTransaction? { nil }

    // MARK: - Subscription Management
    func getActiveSubscriptions(_ subscriptionIds: [String]?) async throws -> [ActiveSubscription] {
        try onGetActiveSubscriptions?()
        return []
    }
    func hasActiveSubscriptions(_ subscriptionIds: [String]?) async throws -> Bool { false }
    func subscriptionStatusIOS(sku: String) async throws -> [SubscriptionStatusIOS] { [] }
    func isEligibleForIntroOfferIOS(groupID: String) async throws -> Bool { true }

    // MARK: - Refunds (iOS 15+)
    func beginRefundRequestIOS(sku: String) async throws -> String? { nil }

    // MARK: - Misc
    func syncIOS() async throws -> Bool { true }
    func openRedeemOfferCode() async throws -> PurchaseIOS? { presentCodeResult }
    func showManageSubscriptionsIOS() async throws -> [PurchaseIOS] { manageSubscriptionsResult }
    func deepLinkToSubscriptions(_ options: DeepLinkOptions?) async throws -> Void {
        deepLinkCallCount += 1
        lastDeepLinkOptions = options
    }

    // MARK: - Event Listeners
    func purchaseUpdatedListener(
        _ listener: @escaping PurchaseUpdatedListener,
        options: PurchaseUpdatedListenerOptions?
    ) -> Subscription {
        purchaseUpdatedHandler = listener
        return Subscription(eventType: .purchaseUpdated)
    }

    func emitPurchaseUpdate(_ purchase: Purchase) {
        purchaseUpdatedHandler?(purchase)
    }

    func purchaseErrorListener(_ listener: @escaping PurchaseErrorListener) -> Subscription {
        Subscription(eventType: .purchaseError)
    }

    func promotedProductListenerIOS(_ listener: @escaping PromotedProductListener) -> Subscription {
        Subscription(eventType: .promotedProductIos)
    }

    func subscriptionBillingIssueListener(_ listener: @escaping SubscriptionBillingIssueListener) -> Subscription {
        subscriptionBillingIssueHandler = listener
        return Subscription(eventType: .subscriptionBillingIssue)
    }

    func emitSubscriptionBillingIssue(_ purchase: Purchase) {
        subscriptionBillingIssueHandler?(purchase)
    }

    func removeListener(_ subscription: Subscription) {
        subscription.onRemove?()
    }

    func removeAllListeners() {}
}
