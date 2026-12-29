import CrosstiveRuntime
import Foundation
import OpenIAP

/// Hands OpenIAP's JSON forms to JavaScript and back. Purchase rules live in
/// openiap-apple and in the package's TypeScript, not here.
///
/// It starts at launch, so StoreKit can report the promoted product that opened the app.
final class IapModule: IapSpec {
    private let store = OpenIapModule.shared
    private let updates = Broadcast<Json>(waits: true)
    private let errors = Broadcast<Json>(waits: true)
    private let billingIssues = Broadcast<Json>(waits: true)
    private let reload = Reload()

    init() {
        let (updates, errors, billingIssues) = (updates, errors, billingIssues)
        // JavaScript drops the duplicates, so listeners that want replays get them.
        _ = store.purchaseUpdatedListener(
            { updates.send(json(OpenIapSerialization.purchase($0))) },
            options: PurchaseUpdatedListenerOptions(dedupeTransactionIOS: false))
        _ = store.purchaseErrorListener { errors.send(json(payload($0))) }
        _ = store.subscriptionBillingIssueListener {
            billingIssues.send(json(OpenIapSerialization.purchase($0)))
        }
    }

    func javaScriptStopped() {
        forgetEvents()
        reload.start { [self] in
            _ = try? await store.endConnection()
            forgetEvents()
        }
    }

    // MARK: - Connection

    func initConnection(config: Json) async throws(IapError) -> Bool {
        try await run("initConnection", .initConnection) {
            await self.reload.finished()
            return try await self.store.initConnection()
        }
    }

    func endConnection() async throws(IapError) -> Bool {
        try await run("endConnection") {
            defer { self.forgetEvents() }
            return try await self.store.endConnection()
        }
    }

    // MARK: - Products and purchases

    func fetchProducts(request: Json) async throws(IapError) -> Json {
        try await run("fetchProducts", .queryProduct) {
            let result = try await self.store.fetchProducts(try decode(request))
            return json(OpenIapSerialization.products(result))
        }
    }

    func requestPurchase(request: Json) async throws(IapError) -> Json {
        try await run("requestPurchase", .purchaseError) {
            switch try await self.store.requestPurchase(try decode(request)) {
            case .purchase(let purchase?): return json(OpenIapSerialization.purchase(purchase))
            case .purchases(let purchases?): return json(OpenIapSerialization.purchases(purchases))
            default: return .null
            }
        }
    }

    func finishTransaction(purchase: Json, isConsumable: Bool) async throws(IapError) {
        try await run("finishTransaction") {
            let input = try OpenIapSerialization.purchaseInput(from: purchase.jsonObject)
            try await self.store.finishTransaction(purchase: input, isConsumable: isConsumable)
        }
    }

    func restorePurchases() async throws(IapError) {
        try await run("restorePurchases", .syncError) { try await self.store.restorePurchases() }
    }

    func getAvailablePurchases(options: Json) async throws(IapError) -> Json {
        try await run("getAvailablePurchases") {
            let purchases = try await self.store.getAvailablePurchases(try decode(options))
            return json(try OpenIapSerialization.purchasesRequired(purchases))
        }
    }

    func getActiveSubscriptions(subscriptionIds: [String]?) async throws(IapError) -> Json {
        try await run("getActiveSubscriptions") {
            try list(try await self.store.getActiveSubscriptions(subscriptionIds))
        }
    }

    func hasActiveSubscriptions(subscriptionIds: [String]?) async throws(IapError) -> Bool {
        try await run("hasActiveSubscriptions") {
            try await self.store.hasActiveSubscriptions(subscriptionIds)
        }
    }

    func getStorefront() async throws(IapError) -> String {
        try await run("getStorefront") { try await self.store.getStorefront() }
    }

    func deepLinkToSubscriptions(options: Json) async throws(IapError) {
        try await run("deepLinkToSubscriptions") {
            try await self.store.deepLinkToSubscriptions(nil)
        }
    }

    func openRedeemOfferCode() async throws(IapError) -> Json {
        try await run("openRedeemOfferCode", .purchaseError) {
            try object(try await self.store.openRedeemOfferCode())
        }
    }

    func claimFirstPurchaseNotice() async throws(IapError) -> Bool {
        OpenIapFirstPurchaseNotice.claim()
    }

    // MARK: - External purchase links

    func isExternalPurchaseLinkAvailable() async throws(IapError) -> Bool {
        try await run("isExternalPurchaseLinkAvailable") {
            try await self.store.isExternalPurchaseLinkAvailable()
        }
    }

    func openExternalPurchaseLink(request: Json) async throws(IapError) -> Json {
        try await run("openExternalPurchaseLink") {
            try object(try await self.store.openExternalPurchaseLink(try decode(request)))
        }
    }

    // MARK: - Verification

    func verifyPurchase(options: Json) async throws(IapError) -> Json {
        try await run("verifyPurchase", .purchaseVerificationFailed) {
            try object(try await self.store.verifyPurchase(try decode(options)))
        }
    }

    func verifyPurchaseWithProvider(options: Json) async throws(IapError) -> Json {
        try await run("verifyPurchaseWithProvider", .purchaseVerificationFailed) {
            var props: VerifyPurchaseWithProviderProps = try decode(options)
            if (props.iapkit?.apiKey ?? "").isEmpty { props.iapkit?.apiKey = appIapkitKey() }
            return try object(try await self.store.verifyPurchaseWithProvider(props))
        }
    }

    func verifyAppOwnership(options: Json) async throws(IapError) -> Json {
        try await run("verifyAppOwnership") {
            try object(try await self.store.verifyAppOwnership(try decode(options)))
        }
    }

    // MARK: - iOS only

    func syncIOS() async throws(IapError) -> Bool {
        try await run("syncIOS", .syncError) { try await self.store.syncIOS() }
    }

    func canMakePaymentsIOS() async throws(IapError) -> Bool {
        try await run("canMakePaymentsIOS") { try await self.store.canMakePaymentsIOS() }
    }

    func clearTransactionIOS() async throws(IapError) -> Bool {
        try await run("clearTransactionIOS") { try await self.store.clearTransactionIOS() }
    }

    func getPromotedProductIOS() async throws(IapError) -> Json {
        try await run("getPromotedProductIOS") {
            try object(try await self.store.getPromotedProductIOS())
        }
    }

    func getPendingTransactionsIOS() async throws(IapError) -> Json {
        try await run("getPendingTransactionsIOS") {
            try list(try await self.store.getPendingTransactionsIOS())
        }
    }

    func getAllTransactionsIOS() async throws(IapError) -> Json {
        try await run("getAllTransactionsIOS") {
            try list(try await self.store.getAllTransactionsIOS())
        }
    }

    func currentEntitlementIOS(sku: String) async throws(IapError) -> Json {
        try await run("currentEntitlementIOS", .skuNotFound, productId: sku) {
            try object(try await self.store.currentEntitlementIOS(sku: sku))
        }
    }

    func latestTransactionIOS(sku: String) async throws(IapError) -> Json {
        try await run("latestTransactionIOS", .skuNotFound, productId: sku) {
            try object(try await self.store.latestTransactionIOS(sku: sku))
        }
    }

    func subscriptionStatusIOS(sku: String) async throws(IapError) -> Json {
        try await run("subscriptionStatusIOS") {
            try list(try await self.store.subscriptionStatusIOS(sku: sku))
        }
    }

    func isEligibleForIntroOfferIOS(groupId: String) async throws(IapError) -> Bool {
        try await run("isEligibleForIntroOfferIOS") {
            try await self.store.isEligibleForIntroOfferIOS(groupID: groupId)
        }
    }

    func isTransactionVerifiedIOS(sku: String) async throws(IapError) -> Bool {
        try await run("isTransactionVerifiedIOS") {
            try await self.store.isTransactionVerifiedIOS(sku: sku)
        }
    }

    func getTransactionJwsIOS(sku: String) async throws(IapError) -> String? {
        try await run("getTransactionJwsIOS") {
            try await self.store.getTransactionJwsIOS(sku: sku)
        }
    }

    func getReceiptDataIOS() async throws(IapError) -> String? {
        try await run("getReceiptDataIOS") { try await self.store.getReceiptDataIOS() }
    }

    func getAppTransactionIOS() async throws(IapError) -> Json {
        try await run("getAppTransactionIOS") {
            guard #available(iOS 16.0, *) else { return .null }
            return try object(try await self.store.getAppTransactionIOS())
        }
    }

    func beginRefundRequestIOS(sku: String) async throws(IapError) -> String? {
        try await run("beginRefundRequestIOS") {
            try await self.store.beginRefundRequestIOS(sku: sku)
        }
    }

    func showManageSubscriptionsIOS() async throws(IapError) -> Json {
        try await run("showManageSubscriptionsIOS") {
            try list(try await self.store.showManageSubscriptionsIOS())
        }
    }

    func canPresentExternalPurchaseNoticeIOS() async throws(IapError) -> Bool {
        try await run("canPresentExternalPurchaseNoticeIOS") {
            try await self.store.canPresentExternalPurchaseNoticeIOS()
        }
    }

    func presentExternalPurchaseNoticeSheetIOS() async throws(IapError) -> Json {
        try await run("presentExternalPurchaseNoticeSheetIOS") {
            try object(try await self.store.presentExternalPurchaseNoticeSheetIOS())
        }
    }

    func presentExternalPurchaseLinkIOS(url: String) async throws(IapError) -> Json {
        try await run("presentExternalPurchaseLinkIOS") {
            try object(try await self.store.presentExternalPurchaseLinkIOS(url))
        }
    }

    func isEligibleForExternalPurchaseCustomLinkIOS() async throws(IapError) -> Bool {
        try await run("isEligibleForExternalPurchaseCustomLinkIOS") {
            try await self.store.isEligibleForExternalPurchaseCustomLinkIOS()
        }
    }

    func getExternalPurchaseCustomLinkTokenIOS(tokenType: String) async throws(IapError) -> Json {
        try await run("getExternalPurchaseCustomLinkTokenIOS") {
            guard let type = ExternalPurchaseCustomLinkTokenTypeIOS(rawValue: tokenType) else {
                throw PurchaseError.make(
                    code: .developerError, message: "Invalid token type: \(tokenType)")
            }
            return try object(try await self.store.getExternalPurchaseCustomLinkTokenIOS(type))
        }
    }

    func showExternalPurchaseCustomLinkNoticeIOS(noticeType: String) async throws(IapError) -> Json {
        try await run("showExternalPurchaseCustomLinkNoticeIOS") {
            guard let type = ExternalPurchaseCustomLinkNoticeTypeIOS(rawValue: noticeType) else {
                throw PurchaseError.make(
                    code: .developerError,
                    message: "Invalid notice type: \(noticeType). Must be 'browser'")
            }
            return try object(try await self.store.showExternalPurchaseCustomLinkNoticeIOS(type))
        }
    }

    // MARK: - Events

    func purchaseUpdated() -> AsyncStream<Json> { updates.stream() }
    func purchaseError() -> AsyncStream<Json> { errors.stream() }
    func subscriptionBillingIssue() -> AsyncStream<Json> { billingIssues.stream() }

    /// openiap-apple keeps a tap only while nothing listens, so this listens
    /// only while JavaScript does.
    func promotedProductIOS() -> AsyncStream<Json> {
        AsyncStream { [store] continuation in
            let subscription = store.promotedProductListenerIOS { sku in
                Task {
                    // The tap's own id: getPromotedProductIOS returns only the newest tap.
                    // Without its product there is nothing to show.
                    let request = ProductRequest(skus: [sku], type: .all)
                    guard let result = try? await store.fetchProducts(request),
                        let product = OpenIapSerialization.products(result).first
                    else { return }
                    continuation.yield(json(product))
                }
            }
            continuation.onTermination = { _ in store.removeListener(subscription) }
        }
    }

    /// Events of a closed connection must not reach the next one.
    private func forgetEvents() {
        for events in [updates, errors, billingIssues] { events.forget { _ in true } }
    }

    /// Runs one operation; a failure becomes the JSON form of a `PurchaseError`.
    private func run<T>(
        _ name: String,
        _ fallback: ErrorCode = .serviceError,
        productId: String? = nil,
        _ body: () async throws -> T
    ) async throws(IapError) -> T {
        do {
            return try await body()
        } catch {
            let failure =
                error is DecodingError
                ? PurchaseError.make(
                    code: .developerError, message: "Invalid arguments for \(name)",
                    debugMessage: error.localizedDescription)
                : PurchaseError.wrap(error, fallback: fallback, productId: productId)
            throw .failed(details: json(payload(failure)))
        }
    }
}

/// Lets a new connection wait until the one of the previous JavaScript is closed.
private final class Reload: @unchecked Sendable {
    private let lock = NSLock()
    private var cleanup: Task<Void, Never>?

    func start(_ body: @escaping @Sendable () async -> Void) {
        lock.withLock {
            let previous = cleanup
            cleanup = Task {
                await previous?.value
                await body()
            }
        }
    }

    func finished() async { await lock.withLock { cleanup }?.value }
}

/// The key that `ios.infoPlist` in crosstive.json gives the whole app.
private func appIapkitKey() -> String? {
    Bundle.main.object(forInfoDictionaryKey: "IAPKitAPIKey") as? String
}

private func json(_ value: Any) -> Json { Json(jsonObject: value) ?? .null }

private func object<T: Encodable>(_ value: T?) throws -> Json {
    guard let value else { return .null }
    return json(try OpenIapSerialization.encodeRequired(value))
}

private func list<T: Encodable>(_ values: [T]) throws -> Json {
    json(try values.map { try OpenIapSerialization.encodeRequired($0) })
}

private func decode<T: Decodable>(_ value: Json) throws -> T {
    try OpenIapSerialization.decode(object: value.jsonObject, as: T.self)
}

private func payload(_ error: PurchaseError) -> [String: Any] {
    OpenIapSerialization.encode(error).merging(["platform": "ios"]) { _, platform in platform }
}
