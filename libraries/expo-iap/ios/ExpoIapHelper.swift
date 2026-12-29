import ExpoModulesCore
import Foundation
import OpenIAP

/// Exception wrapper for PurchaseError that preserves OpenIAP error codes
/// This ensures consistent error format between try-catch and onPurchaseError callback
final class IapException: GenericException<(code: String, envelope: String)>, @unchecked Sendable {
    private static let envelopePrefix = "OPENIAP_ERROR_JSON:"

    override var code: String { param.code }
    override var reason: String { param.envelope }

    static func from(_ error: PurchaseError) -> IapException {
        var payload = OpenIapSerialization.encode(error)
        payload["platform"] = "ios"

        let code = payload["code"] as? String ?? "unknown"
        if JSONSerialization.isValidJSONObject(payload),
           let data = try? JSONSerialization.data(withJSONObject: payload),
           let json = String(data: data, encoding: .utf8) {
            return IapException((code: code, envelope: envelopePrefix + json))
        }

        let fallbackPayload: [String: String] = [
            "code": code,
            "message": error.message,
            "platform": "ios"
        ]
        let fallbackData = try? JSONSerialization.data(withJSONObject: fallbackPayload)
        let fallbackJson = fallbackData.flatMap { String(data: $0, encoding: .utf8) }
            ?? "{\"code\":\"unknown\",\"message\":\"Unknown error occurred\",\"platform\":\"ios\"}"
        return IapException((code: code, envelope: envelopePrefix + fallbackJson))
    }

    /// Runs an AsyncFunction body so every failure reaches JS as the OpenIAP error envelope.
    /// Task cancellation propagates unchanged, as OpenIAP Apple documents.
    static func bridging<T>(
        _ name: String,
        fallback: ErrorCode = .serviceError,
        productId: String? = nil,
        _ body: () async throws -> T
    ) async throws -> T {
        do {
            return try await body()
        } catch let cancellation as CancellationError {
            throw cancellation
        } catch {
            ExpoIapLog.failure(name, error: error)
            // A DecodingError means JS passed arguments the schema rejects.
            let purchaseError = error is DecodingError
                ? PurchaseError.make(
                    code: .developerError,
                    message: "Invalid arguments for \(name)",
                    debugMessage: error.localizedDescription
                )
                : PurchaseError.wrap(error, fallback: fallback, productId: productId)
            throw from(purchaseError)
        }
    }
}

enum ExpoIapHelper {
    // Disambiguate Subscription type to the one provided by OpenIAP
    private static let listenerLock = NSRecursiveLock()
    private static var listeners: [OpenIAP.Subscription] = []
    private static var promotedProductSubs: [ObjectIdentifier: OpenIAP.Subscription] = [:]
    private static var purchaseUpdatedSub: OpenIAP.Subscription?
    private static var purchaseUpdatedHandler: ((Purchase) -> Void)?
    private static var purchaseUpdatedOptions = PurchaseUpdatedListenerOptions()
    private static var listenerGeneration: UInt64 = 0
    private static var activeListenerGeneration: UInt64?
    private static var pendingConnectionCleanup: (
        generation: UInt64,
        task: Task<Void, Never>
    )?

    static func sanitizeDictionary(_ dictionary: [String: Any?]) -> [String: Any] {
        var result: [String: Any] = [:]
        for (key, value) in dictionary {
            if let value {
                result[key] = value
            }
        }
        return result
    }

    static func sanitizeArray(_ array: [[String: Any?]]) -> [[String: Any]] {
        array.map { sanitizeDictionary($0) }
    }

    // Overloads to support already-sanitized payloads (e.g., serialized OpenIAP responses)
    static func sanitizeDictionary(_ dictionary: [String: Any]) -> [String: Any] {
        dictionary
    }

    static func sanitizeArray(_ array: [[String: Any]]) -> [[String: Any]] {
        array
    }

    // The published OpenIAP package's serializers return an empty dictionary on
    // failure instead of throwing; these throw, so a query fails as a whole.
    static func encodeRequired<T: Encodable>(_ value: T) throws -> [String: Any] {
        let encoded = OpenIapSerialization.encode(value)
        guard !encoded.isEmpty else {
            throw PurchaseError.make(
                code: .billingResponseJsonParseError,
                message: "Failed to serialize native \(T.self) payload"
            )
        }
        return encoded
    }

    static func purchasesRequired(_ purchases: [Purchase]) throws -> [[String: Any]] {
        try purchases.map { purchase in
            let encoded = OpenIapSerialization.purchase(purchase)
            guard !encoded.isEmpty else {
                throw PurchaseError.make(
                    code: .billingResponseJsonParseError,
                    message: "Failed to serialize native purchase payload"
                )
            }
            return encoded
        }
    }

    static func parseProductQueryType(_ rawValue: Any?) throws -> ProductQueryType {
        if rawValue == nil || rawValue is NSNull {
            return .inApp
        }
        guard let stringValue = rawValue as? String else {
            throw PurchaseError.make(
                code: .developerError,
                message: "Product type must be a string"
            )
        }
        let raw = stringValue.trimmingCharacters(in: .whitespacesAndNewlines)
        if raw.isEmpty {
            return .inApp
        }
        switch raw.lowercased() {
        case ProductQueryType.inApp.rawValue:
            return .inApp
        case ProductQueryType.subs.rawValue:
            return .subs
        case ProductQueryType.all.rawValue:
            return .all
        default:
            throw PurchaseError.make(
                code: .developerError,
                message: "Unsupported product type: \(raw). Use in-app, subs, or all."
            )
        }
    }

    static func parsePurchaseProductQueryType(_ rawValue: Any?) throws -> ProductQueryType {
        if let rawValue, !(rawValue is String), !(rawValue is NSNull) {
            throw PurchaseError.make(
                code: .developerError,
                message: "Purchase type must be a string"
            )
        }
        let type = try parseProductQueryType(rawValue)
        guard type != .all else {
            throw PurchaseError.make(
                code: .developerError,
                message: "Product type all is only supported for product queries."
            )
        }
        return type
    }

    static func decodeProductRequest(from payload: [String: Any]) throws -> ProductRequest {
        if let skus = payload["skus"] as? [String], !skus.isEmpty {
            let type = try parseProductQueryType(payload["type"])
            return try OpenIapSerialization.productRequest(skus: skus, type: type)
        }

        let indexedSkus = payload.keys
            .compactMap { Int($0) }
            .sorted()
            .compactMap { payload[String($0)] as? String }

        if !indexedSkus.isEmpty {
            return try OpenIapSerialization.productRequest(skus: indexedSkus, type: .all)
        }

        if let request = try? OpenIapSerialization.decode(object: payload, as: ProductRequest.self)
        {
            return request
        }

        throw PurchaseError.emptySkuList()
    }

    static func decodeRequestPurchaseProps(from payload: [String: Any]) throws
        -> RequestPurchaseProps
    {
        let parsedType = try parsePurchaseProductQueryType(payload["type"])
        if payload.keys.contains("requestPurchase"),
           payload["requestPurchase"] != nil
        {
            return try OpenIapSerialization.decode(
                object: payload, as: RequestPurchaseProps.self)
        }
        if payload.keys.contains("requestSubscription"),
           payload["requestSubscription"] != nil
        {
            return try OpenIapSerialization.decode(
                object: payload, as: RequestPurchaseProps.self)
        }

        if payload.keys.contains("request"), let request = payload["request"] {
            var normalized: [String: Any] = ["type": parsedType.rawValue]
            switch parsedType {
            case .subs:
                normalized["requestSubscription"] = request
            case .inApp:
                normalized["requestPurchase"] = request
            case .all:
                break
            }
            return try OpenIapSerialization.decode(
                object: normalized, as: RequestPurchaseProps.self)
        }

        throw PurchaseError.make(code: .developerError, message: "Invalid request payload")
    }

    static func setupListeners(
        purchaseUpdated: @escaping (Purchase) -> Void,
        purchaseError: @escaping (PurchaseError) -> Void,
        subscriptionBillingIssue: @escaping (Purchase) -> Void
    ) -> UInt64 {
        listenerLock.lock()
        defer { listenerLock.unlock() }

        cleanupListenersLocked()
        listenerGeneration &+= 1
        let generation = listenerGeneration
        activeListenerGeneration = generation

        purchaseUpdatedHandler = purchaseUpdated
        attachPurchaseUpdatedListenerLocked()

        let purchaseErrorSub = OpenIapModule.shared.purchaseErrorListener { error in
            Task { @MainActor in
                purchaseError(error)
            }
        }

        let billingIssueSub = OpenIapModule.shared.subscriptionBillingIssueListener { purchase in
            Task { @MainActor in
                subscriptionBillingIssue(purchase)
            }
        }

        listeners = [
            purchaseErrorSub,
            billingIssueSub,
        ]
        return generation
    }

    static func setPurchaseUpdatedListenerOptions(_ options: PurchaseUpdatedListenerOptions?) {
        listenerLock.lock()
        defer { listenerLock.unlock() }

        purchaseUpdatedOptions = options ?? PurchaseUpdatedListenerOptions()
        guard purchaseUpdatedHandler != nil else { return }
        if let purchaseUpdatedSub {
            OpenIapModule.shared.removeListener(purchaseUpdatedSub)
            self.purchaseUpdatedSub = nil
        }
        attachPurchaseUpdatedListenerLocked()
    }

    private static func attachPurchaseUpdatedListenerLocked() {
        guard let purchaseUpdatedHandler, purchaseUpdatedSub == nil else { return }

        purchaseUpdatedSub = OpenIapModule.shared.purchaseUpdatedListener({ purchase in
            Task { @MainActor in
                purchaseUpdatedHandler(purchase)
            }
        }, options: purchaseUpdatedOptions)
    }

    private static func beginStoreCleanup(
        ifOwnedBy listenerGeneration: UInt64
    ) -> Task<Void, Never>? {
        listenerLock.lock()
        defer { listenerLock.unlock() }

        guard activeListenerGeneration == listenerGeneration else { return nil }
        cleanupListenersLocked()
        activeListenerGeneration = nil
        let previousTask = pendingConnectionCleanup?.task
        let task = Task {
            await previousTask?.value
            _ = try? await OpenIapModule.shared.endConnection()
        }
        pendingConnectionCleanup = (listenerGeneration, task)
        return task
    }

    private static func pendingConnectionCleanupTask() -> Task<Void, Never>? {
        listenerLock.lock()
        defer { listenerLock.unlock() }

        return pendingConnectionCleanup?.task
    }

    private static func finishStoreCleanup(listenerGeneration: UInt64) {
        listenerLock.lock()
        defer { listenerLock.unlock() }

        guard pendingConnectionCleanup?.generation == listenerGeneration else { return }
        pendingConnectionCleanup = nil
    }

    private static func cleanupListenersLocked() {
        if let purchaseUpdatedSub {
            OpenIapModule.shared.removeListener(purchaseUpdatedSub)
            self.purchaseUpdatedSub = nil
        }
        for subscription in listeners {
            OpenIapModule.shared.removeListener(subscription)
        }
        listeners.removeAll()
        purchaseUpdatedHandler = nil
        purchaseUpdatedOptions = PurchaseUpdatedListenerOptions()
    }

    /// openiap-apple keeps a tap only while no listener exists, so listen only while JS does.
    static func observePromotedProduct(module: ExpoIapModule) {
        listenerLock.lock()
        defer { listenerLock.unlock() }

        let owner = ObjectIdentifier(module)
        guard promotedProductSubs[owner] == nil else { return }
        promotedProductSubs[owner] = OpenIapModule.shared.promotedProductListenerIOS { [weak module] sku in
            Task { @MainActor in
                do {
                    // The tap's own id: getPromotedProductIOS returns only the newest tap.
                    // A Product needs StoreKit's price and type, so a failed load sends nothing.
                    let request = ProductRequest(skus: [sku], type: .all)
                    let result = try await OpenIapModule.shared.fetchProducts(request)
                    guard let product = OpenIapSerialization.products(result).first else { return }
                    let payload = sanitizeDictionary(product)
                    module?.sendEvent(IapEvent.promotedProductIos.rawValue, payload)
                } catch {
                    ExpoIapLog.failure("promotedProductListenerIOS", error: error)
                }
            }
        }
    }

    static func stopObservingPromotedProduct(module: ExpoIapModule) {
        listenerLock.lock()
        defer { listenerLock.unlock() }

        guard let subscription = promotedProductSubs.removeValue(forKey: ObjectIdentifier(module)) else { return }
        OpenIapModule.shared.removeListener(subscription)
    }

    static func setupStore(module: ExpoIapModule) -> UInt64 {
        setupListeners(
            purchaseUpdated: { [weak module] purchase in
                guard let module else { return }
                let payload = sanitizeDictionary(OpenIapSerialization.purchase(purchase))
                module.sendEvent(IapEvent.purchaseUpdated.rawValue, payload)
            },
            purchaseError: { [weak module] error in
                guard let module else { return }
                let payload = sanitizeDictionary(OpenIapSerialization.encode(error))
                module.sendEvent(IapEvent.purchaseError.rawValue, payload)
            },
            subscriptionBillingIssue: { [weak module] purchase in
                guard let module else { return }
                let payload = sanitizeDictionary(OpenIapSerialization.purchase(purchase))
                module.sendEvent(IapEvent.subscriptionBillingIssue.rawValue, payload)
            }
        )
    }

    static func cleanupStore(listenerGeneration: UInt64) async {
        guard let task = beginStoreCleanup(ifOwnedBy: listenerGeneration) else { return }
        await task.value
        finishStoreCleanup(listenerGeneration: listenerGeneration)
    }

    static func waitForStoreCleanup() async {
        await pendingConnectionCleanupTask()?.value
    }
}
