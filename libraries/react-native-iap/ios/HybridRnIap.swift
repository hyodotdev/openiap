import Foundation
import NitroModules
import OpenIAP

private final class PendingEventBuffer<Event> {
    private let capacity: Int
    private let label: String
    private var events: [Event] = []
    private var isFlushing = false

    init(capacity: Int, label: String) {
        precondition(capacity > 0)
        self.capacity = capacity
        self.label = label
    }

    func enqueueIfNeeded(hasListeners: Bool, event: Event) -> Bool {
        guard !hasListeners || isFlushing else { return false }
        if events.count >= capacity {
            events.removeFirst()
            RnIapLog.warn("\(label) overflow; dropping oldest")
        }
        events.append(event)
        return true
    }

    func beginFlushIfNeeded() -> Bool {
        guard !isFlushing, !events.isEmpty else { return false }
        isFlushing = true
        return true
    }

    func takeBatchOrFinish(hasListeners: Bool) -> [Event]? {
        guard hasListeners, !events.isEmpty else {
            isFlushing = false
            return nil
        }
        let batch = events
        events.removeAll()
        return batch
    }

    func clear() {
        events.removeAll()
        isFlushing = false
    }
}

@available(iOS 15.0, macOS 14.0, tvOS 15.0, watchOS 8.0, *)
class HybridRnIap: HybridRnIapSpec {
    private static let maxPendingEvents = 200

    private enum PurchaseUpdatedListenerBucket {
        case deduping
        case nonDeduping
    }

    private struct PurchaseUpdatedListenerRegistration {
        let token: Double
        let bucket: PurchaseUpdatedListenerBucket
    }

    // MARK: - Properties
    private var isInitialized: Bool = false
    private var connectionEpoch: UInt64 = 0
    private var productTypeBySku: [String: String] = [:]
    // OpenIAP event subscriptions
    private var purchaseUpdatedSub: Subscription?
    private var purchaseUpdatedDuplicateSub: Subscription?
    private var purchaseErrorSub: Subscription?
    private var promotedProductSub: Subscription?
    // Event listeners
    private var nextPurchaseUpdatedListenerToken: Double = 1
    private var purchaseUpdatedListeners: [(token: Double, listener: (NitroPurchase) -> Void)] = []
    private var purchaseUpdatedDuplicateListeners: [(token: Double, listener: (NitroPurchase) -> Void)] = []
    private var purchaseUpdatedListenerRegistrations: [PurchaseUpdatedListenerRegistration] = []
    private var purchaseErrorListeners: [(NitroPurchaseResult) -> Void] = []
    private var promotedProductListeners: [(NitroProduct) -> Void] = []
    private var subscriptionBillingIssueListeners: [(NitroPurchase) -> Void] = []
    private var subscriptionBillingIssueSub: Subscription?
    private var lastPurchaseErrorKey: String? = nil
    private var lastPurchaseErrorTimestamp: TimeInterval = 0
    private var purchasePayloadById: [String: [String: Any]] = [:]
    private var deliveredPurchaseUpdateIds = Set<String>()
    private var pendingDuplicatePurchaseUpdateSuppressions: [String: Int] = [:]
    private var pendingOnDemandInitErrorSuppressions: [String: Int] = [:]
    private var requestErrorObservation: RequestPurchaseErrorObservation?
    private let pendingPurchaseUpdates = PendingEventBuffer<NitroPurchase>(
        capacity: HybridRnIap.maxPendingEvents,
        label: "pendingPurchaseUpdates"
    )
    private let pendingDuplicatePurchaseUpdates = PendingEventBuffer<NitroPurchase>(
        capacity: HybridRnIap.maxPendingEvents,
        label: "pendingDuplicatePurchaseUpdates"
    )
    private let pendingPurchaseErrors = PendingEventBuffer<NitroPurchaseResult>(
        capacity: HybridRnIap.maxPendingEvents,
        label: "pendingPurchaseErrors"
    )
    // Thread safety lock for listener arrays and error dedup state
    private let listenerLock = NSLock()
    private let lifecycleLock = NSLock()
    private var lifecycleTail: Task<Void, Never>?

    // MARK: - Initialization
    
    override init() {
        super.init()
    }
    
    // MARK: - Public Methods (Cross-platform)

    
    
    func initConnection(config: Variant_NullType_InitConnectionConfig?) throws -> Promise<Bool> {
        let configValue: InitConnectionConfig? = {
            if case .second(let c) = config { return c }
            return nil
        }()
        let operation = enqueueConnect(configValue)
        return Promise.async { try await operation.value }
    }

    // StoreKit initialization still owns caches and observers despite having no persistent connection.
    private func ensureConnection() async throws {
        if isConnectionInitialized() { return }
        _ = try await enqueueConnect(nil, reuseExistingConnection: true).value
        // Never run a store operation without listeners installed by the same lifecycle path.
        guard isConnectionInitialized() else {
            throw OpenIapException.make(code: .initConnection, message: "Connection not initialized. Call initConnection() first.")
        }
    }

    private func enqueueConnect(
        _ configValue: InitConnectionConfig?,
        reuseExistingConnection: Bool = false,
        connect: (() async throws -> Bool)? = nil
    ) -> Task<Bool, Error> {
        enqueueLifecycleOperation {
            if reuseExistingConnection, self.isConnectionInitialized() { return true }
            RnIapLog.payload("initConnection", configValue)
            let epoch = self.listenerLock.withLock { self.connectionEpoch }

            do {
                // iOS ignores the alternative billing config.
                self.attachCoreListenersIfNeeded(epoch: epoch)
                let ok: Bool
                if let connect {
                    ok = try await connect()
                } else {
                    ok = try await OpenIapModule.shared.initConnection()
                }
                RnIapLog.result("initConnection", ok)
                let isCurrent = self.listenerLock.withLock {
                    guard self.connectionEpoch == epoch else { return false }
                    self.isInitialized = ok
                    if reuseExistingConnection, !ok {
                        self.pendingOnDemandInitErrorSuppressions[
                            ErrorCode.iapNotAvailable.rawValue,
                            default: 0
                        ] += 1
                    }
                    return true
                }
                guard isCurrent else { return false }
                if ok {
                    self.attachListenersIfNeeded(epoch: epoch)
                }
                return ok
            } catch {
                let isCurrent = self.listenerLock.withLock {
                    guard self.connectionEpoch == epoch else { return false }
                    self.isInitialized = false
                    return true
                }
                if isCurrent, !reuseExistingConnection {
                    RnIapLog.failure("initConnection", error: error)
                    // A provider failure already names its fix; keep its code.
                    let err: NitroPurchaseResult
                    if let purchaseError = error as? PurchaseError {
                        err = RnIapHelper.makePurchaseErrorResult(purchaseError)
                    } else {
                        err = RnIapHelper.makePurchaseErrorResult(
                            code: .initConnection,
                            message: error.localizedDescription
                        )
                    }
                    self.sendPurchaseError(err, productId: nil)
                }
                return false
            }
        }
    }

    func enqueueConnectOperation(
        _ connect: @escaping () async throws -> Bool
    ) -> Task<Bool, Error> {
        enqueueConnect(nil, connect: connect)
    }

    func enqueueOnDemandConnectOperation(
        _ connect: @escaping () async throws -> Bool
    ) -> Task<Bool, Error> {
        enqueueConnect(nil, reuseExistingConnection: true, connect: connect)
    }

    func endConnection() throws -> Promise<Bool> {
        let operation = enqueueEndOperation {
            try await OpenIapModule.shared.endConnection()
        }
        return Promise.async { try await operation.value }
    }

    func enqueueEndOperation(
        _ endConnection: @escaping () async throws -> Bool
    ) -> Task<Bool, Error> {
        let operation = enqueueLifecycleOperation {
            RnIapLog.payload("endConnection", nil)
            let result: Bool
            do {
                result = try await endConnection()
            } catch let purchaseError as PurchaseError {
                throw OpenIapException.from(purchaseError)
            }
            let subscriptions = self.detachConnectionState()
            self.removeSubscriptions(subscriptions)
            await MainActor.run {
                self.productTypeBySku.removeAll()
                self.purchasePayloadById.removeAll()
            }
            RnIapLog.result("endConnection", result)
            return result
        }
        return operation
    }
    
    func fetchProducts(skus: [String], type: String) throws -> Promise<[NitroProduct]> {
        return Promise.async {
            RnIapLog.payload("fetchProducts", [
                "skus": skus,
                "type": type
            ])

            if skus.isEmpty {
                throw OpenIapException.make(code: .emptySkuList)
            }

            let normalizedType = type.lowercased()
            let queryTypes: [ProductQueryType]
            if normalizedType == "all" {
                queryTypes = [.inApp, .subs]
            } else {
                queryTypes = [RnIapHelper.parseProductQueryType(type)]
            }

            let productsById = try await self.runConnectedOperation {
                var fetched: [String: NitroProduct] = [:]
                for queryType in queryTypes {
                    let request = try OpenIapSerialization.productRequest(skus: skus, type: queryType)
                    RnIapLog.payload(
                        "fetchProducts.native", [
                            "skus": skus,
                            "type": queryType.rawValue
                        ]
                    )
                    let result = try await OpenIapModule.shared.fetchProducts(request)
                    let payloads = RnIapHelper.sanitizeArray(
                        OpenIapSerialization.products(result)
                    )
                    RnIapLog.result("fetchProducts.native", payloads)
                    for payload in payloads {
                        let product = RnIapHelper.convertProductDictionary(payload)
                        fetched[product.id] = product
                    }
                }
                return fetched
            }

            var products: [NitroProduct] = []
            var seenIds = Set<String>()
            for sku in skus {
                if let product = productsById[sku], !seenIds.contains(product.id) {
                    products.append(product)
                    seenIds.insert(product.id)
                }
            }
            for product in productsById.values where !seenIds.contains(product.id) {
                products.append(product)
                seenIds.insert(product.id)
            }
            await MainActor.run { [products] in
                products.forEach { self.productTypeBySku[$0.id] = $0.type.lowercased() }
            }
            RnIapLog.result(
                "fetchProducts", products.map { ["id": $0.id, "type": $0.type] }
            )
            return products
        }
    }
    
    func requestPurchase(request: NitroPurchaseRequest) throws -> Promise<RequestPurchaseResult> {
        return Promise.async {
            let defaultResult: RequestPurchaseResult = .fourth([])
            RnIapLog.payload(
                "requestPurchase", [
                    "hasApple": request.apple != nil,
                    "hasGoogle": request.google != nil
                ]
            )

            let iosRequest: NitroRequestPurchaseIos
            if let canonicalApple = request.apple {
                guard case .second(let unwrapped) = canonicalApple else {
                    let error = RnIapHelper.makePurchaseErrorResult(
                        code: .developerError,
                        message: "No iOS request provided"
                    )
                    self.sendPurchaseError(error, productId: nil)
                    return defaultResult
                }
                iosRequest = unwrapped
            } else {
                let error = RnIapHelper.makePurchaseErrorResult(
                    code: .developerError,
                    message: "No iOS request provided"
                )
                self.sendPurchaseError(error, productId: nil)
                return defaultResult
            }

            do {
                var iosPayload: [String: Any] = ["sku": iosRequest.sku]
                if case .second(let quantity) = iosRequest.quantity { iosPayload["quantity"] = Int(quantity) }
                if case .second(let finishAutomatically) = iosRequest.andDangerouslyFinishTransactionAutomatically {
                    iosPayload["andDangerouslyFinishTransactionAutomatically"] = finishAutomatically
                }
                if case .second(let appAccountToken) = iosRequest.appAccountToken {
                    iosPayload["appAccountToken"] = appAccountToken
                }
                if case .second(let withOffer) = iosRequest.withOffer {
                    iosPayload["withOffer"] = withOffer
                }
                if case .second(let advancedCommerceData) = iosRequest.advancedCommerceData {
                    iosPayload["advancedCommerceData"] = advancedCommerceData
                }
                if let billingPlanType = iosRequest.billingPlanType {
                    iosPayload["billingPlanType"] = billingPlanType.stringValue
                }
                // WWDC 2025 / iOS 18+ subscription offer fields
                if case .second(let compactJWS) = iosRequest.compactJWS {
                    iosPayload["compactJWS"] = compactJWS
                }
                if case .second(let promotionalOfferJWS) = iosRequest.promotionalOfferJWS {
                    iosPayload["promotionalOfferJWS"] = [
                        "jws": promotionalOfferJWS.jws,
                        "offerId": promotionalOfferJWS.offerId
                    ]
                }
                if case .second(let winBackOffer) = iosRequest.winBackOffer {
                    iosPayload["winBackOffer"] = ["offerId": winBackOffer.offerId]
                }

                let purchaseType: ProductQueryType
                if let requestType = request.type {
                    purchaseType = requestType == .subs ? .subs : .inApp
                } else {
                    let cachedType = await MainActor.run { self.productTypeBySku[iosRequest.sku] }
                    let resolvedType = RnIapHelper.parseProductQueryType(cachedType)
                    purchaseType = resolvedType == .all ? .inApp : resolvedType
                }
                await MainActor.run {
                    self.productTypeBySku[iosRequest.sku] = purchaseType.rawValue
                }

                let props = try RnIapHelper.decodeRequestPurchaseProps(
                    iosPayload: iosPayload,
                    type: purchaseType
                )

                RnIapLog.payload(
                    "requestPurchase.native", iosPayload
                )

                let result = try await self.runRequestPurchaseOperation(productId: iosRequest.sku) {
                    try await OpenIapModule.shared.requestPurchase(props)
                }
                if result != nil {
                    RnIapLog.result("requestPurchase", "delegated to OpenIAP")
                } else {
                    RnIapLog.result("requestPurchase", nil)
                }

                return defaultResult
            } catch let purchaseError as PurchaseError {
                RnIapLog.failure("requestPurchase", error: purchaseError)
                return defaultResult
            } catch let connectionError as OpenIapException {
                RnIapLog.failure("requestPurchase", error: connectionError)
                let err = RnIapHelper.makePurchaseErrorResult(
                    code: .initConnection,
                    message: "IAP store connection ended before the purchase started",
                    iosRequest.sku
                )
                self.sendPurchaseError(err, productId: iosRequest.sku)
                return defaultResult
            } catch {
                RnIapLog.failure("requestPurchase", error: error)
                let err = RnIapHelper.makePurchaseErrorResult(
                    code: .purchaseError,
                    message: error.localizedDescription,
                    iosRequest.sku
                )
                self.sendPurchaseErrorDedup(err, productId: iosRequest.sku)
                return defaultResult
            }
        }
    }
    
    func getAvailablePurchases(options: NitroAvailablePurchasesOptions?) throws -> Promise<[NitroPurchase]> {
        return Promise.async {
            do {
                // Unwrap Variant ios options
                let iosOpts: NitroAvailablePurchasesIosOptions?
                if case .second(let unwrapped) = options?.ios {
                    iosOpts = unwrapped
                } else {
                    iosOpts = nil
                }
                let alsoPublish: Bool = {
                    if case .second(let val) = iosOpts?.alsoPublishToEventListener { return val }
                    return false
                }()
                let onlyActive: Bool = {
                    if case .second(let val) = iosOpts?.onlyIncludeActiveItemsIOS { return val }
                    if case .second(let val) = iosOpts?.onlyIncludeActiveItems { return val }
                    return false
                }()
                let optionsDictionary: [String: Any] = [
                    "alsoPublishToEventListenerIOS": alsoPublish,
                    "onlyIncludeActiveItemsIOS": onlyActive
                ]
                let purchaseOptions = try OpenIapSerialization.purchaseOptions(from: optionsDictionary)
                RnIapLog.payload("getAvailablePurchases", optionsDictionary)
                let purchases = try await self.runConnectedOperation {
                    try await OpenIapModule.shared.getAvailablePurchases(purchaseOptions)
                }
                let payloads = RnIapHelper.sanitizeArray(try RnIapHelper.purchasesRequired(purchases))
                RnIapLog.result("getAvailablePurchases", payloads)
                return payloads.map { RnIapHelper.convertPurchaseDictionary($0) }
            } catch let purchaseError as PurchaseError {
                RnIapLog.failure("getAvailablePurchases", error: purchaseError)
                throw OpenIapException.from(purchaseError)
            } catch let connectionError as OpenIapException {
                RnIapLog.failure("getAvailablePurchases", error: connectionError)
                throw connectionError
            } catch {
                RnIapLog.failure("getAvailablePurchases", error: error)
                throw OpenIapException.make(code: .serviceError, message: error.localizedDescription)
            }
        }
    }

    func getActiveSubscriptions(subscriptionIds: [String]?) throws -> Promise<[NitroActiveSubscription]> {
        return Promise.async {
            do {
                RnIapLog.payload("getActiveSubscriptions", subscriptionIds ?? [])
                // OpenIAP's native getActiveSubscriptions includes renewalInfoIOS.
                let subscriptions = try await self.runConnectedOperation {
                    try await OpenIapModule.shared.getActiveSubscriptions(subscriptionIds)
                }
                let payloads = RnIapHelper.sanitizeArray(
                    try subscriptions.map { try RnIapHelper.encodeRequired($0) }
                )
                RnIapLog.result("getActiveSubscriptions", payloads)
                return payloads.map { RnIapHelper.convertActiveSubscriptionDictionary($0) }
            } catch let purchaseError as PurchaseError {
                RnIapLog.failure("getActiveSubscriptions", error: purchaseError)
                throw OpenIapException.from(purchaseError)
            } catch let connectionError as OpenIapException {
                RnIapLog.failure("getActiveSubscriptions", error: connectionError)
                throw connectionError
            } catch {
                RnIapLog.failure("getActiveSubscriptions", error: error)
                throw OpenIapException.make(code: .serviceError, message: error.localizedDescription)
            }
        }
    }

    func hasActiveSubscriptions(subscriptionIds: [String]?) throws -> Promise<Bool> {
        return Promise.async {
            do {
                RnIapLog.payload("hasActiveSubscriptions", subscriptionIds ?? [])
                let hasActive = try await self.runConnectedOperation {
                    try await OpenIapModule.shared.hasActiveSubscriptions(subscriptionIds)
                }
                RnIapLog.result("hasActiveSubscriptions", hasActive)
                return hasActive
            } catch let purchaseError as PurchaseError {
                RnIapLog.failure("hasActiveSubscriptions", error: purchaseError)
                throw OpenIapException.from(purchaseError)
            } catch let connectionError as OpenIapException {
                RnIapLog.failure("hasActiveSubscriptions", error: connectionError)
                throw connectionError
            } catch {
                RnIapLog.failure("hasActiveSubscriptions", error: error)
                throw OpenIapException.make(code: .serviceError, message: error.localizedDescription)
            }
        }
    }

    func finishTransaction(params: NitroFinishTransactionParams) throws -> Promise<Variant_Bool_NitroPurchaseResult> {
        return Promise.async {
            guard case .second(let iosParams) = params.ios else { return .first(true) }
            do {
                RnIapLog.payload(
                    "finishTransaction", ["transactionId": iosParams.transactionId]
                )
                _ = try await self.runConnectedOperation {
                    let purchaseInput: OpenIAP.PurchaseInput
                    if let json = iosParams.purchaseJson {
                        let object = try JSONSerialization.jsonObject(with: Data(json.utf8))
                        purchaseInput = try OpenIapSerialization.purchaseInput(from: object)
                    } else {
                        guard let cached = try await self.purchaseToFinish(
                            transactionId: iosParams.transactionId,
                            loadTransactions: {
                                try await OpenIapModule.shared.getAvailablePurchases(nil).compactMap {
                                    guard case .purchaseIos(let purchase) = $0 else { return nil }
                                    return purchase
                                }
                            }
                        ) else { return }
                        purchaseInput = cached
                    }
                    try await OpenIapModule.shared.finishTransaction(
                        purchase: purchaseInput,
                        isConsumable: iosParams.isConsumable
                    )
                }
                RnIapLog.result("finishTransaction", true)
                _ = await MainActor.run {
                    self.purchasePayloadById.removeValue(forKey: iosParams.transactionId)
                }
                return .first(true)
            } catch let purchaseError as PurchaseError {
                RnIapLog.failure("finishTransaction", error: purchaseError)
                throw OpenIapException.from(purchaseError)
            } catch let openIapException as OpenIapException {
                RnIapLog.failure("finishTransaction", error: openIapException)
                throw openIapException
            } catch {
                RnIapLog.failure("finishTransaction", error: error)
                throw OpenIapException.make(code: .serviceError, message: error.localizedDescription)
            }
        }
    }

    // Internal to react-native-iap's first-purchase notice; not app API.
    func claimFirstPurchaseNotice() throws -> Bool {
        return OpenIapFirstPurchaseNotice.claim()
    }

    func verifyPurchase(params: NitroPurchaseVerificationParams) throws -> Promise<Variant_NitroPurchaseVerificationResultIOS_NitroPurchaseVerificationResultAndroid_NitroPurchaseVerificationResultHorizon> {
        return Promise.async {
            do {
                // Extract SKU from the apple options
                guard case .second(let appleOptions) = params.apple, !appleOptions.sku.isEmpty else {
                    throw OpenIapException.make(code: .developerError, message: "Missing required parameter: apple.sku")
                }
                let sku = appleOptions.sku

                RnIapLog.payload("verifyPurchase", ["sku": sku])
                let props = try OpenIapSerialization.verifyPurchaseProps(from: ["apple": ["sku": sku]])
                let verifyResult = try await self.runConnectedOperation {
                    try await OpenIapModule.shared.verifyPurchase(props)
                }
                guard case let .verifyPurchaseResultIos(result) = verifyResult else {
                    throw OpenIapException.make(code: .featureNotSupported, message: "Expected iOS validation result")
                }
                var encoded = RnIapHelper.sanitizeDictionary(OpenIapSerialization.encode(result))
                if encoded["receiptData"] != nil {
                    encoded["receiptData"] = "<receipt>"
                }
                if encoded["jwsRepresentation"] != nil {
                    encoded["jwsRepresentation"] = "<jws>"
                }
                RnIapLog.result("verifyPurchase", encoded)
                var latest: NitroPurchase? = nil
                if let transaction = result.latestTransaction {
                    let payload = RnIapHelper.sanitizeDictionary(OpenIapSerialization.purchase(transaction))
                    latest = RnIapHelper.convertPurchaseDictionary(payload)
                }
                let mapped = NitroPurchaseVerificationResultIOS(
                    isValid: result.isValid,
                    receiptData: result.receiptData,
                    jwsRepresentation: result.jwsRepresentation,
                    latestTransaction: latest.map { .second($0) }
                )
                return .first(mapped)
            } catch let purchaseError as PurchaseError {
                RnIapLog.failure("verifyPurchase", error: purchaseError)
                throw OpenIapException.from(purchaseError)
            } catch let connectionError as OpenIapException {
                RnIapLog.failure("verifyPurchase", error: connectionError)
                throw connectionError
            } catch {
                RnIapLog.failure("verifyPurchase", error: error)
                throw OpenIapException.make(code: .purchaseVerificationFailed, message: error.localizedDescription)
            }
        }
    }

    func verifyPurchaseWithProvider(params: NitroVerifyPurchaseWithProviderProps) throws -> Promise<NitroVerifyPurchaseWithProviderResult> {
        return Promise.async {
            do {
                RnIapLog.payload("verifyPurchaseWithProvider", ["provider": params.provider.stringValue])
                // Convert Nitro params to OpenIAP props using JSONSerialization (same as expo-iap)
                // Use stringValue for enum to get proper string representation ("iapkit" instead of numeric rawValue)
                var propsDict: [String: Any] = ["provider": params.provider.stringValue]
                if case .second(let iapkit) = params.iapkit {
                    var iapkitDict: [String: Any] = [:]
                    // Use provided apiKey, or fallback to the host app's Info.plist IAPKitAPIKey.
                    if case .second(let apiKey) = iapkit.apiKey {
                        iapkitDict["apiKey"] = apiKey
                    } else if let plistApiKey = Bundle.main.object(forInfoDictionaryKey: "IAPKitAPIKey") as? String {
                        iapkitDict["apiKey"] = plistApiKey
                    }
                    if case .second(let baseUrl) = iapkit.baseUrl {
                        iapkitDict["baseUrl"] = baseUrl
                    }
                    if case .second(let includeClientPayload) = iapkit.includeClientPayload {
                        iapkitDict["includeClientPayload"] = includeClientPayload
                    }
                    if case .second(let apple) = iapkit.apple {
                        iapkitDict["apple"] = ["jws": apple.jws]
                    }
                    if case .second(let google) = iapkit.google {
                        iapkitDict["google"] = ["purchaseToken": google.purchaseToken]
                    }
                    if case .second(let horizon) = iapkit.horizon {
                        var horizonDict: [String: Any] = ["sku": horizon.sku]
                        if case .second(let userId) = horizon.userId {
                            horizonDict["userId"] = userId
                        }
                        if case .second(let sandbox) = horizon.sandbox {
                            horizonDict["sandbox"] = sandbox
                        }
                        iapkitDict["horizon"] = horizonDict
                    }
                    if case .second(let amazon) = iapkit.amazon {
                        var amazonDict: [String: Any] = [
                            "receiptId": amazon.receiptId
                        ]
                        if case .second(let expectedProductId) = amazon.expectedProductId {
                            amazonDict["expectedProductId"] = expectedProductId
                        }
                        if case .second(let sandbox) = amazon.sandbox {
                            amazonDict["sandbox"] = sandbox
                        }
                        if case .second(let userId) = amazon.userId {
                            amazonDict["userId"] = userId
                        }
                        iapkitDict["amazon"] = amazonDict
                    }
                    propsDict["iapkit"] = iapkitDict
                }
                // Use JSONSerialization + JSONDecoder like expo-iap does
                let jsonData = try JSONSerialization.data(withJSONObject: propsDict)
                let props = try JSONDecoder().decode(VerifyPurchaseWithProviderProps.self, from: jsonData)
                let result = try await self.runConnectedOperation {
                    try await OpenIapModule.shared.verifyPurchaseWithProvider(props)
                }
                RnIapLog.result("verifyPurchaseWithProvider", ["provider": result.provider, "hasIapkit": result.iapkit != nil])
                // Convert result to Nitro types
                var nitroIapkitResult: NitroVerifyPurchaseWithIapkitResult? = nil
                if let item = result.iapkit {
                    let clientPayload = item.clientPayload.flatMap { payload -> NitroIapkitProductClientPayload? in
                        guard let format = IapkitClientPayloadFormat(fromString: payload.format.rawValue) else {
                            return nil
                        }
                        return NitroIapkitProductClientPayload(
                            body: payload.body,
                            format: format,
                            updatedAt: payload.updatedAt,
                            version: payload.version
                        )
                    }
                    nitroIapkitResult = NitroVerifyPurchaseWithIapkitResult(
                        clientPayload: clientPayload.map { .second($0) },
                        environment: RnIapHelper.wrapString(item.environment),
                        isValid: item.isValid,
                        productId: RnIapHelper.wrapString(item.productId),
                        state: IapkitPurchaseState(fromString: item.state.rawValue) ?? .unknown,
                        store: IapStore(fromString: item.store.rawValue) ?? .unknown,
                        storeId: item.storeId
                    )
                }
                // Convert errors if present
                var nitroErrors: [NitroVerifyPurchaseWithProviderError]? = nil
                if let errors = result.errors {
                    nitroErrors = errors.map { error in
                        NitroVerifyPurchaseWithProviderError(
                            code: RnIapHelper.wrapString(error.code),
                            message: error.message
                        )
                    }
                }
                let wrappedIapkit: Variant_NullType_NitroVerifyPurchaseWithIapkitResult? = nitroIapkitResult.map { .second($0) }
                let wrappedErrors: Variant_NullType__NitroVerifyPurchaseWithProviderError_? = nitroErrors.map { .second($0) }
                return NitroVerifyPurchaseWithProviderResult(
                    iapkit: wrappedIapkit,
                    errors: wrappedErrors,
                    provider: PurchaseVerificationProvider(fromString: result.provider.rawValue) ?? .iapkit
                )
            } catch let purchaseError as PurchaseError {
                // Convert PurchaseError to OpenIapException to preserve message through Nitro bridge
                RnIapLog.failure("verifyPurchaseWithProvider", error: purchaseError)
                throw OpenIapException.from(purchaseError)
            } catch let connectionError as OpenIapException {
                RnIapLog.failure("verifyPurchaseWithProvider", error: connectionError)
                throw connectionError
            } catch {
                RnIapLog.failure("verifyPurchaseWithProvider", error: error)
                throw OpenIapException.make(code: .purchaseVerificationFailed, message: error.localizedDescription)
            }
        }
    }

    func getStorefront() throws -> Promise<String> {
        return Promise.async {
            do {
                RnIapLog.payload("getStorefront", nil)
                let storefront = try await self.runConnectedOperation {
                    try await OpenIapModule.shared.getStorefront()
                }
                RnIapLog.result("getStorefront", storefront)
                return storefront
            } catch let purchaseError as PurchaseError {
                RnIapLog.failure("getStorefront", error: purchaseError)
                throw OpenIapException.from(purchaseError)
            } catch let connectionError as OpenIapException {
                RnIapLog.failure("getStorefront", error: connectionError)
                throw connectionError
            } catch {
                RnIapLog.failure("getStorefront", error: error)
                throw OpenIapException.make(code: .serviceError, message: error.localizedDescription)
            }
        }
    }

    func verifyAppOwnership(optionsJson: String) throws -> Promise<String> {
        Promise.async {
            do {
                let options = try JSONDecoder().decode(VerifyAppOwnershipProps.self, from: Data(optionsJson.utf8))
                let result = try await OpenIapModule.shared.verifyAppOwnership(options)
                return String(decoding: try JSONEncoder().encode(result), as: UTF8.self)
            } catch let error as CancellationError {
                throw error
            } catch is DecodingError {
                throw OpenIapException.make(code: .developerError, message: "Invalid app ownership options")
            } catch let purchaseError as PurchaseError {
                throw OpenIapException.from(purchaseError)
            } catch {
                throw OpenIapException.make(code: .serviceError, message: error.localizedDescription)
            }
        }
    }

    func isExternalPurchaseLinkAvailable() throws -> Promise<Bool> {
        return Promise.async {
            RnIapLog.payload("isExternalPurchaseLinkAvailable", nil)
            do {
                let available = try await self.runConnectedOperation {
                    try await OpenIapModule.shared.isExternalPurchaseLinkAvailable()
                }
                RnIapLog.result("isExternalPurchaseLinkAvailable", available)
                return available
            } catch let purchaseError as PurchaseError {
                RnIapLog.failure("isExternalPurchaseLinkAvailable", error: purchaseError)
                throw OpenIapException.from(purchaseError)
            } catch let connectionError as OpenIapException {
                RnIapLog.failure("isExternalPurchaseLinkAvailable", error: connectionError)
                throw connectionError
            } catch {
                RnIapLog.failure("isExternalPurchaseLinkAvailable", error: error)
                throw OpenIapException.make(code: .serviceError, message: error.localizedDescription)
            }
        }
    }

    func openExternalPurchaseLink(request: NitroExternalPurchaseLinkRequest) throws -> Promise<NitroExternalPurchaseLinkResult> {
        return Promise.async {
            RnIapLog.payload("openExternalPurchaseLink", ["url": request.url])
            do {
                var tokenType: OpenIAP.ExternalPurchaseCustomLinkTokenTypeIOS?
                if case .second(let apple) = request.apple, let nitroTokenType = apple.tokenType {
                    guard let converted = OpenIAP.ExternalPurchaseCustomLinkTokenTypeIOS(rawValue: nitroTokenType.stringValue) else {
                        throw OpenIapException.make(code: .developerError, message: "Invalid token type: \(nitroTokenType.stringValue)")
                    }
                    tokenType = converted
                }
                let openIapRequest = OpenIAP.ExternalPurchaseLinkRequest(
                    apple: OpenIAP.ExternalPurchaseLinkIosProps(tokenType: tokenType),
                    url: request.url
                )
                let result = try await self.runConnectedOperation {
                    try await OpenIapModule.shared.openExternalPurchaseLink(openIapRequest)
                }
                guard let status = ExternalPurchaseLinkStatus(fromString: result.status.rawValue),
                      let platform = IapPlatform(fromString: result.platform.rawValue) else {
                    throw OpenIapException.make(code: .serviceError, message: "Invalid external purchase link result")
                }
                RnIapLog.result("openExternalPurchaseLink", ["status": result.status.rawValue])
                return NitroExternalPurchaseLinkResult(
                    platform: platform,
                    reportToken: RnIapHelper.wrapString(result.reportToken),
                    status: status
                )
            } catch let purchaseError as PurchaseError {
                RnIapLog.failure("openExternalPurchaseLink", error: purchaseError)
                throw OpenIapException.from(purchaseError)
            } catch let connectionError as OpenIapException {
                RnIapLog.failure("openExternalPurchaseLink", error: connectionError)
                throw connectionError
            } catch {
                RnIapLog.failure("openExternalPurchaseLink", error: error)
                throw OpenIapException.make(code: .serviceError, message: error.localizedDescription)
            }
        }
    }

    // MARK: - iOS-specific Public Methods
    func getAppTransactionIOS() throws -> Promise<Variant_NullType_String> {
        return Promise.async {
            do {
                RnIapLog.payload("getAppTransactionIOS", nil)
                if #available(iOS 16.0, *) {
                    let appTx = try await self.runConnectedOperation {
                        try await OpenIapModule.shared.getAppTransactionIOS()
                    }
                    if let appTx {
                        var result: [String: Any?] = [
                            "bundleId": appTx.bundleId,
                            "appVersion": appTx.appVersion,
                            "originalAppVersion": appTx.originalAppVersion,
                            "originalPurchaseDate": appTx.originalPurchaseDate,
                            "deviceVerification": appTx.deviceVerification,
                            "deviceVerificationNonce": appTx.deviceVerificationNonce,
                            "environment": appTx.environment,
                            "signedDate": appTx.signedDate,
                            "appId": appTx.appId,
                            "appVersionId": appTx.appVersionId,
                            "preorderDate": appTx.preorderDate
                        ]
                        result["appTransactionId"] = appTx.appTransactionId
                        result["originalPlatform"] = appTx.originalPlatform
                        result["revocationDate"] = appTx.revocationDate
                        result["storeType"] = appTx.storeType
                        let jsonData = try JSONSerialization.data(withJSONObject: result, options: [])
                        let string = String(data: jsonData, encoding: .utf8)
                        RnIapLog.result("getAppTransactionIOS", "<appTransaction>")
                        if let s = string { return .second(s) }
                        return .first(.null)
                    }
                    RnIapLog.result("getAppTransactionIOS", nil)
                    return .first(.null)
                } else {
                    RnIapLog.result("getAppTransactionIOS", nil)
                    return .first(.null)
                }
            } catch let purchaseError as PurchaseError {
                RnIapLog.failure("getAppTransactionIOS", error: purchaseError)
                throw OpenIapException.from(purchaseError)
            } catch let connectionError as OpenIapException {
                RnIapLog.failure("getAppTransactionIOS", error: connectionError)
                throw connectionError
            } catch {
                RnIapLog.failure("getAppTransactionIOS", error: error)
                throw OpenIapException.make(code: .serviceError, message: error.localizedDescription)
            }
        }
    }
    
    func getPromotedProductIOS() throws -> Promise<Variant_NullType_NitroProduct> {
        return Promise.async {
            do {
                RnIapLog.payload("getPromotedProductIOS", nil)
                let product = try await self.runConnectedOperation {
                    try await OpenIapModule.shared.getPromotedProductIOS()
                }
                guard let product else {
                    RnIapLog.result("getPromotedProductIOS", nil)
                    return .first(.null)
                }
                let payload = RnIapHelper.sanitizeDictionary(OpenIapSerialization.encode(product))
                RnIapLog.result("getPromotedProductIOS", payload)
                return .second(RnIapHelper.convertProductDictionary(payload))
            } catch let purchaseError as PurchaseError {
                RnIapLog.failure("getPromotedProductIOS", error: purchaseError)
                throw OpenIapException.from(purchaseError)
            } catch let connectionError as OpenIapException {
                RnIapLog.failure("getPromotedProductIOS", error: connectionError)
                throw connectionError
            } catch {
                RnIapLog.failure("getPromotedProductIOS", error: error)
                throw OpenIapException.make(code: .serviceError, message: error.localizedDescription)
            }
        }
    }

    func openRedeemOfferCode() throws -> Promise<Variant_NullType_NitroPurchase> {
        return Promise.async {
            do {
                RnIapLog.payload("openRedeemOfferCode", nil)
                let purchase = try await self.runConnectedOperation {
                    try await OpenIapModule.shared.openRedeemOfferCode()
                }
                guard let purchase else {
                    RnIapLog.result("openRedeemOfferCode", nil)
                    return .first(.null)
                }
                let raw = OpenIapSerialization.encode(purchase)
                let payload = RnIapHelper.sanitizeDictionary(raw)
                RnIapLog.result("openRedeemOfferCode", payload)
                if let identifier = raw["id"] as? String {
                    await MainActor.run {
                        self.purchasePayloadById[identifier] = raw
                    }
                }
                return .second(RnIapHelper.convertPurchaseDictionary(payload))
            } catch let purchaseError as PurchaseError {
                RnIapLog.failure("openRedeemOfferCode", error: purchaseError)
                throw OpenIapException.from(purchaseError)
            } catch let connectionError as OpenIapException {
                RnIapLog.failure("openRedeemOfferCode", error: connectionError)
                throw connectionError
            } catch {
                RnIapLog.failure("openRedeemOfferCode", error: error)
                throw OpenIapException.make(
                    code: .purchaseError,
                    message: error.localizedDescription
                )
            }
        }
    }

    func clearTransactionIOS() throws -> Promise<Void> {
        return Promise.async {
            RnIapLog.payload("clearTransactionIOS", nil)
            let ok = try await self.runConnectedOperation {
                try await OpenIapModule.shared.clearTransactionIOS()
            }
            RnIapLog.result("clearTransactionIOS", ok)
        }
    }
    
    // Additional iOS-only functions for feature parity with expo-iap
    
    func subscriptionStatusIOS(sku: String) throws -> Promise<Variant_NullType__NitroSubscriptionStatus_> {
        return Promise.async {
            do {
                RnIapLog.payload("subscriptionStatusIOS", ["sku": sku])
                let statuses = try await self.runConnectedOperation {
                    try await OpenIapModule.shared.subscriptionStatusIOS(sku: sku)
                }
                let payloads = statuses.map { RnIapHelper.sanitizeDictionary(OpenIapSerialization.encode($0)) }
                RnIapLog.result("subscriptionStatusIOS", payloads)
                let result: [NitroSubscriptionStatus] = payloads.map { payload in
                    // OpenIAP emits StoreKit's renewal-state names, such as "subscribed".
                    let state = payload["state"] as? String ?? "unknown"
                    let platform = payload["platform"] as? String ?? "ios"
                    var renewalInfo: Variant_NullType_NitroRenewalInfoIOS? = nil
                    if let renewalPayload = payload["renewalInfo"] as? [String: Any?] {
                        renewalInfo = RnIapHelper.wrapRenewalInfo(
                            RnIapHelper.convertRenewalInfoFromOpenIAP(
                                RnIapHelper.sanitizeDictionary(renewalPayload)
                            )
                        )
                    }
                    return NitroSubscriptionStatus(state: state, platform: platform, renewalInfo: renewalInfo)
                }
                return .second(result)
            } catch let purchaseError as PurchaseError {
                RnIapLog.failure("subscriptionStatusIOS", error: purchaseError)
                throw OpenIapException.from(purchaseError)
            } catch let connectionError as OpenIapException {
                RnIapLog.failure("subscriptionStatusIOS", error: connectionError)
                throw connectionError
            } catch {
                RnIapLog.failure("subscriptionStatusIOS", error: error)
                throw OpenIapException.make(code: .serviceError, message: error.localizedDescription)
            }
        }
    }
    
    func currentEntitlementIOS(sku: String) throws -> Promise<Variant_NullType_NitroPurchase> {
        return Promise.async {
            do {
                RnIapLog.payload("currentEntitlementIOS", ["sku": sku])
                let purchase = try await self.runConnectedOperation {
                    try await OpenIapModule.shared.currentEntitlementIOS(sku: sku)
                }
                if let purchase {
                    let raw = OpenIapSerialization.encode(purchase)
                    let payload = RnIapHelper.sanitizeDictionary(raw)
                    RnIapLog.result("currentEntitlementIOS", payload)
                    if let identifier = raw["id"] as? String {
                        await MainActor.run {
                            self.purchasePayloadById[identifier] = raw
                        }
                    }
                    return .second(RnIapHelper.convertPurchaseDictionary(payload))
                }
                RnIapLog.result("currentEntitlementIOS", nil)
                return .first(.null)
            } catch let purchaseError as PurchaseError {
                RnIapLog.failure("currentEntitlementIOS", error: purchaseError)
                throw OpenIapException.from(purchaseError)
            } catch let connectionError as OpenIapException {
                RnIapLog.failure("currentEntitlementIOS", error: connectionError)
                throw connectionError
            } catch {
                RnIapLog.failure("currentEntitlementIOS", error: error)
                throw OpenIapException.make(code: .serviceError, message: error.localizedDescription)
            }
        }
    }

    func latestTransactionIOS(sku: String) throws -> Promise<Variant_NullType_NitroPurchase> {
        return Promise.async {
            do {
                RnIapLog.payload("latestTransactionIOS", ["sku": sku])
                let purchase = try await self.runConnectedOperation {
                    try await OpenIapModule.shared.latestTransactionIOS(sku: sku)
                }
                if let purchase {
                    let raw = OpenIapSerialization.encode(purchase)
                    let payload = RnIapHelper.sanitizeDictionary(raw)
                    RnIapLog.result("latestTransactionIOS", payload)
                    if let identifier = raw["id"] as? String {
                        await MainActor.run {
                            self.purchasePayloadById[identifier] = raw
                        }
                    }
                    return .second(RnIapHelper.convertPurchaseDictionary(payload))
                }
                RnIapLog.result("latestTransactionIOS", nil)
                return .first(.null)
            } catch let purchaseError as PurchaseError {
                RnIapLog.failure("latestTransactionIOS", error: purchaseError)
                throw OpenIapException.from(purchaseError)
            } catch let connectionError as OpenIapException {
                RnIapLog.failure("latestTransactionIOS", error: connectionError)
                throw connectionError
            } catch {
                RnIapLog.failure("latestTransactionIOS", error: error)
                throw OpenIapException.make(code: .serviceError, message: error.localizedDescription)
            }
        }
    }

    func getPendingTransactionsIOS() throws -> Promise<[NitroPurchase]> {
        return Promise.async {
            do {
                RnIapLog.payload("getPendingTransactionsIOS", nil)
                let pending = try await self.runConnectedOperation {
                    try await OpenIapModule.shared.getPendingTransactionsIOS()
                }
                var unionPurchases: [OpenIAP.Purchase] = []
                for purchase in pending {
                    let union = OpenIAP.Purchase.purchaseIos(purchase)
                    unionPurchases.append(union)
                    let raw = OpenIapSerialization.purchase(union)
                    if let identifier = raw["id"] as? String {
                        await MainActor.run {
                            self.purchasePayloadById[identifier] = raw
                        }
                    }
                }
                let payloads = RnIapHelper.sanitizeArray(try RnIapHelper.purchasesRequired(unionPurchases))
                RnIapLog.result("getPendingTransactionsIOS", payloads)
                return payloads.map { RnIapHelper.convertPurchaseDictionary($0) }
            } catch let purchaseError as PurchaseError {
                RnIapLog.failure("getPendingTransactionsIOS", error: purchaseError)
                throw OpenIapException.from(purchaseError)
            } catch let connectionError as OpenIapException {
                RnIapLog.failure("getPendingTransactionsIOS", error: connectionError)
                throw connectionError
            } catch {
                RnIapLog.failure("getPendingTransactionsIOS", error: error)
                throw OpenIapException.make(code: .serviceError, message: error.localizedDescription)
            }
        }
    }
    
    func getAllTransactionsIOS() throws -> Promise<[NitroPurchase]> {
        return Promise.async {
            do {
                RnIapLog.payload("getAllTransactionsIOS", nil)
                let all = try await self.runConnectedOperation {
                    try await OpenIapModule.shared.getAllTransactionsIOS()
                }
                var unionPurchases: [OpenIAP.Purchase] = []
                var payloadUpdates: [String: [String: Any]] = [:]
                for purchase in all {
                    let union = OpenIAP.Purchase.purchaseIos(purchase)
                    unionPurchases.append(union)
                    let raw = OpenIapSerialization.purchase(union)
                    if let identifier = raw["id"] as? String {
                        payloadUpdates[identifier] = raw
                    }
                }
                let updates = payloadUpdates
                await MainActor.run {
                    for (key, value) in updates {
                        self.purchasePayloadById[key] = value
                    }
                }
                let payloads = RnIapHelper.sanitizeArray(try RnIapHelper.purchasesRequired(unionPurchases))
                RnIapLog.result("getAllTransactionsIOS", payloads)
                return payloads.map { RnIapHelper.convertPurchaseDictionary($0) }
            } catch let purchaseError as PurchaseError {
                RnIapLog.failure("getAllTransactionsIOS", error: purchaseError)
                throw OpenIapException.from(purchaseError)
            } catch let connectionError as OpenIapException {
                RnIapLog.failure("getAllTransactionsIOS", error: connectionError)
                throw connectionError
            } catch {
                RnIapLog.failure("getAllTransactionsIOS", error: error)
                throw OpenIapException.make(code: .serviceError, message: error.localizedDescription)
            }
        }
    }

    func restorePurchases() throws -> Promise<Bool> {
        return Promise.async {
            do {
                RnIapLog.payload("restorePurchases", nil)
                let ok = try await self.runConnectedOperation {
                    try await OpenIapModule.shared.restorePurchases()
                    return true
                }
                RnIapLog.result("restorePurchases", ok)
                return ok
            } catch let purchaseError as PurchaseError {
                RnIapLog.failure("restorePurchases", error: purchaseError)
                throw OpenIapException.from(purchaseError)
            } catch let connectionError as OpenIapException {
                RnIapLog.failure("restorePurchases", error: connectionError)
                throw connectionError
            } catch {
                RnIapLog.failure("restorePurchases", error: error)
                throw OpenIapException.make(code: .serviceError, message: error.localizedDescription)
            }
        }
    }

    func syncIOS() throws -> Promise<Bool> {
        return Promise.async {
            do {
                RnIapLog.payload("syncIOS", nil)
                let ok = try await self.runConnectedOperation {
                    try await OpenIapModule.shared.syncIOS()
                }
                RnIapLog.result("syncIOS", ok)
                return ok
            } catch let purchaseError as PurchaseError {
                RnIapLog.failure("syncIOS", error: purchaseError)
                throw OpenIapException.from(purchaseError)
            } catch let connectionError as OpenIapException {
                RnIapLog.failure("syncIOS", error: connectionError)
                throw connectionError
            } catch {
                RnIapLog.failure("syncIOS", error: error)
                throw OpenIapException.make(code: .serviceError, message: error.localizedDescription)
            }
        }
    }

    func showManageSubscriptionsIOS() throws -> Promise<[NitroPurchase]> {
        return Promise.async {
            do {
                RnIapLog.payload("showManageSubscriptionsIOS", nil)
                let changedPurchases = try await self.runConnectedOperation {
                    try await OpenIapModule.shared.showManageSubscriptionsIOS()
                }
                let unionPurchases = changedPurchases.map { OpenIAP.Purchase.purchaseIos($0) }
                let payloads = RnIapHelper.sanitizeArray(try RnIapHelper.purchasesRequired(unionPurchases))
                RnIapLog.result("showManageSubscriptionsIOS", payloads)
                return payloads.map { RnIapHelper.convertPurchaseDictionary($0) }
            } catch let purchaseError as PurchaseError {
                RnIapLog.failure("showManageSubscriptionsIOS", error: purchaseError)
                throw OpenIapException.from(purchaseError)
            } catch let connectionError as OpenIapException {
                RnIapLog.failure("showManageSubscriptionsIOS", error: connectionError)
                throw connectionError
            } catch {
                RnIapLog.failure("showManageSubscriptionsIOS", error: error)
                throw OpenIapException.make(code: .serviceError, message: error.localizedDescription)
            }
        }
    }

    func deepLinkToSubscriptionsIOS() throws -> Promise<Bool> {
        return Promise.async {
            do {
                RnIapLog.payload("deepLinkToSubscriptionsIOS", nil)
                try await self.runConnectedOperation {
                    try await OpenIapModule.shared.deepLinkToSubscriptions(nil)
                }
                RnIapLog.result("deepLinkToSubscriptionsIOS", true)
                return true
            } catch let purchaseError as PurchaseError {
                RnIapLog.failure("deepLinkToSubscriptionsIOS", error: purchaseError)
                throw OpenIapException.from(purchaseError)
            } catch let connectionError as OpenIapException {
                RnIapLog.failure("deepLinkToSubscriptionsIOS", error: connectionError)
                throw connectionError
            } catch {
                RnIapLog.failure("deepLinkToSubscriptionsIOS", error: error)
                throw OpenIapException.make(code: .serviceError, message: error.localizedDescription)
            }
        }
    }

    func isEligibleForIntroOfferIOS(groupID: String) throws -> Promise<Bool> {
        return Promise.async {
            RnIapLog.payload("isEligibleForIntroOfferIOS", ["groupID": groupID])
            let value = try await self.runConnectedOperation {
                try await OpenIapModule.shared.isEligibleForIntroOfferIOS(groupID: groupID)
            }
            RnIapLog.result("isEligibleForIntroOfferIOS", value)
            return value
        }
    }

    // Needs no connection, so it stays off the connect-on-demand queue.
    func canMakePaymentsIOS() throws -> Promise<Bool> {
        return Promise.async {
            do {
                RnIapLog.payload("canMakePaymentsIOS", nil)
                let value = try await OpenIapModule.shared.canMakePaymentsIOS()
                RnIapLog.result("canMakePaymentsIOS", value)
                return value
            } catch let purchaseError as PurchaseError {
                RnIapLog.failure("canMakePaymentsIOS", error: purchaseError)
                throw OpenIapException.from(purchaseError)
            } catch {
                RnIapLog.failure("canMakePaymentsIOS", error: error)
                throw OpenIapException.make(code: .serviceError, message: error.localizedDescription)
            }
        }
    }
    
    func getReceiptDataIOS() throws -> Promise<String> {
        return Promise.async {
            do {
                RnIapLog.payload("getReceiptDataIOS", nil)
                let receipt = try await self.runConnectedOperation {
                    try await RnIapHelper.loadReceiptData(refresh: false)
                }
                RnIapLog.result("getReceiptDataIOS", "<receipt>")
                return receipt
            } catch let purchaseError as PurchaseError {
                RnIapLog.failure("getReceiptDataIOS", error: purchaseError)
                throw OpenIapException.from(purchaseError)
            } catch let connectionError as OpenIapException {
                RnIapLog.failure("getReceiptDataIOS", error: connectionError)
                throw connectionError
            } catch {
                RnIapLog.failure("getReceiptDataIOS", error: error)
                throw OpenIapException.make(code: .purchaseVerificationFailed, message: error.localizedDescription)
            }
        }
    }

    func requestReceiptRefreshIOS() throws -> Promise<String> {
        return Promise.async {
            do {
                RnIapLog.payload("requestReceiptRefreshIOS", nil)
                let receipt = try await self.runConnectedOperation {
                    try await RnIapHelper.loadReceiptData(refresh: true)
                }
                RnIapLog.result("requestReceiptRefreshIOS", "<receipt>")
                return receipt
            } catch let purchaseError as PurchaseError {
                RnIapLog.failure("requestReceiptRefreshIOS", error: purchaseError)
                throw OpenIapException.from(purchaseError)
            } catch let connectionError as OpenIapException {
                RnIapLog.failure("requestReceiptRefreshIOS", error: connectionError)
                throw connectionError
            } catch {
                RnIapLog.failure("requestReceiptRefreshIOS", error: error)
                throw OpenIapException.make(code: .purchaseVerificationFailed, message: error.localizedDescription)
            }
        }
    }

    func isTransactionVerifiedIOS(sku: String) throws -> Promise<Bool> {
        return Promise.async {
            RnIapLog.payload("isTransactionVerifiedIOS", ["sku": sku])
            let value = try await self.runConnectedOperation {
                try await OpenIapModule.shared.isTransactionVerifiedIOS(sku: sku)
            }
            RnIapLog.result("isTransactionVerifiedIOS", value)
            return value
        }
    }
    
    func getTransactionJwsIOS(sku: String) throws -> Promise<Variant_NullType_String> {
        return Promise.async {
            do {
                RnIapLog.payload("getTransactionJwsIOS", ["sku": sku])
                let jws = try await self.runConnectedOperation {
                    try await OpenIapModule.shared.getTransactionJwsIOS(sku: sku)
                }
                let maskedJws: Any? = (jws == nil) ? nil : "<jws>"
                RnIapLog.result("getTransactionJwsIOS", maskedJws)
                if let jws {
                    return .second(jws)
                }
                return .first(.null)
            } catch let purchaseError as PurchaseError {
                RnIapLog.failure("getTransactionJwsIOS", error: purchaseError)
                throw OpenIapException.from(purchaseError)
            } catch let connectionError as OpenIapException {
                RnIapLog.failure("getTransactionJwsIOS", error: connectionError)
                throw connectionError
            } catch {
                RnIapLog.failure("getTransactionJwsIOS", error: error)
                throw OpenIapException.make(code: .serviceError, message: error.localizedDescription)
            }
        }
    }

    func beginRefundRequestIOS(sku: String) throws -> Promise<Variant_NullType_String> {
        return Promise.async {
            do {
                RnIapLog.payload("beginRefundRequestIOS", ["sku": sku])
                let result = try await self.runConnectedOperation {
                    try await OpenIapModule.shared.beginRefundRequestIOS(sku: sku)
                }
                RnIapLog.result("beginRefundRequestIOS", result)
                if let result {
                    return .second(result)
                }
                return .first(.null)
            } catch let purchaseError as PurchaseError {
                RnIapLog.failure("beginRefundRequestIOS", error: purchaseError)
                throw OpenIapException.from(purchaseError)
            } catch let connectionError as OpenIapException {
                RnIapLog.failure("beginRefundRequestIOS", error: connectionError)
                throw connectionError
            } catch {
                RnIapLog.failure("beginRefundRequestIOS", error: error)
                throw OpenIapException.make(code: .serviceError, message: error.localizedDescription)
            }
        }
    }
    
    func addPromotedProductListenerIOS(listener: @escaping (NitroProduct) -> Void) throws {
        let epoch = listenerLock.withLock {
            promotedProductListeners.append(listener)
            return isInitialized ? connectionEpoch : nil
        }
        guard let epoch else { return }
        attachPromotedProductSubIfNeeded(expectedEpoch: epoch)

        // If a promoted product is already available from OpenIAP, notify immediately
        Task {
            guard self.isCurrentConnection(epoch) else { return }
            RnIapLog.payload("promotedProductListenerIOS.fetch", nil)
            if let product = try? await self.enqueueConnectedOperation({
                try await OpenIapModule.shared.getPromotedProductIOS()
            }).value {
                guard self.isCurrentConnection(epoch) else { return }
                let payload = RnIapHelper.sanitizeDictionary(OpenIapSerialization.encode(product))
                RnIapLog.result("promotedProductListenerIOS.fetch", payload)
                let nitro = RnIapHelper.convertProductDictionary(payload)
                await MainActor.run { listener(nitro) }
            }
        }
    }

    func removePromotedProductListenerIOS(listener: @escaping (NitroProduct) -> Void) throws {
        listenerLock.withLock { promotedProductListeners.removeAll() }
    }

    // MARK: - Event Listener Methods

    func addPurchaseUpdatedListener(
        listener: @escaping (NitroPurchase) -> Void,
        options: PurchaseUpdatedListenerOptions?
    ) throws -> Double {
        let dedupeTransactionIOS = purchaseUpdatedDedupeTransactionIOS(from: options)
        let receiveDuplicateTransactionUpdatesIOS = !dedupeTransactionIOS
        let (token, epoch, shouldFlush, flushEpoch) = listenerLock.withLock {
            let token = nextPurchaseUpdatedListenerToken
            nextPurchaseUpdatedListenerToken += 1

            let registration = PurchaseUpdatedListenerRegistration(
                token: token,
                bucket: receiveDuplicateTransactionUpdatesIOS ? .nonDeduping : .deduping
            )
            if receiveDuplicateTransactionUpdatesIOS {
                purchaseUpdatedDuplicateListeners.append((token: token, listener: listener))
            } else {
                purchaseUpdatedListeners.append((token: token, listener: listener))
            }
            purchaseUpdatedListenerRegistrations.append(registration)
            let shouldFlush: Bool
            if receiveDuplicateTransactionUpdatesIOS {
                shouldFlush = pendingDuplicatePurchaseUpdates.beginFlushIfNeeded()
            } else {
                shouldFlush = pendingPurchaseUpdates.beginFlushIfNeeded()
            }
            return (
                token,
                isInitialized ? connectionEpoch : nil,
                shouldFlush,
                connectionEpoch
            )
        }

        if shouldFlush {
            schedulePendingPurchaseUpdateFlush(
                includeDuplicateListeners: receiveDuplicateTransactionUpdatesIOS,
                expectedEpoch: flushEpoch
            )
        }
        if let epoch {
            if receiveDuplicateTransactionUpdatesIOS {
                attachDuplicatePurchaseUpdatedSubIfNeeded(expectedEpoch: epoch)
            } else {
                attachPurchaseUpdatedSubIfNeeded(expectedEpoch: epoch)
            }
        }
        return token
    }

    func removePurchaseUpdatedListener(token: Double) throws {
        let removedSubscription = listenerLock.withLock {
            removePurchaseUpdatedListenerRegistration(token: token)
        }
        if let removedSubscription {
            RnIapLog.payload("removeListener", removedSubscription.label)
            OpenIapModule.shared.removeListener(removedSubscription.subscription)
        }
    }

    func addPurchaseErrorListener(listener: @escaping (NitroPurchaseResult) -> Void) throws {
        let (epoch, shouldFlush, flushEpoch) = listenerLock.withLock {
            purchaseErrorListeners.append(listener)
            let shouldFlush = pendingPurchaseErrors.beginFlushIfNeeded()
            return (isInitialized ? connectionEpoch : nil, shouldFlush, connectionEpoch)
        }
        if shouldFlush {
            schedulePendingPurchaseErrorFlush(expectedEpoch: flushEpoch)
        }
        if let epoch {
            attachPurchaseErrorSubIfNeeded(expectedEpoch: epoch)
        }
    }

    private func purchaseUpdatedDedupeTransactionIOS(
        from options: PurchaseUpdatedListenerOptions?
    ) -> Bool {
        guard let dedupeTransactionIOS = options?.dedupeTransactionIOS else {
            return true
        }
        switch dedupeTransactionIOS {
        case .second(let enabled):
            return enabled
        case .first:
            return true
        }
    }

    private func removePurchaseUpdatedListenerRegistration(token: Double) -> (label: String, subscription: Subscription)? {
        guard let registrationIndex = purchaseUpdatedListenerRegistrations.lastIndex(where: {
            $0.token == token
        }) else {
            return nil
        }
        let registration = purchaseUpdatedListenerRegistrations.remove(at: registrationIndex)
        switch registration.bucket {
        case .deduping:
            if let index = purchaseUpdatedListeners.lastIndex(where: { $0.token == token }) {
                purchaseUpdatedListeners.remove(at: index)
            }
            guard purchaseUpdatedListeners.isEmpty, let sub = purchaseUpdatedSub else {
                return nil
            }
            purchaseUpdatedSub = nil
            return ("purchaseUpdated", sub)
        case .nonDeduping:
            if let index = purchaseUpdatedDuplicateListeners.lastIndex(where: { $0.token == token }) {
                purchaseUpdatedDuplicateListeners.remove(at: index)
            }
            guard purchaseUpdatedDuplicateListeners.isEmpty, let sub = purchaseUpdatedDuplicateSub else {
                return nil
            }
            purchaseUpdatedDuplicateSub = nil
            return ("purchaseUpdatedDuplicate", sub)
        }
    }

    func removePurchaseErrorListener(listener: @escaping (NitroPurchaseResult) -> Void) throws {
        listenerLock.withLock { purchaseErrorListeners.removeAll() }
    }

    func addSubscriptionBillingIssueListener(listener: @escaping (NitroPurchase) -> Void) throws {
        let epoch = listenerLock.withLock {
            subscriptionBillingIssueListeners.append(listener)
            return isInitialized ? connectionEpoch : nil
        }
        if let epoch {
            attachSubscriptionBillingIssueSubIfNeeded(expectedEpoch: epoch)
        }
    }

    func removeSubscriptionBillingIssueListener(listener: @escaping (NitroPurchase) -> Void) throws {
        listenerLock.withLock { subscriptionBillingIssueListeners.removeAll() }
    }

    // MARK: - Private Helper Methods

    func purchaseToFinish(
        transactionId: String,
        loadTransactions: () async throws -> [OpenIAP.PurchaseIOS]
    ) async throws -> OpenIAP.PurchaseInput? {
        // StoreKit transaction ids are numeric; community providers finish
        // through the JSON path and never reach this lookup.
        guard UInt64(transactionId) != nil else {
            throw OpenIapException.make(code: .purchaseError, message: "Invalid transaction identifier")
        }
        if let payload = await MainActor.run(body: { self.purchasePayloadById[transactionId] }) {
            return try OpenIapSerialization.purchaseInput(from: payload)
        }
        // Restored purchases can outlive the bridge cache.
        let transactions = try await loadTransactions()
        guard let purchase = transactions.first(where: { $0.id == transactionId }) else {
            // Finished consumables may no longer appear in StoreKit history.
            return nil
        }
        return .purchaseIos(purchase)
    }

    private func enqueueLifecycleOperation<T>(
        _ operation: @escaping () async throws -> T
    ) -> Task<T, Error> {
        lifecycleLock.withLock {
            let predecessor = lifecycleTail
            let task = Task<T, Error> {
                if let predecessor {
                    await predecessor.value
                }
                return try await operation()
            }
            lifecycleTail = Task { _ = try? await task.value }
            return task
        }
    }

    func enqueueConnectedOperation<T>(
        _ operation: @escaping () async throws -> T
    ) -> Task<T, Error> {
        enqueueLifecycleOperation {
            guard self.isConnectionInitialized() else {
                throw OpenIapException.make(
                    code: .initConnection,
                    message: "Connection ended before the store operation started."
                )
            }
            do {
                return try await operation()
            } catch let purchaseError as PurchaseError {
                throw OpenIapException.from(purchaseError)
            }
        }
    }

    private func runConnectedOperation<T>(
        _ operation: @escaping () async throws -> T
    ) async throws -> T {
        try await ensureConnection()
        return try await enqueueConnectedOperation(operation).value
    }

    func currentConnectionEpoch() -> UInt64 {
        listenerLock.withLock { connectionEpoch }
    }

    func runRequestPurchaseOperation(
        productId: String? = nil,
        _ operation: @escaping () async throws -> OpenIAP.RequestPurchaseResult?
    ) async throws -> OpenIAP.RequestPurchaseResult? {
        try await runConnectedOperation {
            let epoch = self.currentConnectionEpoch()
            self.listenerLock.withLock {
                self.requestErrorObservation = RequestPurchaseErrorObservation(productId: productId)
            }
            defer {
                self.listenerLock.withLock { self.requestErrorObservation = nil }
            }
            do {
                let result = try await operation()
                await self.deliverRequestPurchaseResultIfNeeded(
                    result,
                    expectedEpoch: epoch
                )
                return result
            } catch let purchaseError as PurchaseError {
                self.deliverRequestPurchaseError(purchaseError)
                return nil
            } catch {
                // A provider that enqueued its own error owns delivery.
                RnIapLog.failure("requestPurchase", error: error)
                let providerEnqueuedError = self.listenerLock.withLock {
                    self.requestErrorObservation?.hasEnqueuedError ?? false
                }
                if !providerEnqueuedError {
                    self.deliverRequestPurchaseFallbackError(
                        PurchaseError.wrap(
                            error,
                            fallback: .purchaseError,
                            productId: productId
                        )
                    )
                }
                return nil
            }
        }
    }

    private func claimPurchaseUpdateDelivery(
        transactionId: String,
        expectedEpoch: UInt64
    ) -> Bool {
        listenerLock.withLock {
            guard isInitialized, connectionEpoch == expectedEpoch else { return false }
            return deliveredPurchaseUpdateIds.insert(transactionId).inserted
        }
    }

    private func claimRequestPurchaseDelivery(
        transactionId: String,
        expectedEpoch: UInt64
    ) -> (deduping: Bool, nonDeduping: Bool) {
        listenerLock.withLock {
            guard isInitialized, connectionEpoch == expectedEpoch else {
                return (false, false)
            }
            let deduping = deliveredPurchaseUpdateIds.insert(transactionId).inserted
            let nonDeduping = !purchaseUpdatedDuplicateListeners.isEmpty
            if nonDeduping {
                pendingDuplicatePurchaseUpdateSuppressions[transactionId, default: 0] += 1
            }
            return (deduping, nonDeduping)
        }
    }

    private func claimDuplicatePurchaseUpdateDelivery(
        transactionId: String,
        expectedEpoch: UInt64
    ) -> Bool {
        listenerLock.withLock {
            guard isInitialized, connectionEpoch == expectedEpoch else { return false }
            if let count = pendingDuplicatePurchaseUpdateSuppressions[transactionId] {
                if count == 1 {
                    pendingDuplicatePurchaseUpdateSuppressions.removeValue(forKey: transactionId)
                } else {
                    pendingDuplicatePurchaseUpdateSuppressions[transactionId] = count - 1
                }
                return false
            }
            return true
        }
    }

    private func deliverRequestPurchaseResultIfNeeded(
        _ result: OpenIAP.RequestPurchaseResult?,
        expectedEpoch: UInt64
    ) async {
        guard let result else { return }
        let purchases: [OpenIAP.Purchase]
        switch result {
        case .purchase(let purchase):
            purchases = purchase.map { [$0] } ?? []
        case .purchases(let values):
            purchases = values ?? []
        }

        for purchase in purchases {
            let rawPayload = OpenIapSerialization.purchase(purchase)
            guard let transactionId = rawPayload["id"] as? String else { continue }
            let delivery = claimRequestPurchaseDelivery(
                transactionId: transactionId,
                expectedEpoch: expectedEpoch
            )
            guard delivery.deduping || delivery.nonDeduping else { continue }
            let payload = RnIapHelper.sanitizeDictionary(rawPayload)
            let nitro = RnIapHelper.convertPurchaseDictionary(payload)
            await MainActor.run {
                guard self.isCurrentConnection(expectedEpoch) else { return }
                self.purchasePayloadById[transactionId] = rawPayload
                if delivery.deduping {
                    self.sendPurchaseUpdate(nitro, includeDuplicateListeners: false)
                }
                if delivery.nonDeduping {
                    self.sendPurchaseUpdate(nitro, includeDuplicateListeners: true)
                }
            }
        }
    }

    private func deliverPurchaseUpdateIfNeeded(
        _ purchase: OpenIAP.Purchase,
        expectedEpoch: UInt64
    ) async {
        let rawPayload = OpenIapSerialization.purchase(purchase)
        if let transactionId = rawPayload["id"] as? String,
           !claimPurchaseUpdateDelivery(
               transactionId: transactionId,
               expectedEpoch: expectedEpoch
           ) {
            return
        }
        let payload = RnIapHelper.sanitizeDictionary(rawPayload)
        let nitro = RnIapHelper.convertPurchaseDictionary(payload)
        await MainActor.run {
            guard self.isCurrentConnection(expectedEpoch) else { return }
            RnIapLog.result("purchaseUpdatedListener", payload)
            if let transactionId = rawPayload["id"] as? String {
                self.purchasePayloadById[transactionId] = rawPayload
            }
            self.sendPurchaseUpdate(nitro, includeDuplicateListeners: false)
        }
    }

    private func deliverDuplicatePurchaseUpdateIfNeeded(
        _ purchase: OpenIAP.Purchase,
        expectedEpoch: UInt64
    ) async {
        let rawPayload = OpenIapSerialization.purchase(purchase)
        if let transactionId = rawPayload["id"] as? String,
           !claimDuplicatePurchaseUpdateDelivery(
               transactionId: transactionId,
               expectedEpoch: expectedEpoch
           ) {
            return
        }
        let payload = RnIapHelper.sanitizeDictionary(rawPayload)
        let nitro = RnIapHelper.convertPurchaseDictionary(payload)
        await MainActor.run {
            guard self.isCurrentConnection(expectedEpoch) else { return }
            RnIapLog.result("purchaseUpdatedListener.duplicates", payload)
            if let transactionId = rawPayload["id"] as? String {
                self.purchasePayloadById[transactionId] = rawPayload
            }
            self.sendPurchaseUpdate(nitro, includeDuplicateListeners: true)
        }
    }

    func enqueuePurchaseUpdateDelivery(
        _ purchase: OpenIAP.Purchase,
        expectedEpoch: UInt64,
        includeDuplicateListeners: Bool
    ) -> Task<Void, Error> {
        enqueueConnectedOperation {
            if includeDuplicateListeners {
                await self.deliverDuplicatePurchaseUpdateIfNeeded(
                    purchase,
                    expectedEpoch: expectedEpoch
                )
            } else {
                await self.deliverPurchaseUpdateIfNeeded(
                    purchase,
                    expectedEpoch: expectedEpoch
                )
            }
        }
    }

    private func deliverRequestPurchaseError(_ error: PurchaseError) {
        listenerLock.withLock {
            requestErrorObservation?.suppressQueuedDuplicate(of: error)
        }
        deliverRequestPurchaseFallbackError(error)
    }

    private func deliverRequestPurchaseFallbackError(_ error: PurchaseError) {
        let result = RnIapHelper.makePurchaseErrorResult(error)
        sendPurchaseError(result, productId: error.productId, dedupe: false)
    }

    func enqueuePurchaseErrorDelivery(
        _ error: PurchaseError,
        expectedEpoch: UInt64
    ) -> Task<Void, Error> {
        let requestDelivery = listenerLock.withLock {
            connectionEpoch == expectedEpoch ? requestErrorObservation?.record(error) : nil
        }
        return enqueueLifecycleOperation {
            let isSuppressed = self.listenerLock.withLock {
                requestDelivery?.isSuppressed ?? false
            }
            guard self.isCurrentEpoch(expectedEpoch),
                  !isSuppressed,
                  !self.consumeOnDemandInitErrorSuppression(error) else {
                return
            }
            let payload = RnIapHelper.sanitizeDictionary(OpenIapSerialization.encode(error))
            let nitroError = RnIapHelper.makePurchaseErrorResult(error)
            await MainActor.run {
                guard self.isCurrentEpoch(expectedEpoch) else { return }
                RnIapLog.result("purchaseErrorListener", payload)
                self.sendPurchaseError(nitroError, productId: error.productId, dedupe: false)
            }
        }
    }

    private func consumeOnDemandInitErrorSuppression(_ error: PurchaseError) -> Bool {
        listenerLock.withLock {
            let key = error.code.rawValue
            guard let count = pendingOnDemandInitErrorSuppressions[key] else {
                return false
            }
            if count == 1 {
                pendingOnDemandInitErrorSuppressions.removeValue(forKey: key)
            } else {
                pendingOnDemandInitErrorSuppressions[key] = count - 1
            }
            return true
        }
    }

    private func attachCoreListenersIfNeeded(epoch: UInt64) {
        attachPurchaseUpdatedSubIfNeeded(expectedEpoch: epoch)
        attachDuplicatePurchaseUpdatedSubIfNeeded(expectedEpoch: epoch)
        attachPurchaseErrorSubIfNeeded(expectedEpoch: epoch)
    }

    private func attachListenersIfNeeded(epoch: UInt64) {
        attachCoreListenersIfNeeded(epoch: epoch)
        attachPromotedProductSubIfNeeded(expectedEpoch: epoch)
        attachSubscriptionBillingIssueSubIfNeeded(expectedEpoch: epoch)
    }

    private func attachPurchaseErrorSubIfNeeded(expectedEpoch: UInt64) {
        listenerLock.withLock {
            guard connectionEpoch == expectedEpoch,
                  purchaseErrorSub == nil else { return }
            RnIapLog.payload("purchaseErrorListener.register", nil)
            purchaseErrorSub = OpenIapModule.shared.purchaseErrorListener { [weak self] error in
                guard let self else {
                    RnIapLog.warn("purchaseErrorListener: HybridRnIap deallocated, error event dropped")
                    return
                }
                let operation = self.enqueuePurchaseErrorDelivery(
                    error,
                    expectedEpoch: expectedEpoch
                )
                Task {
                    _ = try? await operation.value
                }
            }
            RnIapLog.result("purchaseErrorListener.register", "attached")
        }
    }

    private func attachPromotedProductSubIfNeeded(expectedEpoch: UInt64) {
        listenerLock.withLock {
            guard isInitialized,
                  connectionEpoch == expectedEpoch,
                  promotedProductSub == nil else { return }
            RnIapLog.payload("promotedProductListenerIOS.register", nil)
            promotedProductSub = OpenIapModule.shared.promotedProductListenerIOS { [weak self] productId in
                guard let self else {
                    RnIapLog.warn("promotedProductListenerIOS: HybridRnIap deallocated, promoted product event dropped")
                    return
                }
                Task {
                    guard self.isCurrentConnection(expectedEpoch) else { return }
                    RnIapLog.payload("promotedProductListenerIOS", ["productId": productId])
                    do {
                        let request = try OpenIapSerialization.productRequest(skus: [productId], type: .all)
                        let result = try await self.enqueueConnectedOperation {
                            try await OpenIapModule.shared.fetchProducts(request)
                        }.value
                        let payloads = RnIapHelper.sanitizeArray(OpenIapSerialization.products(result))
                        RnIapLog.result("fetchProducts", payloads)
                        if let payload = payloads.first {
                            guard self.isCurrentConnection(expectedEpoch) else { return }
                            let nitro = RnIapHelper.convertProductDictionary(payload)
                            let snapshot = self.listenerLock.withLock { Array(self.promotedProductListeners) }
                            await MainActor.run {
                                for listener in snapshot { listener(nitro) }
                            }
                        }
                    } catch {
                        guard self.isCurrentConnection(expectedEpoch) else { return }
                        RnIapLog.failure("promotedProductListenerIOS", error: error)
                        let id = productId
                        let snapshot = self.listenerLock.withLock { Array(self.promotedProductListeners) }
                        await MainActor.run {
                            let minimal = RnIapHelper.makeMinimalProduct(id: id)
                            for listener in snapshot { listener(minimal) }
                        }
                    }
                }
            }
            RnIapLog.result("promotedProductListenerIOS.register", "attached")
        }
    }

    private func attachPurchaseUpdatedSubIfNeeded(expectedEpoch: UInt64) {
        listenerLock.withLock {
            guard connectionEpoch == expectedEpoch,
                  purchaseUpdatedSub == nil else { return }
            RnIapLog.payload("purchaseUpdatedListener.register", nil)
            purchaseUpdatedSub = OpenIapModule.shared.purchaseUpdatedListener { [weak self] openIapPurchase in
                guard let self else {
                    RnIapLog.warn("purchaseUpdatedListener: HybridRnIap deallocated, purchase event dropped")
                    return
                }
                let operation = self.enqueuePurchaseUpdateDelivery(
                    openIapPurchase,
                    expectedEpoch: expectedEpoch,
                    includeDuplicateListeners: false
                )
                Task {
                    _ = try? await operation.value
                }
            }
            RnIapLog.result("purchaseUpdatedListener.register", "attached")
        }
    }

    private func attachDuplicatePurchaseUpdatedSubIfNeeded(expectedEpoch: UInt64) {
        listenerLock.withLock {
            guard connectionEpoch == expectedEpoch,
                  purchaseUpdatedDuplicateSub == nil,
                  !purchaseUpdatedDuplicateListeners.isEmpty else { return }
            RnIapLog.payload("purchaseUpdatedListener.register.duplicates", nil)
            let options = OpenIAP.PurchaseUpdatedListenerOptions(
                dedupeTransactionIOS: false
            )
            purchaseUpdatedDuplicateSub = OpenIapModule.shared.purchaseUpdatedListener({ [weak self] openIapPurchase in
                guard let self else {
                    RnIapLog.warn("purchaseUpdatedListener: HybridRnIap deallocated, non-deduping purchase event dropped")
                    return
                }
                let operation = self.enqueuePurchaseUpdateDelivery(
                    openIapPurchase,
                    expectedEpoch: expectedEpoch,
                    includeDuplicateListeners: true
                )
                Task {
                    _ = try? await operation.value
                }
            }, options: options)
            RnIapLog.result("purchaseUpdatedListener.register.duplicates", "attached")
        }
    }

    private func attachSubscriptionBillingIssueSubIfNeeded(expectedEpoch: UInt64) {
        listenerLock.withLock {
            guard isInitialized,
                  connectionEpoch == expectedEpoch,
                  subscriptionBillingIssueSub == nil,
                  !subscriptionBillingIssueListeners.isEmpty else { return }
            RnIapLog.payload("subscriptionBillingIssueListener.register", nil)
            subscriptionBillingIssueSub = OpenIapModule.shared.subscriptionBillingIssueListener { [weak self] openIapPurchase in
                guard let self else {
                    RnIapLog.warn("subscriptionBillingIssueListener: HybridRnIap deallocated, event dropped")
                    return
                }
                Task { @MainActor in
                    guard self.isCurrentConnection(expectedEpoch) else { return }
                    let payload = RnIapHelper.sanitizeDictionary(OpenIapSerialization.purchase(openIapPurchase))
                    RnIapLog.result("subscriptionBillingIssueListener", payload)
                    let nitro = RnIapHelper.convertPurchaseDictionary(payload)
                    let snapshot: [(NitroPurchase) -> Void] = self.listenerLock.withLock {
                        Array(self.subscriptionBillingIssueListeners)
                    }
                    for listener in snapshot { listener(nitro) }
                }
            }
            RnIapLog.result("subscriptionBillingIssueListener.register", "attached")
        }
    }

    private func isConnectionInitialized() -> Bool {
        listenerLock.withLock { isInitialized }
    }

    private func isCurrentConnection(_ epoch: UInt64) -> Bool {
        listenerLock.withLock { isInitialized && connectionEpoch == epoch }
    }

    private func isCurrentEpoch(_ epoch: UInt64) -> Bool {
        listenerLock.withLock { connectionEpoch == epoch }
    }
    
    private func sendPurchaseUpdate(_ purchase: NitroPurchase, includeDuplicateListeners: Bool) {
        let snapshot: [(NitroPurchase) -> Void] = listenerLock.withLock {
            if includeDuplicateListeners {
                if pendingDuplicatePurchaseUpdates.enqueueIfNeeded(
                    hasListeners: !purchaseUpdatedDuplicateListeners.isEmpty,
                    event: purchase
                ) {
                    return []
                }
                return purchaseUpdatedDuplicateListeners.map(\.listener)
            }

            if pendingPurchaseUpdates.enqueueIfNeeded(
                hasListeners: !purchaseUpdatedListeners.isEmpty,
                event: purchase
            ) {
                return []
            }
            return purchaseUpdatedListeners.map(\.listener)
        }

        for listener in snapshot {
            listener(purchase)
        }
    }

    private func sendPurchaseError(
        _ error: NitroPurchaseResult,
        productId: String? = nil,
        dedupe: Bool = true
    ) {
        let dedupIdentifier = productId
            ?? (error.purchaseToken?.isEmpty == false ? error.purchaseToken : nil)
            ?? (error.message.isEmpty ? nil : error.message)
        let currentKey = RnIapHelper.makeErrorDedupKey(code: error.code, productId: dedupIdentifier)

        // Ensure we never leak SKU via purchaseToken
        let sanitized: NitroPurchaseResult
        if let pid = productId, error.purchaseToken == pid {
            sanitized = NitroPurchaseResult(
                responseCode: error.responseCode,
                debugMessage: error.debugMessage,
                code: error.code,
                message: error.message,
                purchaseToken: nil,
                productId: error.productId,
                productIds: error.productIds,
                productType: error.productType,
                isEmptyProductList: error.isEmptyProductList,
                subResponseCodeAndroid: error.subResponseCodeAndroid
            )
        } else {
            sanitized = error
        }

        // Protect error dedup state since sendPurchaseError is called from multiple threads
        let snapshot: [(NitroPurchaseResult) -> Void]? = listenerLock.withLock {
            if dedupe {
                let now = Date().timeIntervalSince1970
                let withinWindow = (now - lastPurchaseErrorTimestamp) < 0.15
                if currentKey == lastPurchaseErrorKey && withinWindow {
                    return nil
                }
                lastPurchaseErrorKey = currentKey
                lastPurchaseErrorTimestamp = now
            }
            if pendingPurchaseErrors.enqueueIfNeeded(
                hasListeners: !purchaseErrorListeners.isEmpty,
                event: sanitized
            ) {
                return []
            }
            return Array(purchaseErrorListeners)
        }
        guard let snapshot else { return }
        for listener in snapshot {
            listener(sanitized)
        }
    }

    private func schedulePendingPurchaseUpdateFlush(
        includeDuplicateListeners: Bool,
        expectedEpoch: UInt64
    ) {
        let operation: Task<Void, Error> = enqueueLifecycleOperation {
            await self.flushPendingPurchaseUpdates(
                includeDuplicateListeners: includeDuplicateListeners,
                expectedEpoch: expectedEpoch
            )
        }
        Task { _ = try? await operation.value }
    }

    private func flushPendingPurchaseUpdates(
        includeDuplicateListeners: Bool,
        expectedEpoch: UInt64
    ) async {
        while true {
            let delivery: (events: [NitroPurchase], listeners: [(NitroPurchase) -> Void])? = listenerLock.withLock {
                guard connectionEpoch == expectedEpoch else { return nil }
                let listeners = includeDuplicateListeners
                    ? purchaseUpdatedDuplicateListeners.map(\.listener)
                    : purchaseUpdatedListeners.map(\.listener)
                let buffer = includeDuplicateListeners
                    ? pendingDuplicatePurchaseUpdates
                    : pendingPurchaseUpdates
                guard let events = buffer.takeBatchOrFinish(
                    hasListeners: !listeners.isEmpty
                ) else { return nil }
                return (events, listeners)
            }
            guard let delivery else { return }
            for event in delivery.events {
                for listener in delivery.listeners {
                    guard isCurrentEpoch(expectedEpoch) else { return }
                    await MainActor.run { listener(event) }
                }
            }
        }
    }

    private func schedulePendingPurchaseErrorFlush(expectedEpoch: UInt64) {
        let operation: Task<Void, Error> = enqueueLifecycleOperation {
            await self.flushPendingPurchaseErrors(expectedEpoch: expectedEpoch)
        }
        Task { _ = try? await operation.value }
    }

    private func flushPendingPurchaseErrors(expectedEpoch: UInt64) async {
        while true {
            let delivery: (events: [NitroPurchaseResult], listeners: [(NitroPurchaseResult) -> Void])? = listenerLock.withLock {
                guard connectionEpoch == expectedEpoch else { return nil }
                let listeners = Array(purchaseErrorListeners)
                guard let events = pendingPurchaseErrors.takeBatchOrFinish(
                    hasListeners: !listeners.isEmpty
                ) else { return nil }
                return (events, listeners)
            }
            guard let delivery else { return }
            for event in delivery.events {
                for listener in delivery.listeners {
                    guard isCurrentEpoch(expectedEpoch) else { return }
                    await MainActor.run { listener(event) }
                }
            }
        }
    }

    func enqueueLifecycleBarrier() -> Task<Void, Error> {
        enqueueLifecycleOperation {}
    }

    private func sendPurchaseErrorDedup(_ error: NitroPurchaseResult, productId: String? = nil) {
        sendPurchaseError(error, productId: productId)
    }
    
    private func detachConnectionState() -> [(label: String, subscription: Subscription)] {
        listenerLock.withLock {
            connectionEpoch &+= 1
            isInitialized = false

            var subscriptions: [(label: String, subscription: Subscription)] = []
            if let purchaseUpdatedSub {
                subscriptions.append(("purchaseUpdated", purchaseUpdatedSub))
            }
            if let purchaseUpdatedDuplicateSub {
                subscriptions.append(("purchaseUpdatedDuplicate", purchaseUpdatedDuplicateSub))
            }
            if let purchaseErrorSub {
                subscriptions.append(("purchaseError", purchaseErrorSub))
            }
            if let promotedProductSub {
                subscriptions.append(("promotedProduct", promotedProductSub))
            }
            if let subscriptionBillingIssueSub {
                subscriptions.append(("subscriptionBillingIssue", subscriptionBillingIssueSub))
            }

            purchaseUpdatedSub = nil
            purchaseUpdatedDuplicateSub = nil
            purchaseErrorSub = nil
            promotedProductSub = nil
            subscriptionBillingIssueSub = nil
            purchaseUpdatedListeners.removeAll()
            purchaseUpdatedDuplicateListeners.removeAll()
            purchaseUpdatedListenerRegistrations.removeAll()
            purchaseErrorListeners.removeAll()
            promotedProductListeners.removeAll()
            subscriptionBillingIssueListeners.removeAll()
            lastPurchaseErrorKey = nil
            lastPurchaseErrorTimestamp = 0
            deliveredPurchaseUpdateIds.removeAll()
            pendingDuplicatePurchaseUpdateSuppressions.removeAll()
            pendingOnDemandInitErrorSuppressions.removeAll()
            pendingPurchaseUpdates.clear()
            pendingDuplicatePurchaseUpdates.clear()
            pendingPurchaseErrors.clear()
            return subscriptions
        }
    }

    private func removeSubscriptions(
        _ subscriptions: [(label: String, subscription: Subscription)]
    ) {
        for subscription in subscriptions {
            RnIapLog.payload("removeListener", subscription.label)
            OpenIapModule.shared.removeListener(subscription.subscription)
        }
    }

    func deepLinkToSubscriptionsAndroid(options: NitroDeepLinkOptionsAndroid) throws -> Promise<Void> {
        return Promise.async {
            throw OpenIapException.make(code: .featureNotSupported)
        }
    }

    func addUserChoiceBillingListenerAndroid(listener: @escaping (UserChoiceBillingDetails) -> Void) throws {
        RnIapLog.warn("addUserChoiceBillingListenerAndroid is Android-only and has no effect on iOS")
    }

    func removeUserChoiceBillingListenerAndroid(listener: @escaping (UserChoiceBillingDetails) -> Void) throws {
        RnIapLog.warn("removeUserChoiceBillingListenerAndroid is Android-only and has no effect on iOS")
    }

    func addDeveloperProvidedBillingListenerAndroid(listener: @escaping (DeveloperProvidedBillingDetailsAndroid) -> Void) throws {
        RnIapLog.warn("addDeveloperProvidedBillingListenerAndroid is Android-only and has no effect on iOS")
    }

    func removeDeveloperProvidedBillingListenerAndroid(listener: @escaping (DeveloperProvidedBillingDetailsAndroid) -> Void) throws {
        RnIapLog.warn("removeDeveloperProvidedBillingListenerAndroid is Android-only and has no effect on iOS")
    }

    // MARK: - Billing Programs API (Android 8.2.0+) - Not supported on iOS

    func enableBillingProgramAndroid(program: BillingProgramAndroid) throws {
        RnIapLog.warn("enableBillingProgramAndroid is Android-only and has no effect on iOS")
    }

    func isBillingProgramAvailableAndroid(program: BillingProgramAndroid) throws -> Promise<NitroBillingProgramAvailabilityResultAndroid> {
        return Promise.async {
            throw OpenIapException.make(code: .featureNotSupported, message: "Billing Programs API is Android-only")
        }
    }

    func getBillingChoiceInfoAndroid(params: NitroGetBillingChoiceInfoParamsAndroid) throws -> Promise<NitroBillingChoiceInfoAndroid> {
        return Promise.async {
            throw OpenIapException.make(code: .featureNotSupported, message: "Billing Choice API is Android-only")
        }
    }

    func createBillingProgramReportingDetailsAndroid(program: BillingProgramAndroid, developerBillingType: DeveloperBillingTypeAndroid?) throws -> Promise<NitroBillingProgramReportingDetailsAndroid> {
        return Promise.async {
            throw OpenIapException.make(code: .featureNotSupported, message: "Billing Programs API is Android-only")
        }
    }

    func showBillingProgramInformationDialogAndroid(params: NitroBillingProgramInformationDialogParamsAndroid) throws -> Promise<NitroBillingResultAndroid> {
        return Promise.async {
            throw OpenIapException.make(code: .featureNotSupported, message: "Billing Choice API is Android-only")
        }
    }

    func showAlternativeBillingOnlyInformationDialogAndroid() throws -> Promise<NitroBillingResultAndroid> {
        return Promise.async {
            throw OpenIapException.make(code: .featureNotSupported, message: "Alternative Billing Only requires Google Play")
        }
    }

    func showInAppMessagesAndroid(params: Variant_NullType_NitroInAppMessageParamsAndroid?) throws -> Promise<NitroInAppMessageResultAndroid> {
        return Promise.async {
            throw OpenIapException.make(code: .featureNotSupported, message: "In-app messages are Android-only")
        }
    }

    func launchExternalLinkAndroid(params: NitroLaunchExternalLinkParamsAndroid) throws -> Promise<Bool> {
        return Promise.async {
            throw OpenIapException.make(code: .featureNotSupported, message: "Billing Programs API is Android-only")
        }
    }


    // MARK: - External Purchase

    func canPresentExternalPurchaseNoticeIOS() throws -> Promise<Bool> {
        return Promise.async {
            RnIapLog.payload("canPresentExternalPurchaseNoticeIOS", nil)

            if #available(iOS 17.4, *) {
                do {
                    let canPresent = try await self.runConnectedOperation {
                        try await OpenIapModule.shared.canPresentExternalPurchaseNoticeIOS()
                    }
                    RnIapLog.result("canPresentExternalPurchaseNoticeIOS", canPresent)
                    return canPresent
                } catch let purchaseError as PurchaseError {
                    RnIapLog.failure("canPresentExternalPurchaseNoticeIOS", error: purchaseError)
                    throw OpenIapException.from(purchaseError)
                } catch let connectionError as OpenIapException {
                    RnIapLog.failure("canPresentExternalPurchaseNoticeIOS", error: connectionError)
                    throw connectionError
                } catch {
                    RnIapLog.failure("canPresentExternalPurchaseNoticeIOS", error: error)
                    throw OpenIapException.make(code: .serviceError, message: error.localizedDescription)
                }
            } else {
                RnIapLog.result("canPresentExternalPurchaseNoticeIOS", false)
                return false
            }
        }
    }

    func presentExternalPurchaseNoticeSheetIOS() throws -> Promise<ExternalPurchaseNoticeResultIOS> {
        return Promise.async {
            RnIapLog.payload("presentExternalPurchaseNoticeSheetIOS", nil)

            if #available(iOS 17.4, *) {
                do {
                    let result = try await self.runConnectedOperation {
                        try await OpenIapModule.shared.presentExternalPurchaseNoticeSheetIOS()
                    }

                    // Convert OpenIAP action to Nitro action via raw value
                    let actionString = result.result.rawValue
                    guard let nitroAction = ExternalPurchaseNoticeAction(fromString: actionString) else {
                        throw OpenIapException.make(code: .serviceError, message: "Invalid action: \(actionString)")
                    }

                    let nitroResult = ExternalPurchaseNoticeResultIOS(
                        error: RnIapHelper.wrapString(result.error),
                        externalPurchaseToken: RnIapHelper.wrapString(result.externalPurchaseToken),
                        result: nitroAction
                    )
                    var encoded = RnIapHelper.sanitizeDictionary(OpenIapSerialization.encode(result))
                    if encoded["externalPurchaseToken"] != nil {
                        encoded["externalPurchaseToken"] = "<token>"
                    }
                    RnIapLog.result("presentExternalPurchaseNoticeSheetIOS", encoded)
                    return nitroResult
                } catch let purchaseError as PurchaseError {
                    RnIapLog.failure("presentExternalPurchaseNoticeSheetIOS", error: purchaseError)
                    throw OpenIapException.from(purchaseError)
                } catch let connectionError as OpenIapException {
                    RnIapLog.failure("presentExternalPurchaseNoticeSheetIOS", error: connectionError)
                    throw connectionError
                } catch {
                    RnIapLog.failure("presentExternalPurchaseNoticeSheetIOS", error: error)
                    throw OpenIapException.make(code: .serviceError, message: error.localizedDescription)
                }
            } else {
                let err = OpenIapException.make(code: .featureNotSupported, message: "External purchase notice requires iOS 17.4 or later")
                RnIapLog.failure("presentExternalPurchaseNoticeSheetIOS", error: err)
                throw err
            }
        }
    }

    func presentExternalPurchaseLinkIOS(url: String) throws -> Promise<ExternalPurchaseLinkResultIOS> {
        return Promise.async {
            RnIapLog.payload("presentExternalPurchaseLinkIOS", ["url": url])

            if #available(iOS 16.0, *) {
                do {
                    let result = try await self.runConnectedOperation {
                        try await OpenIapModule.shared.presentExternalPurchaseLinkIOS(url)
                    }
                    let nitroResult = ExternalPurchaseLinkResultIOS(
                        error: RnIapHelper.wrapString(result.error),
                        success: result.success
                    )
                    RnIapLog.result("presentExternalPurchaseLinkIOS", result)
                    return nitroResult
                } catch let purchaseError as PurchaseError {
                    RnIapLog.failure("presentExternalPurchaseLinkIOS", error: purchaseError)
                    throw OpenIapException.from(purchaseError)
                } catch let connectionError as OpenIapException {
                    RnIapLog.failure("presentExternalPurchaseLinkIOS", error: connectionError)
                    throw connectionError
                } catch {
                    RnIapLog.failure("presentExternalPurchaseLinkIOS", error: error)
                    throw OpenIapException.make(code: .serviceError, message: error.localizedDescription)
                }
            } else {
                let err = OpenIapException.make(code: .featureNotSupported, message: "External purchase link requires iOS 16.0 or later")
                RnIapLog.failure("presentExternalPurchaseLinkIOS", error: err)
                throw err
            }
        }
    }

    // MARK: - ExternalPurchaseCustomLink (iOS 18.1+)

    func isEligibleForExternalPurchaseCustomLinkIOS() throws -> Promise<Bool> {
        return Promise.async {
            RnIapLog.payload("isEligibleForExternalPurchaseCustomLinkIOS", nil)
            do {
                let isEligible = try await self.runConnectedOperation {
                    try await OpenIapModule.shared.isEligibleForExternalPurchaseCustomLinkIOS()
                }
                RnIapLog.result("isEligibleForExternalPurchaseCustomLinkIOS", isEligible)
                return isEligible
            } catch let purchaseError as PurchaseError {
                RnIapLog.failure("isEligibleForExternalPurchaseCustomLinkIOS", error: purchaseError)
                throw OpenIapException.from(purchaseError)
            } catch let connectionError as OpenIapException {
                RnIapLog.failure("isEligibleForExternalPurchaseCustomLinkIOS", error: connectionError)
                throw connectionError
            } catch {
                RnIapLog.failure("isEligibleForExternalPurchaseCustomLinkIOS", error: error)
                throw OpenIapException.make(code: .serviceError, message: error.localizedDescription)
            }
        }
    }

    func getExternalPurchaseCustomLinkTokenIOS(tokenType: ExternalPurchaseCustomLinkTokenTypeIOS) throws -> Promise<ExternalPurchaseCustomLinkTokenResultIOS> {
        return Promise.async {
            RnIapLog.payload("getExternalPurchaseCustomLinkTokenIOS", ["tokenType": tokenType.stringValue])
            do {
                // Convert Nitro enum to OpenIAP enum
                guard let openIapTokenType = OpenIAP.ExternalPurchaseCustomLinkTokenTypeIOS(rawValue: tokenType.stringValue) else {
                    throw OpenIapException.make(code: .developerError, message: "Invalid token type: \(tokenType.stringValue)")
                }
                let result = try await self.runConnectedOperation {
                    try await OpenIapModule.shared.getExternalPurchaseCustomLinkTokenIOS(openIapTokenType)
                }
                let nitroResult = ExternalPurchaseCustomLinkTokenResultIOS(
                    error: RnIapHelper.wrapString(result.error),
                    token: RnIapHelper.wrapString(result.token)
                )
                var encoded = RnIapHelper.sanitizeDictionary(OpenIapSerialization.encode(result))
                if encoded["token"] != nil {
                    encoded["token"] = "<token>"
                }
                RnIapLog.result("getExternalPurchaseCustomLinkTokenIOS", encoded)
                return nitroResult
            } catch let purchaseError as PurchaseError {
                RnIapLog.failure("getExternalPurchaseCustomLinkTokenIOS", error: purchaseError)
                throw OpenIapException.from(purchaseError)
            } catch let connectionError as OpenIapException {
                RnIapLog.failure("getExternalPurchaseCustomLinkTokenIOS", error: connectionError)
                throw connectionError
            } catch {
                RnIapLog.failure("getExternalPurchaseCustomLinkTokenIOS", error: error)
                throw OpenIapException.make(code: .serviceError, message: error.localizedDescription)
            }
        }
    }

    func showExternalPurchaseCustomLinkNoticeIOS(noticeType: ExternalPurchaseCustomLinkNoticeTypeIOS) throws -> Promise<ExternalPurchaseCustomLinkNoticeResultIOS> {
        return Promise.async {
            RnIapLog.payload("showExternalPurchaseCustomLinkNoticeIOS", ["noticeType": noticeType.stringValue])
            do {
                // 'unspecified' exists only for Nitro's 2+ value rule; treat it as 'browser'.
                let openIapNoticeType: OpenIAP.ExternalPurchaseCustomLinkNoticeTypeIOS
                if noticeType == .unspecified {
                    RnIapLog.warn("showExternalPurchaseCustomLinkNoticeIOS received 'unspecified' noticeType, defaulting to 'browser'.")
                    openIapNoticeType = .browser
                } else if let convertedType = OpenIAP.ExternalPurchaseCustomLinkNoticeTypeIOS(rawValue: noticeType.stringValue) {
                    openIapNoticeType = convertedType
                } else {
                    throw OpenIapException.make(code: .developerError, message: "Invalid notice type: \(noticeType.stringValue). Must be 'browser'")
                }
                let result = try await self.runConnectedOperation {
                    try await OpenIapModule.shared.showExternalPurchaseCustomLinkNoticeIOS(openIapNoticeType)
                }
                let nitroResult = ExternalPurchaseCustomLinkNoticeResultIOS(
                    continued: result.continued,
                    error: RnIapHelper.wrapString(result.error)
                )
                RnIapLog.result("showExternalPurchaseCustomLinkNoticeIOS", result)
                return nitroResult
            } catch let purchaseError as PurchaseError {
                RnIapLog.failure("showExternalPurchaseCustomLinkNoticeIOS", error: purchaseError)
                throw OpenIapException.from(purchaseError)
            } catch let connectionError as OpenIapException {
                RnIapLog.failure("showExternalPurchaseCustomLinkNoticeIOS", error: connectionError)
                throw connectionError
            } catch {
                RnIapLog.failure("showExternalPurchaseCustomLinkNoticeIOS", error: error)
                throw OpenIapException.make(code: .serviceError, message: error.localizedDescription)
            }
        }
    }
}
