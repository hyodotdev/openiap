import Foundation
#if canImport(FlutterMacOS)
import FlutterMacOS
#else
import Flutter
#endif
// StoreKit is not directly used; relying on OpenIAP
import OpenIAP

@available(iOS 15.0, macOS 14.0, tvOS 15.0, *)
public class FlutterInappPurchasePlugin: NSObject, FlutterPlugin {
    private static let TAG = "[FlutterInappPurchase]"
    private var channel: FlutterMethodChannel?
    // OpenIAP listener tokens
    private var purchaseUpdatedToken: OpenIAP.Subscription?
    private var purchaseErrorToken: OpenIAP.Subscription?
    private var promotedProductToken: OpenIAP.Subscription?
    private var subscriptionBillingIssueToken: OpenIAP.Subscription?
    private var purchaseUpdatedListenerOptions = PurchaseUpdatedListenerOptions()
    
    // Override local catalog with canonical OpenIAP messages
    private func defaultMessage(for code: ErrorCode) -> String {
        PurchaseError.defaultMessage(for: code)
    }

    private func defaultMessage(for rawCode: String) -> String {
        PurchaseError.defaultMessage(for: rawCode)
    }

    /// Preserve the canonical OpenIAP error payload across Flutter's
    /// `PlatformException.details` bridge. A bare String is interpreted by the
    /// Dart side as a debug message, so product diagnostics must stay keyed.
    private func purchaseErrorDetails(
        _ error: PurchaseError,
        fallbackProductId: String? = nil
    ) -> [String: Any] {
        var details = OpenIapSerialization.encode(error)
        if details["productId"] == nil, let fallbackProductId {
            details["productId"] = fallbackProductId
        }
        return details
    }

    private func flutterError(
        from error: PurchaseError,
        fallbackProductId: String? = nil
    ) -> FlutterError {
        FlutterError(
            code: error.code.rawValue,
            message: error.message,
            details: purchaseErrorDetails(error, fallbackProductId: fallbackProductId)
        )
    }

    private func resolveTransactionId(from payload: [String: Any]) -> String? {
        guard let transactionId = payload["transactionId"] as? String,
              !transactionId.isEmpty else {
            return nil
        }
        return transactionId
    }
    
    public static func register(with registrar: FlutterPluginRegistrar) {
        FlutterIapLog.debug("Swift register called")
        #if canImport(FlutterMacOS)
        let channel = FlutterMethodChannel(name: "flutter_inapp", binaryMessenger: registrar.messenger)
        #else
        let channel = FlutterMethodChannel(name: "flutter_inapp", binaryMessenger: registrar.messenger())
        #endif
        let instance = FlutterInappPurchasePlugin()
        registrar.addMethodCallDelegate(instance, channel: channel)
        instance.channel = channel
        // Listeners attach in initConnection, once Dart can receive events;
        // packages/apple holds a promoted product until then.
    }

    /// A destroyed engine must not keep listeners that swallow later events.
    public func detachFromEngine(for registrar: FlutterPluginRegistrar) {
        removeOpenIapListeners()
        channel = nil
    }
    
    public func handle(_ call: FlutterMethodCall, result: @escaping FlutterResult) {
        Task { @MainActor [weak self] in
            guard let self = self else { return }
            self.handleOnMain(call, result: result)
        }
    }

    @MainActor
    private func handleOnMain(_ call: FlutterMethodCall, result: @escaping FlutterResult) {
        FlutterIapLog.debug("Swift handle called with method: \(call.method)")
        
        switch call.method {
        case "canMakePaymentsIOS":
            canMakePaymentsIOS(result: result)

        case "initConnection":
            initConnection(result: result)
            
        case "endConnection":
            endConnection(result: result)

        case "setPurchaseUpdatedListenerOptions":
            setPurchaseUpdatedListenerOptions(call: call, result: result)
            
        case "fetchProducts":
            // OpenIAP-compliant: accepts { skus: [String], type: 'inapp'|'subs'|'all' }
            if let args = call.arguments as? [String: Any] {
                fetchProducts(params: args, result: result)
            } else if let skus = call.arguments as? [String] {
                let params: [String: Any] = ["skus": skus, "type": "all"]
                fetchProducts(params: params, result: result)
            } else {
                let code: ErrorCode = .developerError
                result(FlutterError(code: code.rawValue, message: "Invalid params for fetchProducts", details: nil))
            }
            
        case "getAvailableItems":
            if let args = call.arguments as? [String: Any] {
                let onlyIncludeActiveItems = args["onlyIncludeActiveItemsIOS"] as? Bool ?? true
                let alsoPublishToEventListener = args["alsoPublishToEventListenerIOS"] as? Bool ?? false
                getAvailableItems(
                    result: result,
                    onlyIncludeActiveItems: onlyIncludeActiveItems,
                    alsoPublishToEventListener: alsoPublishToEventListener
                )
            } else {
                getAvailableItems(result: result)
            }

        case "hasActiveSubscriptions":
            let ids = (call.arguments as? [String: Any])?["subscriptionIds"] as? [String]
            Task {
                do {
                    let active = try await OpenIapModule.shared.hasActiveSubscriptions(ids)
                    await MainActor.run { result(active) }
                } catch let error as PurchaseError {
                    await MainActor.run { result(self.flutterError(from: error)) }
                } catch {
                    await MainActor.run { result(FlutterError(code: ErrorCode.serviceError.rawValue, message: error.localizedDescription, details: nil)) }
                }
            }

        case "getActiveSubscriptions":
            if let subscriptionIds = call.arguments as? [String] {
                getActiveSubscriptions(subscriptionIds: subscriptionIds, result: result)
            } else {
                getActiveSubscriptions(subscriptionIds: nil, result: result)
            }
            
        case "requestPurchase":
            // OpenIAP requestPurchase expects structured props
            if let args = call.arguments as? [String: Any] {
                requestPurchase(args: args, result: result)
            } else {
                let code: ErrorCode = .developerError
                result(FlutterError(code: code.rawValue, message: "Invalid params for requestPurchase", details: nil))
            }
            
        case "finishTransaction":
            FlutterIapLog.payload("finishTransaction", payload: call.arguments)

            if let args = call.arguments as? [String: Any] {
                if let purchasePayload = args["purchase"] as? [String: Any] {
                    let isConsumable = args["isConsumable"] as? Bool
                    finishTransaction(purchaseDict: purchasePayload, isConsumable: isConsumable, result: result)
                    return
                }
                if let id = resolveTransactionId(from: args) {
                    FlutterIapLog.debug("finishTransaction extracted transactionId: \(id)")
                    finishTransaction(transactionId: id, result: result)
                    return
                }
            } else if let id = call.arguments as? String {
                FlutterIapLog.debug("finishTransaction using direct transactionId: \(id)")
                finishTransaction(transactionId: id, result: result)
                return
            }

            FlutterIapLog.error("finishTransaction called without transaction info")
            let code: ErrorCode = .developerError
            result(FlutterError(code: code.rawValue, message: "transactionId required", details: nil))
            
        // Internal to the Dart first-purchase notice; not app API.
        case "claimFirstPurchaseNotice":
            result(OpenIapFirstPurchaseNotice.claim())

        case "getStorefront":
            getStorefront(result: result)

        case "getPendingTransactionsIOS":
            getPendingTransactionsIOS(result: result)

        case "getAllTransactionsIOS":
            getAllTransactionsIOS(result: result)

        case "clearTransactionIOS":
            clearTransactionIOS(result: result)

        case "openRedeemOfferCode":
            openRedeemOfferCode(result: result)

        case "isExternalPurchaseLinkAvailable":
            isExternalPurchaseLinkAvailable(result: result)

        case "openExternalPurchaseLink":
            openExternalPurchaseLink(arguments: call.arguments, result: result)

        case "beginRefundRequestIOS":
            if let args = call.arguments as? [String: Any],
               let sku = args["sku"] as? String {
                beginRefundRequestIOS(sku: sku, result: result)
            } else if let sku = call.arguments as? String {
                beginRefundRequestIOS(sku: sku, result: result)
            } else {
                let code: ErrorCode = .developerError
                result(FlutterError(code: code.rawValue, message: "sku required", details: nil))
            }
            
        case "getPromotedProductIOS":
            getPromotedProductIOS(result: result)
            
        case "showManageSubscriptionsIOS":
            showManageSubscriptionsIOS(result: result)

        case "deepLinkToSubscriptions":
            deepLinkToSubscriptions(result: result)

        case "isEligibleForIntroOfferIOS":
            if let args = call.arguments as? [String: Any],
               let groupId = args["productId"] as? String {
                isEligibleForIntroOfferIOS(groupId: groupId, result: result)
            } else {
                let code: ErrorCode = .developerError
                result(FlutterError(code: code.rawValue, message: "productId required", details: nil))
            }

        case "currentEntitlementIOS":
            if let args = call.arguments as? [String: Any],
               let sku = args["sku"] as? String {
                currentEntitlementIOS(sku: sku, result: result)
            } else if let sku = call.arguments as? String {
                currentEntitlementIOS(sku: sku, result: result)
            } else {
                let code: ErrorCode = .developerError
                result(FlutterError(code: code.rawValue, message: "sku required", details: nil))
            }

        case "latestTransactionIOS":
            if let args = call.arguments as? [String: Any],
               let sku = args["sku"] as? String {
                latestTransactionIOS(sku: sku, result: result)
            } else if let sku = call.arguments as? String {
                latestTransactionIOS(sku: sku, result: result)
            } else {
                let code: ErrorCode = .developerError
                result(FlutterError(code: code.rawValue, message: "sku required", details: nil))
            }

        case "isTransactionVerifiedIOS":
            if let args = call.arguments as? [String: Any],
               let sku = args["sku"] as? String {
                isTransactionVerifiedIOS(sku: sku, result: result)
            } else if let sku = call.arguments as? String {
                isTransactionVerifiedIOS(sku: sku, result: result)
            } else {
                let code: ErrorCode = .developerError
                result(FlutterError(code: code.rawValue, message: "sku required", details: nil))
            }

        case "getTransactionJwsIOS":
            if let args = call.arguments as? [String: Any],
               let sku = args["sku"] as? String {
                getTransactionJwsIOS(sku: sku, result: result)
            } else if let sku = call.arguments as? String {
                getTransactionJwsIOS(sku: sku, result: result)
            } else {
                let code: ErrorCode = .developerError
                result(FlutterError(code: code.rawValue, message: "sku required", details: nil))
            }

        case "getReceiptDataIOS":
            getReceiptDataIOS(result: result)

        case "verifyAppOwnership":
            Task {
                do {
                    let options = try OpenIapSerialization.decode(object: call.arguments ?? [:], as: VerifyAppOwnershipProps.self)
                    let ownership = try await OpenIapModule.shared.verifyAppOwnership(options)
                    await MainActor.run { result(OpenIapSerialization.encode(ownership)) }
                } catch is DecodingError {
                    await MainActor.run { result(FlutterError(code: ErrorCode.developerError.rawValue, message: "Invalid app ownership options", details: nil)) }
                } catch let error as PurchaseError {
                    await MainActor.run { result(self.flutterError(from: error)) }
                } catch {
                    await MainActor.run { result(FlutterError(code: ErrorCode.serviceError.rawValue, message: error.localizedDescription, details: nil)) }
                }
            }

        case "getAppTransactionIOS":
            if #available(iOS 16.0, macOS 14.0, tvOS 16.0, *) {
                getAppTransactionIOS(result: result)
            } else {
                let code: ErrorCode = .featureNotSupported
                result(FlutterError(code: code.rawValue, message: "getAppTransactionIOS requires iOS 16.0+", details: nil))
            }

        case "restorePurchases":
            Task {
                do {
                    try await OpenIapModule.shared.restorePurchases()
                    await MainActor.run { result(true) }
                } catch let error as PurchaseError {
                    await MainActor.run { result(self.flutterError(from: error)) }
                } catch {
                    await MainActor.run { result(FlutterError(code: ErrorCode.syncError.rawValue, message: error.localizedDescription, details: nil)) }
                }
            }

        case "syncIOS":
            syncIOS(result: result)

        case "subscriptionStatusIOS":
            if let args = call.arguments as? [String: Any],
               let sku = args["sku"] as? String {
                subscriptionStatusIOS(sku: sku, result: result)
            } else if let sku = call.arguments as? String {
                subscriptionStatusIOS(sku: sku, result: result)
            } else {
                let code: ErrorCode = .developerError
                result(FlutterError(code: code.rawValue, message: "sku required", details: nil))
            }

        case "verifyPurchase":
            guard let args = call.arguments as? [String: Any] else {
                let code: ErrorCode = .developerError
                result(FlutterError(code: code.rawValue, message: "arguments required", details: nil))
                return
            }
            let sku = (args["apple"] as? [String: Any])?["sku"] as? String
            guard let sku, !sku.isEmpty else {
                let code: ErrorCode = .developerError
                result(FlutterError(code: code.rawValue, message: "apple.sku required", details: nil))
                return
            }
            verifyPurchase(productId: sku, result: result)

        case "canPresentExternalPurchaseNoticeIOS":
            if #available(iOS 17.4, macOS 14.4, tvOS 17.4, *) {
                canPresentExternalPurchaseNoticeIOS(result: result)
            } else {
                let code: ErrorCode = .featureNotSupported
                result(FlutterError(code: code.rawValue, message: "External purchase notice requires iOS 17.4+, macOS 14.4+, or tvOS 17.4+", details: nil))
            }

        case "presentExternalPurchaseNoticeSheetIOS":
            if #available(iOS 17.4, macOS 14.4, tvOS 17.4, *) {
                presentExternalPurchaseNoticeSheetIOS(result: result)
            } else {
                let code: ErrorCode = .featureNotSupported
                result(FlutterError(code: code.rawValue, message: "External purchase notice requires iOS 17.4+, macOS 14.4+, or tvOS 17.4+", details: nil))
            }

        case "presentExternalPurchaseLinkIOS":
            if #available(iOS 16.0, macOS 14.0, tvOS 16.0, *) {
                if let args = call.arguments as? [String: Any],
                   let url = args["url"] as? String {
                    presentExternalPurchaseLinkIOS(url: url, result: result)
                } else if let url = call.arguments as? String {
                    presentExternalPurchaseLinkIOS(url: url, result: result)
                } else {
                    let code: ErrorCode = .developerError
                    result(FlutterError(code: code.rawValue, message: "url required", details: nil))
                }
            } else {
                let code: ErrorCode = .featureNotSupported
                result(FlutterError(code: code.rawValue, message: "External purchase link requires iOS 16.0+, macOS 14.0+, or tvOS 16.0+", details: nil))
            }

        // MARK: - ExternalPurchaseCustomLink (iOS 18.1+)
        case "isEligibleForExternalPurchaseCustomLinkIOS":
            if #available(iOS 18.1, macOS 15.1, tvOS 18.1, *) {
                isEligibleForExternalPurchaseCustomLinkIOS(result: result)
            } else {
                let code: ErrorCode = .featureNotSupported
                result(FlutterError(code: code.rawValue, message: "ExternalPurchaseCustomLink requires iOS 18.1+, macOS 15.1+, or tvOS 18.1+", details: nil))
            }

        case "getExternalPurchaseCustomLinkTokenIOS":
            if #available(iOS 18.1, macOS 15.1, tvOS 18.1, *) {
                if let args = call.arguments as? [String: Any],
                   let tokenType = args["tokenType"] as? String {
                    getExternalPurchaseCustomLinkTokenIOS(tokenType: tokenType, result: result)
                } else if let tokenType = call.arguments as? String {
                    getExternalPurchaseCustomLinkTokenIOS(tokenType: tokenType, result: result)
                } else {
                    let code: ErrorCode = .developerError
                    result(FlutterError(code: code.rawValue, message: "tokenType is required", details: nil))
                }
            } else {
                let code: ErrorCode = .featureNotSupported
                result(FlutterError(code: code.rawValue, message: "ExternalPurchaseCustomLink requires iOS 18.1+, macOS 15.1+, or tvOS 18.1+", details: nil))
            }

        case "showExternalPurchaseCustomLinkNoticeIOS":
            if #available(iOS 18.1, macOS 15.1, tvOS 18.1, *) {
                if let args = call.arguments as? [String: Any],
                   let noticeType = args["noticeType"] as? String {
                    showExternalPurchaseCustomLinkNoticeIOS(noticeType: noticeType, result: result)
                } else if let noticeType = call.arguments as? String {
                    showExternalPurchaseCustomLinkNoticeIOS(noticeType: noticeType, result: result)
                } else {
                    let code: ErrorCode = .developerError
                    result(FlutterError(code: code.rawValue, message: "noticeType required ('browser')", details: nil))
                }
            } else {
                let code: ErrorCode = .featureNotSupported
                result(FlutterError(code: code.rawValue, message: "ExternalPurchaseCustomLink requires iOS 18.1+, macOS 15.1+, or tvOS 18.1+", details: nil))
            }

        case "verifyPurchaseWithProvider":
            guard let args = call.arguments as? [String: Any],
                  let providerStr = args["provider"] as? String else {
                let code: ErrorCode = .developerError
                result(FlutterError(code: code.rawValue, message: "provider required", details: nil))
                return
            }
            verifyPurchaseWithProvider(args: args, provider: providerStr, result: result)

        default:
            result(FlutterMethodNotImplemented)
        }
    }
    
    // MARK: - Connection Management
    
    private func initConnection(result: @escaping FlutterResult) {
        FlutterIapLog.debug("initConnection called")
        // Ensure listeners are set before initializing connection (Expo-style)
        setupOpenIapListeners()
        Task { @MainActor in
            do {
                let connected = try await OpenIapModule.shared.initConnection()
                result(connected)
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("initConnection", error: purchaseError)
                result(flutterError(from: purchaseError))
            } catch {
                FlutterIapLog.failure("initConnection", error: error)
                let code: ErrorCode = .initConnection
                result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: error.localizedDescription))
            }
        }
    }
    
    private func endConnection(result: @escaping FlutterResult) {
        FlutterIapLog.debug("endConnection called")
        Task { @MainActor in
            do {
                let disconnected = try await OpenIapModule.shared.endConnection()
                if disconnected { removeOpenIapListeners() }
                result(disconnected)
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("endConnection", error: purchaseError)
                result(flutterError(from: purchaseError))
            } catch {
                FlutterIapLog.failure("endConnection", error: error)
                let code: ErrorCode = .serviceError
                result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: error.localizedDescription))
            }
        }
    }

    // MARK: - OpenIAP Listeners
    private func setupOpenIapListeners() {
        FlutterIapLog.debug("Setting up OpenIAP listeners")

        attachPurchaseUpdatedListener()

        if purchaseErrorToken == nil {
            purchaseErrorToken = OpenIapModule.shared.purchaseErrorListener { [weak self] error in
                Task { @MainActor in
                    guard let self else { return }
                    FlutterIapLog.debug("purchaseErrorListener fired")
                    let compacted = self.purchaseErrorDetails(error)
                    if let jsonString = FlutterIapHelper.jsonString(from: compacted) {
                        self.channel?.invokeMethod("purchase-error", arguments: jsonString)
                    }
                }
            }
        }
        
        if promotedProductToken == nil {
            promotedProductToken = OpenIapModule.shared.promotedProductListenerIOS { [weak self] productId in
                Task { @MainActor in
                    guard let self = self else { return }
                    FlutterIapLog.debug("promotedProductListenerIOS fired for: \(productId)")
                    // Emit event that Dart expects: name 'iap-promoted-product' with String payload
                    self.channel?.invokeMethod("iap-promoted-product", arguments: productId)
                }
            }
        }

        if subscriptionBillingIssueToken == nil {
            subscriptionBillingIssueToken = OpenIapModule.shared.subscriptionBillingIssueListener { [weak self] purchase in
                Task { @MainActor in
                    guard let self else { return }
                    FlutterIapLog.debug("subscriptionBillingIssueListener fired for \(purchase.productId)")
                    let payload = FlutterIapHelper.sanitizeDictionary(OpenIapSerialization.purchase(purchase))
                    if let jsonString = FlutterIapHelper.jsonString(from: payload) {
                        self.channel?.invokeMethod("subscription-billing-issue", arguments: jsonString)
                    }
                }
            }
        }
    }

    private func setPurchaseUpdatedListenerOptions(call: FlutterMethodCall, result: @escaping FlutterResult) {
        let args = call.arguments as? [String: Any]
        purchaseUpdatedListenerOptions = PurchaseUpdatedListenerOptions(
            dedupeTransactionIOS:
                args?["dedupeTransactionIOS"] as? Bool
        )
        if let token = purchaseUpdatedToken {
            OpenIapModule.shared.removeListener(token)
            purchaseUpdatedToken = nil
        }
        attachPurchaseUpdatedListener()
        result(nil)
    }

    private func attachPurchaseUpdatedListener() {
        guard purchaseUpdatedToken == nil else { return }
        purchaseUpdatedToken = OpenIapModule.shared.purchaseUpdatedListener({ [weak self] purchase in
            self?.emitPurchaseUpdated(purchase, method: "purchase-updated")
        }, options: purchaseUpdatedListenerOptions)
    }

    private func removeOpenIapListeners() {
        if let token = purchaseUpdatedToken { OpenIapModule.shared.removeListener(token) }
        if let token = purchaseErrorToken { OpenIapModule.shared.removeListener(token) }
        if let token = promotedProductToken { OpenIapModule.shared.removeListener(token) }
        if let token = subscriptionBillingIssueToken { OpenIapModule.shared.removeListener(token) }
        purchaseUpdatedToken = nil
        purchaseErrorToken = nil
        promotedProductToken = nil
        subscriptionBillingIssueToken = nil
    }

    private func emitPurchaseUpdated(_ purchase: Purchase, method: String) {
        Task { @MainActor in
            FlutterIapLog.debug("\(method) fired for \(purchase.productId)")
            let payload = FlutterIapHelper.sanitizeDictionary(OpenIapSerialization.purchase(purchase))
            if let jsonString = FlutterIapHelper.jsonString(from: payload) {
                self.channel?.invokeMethod(method, arguments: jsonString)
            }
        }
    }
    
    // All transaction event handling is routed via OpenIapModule listeners
    
    // No direct StoreKit transaction state evaluation; handled by OpenIAP
    
    enum StoreError: Error {
        case verificationFailed
        case productNotFound
        case purchaseFailed
    }
    
    // MARK: - Product Loading
    
    private func fetchProducts(params: [String: Any], result: @escaping FlutterResult) {
        FlutterIapLog.payload("fetchProducts", payload: params)
        Task { @MainActor in
            do {
                let request = try FlutterIapHelper.decodeProductRequest(from: params)
                let products = try await OpenIapModule.shared.fetchProducts(request)
                let serialized = FlutterIapHelper.sanitizeArray(
                    OpenIapSerialization.products(products, logger: { FlutterIapLog.debug($0) })
                )
                FlutterIapLog.result("fetchProducts", value: serialized)
                result(serialized)
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("fetchProducts", error: purchaseError)
                result(flutterError(from: purchaseError))
            } catch {
                FlutterIapLog.failure("fetchProducts", error: error)
                let code: ErrorCode = .queryProduct
                result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: error.localizedDescription))
            }
        }
    }

    // MARK: - Available Items
    
    private func getAvailableItems(
        result: @escaping FlutterResult,
        onlyIncludeActiveItems: Bool = true,
        alsoPublishToEventListener: Bool = false
    ) {
        FlutterIapLog.debug("getAvailableItems called (onlyActive: \(onlyIncludeActiveItems), alsoPublish: \(alsoPublishToEventListener))")
        Task { @MainActor in
            do {
                let opts = try FlutterIapHelper.decodePurchaseOptions(
                    alsoPublish: alsoPublishToEventListener,
                    onlyIncludeActive: onlyIncludeActiveItems
                )
                let purchases = try await OpenIapModule.shared.getAvailablePurchases(opts)
                let serialized = FlutterIapHelper.sanitizeArray(try FlutterIapHelper.purchasesRequired(purchases))
                FlutterIapLog.result("getAvailableItems", value: serialized)
                await MainActor.run { result(serialized) }
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("getAvailableItems", error: purchaseError)
                result(flutterError(from: purchaseError))
            } catch {
                FlutterIapLog.failure("getAvailableItems", error: error)
                await MainActor.run {
                    let code: ErrorCode = .serviceError
                    result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: error.localizedDescription))
                }
            }
        }
    }

    private func getActiveSubscriptions(
        subscriptionIds: [String]?,
        result: @escaping FlutterResult
    ) {
        FlutterIapLog.debug("getActiveSubscriptions called with subscriptionIds: \(String(describing: subscriptionIds))")
        Task { @MainActor in
            do {
                let subscriptions = try await OpenIapModule.shared.getActiveSubscriptions(subscriptionIds)
                let serialized = try subscriptions.map { try FlutterIapHelper.encodeRequired($0) }
                let sanitized = FlutterIapHelper.sanitizeArray(serialized)
                FlutterIapLog.result("getActiveSubscriptions", value: sanitized)
                await MainActor.run { result(sanitized) }
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("getActiveSubscriptions", error: purchaseError)
                result(flutterError(from: purchaseError))
            } catch {
                FlutterIapLog.failure("getActiveSubscriptions", error: error)
                await MainActor.run {
                    let code: ErrorCode = .serviceError
                    result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: error.localizedDescription))
                }
            }
        }
    }
    
    // MARK: - Purchase
    private func requestPurchase(args: [String: Any], result: @escaping FlutterResult) {
        let sku = args["sku"] as? String
        guard let sku else {
            let code: ErrorCode = .developerError
            result(FlutterError(code: code.rawValue, message: "sku required", details: nil))
            return
        }
        FlutterIapLog.payload("requestPurchase", payload: args)

        Task { @MainActor in
            do {
                let props = try FlutterIapHelper.decodeRequestPurchaseProps(from: args)
                _ = try await OpenIapModule.shared.requestPurchase(props)
                FlutterIapLog.info("requestPurchase dispatched successfully for sku \(sku)")
                result(nil)
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("requestPurchase", error: purchaseError)
                result(flutterError(from: purchaseError, fallbackProductId: sku))
            } catch {
                FlutterIapLog.failure("requestPurchase", error: error)
                let code: ErrorCode = .purchaseError
                result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: error.localizedDescription))
            }
        }
    }
    
    // MARK: - Transaction Management
    
    private func finishTransaction(purchaseDict: [String: Any], isConsumable: Bool?, result: @escaping FlutterResult) {
        func fallbackTransactionId() -> String? {
            guard OpenIapModule.shared.storeId == StoreIds.Apple,
                  purchaseDict["store"] == nil || purchaseDict["store"] as? String == "apple",
                  purchaseDict["storeId"] == nil || purchaseDict["storeId"] as? String == StoreIds.Apple else {
                return nil
            }
            return resolveTransactionId(from: purchaseDict)
        }

        FlutterIapLog.payload("finishTransaction", payload: [
            "purchase": purchaseDict,
            "isConsumable": isConsumable as Any
        ])
        Task { @MainActor in
            let purchase: PurchaseInput
            do {
                purchase = try FlutterIapHelper.decodePurchaseInput(from: purchaseDict)
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("finishTransactionDecode", error: purchaseError)
                if let transactionId = fallbackTransactionId() {
                    finishTransaction(transactionId: transactionId, result: result)
                    return
                }
                result(flutterError(from: purchaseError, fallbackProductId: purchaseDict["productId"] as? String))
                return
            } catch {
                FlutterIapLog.failure("finishTransactionDecode", error: error)
                if let transactionId = fallbackTransactionId() {
                    finishTransaction(transactionId: transactionId, result: result)
                    return
                }
                let code: ErrorCode = .serviceError
                result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: error.localizedDescription))
                return
            }

            do {
                try await OpenIapModule.shared.finishTransaction(purchase: purchase, isConsumable: isConsumable)
                FlutterIapLog.result("finishTransaction", value: true)
                result(nil)
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("finishTransaction", error: purchaseError)
                result(flutterError(from: purchaseError, fallbackProductId: purchaseDict["productId"] as? String))
            } catch {
                FlutterIapLog.failure("finishTransaction", error: error)
                let code: ErrorCode = .serviceError
                result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: error.localizedDescription))
            }
        }
    }

    private func finishTransaction(transactionId: String, result: @escaping FlutterResult) {
        FlutterIapLog.debug("finishTransaction fallback with transactionId: \(transactionId)")
        Task { @MainActor in
            do {
                let fallback = try FlutterIapHelper.fallbackPurchaseInput(for: transactionId)
                try await OpenIapModule.shared.finishTransaction(purchase: fallback, isConsumable: nil)
                result(nil)
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("finishTransactionFallback", error: purchaseError)
                result(flutterError(from: purchaseError))
            } catch {
                FlutterIapLog.failure("finishTransactionFallback", error: error)
                let code: ErrorCode = .serviceError
                result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: error.localizedDescription))
            }
        }
    }
    
    // MARK: - Additional iOS Features

    // (Moved below iOS-specific features section to align with Expo ordering)
    private func openRedeemOfferCode(result: @escaping FlutterResult) {
        FlutterIapLog.debug("openRedeemOfferCode called")
        Task { @MainActor in
            do {
                guard let purchase = try await OpenIapModule.shared.openRedeemOfferCode() else {
                    FlutterIapLog.result("openRedeemOfferCode", value: nil)
                    result(nil)
                    return
                }
                let payload = FlutterIapHelper.sanitizeDictionary(OpenIapSerialization.encode(purchase))
                FlutterIapLog.result("openRedeemOfferCode", value: payload)
                result(payload)
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("openRedeemOfferCode", error: purchaseError)
                result(flutterError(from: purchaseError))
            } catch {
                await MainActor.run {
                    let code: ErrorCode = .serviceError
                    result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: nil))
                }
            }
        }
    }
    
    private func isExternalPurchaseLinkAvailable(result: @escaping FlutterResult) {
        FlutterIapLog.debug("isExternalPurchaseLinkAvailable called")
        Task { @MainActor in
            do {
                let available = try await OpenIapModule.shared.isExternalPurchaseLinkAvailable()
                FlutterIapLog.result("isExternalPurchaseLinkAvailable", value: available)
                result(available)
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("isExternalPurchaseLinkAvailable", error: purchaseError)
                result(flutterError(from: purchaseError))
            } catch {
                FlutterIapLog.failure("isExternalPurchaseLinkAvailable", error: error)
                let code: ErrorCode = .serviceError
                result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: error.localizedDescription))
            }
        }
    }

    private func openExternalPurchaseLink(arguments: Any?, result: @escaping FlutterResult) {
        FlutterIapLog.debug("openExternalPurchaseLink called")
        Task { @MainActor in
            do {
                let request = try OpenIapSerialization.decode(object: arguments ?? [:], as: ExternalPurchaseLinkRequest.self)
                let res = try await OpenIapModule.shared.openExternalPurchaseLink(request)
                let payload = FlutterIapHelper.sanitizeDictionary(OpenIapSerialization.encode(res))
                FlutterIapLog.result("openExternalPurchaseLink", value: payload)
                result(payload)
            } catch is DecodingError {
                let code: ErrorCode = .developerError
                result(FlutterError(code: code.rawValue, message: "Invalid external purchase link request", details: nil))
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("openExternalPurchaseLink", error: purchaseError)
                result(flutterError(from: purchaseError))
            } catch {
                FlutterIapLog.failure("openExternalPurchaseLink", error: error)
                let code: ErrorCode = .serviceError
                result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: error.localizedDescription))
            }
        }
    }

    private func beginRefundRequestIOS(sku: String, result: @escaping FlutterResult) {
        FlutterIapLog.debug("beginRefundRequestIOS called for sku=\(sku)")
        Task { @MainActor in
            do {
                let status = try await OpenIapModule.shared.beginRefundRequestIOS(sku: sku)
                FlutterIapLog.result("beginRefundRequestIOS", value: status ?? "nil")
                result(status)
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("beginRefundRequestIOS", error: purchaseError)
                result(flutterError(from: purchaseError, fallbackProductId: sku))
            } catch {
                FlutterIapLog.failure("beginRefundRequestIOS", error: error)
                let code: ErrorCode = .serviceError
                result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: error.localizedDescription))
            }
        }
    }

    @available(iOS 15.0, macOS 14.0, tvOS 15.0, *)
    private func showManageSubscriptionsIOS(result: @escaping FlutterResult) {
        FlutterIapLog.debug("showManageSubscriptionsIOS called")
        Task { @MainActor in
            do {
                let purchases = try await OpenIapModule.shared.showManageSubscriptionsIOS()
                let serialized = try purchases.map { try FlutterIapHelper.encodeRequired($0) }
                let sanitized = FlutterIapHelper.sanitizeArray(serialized)
                FlutterIapLog.result("showManageSubscriptionsIOS", value: sanitized)
                result(sanitized)
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("showManageSubscriptionsIOS", error: purchaseError)
                result(flutterError(from: purchaseError))
            } catch {
                await MainActor.run {
                    let code: ErrorCode = .activityUnavailable
                    result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: nil))
                }
            }
        }
    }

    @available(iOS 15.0, macOS 14.0, tvOS 15.0, *)
    private func deepLinkToSubscriptions(result: @escaping FlutterResult) {
        FlutterIapLog.debug("deepLinkToSubscriptions called")
        Task { @MainActor in
            do {
                try await OpenIapModule.shared.deepLinkToSubscriptions(nil)
                FlutterIapLog.result("deepLinkToSubscriptions", value: true)
                result(nil)
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("deepLinkToSubscriptions", error: purchaseError)
                result(flutterError(from: purchaseError))
            } catch {
                FlutterIapLog.failure("deepLinkToSubscriptions", error: error)
                let code: ErrorCode = .activityUnavailable
                result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: error.localizedDescription))
            }
        }
    }

    private func getPromotedProductIOS(result: @escaping FlutterResult) {
        Task { @MainActor in
            do {
                if let promoted = try await OpenIapModule.shared.getPromotedProductIOS() {
                    let serialized = FlutterIapHelper.sanitizeDictionary(OpenIapSerialization.encode(promoted))
                    FlutterIapLog.result("getPromotedProductIOS", value: serialized)
                    result(serialized)
                } else {
                    FlutterIapLog.info("No promoted product available")
                    result(nil)
                }
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("getPromotedProductIOS", error: purchaseError)
                result(flutterError(from: purchaseError))
            } catch {
                await MainActor.run {
                    let code: ErrorCode = .serviceError
                    result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: nil))
                }
            }
        }
    }
    
    private func getStorefront(result: @escaping FlutterResult) {
        FlutterIapLog.debug("getStorefront called")
        Task { @MainActor in
            do {
                let code = try await OpenIapModule.shared.getStorefront()
                FlutterIapLog.result("getStorefront", value: code)
                result(code)
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("getStorefront", error: purchaseError)
                result(flutterError(from: purchaseError))
            } catch {
                await MainActor.run {
                    let code: ErrorCode = .serviceError
                    result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: nil))
                }
            }
        }
    }

    private func getPendingTransactionsIOS(result: @escaping FlutterResult) {
        Task { @MainActor in
            do {
                let pending = try await OpenIapModule.shared.getPendingTransactionsIOS()
                let purchases = pending.map { Purchase.purchaseIos($0) }
                let serialized = FlutterIapHelper.sanitizeArray(try FlutterIapHelper.purchasesRequired(purchases))
                FlutterIapLog.result("getPendingTransactionsIOS", value: serialized)
                result(serialized)
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("getPendingTransactionsIOS", error: purchaseError)
                result(flutterError(from: purchaseError))
            } catch {
                await MainActor.run {
                    let code: ErrorCode = .serviceError
                    result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: nil))
                }
            }
        }
    }
    
    private func getAllTransactionsIOS(result: @escaping FlutterResult) {
        Task { @MainActor in
            do {
                let all = try await OpenIapModule.shared.getAllTransactionsIOS()
                let purchases = all.map { Purchase.purchaseIos($0) }
                let serialized = FlutterIapHelper.sanitizeArray(try FlutterIapHelper.purchasesRequired(purchases))
                FlutterIapLog.result("getAllTransactionsIOS", value: serialized)
                result(serialized)
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("getAllTransactionsIOS", error: purchaseError)
                result(flutterError(from: purchaseError))
            } catch {
                await MainActor.run {
                    let code: ErrorCode = .serviceError
                    result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: nil))
                }
            }
        }
    }

    private func clearTransactionIOS(result: @escaping FlutterResult) {
        FlutterIapLog.debug("clearTransactionIOS called")
        Task { @MainActor in
            do {
                let cleared = try await OpenIapModule.shared.clearTransactionIOS()
                FlutterIapLog.result("clearTransactionIOS", value: cleared)
                result(cleared)
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("clearTransactionIOS", error: purchaseError)
                result(flutterError(from: purchaseError))
            } catch {
                await MainActor.run {
                    let code: ErrorCode = .serviceError
                    result(FlutterError(code: code.rawValue, message: error.localizedDescription, details: nil))
                }
            }
        }
    }

    private func canMakePaymentsIOS(result: @escaping FlutterResult) {
        Task { @MainActor in
            do {
                let canMakePayments = try await OpenIapModule.shared.canMakePaymentsIOS()
                FlutterIapLog.result("canMakePaymentsIOS", value: canMakePayments)
                result(canMakePayments)
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("canMakePaymentsIOS", error: purchaseError)
                result(flutterError(from: purchaseError))
            } catch {
                let code: ErrorCode = .serviceError
                result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: nil))
            }
        }
    }

    private func isEligibleForIntroOfferIOS(groupId: String, result: @escaping FlutterResult) {
        FlutterIapLog.payload("isEligibleForIntroOfferIOS", payload: ["groupID": groupId])
        Task { @MainActor in
            do {
                let eligible = try await OpenIapModule.shared.isEligibleForIntroOfferIOS(groupID: groupId)
                FlutterIapLog.result("isEligibleForIntroOfferIOS", value: eligible)
                result(eligible)
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("isEligibleForIntroOfferIOS", error: purchaseError)
                result(flutterError(from: purchaseError))
            } catch {
                await MainActor.run {
                    let code: ErrorCode = .serviceError
                    result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: nil))
                }
            }
        }
    }

    // MARK: - Purchase Verification (OpenIAP)

    private func verifyPurchase(productId: String, result: @escaping FlutterResult) {
        FlutterIapLog.debug("verifyPurchase called for product: \(productId)")
        Task { @MainActor in
            do {
                let props = VerifyPurchaseProps(
                    apple: VerifyPurchaseAppleOptions(sku: productId)
                )
                let verifyResult = try await OpenIapModule.shared.verifyPurchase(props)
                guard case let .verifyPurchaseResultIos(res) = verifyResult else {
                    let code: ErrorCode = .featureNotSupported
                    result(FlutterError(code: code.rawValue, message: "Expected iOS validation result", details: productId))
                    return
                }
                var payload: [String: Any?] = [
                    "__typename": "VerifyPurchaseResultIOS",
                    "isValid": res.isValid,
                    "receiptData": res.receiptData,
                    "jwsRepresentation": res.jwsRepresentation,
                ]
                if let latest = res.latestTransaction {
                    payload["latestTransaction"] = FlutterIapHelper.sanitizeDictionary(OpenIapSerialization.purchase(latest))
                }
                FlutterIapLog.result("verifyPurchase", value: payload)
                await MainActor.run { result(payload) }
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("verifyPurchase", error: purchaseError)
                result(flutterError(from: purchaseError, fallbackProductId: productId))
            } catch {
                await MainActor.run {
                    let code: ErrorCode = .transactionValidationFailed
                    result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: nil))
                }
            }
        }
    }

    // MARK: - Verify Purchase with Provider (IAPKit)

    private func verifyPurchaseWithProvider(args: [String: Any], provider: String, result: @escaping FlutterResult) {
        FlutterIapLog.debug("verifyPurchaseWithProvider called with provider: \(provider)")
        Task { @MainActor in
            do {
                // Build props dictionary for OpenIAP
                var propsDict: [String: Any] = ["provider": provider]
                if let iapkit = args["iapkit"] as? [String: Any] {
                    var iapkitDict: [String: Any] = [:]
                    if let apiKey = iapkit["apiKey"] as? String {
                        iapkitDict["apiKey"] = apiKey
                    }
                    if let baseUrl = iapkit["baseUrl"] as? String {
                        iapkitDict["baseUrl"] = baseUrl
                    }
                    if let includeClientPayload = iapkit["includeClientPayload"] as? Bool {
                        iapkitDict["includeClientPayload"] = includeClientPayload
                    }
                    if let jws = (iapkit["apple"] as? [String: Any])?["jws"] as? String {
                        iapkitDict["apple"] = ["jws": jws]
                    }
                    if let purchaseToken = (iapkit["google"] as? [String: Any])?["purchaseToken"] as? String {
                        iapkitDict["google"] = ["purchaseToken": purchaseToken]
                    }
                    if let amazon = iapkit["amazon"] as? [String: Any] {
                        guard let rawReceiptId = amazon["receiptId"] as? String else {
                            let code: ErrorCode = .developerError
                            result(FlutterError(code: code.rawValue, message: "iapkit.amazon.receiptId required", details: nil))
                            return
                        }
                        let receiptId = rawReceiptId.trimmingCharacters(in: .whitespacesAndNewlines)
                        guard !receiptId.isEmpty else {
                            let code: ErrorCode = .developerError
                            result(FlutterError(code: code.rawValue, message: "iapkit.amazon.receiptId required", details: nil))
                            return
                        }
                        var amazonDict: [String: Any] = ["receiptId": receiptId]
                        if let sandbox = amazon["sandbox"] as? Bool {
                            amazonDict["sandbox"] = sandbox
                        }
                        if let expectedProductId = amazon["expectedProductId"] as? String {
                            amazonDict["expectedProductId"] = expectedProductId
                        }
                        if let userId = amazon["userId"] as? String {
                            let trimmedUserId = userId.trimmingCharacters(in: .whitespacesAndNewlines)
                            if !trimmedUserId.isEmpty {
                                amazonDict["userId"] = trimmedUserId
                            }
                        }
                        iapkitDict["amazon"] = amazonDict
                    }
                    if let horizon = iapkit["horizon"] as? [String: Any] {
                        iapkitDict["horizon"] = horizon.compactMapValues { $0 is NSNull ? nil : $0 }
                    }
                    propsDict["iapkit"] = iapkitDict
                }

                // Use JSONSerialization + JSONDecoder
                let jsonData = try JSONSerialization.data(withJSONObject: propsDict)
                let props = try JSONDecoder().decode(VerifyPurchaseWithProviderProps.self, from: jsonData)
                let res = try await OpenIapModule.shared.verifyPurchaseWithProvider(props)

                let payload = FlutterIapHelper.sanitizeDictionary(OpenIapSerialization.encode(res))
                FlutterIapLog.result("verifyPurchaseWithProvider", value: payload)
                result(payload)
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("verifyPurchaseWithProvider", error: purchaseError)
                result(flutterError(from: purchaseError))
            } catch {
                await MainActor.run {
                    let code: ErrorCode = .purchaseVerificationFailed
                    result(FlutterError(code: code.rawValue, message: error.localizedDescription, details: nil))
                }
            }
        }
    }

    private func syncIOS(result: @escaping FlutterResult) {
        FlutterIapLog.debug("syncIOS called")
        Task { @MainActor in
            do {
                let success = try await OpenIapModule.shared.syncIOS()
                FlutterIapLog.result("syncIOS", value: success)
                result(success)
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("syncIOS", error: purchaseError)
                result(flutterError(from: purchaseError))
            } catch {
                FlutterIapLog.failure("syncIOS", error: error)
                let code: ErrorCode = .syncError
                result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: error.localizedDescription))
            }
        }
    }

    private func subscriptionStatusIOS(sku: String, result: @escaping FlutterResult) {
        FlutterIapLog.debug("subscriptionStatusIOS called for sku=\(sku)")
        Task { @MainActor in
            do {
                let statuses = try await OpenIapModule.shared.subscriptionStatusIOS(sku: sku)
                let payload = statuses.map {
                    FlutterIapHelper.sanitizeDictionary(OpenIapSerialization.encode($0))
                }
                FlutterIapLog.result("subscriptionStatusIOS", value: payload)
                result(payload)
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("subscriptionStatusIOS", error: purchaseError)
                result(flutterError(from: purchaseError, fallbackProductId: sku))
            } catch {
                FlutterIapLog.failure("subscriptionStatusIOS", error: error)
                let code: ErrorCode = .serviceError
                result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: error.localizedDescription))
            }
        }
    }

    @available(iOS 16.0, macOS 14.0, tvOS 16.0, *)
    private func getAppTransactionIOS(result: @escaping FlutterResult) {
        FlutterIapLog.debug("getAppTransactionIOS called")
        Task { @MainActor in
            do {
                if let tx = try await OpenIapModule.shared.getAppTransactionIOS() {
                    let payload = FlutterIapHelper.sanitizeDictionary(OpenIapSerialization.encode(tx))
                    FlutterIapLog.result("getAppTransactionIOS", value: payload)
                    result(payload)
                } else {
                    result(nil)
                }
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("getAppTransactionIOS", error: purchaseError)
                result(flutterError(from: purchaseError))
            } catch {
                FlutterIapLog.failure("getAppTransactionIOS", error: error)
                let code: ErrorCode = .serviceError
                result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: error.localizedDescription))
            }
        }
    }

    // MARK: - StoreKit 2 entitlement queries (iOS 15.0+)

    private func currentEntitlementIOS(sku: String, result: @escaping FlutterResult) {
        FlutterIapLog.debug("currentEntitlementIOS called for sku=\(sku)")
        Task { @MainActor in
            do {
                if let purchase = try await OpenIapModule.shared.currentEntitlementIOS(sku: sku) {
                    let payload = FlutterIapHelper.sanitizeDictionary(OpenIapSerialization.encode(purchase))
                    FlutterIapLog.result("currentEntitlementIOS", value: payload)
                    result(payload)
                } else {
                    result(nil)
                }
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("currentEntitlementIOS", error: purchaseError)
                result(flutterError(from: purchaseError, fallbackProductId: sku))
            } catch {
                FlutterIapLog.failure("currentEntitlementIOS", error: error)
                let code: ErrorCode = .serviceError
                result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: error.localizedDescription))
            }
        }
    }

    private func latestTransactionIOS(sku: String, result: @escaping FlutterResult) {
        FlutterIapLog.debug("latestTransactionIOS called for sku=\(sku)")
        Task { @MainActor in
            do {
                if let purchase = try await OpenIapModule.shared.latestTransactionIOS(sku: sku) {
                    let payload = FlutterIapHelper.sanitizeDictionary(OpenIapSerialization.encode(purchase))
                    FlutterIapLog.result("latestTransactionIOS", value: payload)
                    result(payload)
                } else {
                    result(nil)
                }
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("latestTransactionIOS", error: purchaseError)
                result(flutterError(from: purchaseError, fallbackProductId: sku))
            } catch {
                FlutterIapLog.failure("latestTransactionIOS", error: error)
                let code: ErrorCode = .serviceError
                result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: error.localizedDescription))
            }
        }
    }

    private func isTransactionVerifiedIOS(sku: String, result: @escaping FlutterResult) {
        FlutterIapLog.debug("isTransactionVerifiedIOS called for sku=\(sku)")
        Task { @MainActor in
            do {
                let verified = try await OpenIapModule.shared.isTransactionVerifiedIOS(sku: sku)
                FlutterIapLog.result("isTransactionVerifiedIOS", value: verified)
                result(verified)
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("isTransactionVerifiedIOS", error: purchaseError)
                result(flutterError(from: purchaseError, fallbackProductId: sku))
            } catch {
                FlutterIapLog.failure("isTransactionVerifiedIOS", error: error)
                let code: ErrorCode = .serviceError
                result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: error.localizedDescription))
            }
        }
    }

    private func getTransactionJwsIOS(sku: String, result: @escaping FlutterResult) {
        FlutterIapLog.debug("getTransactionJwsIOS called for sku=\(sku)")
        Task { @MainActor in
            do {
                let jws = try await OpenIapModule.shared.getTransactionJwsIOS(sku: sku)
                FlutterIapLog.result("getTransactionJwsIOS", value: jws == nil ? nil : "<jws>")
                result(jws)
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("getTransactionJwsIOS", error: purchaseError)
                result(flutterError(from: purchaseError, fallbackProductId: sku))
            } catch {
                FlutterIapLog.failure("getTransactionJwsIOS", error: error)
                let code: ErrorCode = .serviceError
                result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: error.localizedDescription))
            }
        }
    }

    private func getReceiptDataIOS(result: @escaping FlutterResult) {
        FlutterIapLog.debug("getReceiptDataIOS called")
        Task { @MainActor in
            do {
                let receipt = try await OpenIapModule.shared.getReceiptDataIOS()
                FlutterIapLog.result("getReceiptDataIOS", value: receipt == nil ? nil : "<receipt>")
                result(receipt)
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("getReceiptDataIOS", error: purchaseError)
                result(flutterError(from: purchaseError))
            } catch {
                FlutterIapLog.failure("getReceiptDataIOS", error: error)
                let code: ErrorCode = .serviceError
                result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: error.localizedDescription))
            }
        }
    }

    // MARK: - External Purchase Notice (iOS 17.4+)

    @available(iOS 17.4, macOS 14.4, tvOS 17.4, *)
    private func canPresentExternalPurchaseNoticeIOS(result: @escaping FlutterResult) {
        FlutterIapLog.debug("canPresentExternalPurchaseNoticeIOS called")
        Task { @MainActor in
            do {
                let canPresent = try await OpenIapModule.shared.canPresentExternalPurchaseNoticeIOS()
                FlutterIapLog.result("canPresentExternalPurchaseNoticeIOS", value: canPresent)
                result(canPresent)
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("canPresentExternalPurchaseNoticeIOS", error: purchaseError)
                result(flutterError(from: purchaseError))
            } catch {
                await MainActor.run {
                    let code: ErrorCode = .serviceError
                    result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: nil))
                }
            }
        }
    }

    @available(iOS 17.4, macOS 14.4, tvOS 17.4, *)
    private func presentExternalPurchaseNoticeSheetIOS(result: @escaping FlutterResult) {
        FlutterIapLog.debug("presentExternalPurchaseNoticeSheetIOS called")
        Task { @MainActor in
            do {
                let res = try await OpenIapModule.shared.presentExternalPurchaseNoticeSheetIOS()
                let payload = FlutterIapHelper.sanitizeDictionary(OpenIapSerialization.encode(res))
                FlutterIapLog.result("presentExternalPurchaseNoticeSheetIOS", value: payload)
                result(payload)
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("presentExternalPurchaseNoticeSheetIOS", error: purchaseError)
                result(flutterError(from: purchaseError))
            } catch {
                await MainActor.run {
                    let code: ErrorCode = .serviceError
                    result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: nil))
                }
            }
        }
    }

    @available(iOS 16.0, macOS 14.0, tvOS 16.0, *)
    private func presentExternalPurchaseLinkIOS(url: String, result: @escaping FlutterResult) {
        FlutterIapLog.debug("presentExternalPurchaseLinkIOS called with url: \(url)")
        Task { @MainActor in
            do {
                let res = try await OpenIapModule.shared.presentExternalPurchaseLinkIOS(url)
                let payload = FlutterIapHelper.sanitizeDictionary(OpenIapSerialization.encode(res))
                FlutterIapLog.result("presentExternalPurchaseLinkIOS", value: payload)
                result(payload)
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("presentExternalPurchaseLinkIOS", error: purchaseError)
                result(flutterError(from: purchaseError))
            } catch {
                await MainActor.run {
                    let code: ErrorCode = .serviceError
                    result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: nil))
                }
            }
        }
    }

    // MARK: - ExternalPurchaseCustomLink (iOS 18.1+)

    @available(iOS 18.1, macOS 15.1, tvOS 18.1, *)
    private func isEligibleForExternalPurchaseCustomLinkIOS(result: @escaping FlutterResult) {
        FlutterIapLog.debug("isEligibleForExternalPurchaseCustomLinkIOS called")
        Task { @MainActor in
            do {
                let isEligible = try await OpenIapModule.shared.isEligibleForExternalPurchaseCustomLinkIOS()
                FlutterIapLog.result("isEligibleForExternalPurchaseCustomLinkIOS", value: isEligible)
                result(isEligible)
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("isEligibleForExternalPurchaseCustomLinkIOS", error: purchaseError)
                result(flutterError(from: purchaseError))
            } catch {
                await MainActor.run {
                    let code: ErrorCode = .serviceError
                    result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: nil))
                }
            }
        }
    }

    @available(iOS 18.1, macOS 15.1, tvOS 18.1, *)
    private func getExternalPurchaseCustomLinkTokenIOS(tokenType: String, result: @escaping FlutterResult) {
        FlutterIapLog.payload("getExternalPurchaseCustomLinkTokenIOS", payload: ["tokenType": tokenType])
        Task { @MainActor in
            do {
                guard let type = ExternalPurchaseCustomLinkTokenTypeIOS(rawValue: tokenType) else {
                    let code: ErrorCode = .developerError
                    result(FlutterError(code: code.rawValue, message: "Invalid token type: \(tokenType)", details: nil))
                    return
                }
                let res = try await OpenIapModule.shared.getExternalPurchaseCustomLinkTokenIOS(type)
                let payload = FlutterIapHelper.sanitizeDictionary(OpenIapSerialization.encode(res))
                FlutterIapLog.result("getExternalPurchaseCustomLinkTokenIOS", value: payload)
                result(payload)
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("getExternalPurchaseCustomLinkTokenIOS", error: purchaseError)
                result(flutterError(from: purchaseError))
            } catch {
                await MainActor.run {
                    let code: ErrorCode = .serviceError
                    result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: nil))
                }
            }
        }
    }

    @available(iOS 18.1, macOS 15.1, tvOS 18.1, *)
    private func showExternalPurchaseCustomLinkNoticeIOS(noticeType: String, result: @escaping FlutterResult) {
        FlutterIapLog.payload("showExternalPurchaseCustomLinkNoticeIOS", payload: ["noticeType": noticeType])
        Task { @MainActor in
            do {
                guard let type = ExternalPurchaseCustomLinkNoticeTypeIOS(rawValue: noticeType) else {
                    let code: ErrorCode = .developerError
                    result(FlutterError(code: code.rawValue, message: "Invalid notice type: \(noticeType). Must be 'browser'", details: nil))
                    return
                }
                let res = try await OpenIapModule.shared.showExternalPurchaseCustomLinkNoticeIOS(type)
                let payload = FlutterIapHelper.sanitizeDictionary(OpenIapSerialization.encode(res))
                FlutterIapLog.result("showExternalPurchaseCustomLinkNoticeIOS", value: payload)
                result(payload)
            } catch let purchaseError as PurchaseError {
                FlutterIapLog.failure("showExternalPurchaseCustomLinkNoticeIOS", error: purchaseError)
                result(flutterError(from: purchaseError))
            } catch {
                await MainActor.run {
                    let code: ErrorCode = .serviceError
                    result(FlutterError(code: code.rawValue, message: defaultMessage(for: code), details: nil))
                }
            }
        }
    }

    // clearTransactionCache removed (no-op)
    
    // MARK: - Helpers
    
    // No StoreKit product/period type mapping needed; OpenIAP provides serialization
}


// Fallback for platforms that don't meet minimum requirements
public class FlutterInappPurchasePluginLegacy: NSObject, FlutterPlugin {
    public static func register(with registrar: FlutterPluginRegistrar) {
        if #unavailable(iOS 15.0, macOS 14.0, tvOS 15.0) {
            #if canImport(FlutterMacOS)
            let channel = FlutterMethodChannel(name: "flutter_inapp", binaryMessenger: registrar.messenger)
            #else
            let channel = FlutterMethodChannel(name: "flutter_inapp", binaryMessenger: registrar.messenger())
            #endif
            let instance = FlutterInappPurchasePluginLegacy()
            registrar.addMethodCallDelegate(instance, channel: channel)
        }
    }

    public func handle(_ call: FlutterMethodCall, result: @escaping FlutterResult) {
        let code: ErrorCode = .featureNotSupported
        result(FlutterError(code: code.rawValue, message: "iOS 15.0+, macOS 14.0+, or tvOS 15.0+ required", details: nil))
    }
}
