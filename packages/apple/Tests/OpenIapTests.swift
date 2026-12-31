import StoreKit
import XCTest
@testable import OpenIAP

final class OpenIapTests: XCTestCase {

    private struct ThrowingEncodable: Encodable {
        struct EncodingFailure: Error {}

        func encode(to encoder: Encoder) throws {
            throw EncodingFailure()
        }
    }

    func testRequiredSerializationPreservesFailures() throws {
        XCTAssertTrue(try OpenIapSerialization.purchasesRequired([]).isEmpty)

        XCTAssertThrowsError(
            try OpenIapSerialization.encodeRequired(ThrowingEncodable())
        ) { error in
            XCTAssertEqual(
                (error as? PurchaseError)?.code,
                .billingResponseJsonParseError
            )
        }
    }

    func testTransactionVerificationFailureIsNotAnEmptyEntitlement() throws {
        XCTAssertEqual(
            try OpenIapStoreKitModule().checkVerified(
                VerificationResult<Int>.verified(7)
            ),
            7
        )

        XCTAssertThrowsError(
            try OpenIapStoreKitModule().checkVerified(
                VerificationResult<Int>.unverified(7, .invalidSignature)
            )
        ) { error in
            XCTAssertEqual(
                (error as? PurchaseError)?.code,
                .transactionValidationFailed
            )
        }
    }

    func testEntitlementSelectionUsesLatestDateThenTransactionIdIOS() {
        let earlier = EntitlementSelectionKey(
            purchaseDate: Date(timeIntervalSince1970: 1),
            transactionId: 100
        )
        let later = EntitlementSelectionKey(
            purchaseDate: Date(timeIntervalSince1970: 2),
            transactionId: 1
        )
        let sameDateHigherId = EntitlementSelectionKey(
            purchaseDate: later.purchaseDate,
            transactionId: 2
        )

        XCTAssertLessThan(earlier, later)
        XCTAssertLessThan(later, sameDateHigherId)
    }

    func testPromotedPurchaseIntentOfferIsProductScopedAndOneShotIOS() async {
        let store = PromotedPurchaseIntentOfferStore<String>()
        await store.record("win-back", for: "subscription")

        let unrelated = await store.lease(for: "other")
        let matching = await store.lease(for: "subscription")
        let reserved = await store.lease(for: "subscription")

        XCTAssertNil(unrelated)
        XCTAssertEqual(matching?.offer, "win-back")
        XCTAssertNil(reserved)

        if let matching {
            await store.release(matching, for: "subscription")
            await store.consume(matching, for: "subscription")
        }
        let retry = await store.lease(for: "subscription")
        XCTAssertEqual(retry?.offer, "win-back")

        if let retry {
            await store.consume(retry, for: "subscription")
        }
        let consumed = await store.lease(for: "subscription")
        XCTAssertNil(consumed)

        await store.record("first", for: "subscription")
        let staleLease = await store.lease(for: "subscription")
        await store.record("replacement", for: "subscription")
        if let staleLease {
            await store.release(staleLease, for: "subscription")
        }
        let replacement = await store.lease(for: "subscription")
        XCTAssertEqual(replacement?.offer, "replacement")

        await store.record("first", for: "subscription")
        let consumedStaleLease = await store.lease(for: "subscription")
        await store.record("newest", for: "subscription")
        if let consumedStaleLease {
            await store.consume(consumedStaleLease, for: "subscription")
        }
        let newest = await store.lease(for: "subscription")
        XCTAssertEqual(newest?.offer, "newest")

        await store.record("stale", for: "subscription")
        await store.record(nil, for: "subscription")
        let cleared = await store.lease(for: "subscription")
        XCTAssertNil(cleared)
    }

    func testConnectedGenerationIsInvalidatedWhenEndingBegins() async throws {
        let lifecycle = OpenIapConnectionLifecycle()
        let initWork = try XCTUnwrap(lifecycle.makeInitTask { _ in true })

        try lifecycle.startTransactionListenerTask(generation: initWork.generation) {
            Task<Void, Error> {}
        }
        XCTAssertEqual(lifecycle.currentConnectedGeneration(), initWork.generation)
        XCTAssertTrue(lifecycle.isConnected(generation: initWork.generation))
        XCTAssertTrue(lifecycle.isCurrentGeneration(initWork.generation))

        let endTask = lifecycle.makeEndTask {
            _ = lifecycle.detachResourcesForCleanup()
        }
        XCTAssertNil(lifecycle.currentConnectedGeneration())
        XCTAssertFalse(lifecycle.isConnected(generation: initWork.generation))
        XCTAssertFalse(lifecycle.isCurrentGeneration(initWork.generation))
        XCTAssertThrowsError(
            try lifecycle.startMessageListenerTask(generation: initWork.generation) {
                Task<Void, Never> {}
            }
        ) { error in
            XCTAssertTrue(error is CancellationError)
        }
        await endTask.value
        XCTAssertNil(lifecycle.currentConnectedGeneration())
    }

    func testLateInitDoesNotReplaceAConnectedGeneration() throws {
        // A second initConnection can pass its connected check just before the first one
        // finishes. Its init must not silence the listener that is already running.
        let lifecycle = OpenIapConnectionLifecycle()
        let first = try XCTUnwrap(lifecycle.makeInitTask { _ in true })
        try lifecycle.startTransactionListenerTask(generation: first.generation) {
            Task<Void, Error> {}
        }
        lifecycle.clearInitTask(generation: first.generation)

        XCTAssertNil(lifecycle.makeInitTask { _ in true })
        XCTAssertTrue(lifecycle.isCurrentGeneration(first.generation))
    }

    private enum TaskLocalProbe {
        @TaskLocal static var value = false
    }

    func testConnectionTasksDoNotInheritCallerTaskLocals() async throws {
        // Mirrors requestPurchase connecting lazily while its error suppression is set.
        let lifecycle = OpenIapConnectionLifecycle()
        let initWork = try TaskLocalProbe.$value.withValue(true) {
            try XCTUnwrap(lifecycle.makeInitTask { _ in
                let listener = Task { TaskLocalProbe.value }
                return await listener.value
            })
        }
        let listenerSawCallerValue = try await initWork.task.value
        XCTAssertFalse(listenerSawCallerValue)
    }

    private func storeKitModuleSource() throws -> String {
        let sourceURL = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent()
            .deletingLastPathComponent()
            .appendingPathComponent("Sources/OpenIapStoreKitModule.swift")
        return try String(contentsOf: sourceURL, encoding: .utf8)
    }

    /// Name of the function that contains the end of `prefix`.
    private func enclosingFunction(of prefix: String) -> String {
        prefix.components(separatedBy: "func ").last ?? ""
    }

    func testOnlyPurchasesCheckCanMakePayments() throws {
        let checks = try storeKitModuleSource().components(separatedBy: "AppStore.canMakePayments")
        // The purchase guard and the canMakePaymentsIOS read; nothing else may consult it.
        XCTAssertEqual(checks.count - 1, 2, "Screen Time and MDM must not block reads or restore")
        XCTAssertTrue(enclosingFunction(of: checks[0]).hasPrefix("performRequestPurchase("))
        XCTAssertTrue(enclosingFunction(of: checks[1]).hasPrefix("canMakePaymentsIOS("))
    }

    func testCanMakePaymentsIOSMatchesStoreKit() async throws {
        let canMakePayments = try await OpenIapModule.shared.canMakePaymentsIOS()
        XCTAssertEqual(canMakePayments, AppStore.canMakePayments)
    }

    func testQueryHandlersInitializerIsUnchangedByALaterHandler() {
        // An unlabeled trailing closure still sets the first published handler.
        var handlers = QueryHandlers { true }
        XCTAssertNotNil(handlers.canPresentExternalPurchaseNoticeIOS)
        XCTAssertNil(handlers.canMakePaymentsIOS)

        handlers.canMakePaymentsIOS = { false }
        XCTAssertNotNil(handlers.canMakePaymentsIOS)
    }

    func testCanMakePaymentsIOSObjCBridgeMatchesStoreKit() async {
        let canMakePayments = await withCheckedContinuation { continuation in
            OpenIapModule.shared.canMakePaymentsIOSWithCompletion { value, error in
                XCTAssertNil(error)
                continuation.resume(returning: value)
            }
        }
        XCTAssertEqual(canMakePayments, AppStore.canMakePayments)
    }

    func testStoreProductQueryFailureEmissionIsOptIn() throws {
        let source = try storeKitModuleSource()
        let body = try XCTUnwrap(
            source.components(separatedBy: "private func storeProduct(for sku: String").last?
                .components(separatedBy: "\n    }\n").first
        )
        XCTAssertTrue(body.contains("if emitsLookupFailure {"), "a failed product query is throw-only unless the caller opts in")

        // requestPurchase emits its own canonical error; only the promoted-product read keeps its old event.
        let optIns = source.components(separatedBy: "emitsLookupFailure: true")
        XCTAssertEqual(optIns.count - 1, 1)
        XCTAssertTrue(enclosingFunction(of: optIns[0]).hasPrefix("getPromotedProductIOS("))
    }

    func testProductIOS() {
        let product = makeSampleProduct()
        XCTAssertEqual(product.id, "dev.hyo.premium")
        XCTAssertEqual(product.platform, .ios)
        XCTAssertEqual(product.price, 9.99)
        XCTAssertEqual(product.typeIOS, .autoRenewableSubscription)
    }

    func testXcode27SubscriptionBundleWireTypes() throws {
        XCTAssertEqual(
            ProductTypeIOS.subscriptionBundle.rawValue,
            "subscription-bundle"
        )
        XCTAssertEqual(
            ProductTypeIOS.subscriptionSuite.rawValue,
            "subscription-suite"
        )

        let component = BundledSubscriptionIOS(
            description: "Music subscription",
            displayName: "Music",
            displayPrice: "$4.99",
            id: "dev.hyo.music",
            isFamilyShareable: true,
            price: 4.99,
            subscriptionGroupDisplayName: "Media",
            subscriptionGroupId: "media",
            subscriptionGroupLevel: 1
        )
        let data = try JSONEncoder().encode(component)
        let decoded = try JSONDecoder().decode(
            BundledSubscriptionIOS.self,
            from: data
        )

        XCTAssertEqual(decoded.id, "dev.hyo.music")
        XCTAssertEqual(decoded.subscriptionGroupId, "media")
        XCTAssertEqual(decoded.subscriptionGroupLevel, 1)

        var appTransaction = AppTransaction(
            appId: 123,
            appVersion: "3.0",
            appVersionId: 300,
            bundleId: "dev.hyo.martie",
            deviceVerification: "verification",
            deviceVerificationNonce: "nonce",
            environment: "Sandbox",
            originalAppVersion: "1.0",
            originalPurchaseDate: 1_700_000_000_000,
            signedDate: 1_700_000_100_000
        )
        appTransaction.originalPlatform = "managed"
        appTransaction.revocationDate = 1_700_000_200_000
        appTransaction.storeType = "education"
        let appTransactionData = try JSONEncoder().encode(appTransaction)
        let decodedAppTransaction = try JSONDecoder().decode(
            AppTransaction.self,
            from: appTransactionData
        )
        XCTAssertEqual(decodedAppTransaction.originalPlatform, "managed")
        XCTAssertEqual(decodedAppTransaction.revocationDate, 1_700_000_200_000)
        XCTAssertEqual(decodedAppTransaction.storeType, "education")

    }

    func testPurchaseIOS() {
        let purchase = makeSamplePurchase()
        XCTAssertEqual(purchase.productId, "dev.hyo.premium")
        XCTAssertEqual(purchase.purchaseState, .purchased)
    }

    func testPurchaseInputRejectsMissingTransactionId() throws {
        var payload = OpenIapSerialization.encode(makeSamplePurchase())
        payload.removeValue(forKey: "transactionId")

        XCTAssertThrowsError(try OpenIapSerialization.purchaseInput(from: payload))
    }

    func testPurchaseInputReadsAnUnknownOrNullTagAsIOS() throws {
        for tag in ["Purchase", NSNull()] as [Any] {
            var payload = OpenIapSerialization.encode(makeSamplePurchase())
            payload["__typename"] = tag

            guard case .purchaseIos = try OpenIapSerialization.purchaseInput(from: payload) else {
                return XCTFail("Expected an iOS purchase for tag \(tag)")
            }
        }
    }

    func testPurchaseInputPrefersCanonicalTransactionId() throws {
        var payload = OpenIapSerialization.encode(makeSamplePurchase())
        payload["id"] = "purchase-identity"
        payload["transactionId"] = "canonical-transaction"

        let input = try OpenIapSerialization.purchaseInput(from: payload)
        guard case let .purchaseIos(purchase) = input else {
            return XCTFail("Expected an iOS purchase")
        }

        XCTAssertEqual(purchase.id, "purchase-identity")
        XCTAssertEqual(purchase.transactionId, "canonical-transaction")
    }

    func testPurchaseErrorStruct() {
        let error = PurchaseError(code: .skuNotFound, message: "Not found", productId: "sku")
        XCTAssertEqual(error.code, .skuNotFound)
        XCTAssertEqual(error.message, "Not found")
        XCTAssertEqual(error.productId, "sku")
        XCTAssertNil(error.debugMessage)
    }

    func testPurchaseErrorCarriesDebugMessage() throws {
        let error = PurchaseError(
            code: .purchaseError,
            debugMessage: "StoreKitError.notEntitled — product not in entitlements",
            message: "Purchase error",
            productId: "sku"
        )
        XCTAssertEqual(error.debugMessage, "StoreKitError.notEntitled — product not in entitlements")

        let data = try JSONEncoder().encode(error)
        let decoded = try JSONDecoder().decode(PurchaseError.self, from: data)
        XCTAssertEqual(decoded.debugMessage, error.debugMessage)
        XCTAssertEqual(decoded.code, .purchaseError)
    }

    func testProductRequestEncoding() throws {
        let request = ProductRequest(skus: ["sku1", "sku2"], type: .inApp)
        let data = try JSONEncoder().encode(request)
        let decoded = try JSONDecoder().decode(ProductRequest.self, from: data)
        XCTAssertEqual(decoded.skus.count, 2)
        XCTAssertEqual(decoded.type, .inApp)
    }

    func testPurchaseErrorDefaultMessage() {
        XCTAssertEqual(PurchaseError.defaultMessage(for: .skuNotFound), "SKU not found")
        XCTAssertEqual(PurchaseError.defaultMessage(for: "billing-unavailable"), "Billing unavailable")
        XCTAssertEqual(PurchaseError.defaultMessage(for: "unknown-code"), "Unknown error occurred")
    }

    func testPurchaseErrorMakeProvidesDefaultMessage() {
        let error = PurchaseError.make(code: .userCancelled, productId: "sku", message: nil)
        XCTAssertEqual(error.message, "User cancelled the purchase flow")
    }

    func testPurchaseErrorMakePreservesOptionalDiagnostic() {
        let error = PurchaseError.make(
            code: .serviceError,
            productId: "sku",
            message: "Store service error",
            debugMessage: "StoreKit diagnostic"
        )
        XCTAssertEqual(error.debugMessage, "StoreKit diagnostic")
    }

    func testPurchaseErrorWrapMapsStoreKitUserCancelled() {
        let error = PurchaseError.wrap(StoreKitError.userCancelled, fallback: .serviceError)
        XCTAssertEqual(error.code, .userCancelled)
        XCTAssertEqual(error.debugMessage, error.message)
    }

    func testPurchaseErrorWrapMapsSKPaymentCancelled() {
        let error = PurchaseError.wrap(SKError(.paymentCancelled), fallback: .serviceError)
        XCTAssertEqual(error.code, .userCancelled)
    }

    func testPurchaseErrorWrapMapsStoreKitSystemPaymentCancelled() {
        let error = PurchaseError.wrap(
            StoreKitError.systemError(SKError(.paymentCancelled)),
            fallback: .serviceError
        )
        XCTAssertEqual(error.code, .userCancelled)
    }

    func testPurchaseErrorWrapMapsStoreKitNSErrorPaymentCancelled() {
        let error = PurchaseError.wrap(
            NSError(domain: SKError.errorDomain, code: SKError.Code.paymentCancelled.rawValue),
            fallback: .serviceError
        )
        XCTAssertEqual(error.code, .userCancelled)
    }

    func testPurchaseErrorWrapPreservesNativeDiagnostic() {
        let nativeError = NSError(
            domain: "OpenIapTests",
            code: 42,
            userInfo: [NSLocalizedDescriptionKey: "StoreKit diagnostic"]
        )
        let error = PurchaseError.wrap(nativeError, fallback: .serviceError, productId: "sku")

        XCTAssertEqual(error.message, "StoreKit diagnostic")
        XCTAssertEqual(error.debugMessage, "StoreKit diagnostic")
        XCTAssertEqual(error.productId, "sku")
    }

    @available(iOS 15.0, macOS 14.0, tvOS 16.0, watchOS 8.0, *)
    func testPromotedProductListenerConsumesPendingIdentifier() async {
        let state = IapState()
        let initialListeners = await state.recordPromotedProductAndSnapshotListeners("dev.hyo.promoted")

        let pendingSku = state.addPromotedProductListener((UUID(), { _ in }))
        let consumedSku = state.addPromotedProductListener((UUID(), { _ in }))

        XCTAssertTrue(initialListeners.isEmpty)
        XCTAssertEqual(pendingSku, "dev.hyo.promoted")
        XCTAssertNil(consumedSku)
    }

    @available(iOS 15.0, macOS 14.0, tvOS 16.0, watchOS 8.0, *)
    func testPromotedProductSnapshotPreventsLateListenerDuplicate() async {
        let state = IapState()
        _ = state.addPromotedProductListener((UUID(), { _ in }))

        let listeners = await state.recordPromotedProductAndSnapshotListeners("dev.hyo.promoted")
        let pendingSku = state.addPromotedProductListener((UUID(), { _ in }))

        XCTAssertEqual(listeners.count, 1)
        XCTAssertNil(pendingSku)
    }

    @available(iOS 15.0, macOS 14.0, tvOS 16.0, watchOS 8.0, *)
    func testBuyingThePromotedProductClearsIt() async {
        let state = IapState()
        _ = await state.recordPromotedProductAndSnapshotListeners("dev.hyo.promoted")

        await state.clearPromotedProduct("dev.hyo.other", tapCount: 1)
        let afterOther = await state.promotedProductIdentifier()
        await state.clearPromotedProduct("dev.hyo.promoted", tapCount: 1)
        let afterPurchase = await state.promotedProductIdentifier()

        XCTAssertEqual(afterOther, "dev.hyo.promoted")
        XCTAssertNil(afterPurchase)
        XCTAssertNil(state.addPromotedProductListener((UUID(), { _ in })))
    }

    @available(iOS 15.0, macOS 14.0, tvOS 16.0, watchOS 8.0, *)
    func testAPurchaseKeepsATapThatArrivedAfterItStarted() async {
        let state = IapState()
        _ = await state.recordPromotedProductAndSnapshotListeners("dev.hyo.promoted")
        let tapCount = await state.promotedTapCount
        _ = await state.recordPromotedProductAndSnapshotListeners("dev.hyo.promoted")

        await state.clearPromotedProduct("dev.hyo.promoted", tapCount: tapCount)

        let pending = await state.promotedProductIdentifier()
        XCTAssertEqual(pending, "dev.hyo.promoted")
        XCTAssertEqual(state.addPromotedProductListener((UUID(), { _ in })), "dev.hyo.promoted")
    }

    @available(iOS 15.0, macOS 14.0, tvOS 16.0, watchOS 8.0, *)
    func testAFailedLookupKeepsAPromotionThatReplacedIt() async {
        let state = IapState()
        _ = await state.recordPromotedProductAndSnapshotListeners("dev.hyo.first")
        _ = await state.recordPromotedProductAndSnapshotListeners("dev.hyo.second")

        await state.clearPromotedProduct("dev.hyo.first", tapCount: 2)

        let pending = await state.promotedProductIdentifier()
        XCTAssertEqual(pending, "dev.hyo.second")
    }

    @available(iOS 15.0, macOS 14.0, tvOS 16.0, watchOS 8.0, *)
    func testPurchaseUpdateEmissionDeduplicatesTransactionIds() async {
        let state = IapState()

        let firstEmission = await state.recordPurchaseUpdateEmission(id: "txn-1")
        let duplicateEmission = await state.recordPurchaseUpdateEmission(id: "txn-1")
        let nextEmission = await state.recordPurchaseUpdateEmission(id: "txn-2")

        XCTAssertTrue(firstEmission)
        XCTAssertFalse(duplicateEmission)
        XCTAssertTrue(nextEmission)
    }

    @available(iOS 15.0, macOS 14.0, tvOS 16.0, watchOS 8.0, *)
    func testPurchaseUpdateEmissionResetAllowsReconnectReplay() async {
        let state = IapState()
        let firstEmission = await state.recordPurchaseUpdateEmission(id: "txn-1")
        let duplicateEmission = await state.recordPurchaseUpdateEmission(id: "txn-1")

        XCTAssertTrue(firstEmission)
        XCTAssertFalse(duplicateEmission)

        await state.reset()

        let replayEmission = await state.recordPurchaseUpdateEmission(id: "txn-1")
        XCTAssertTrue(replayEmission)
    }

    @available(iOS 15.0, macOS 14.0, tvOS 16.0, watchOS 8.0, *)
    func testPurchaseUpdateDuplicateSnapshotOnlyIncludesOptInListeners() async {
        let state = IapState()

        state.addPurchaseUpdatedListener(
            id: UUID(),
            listener: { _ in },
            options: nil
        )
        state.addPurchaseUpdatedListener(
            id: UUID(),
            listener: { _ in },
            options: PurchaseUpdatedListenerOptions(
                dedupeTransactionIOS: false
            )
        )

        let normalListeners = state.snapshotPurchaseUpdated()
        let duplicateListeners = state.snapshotPurchaseUpdated(isDuplicate: true)

        XCTAssertEqual(normalListeners.count, 2)
        XCTAssertEqual(duplicateListeners.count, 1)
    }

    @available(iOS 15.0, macOS 14.0, tvOS 16.0, watchOS 8.0, *)
    func testListenerRegistrationAndRemovalAreImmediate() {
        let state = IapState()
        let subscriptionId = UUID()

        state.addSubscriptionBillingIssueListener((subscriptionId, { _ in }))
        XCTAssertTrue(state.hasSubscriptionBillingIssueListeners())

        state.removeListener(id: subscriptionId, type: .subscriptionBillingIssue)
        XCTAssertFalse(state.hasSubscriptionBillingIssueListeners())
    }

    func testPurchaseIOSWithRenewalInfo() {
        let renewalInfo = RenewalInfoIOS(
            autoRenewPreference: "dev.hyo.premium_year",
            bundleOriginalTransactionId: "bundle-original",
            bundleProductId: "dev.hyo.bundle",
            bundleSubscriptionGroupId: "bundle-group",
            expirationReason: nil,
            gracePeriodExpirationDate: nil,
            isInBillingRetry: nil,
            jsonRepresentation: nil,
            pendingUpgradeProductId: "dev.hyo.premium_year",
            priceIncreaseStatus: nil,
            renewalDate: 1729087555000,
            renewalOfferId: nil,
            renewalOfferType: nil,
            willAutoRenew: false
        )

        let purchase = PurchaseIOS(
            appAccountToken: nil,
            appBundleIdIOS: "dev.hyo.app",
            countryCodeIOS: "US",
            currencyCodeIOS: "USD",
            currencySymbolIOS: "$",
            environmentIOS: "Sandbox",
            expirationDateIOS: 1729087555000,
            id: "2000001034753679",
            ids: nil,
            isAutoRenewing: false,
            isUpgradedIOS: false,
            offerIOS: nil,
            originalTransactionDateIOS: 1729083955000,
            originalTransactionIdentifierIOS: "2000001034753679",
            ownershipTypeIOS: "purchased",
            productId: "dev.hyo.martie.premium",
            purchaseState: .purchased,
            purchaseToken: "jws_token",
            quantity: 1,
            quantityIOS: 1,
            reasonIOS: "purchase",
            reasonStringRepresentationIOS: "purchase",
            renewalInfoIOS: renewalInfo,
            revocationDateIOS: nil,
            revocationReasonIOS: nil,
            revocationTypeIOS: "assignmentRevocation",
            store: .apple,
            storefrontCountryCodeIOS: "US",

            storeId: "apple",
            subscriptionGroupIdIOS: "21686373",
            transactionDate: 1729083955000,
            transactionId: "2000001034753679",
            transactionReasonIOS: "PURCHASE",
            webOrderLineItemIdIOS: nil
        )

        XCTAssertNotNil(purchase.renewalInfoIOS)
        XCTAssertEqual(purchase.renewalInfoIOS?.willAutoRenew, false)
        XCTAssertEqual(purchase.renewalInfoIOS?.autoRenewPreference, "dev.hyo.premium_year")
        XCTAssertEqual(purchase.renewalInfoIOS?.pendingUpgradeProductId, "dev.hyo.premium_year")
        XCTAssertEqual(purchase.renewalInfoIOS?.renewalDate, 1729087555000)
        XCTAssertEqual(purchase.revocationTypeIOS, "assignmentRevocation")
    }

    @available(iOS 15.0, macOS 14.0, tvOS 16.0, watchOS 8.0, *)
    func testCurrentPlanIdOnlyMapsSubscriptionProductTypes() {
        XCTAssertEqual(
            StoreKitTypesBridge.currentPlanId(
                productId: "dev.hyo.premium",
                productType: .autoRenewable
            ),
            "dev.hyo.premium"
        )
        XCTAssertEqual(
            StoreKitTypesBridge.currentPlanId(
                productId: "dev.hyo.season-pass",
                productType: .nonRenewable
            ),
            "dev.hyo.season-pass"
        )
        XCTAssertNil(
            StoreKitTypesBridge.currentPlanId(
                productId: "dev.hyo.coins",
                productType: .consumable
            )
        )
        XCTAssertNil(
            StoreKitTypesBridge.currentPlanId(
                productId: "dev.hyo.unlock",
                productType: .nonConsumable
            )
        )
    }

    func testPurchaseIOSSerializationWithRenewalInfo() throws {
        let renewalInfo = RenewalInfoIOS(
            autoRenewPreference: "dev.hyo.premium_year",
            bundleOriginalTransactionId: "bundle-original",
            bundleProductId: "dev.hyo.bundle",
            bundleSubscriptionGroupId: "bundle-group",
            expirationReason: nil,
            gracePeriodExpirationDate: nil,
            isInBillingRetry: nil,
            jsonRepresentation: nil,
            pendingUpgradeProductId: "dev.hyo.premium_year",
            priceIncreaseStatus: nil,
            renewalDate: 1729087555000,
            renewalOfferId: nil,
            renewalOfferType: nil,
            willAutoRenew: false,
            willUnbundle: true
        )

        var purchase = makeSamplePurchaseWithRenewalInfo(renewalInfo)
        purchase.bundleOriginalTransactionIdIOS = "bundle-original"
        purchase.bundleProductIdIOS = "dev.hyo.bundle"
        purchase.bundleSubscriptionGroupIdIOS = "bundle-group"
        purchase.bundleTransactionIdIOS = "bundle-transaction"
        purchase.previousOriginalTransactionIdIOS = "standalone-original"

        // Test encoding to dictionary
        let dictionary = OpenIapSerialization.encode(purchase)
        XCTAssertNotNil(dictionary["renewalInfoIOS"] as Any?)
        XCTAssertEqual(
            dictionary["bundleTransactionIdIOS"] as? String,
            "bundle-transaction"
        )

        if let renewalDict = dictionary["renewalInfoIOS"] as? [String: Any] {
            XCTAssertEqual(renewalDict["willAutoRenew"] as? Bool, false)
            XCTAssertEqual(renewalDict["autoRenewPreference"] as? String, "dev.hyo.premium_year")
            XCTAssertEqual(renewalDict["pendingUpgradeProductId"] as? String, "dev.hyo.premium_year")
            XCTAssertEqual(renewalDict["renewalDate"] as? Double, 1729087555000)
            XCTAssertEqual(
                renewalDict["bundleProductId"] as? String,
                "dev.hyo.bundle"
            )
            XCTAssertEqual(renewalDict["willUnbundle"] as? Bool, true)
        } else {
            XCTFail("renewalInfoIOS should be a dictionary")
        }

        // Test round-trip encoding/decoding
        let data = try JSONEncoder().encode(purchase)
        let decoded = try JSONDecoder().decode(PurchaseIOS.self, from: data)
        XCTAssertNotNil(decoded.renewalInfoIOS)
        XCTAssertEqual(decoded.renewalInfoIOS?.willAutoRenew, false)
        XCTAssertEqual(decoded.renewalInfoIOS?.pendingUpgradeProductId, "dev.hyo.premium_year")
        XCTAssertEqual(decoded.bundleProductIdIOS, "dev.hyo.bundle")
        XCTAssertEqual(decoded.previousOriginalTransactionIdIOS, "standalone-original")
    }

    func testProductSubscriptionIOSPaymentModeSerialization() throws {
        let product = makeSampleSubscription()

        // Test encoding to dictionary
        let dictionary = OpenIapSerialization.encode(product)

        // Verify introductoryPricePaymentModeIOS is encoded as raw value string
        XCTAssertNotNil(dictionary["introductoryPricePaymentModeIOS"])
        XCTAssertEqual(dictionary["introductoryPricePaymentModeIOS"] as? String, "free-trial",
            "introductoryPricePaymentModeIOS should be encoded as 'free-trial' (raw value), not 'freeTrial' (enum case name)")
        XCTAssertEqual(dictionary["subscriptionGroupIdIOS"] as? String, "group")

        // Test round-trip encoding/decoding
        let data = try JSONEncoder().encode(product)
        let decoded = try JSONDecoder().decode(ProductSubscriptionIOS.self, from: data)

        XCTAssertEqual(decoded.introductoryPricePaymentModeIOS, .freeTrial)
        XCTAssertEqual(decoded.subscriptionGroupIdIOS, "group")

        // Verify JSON string contains the raw value
        let jsonString = String(data: data, encoding: .utf8)!
        XCTAssertTrue(jsonString.contains("\"free-trial\""),
            "JSON should contain 'free-trial' (raw value), not 'freeTrial' (case name)")
        XCTAssertFalse(jsonString.contains("\"freeTrial\""),
            "JSON should not contain 'freeTrial' (case name)")
    }

    func testIntroductoryPaymentModeRecoversFromStoreKitJSON() throws {
        func payload(modeType: String) throws -> Data {
            try JSONSerialization.data(withJSONObject: [
                "attributes": [
                    "offers": [[
                        "discounts": [[
                            "type": "IntroOffer",
                            "modeType": modeType
                        ]]
                    ]]
                ]
            ])
        }

        XCTAssertEqual(
            StoreKitTypesBridge.introductoryPaymentModeFromJSON(
                try payload(modeType: "FreeTrial")
            ),
            .freeTrial
        )
        XCTAssertEqual(
            StoreKitTypesBridge.introductoryPaymentModeFromJSON(
                try payload(modeType: "PayAsYouGo")
            ),
            .payAsYouGo
        )
        XCTAssertEqual(
            StoreKitTypesBridge.introductoryPaymentModeFromJSON(
                try payload(modeType: "PayUpFront")
            ),
            .payUpFront
        )
        XCTAssertNil(
            StoreKitTypesBridge.introductoryPaymentModeFromJSON(
                try payload(modeType: "Unknown")
            )
        )
        XCTAssertNil(
            StoreKitTypesBridge.introductoryPaymentModeFromJSON(Data("{}".utf8))
        )
    }

    func testProductSubscriptionIOSPeriodNormalization() throws {
        // Test 1: 14-day trial (periodCount = 1) should be normalized to 2 weeks
        let product14Days = ProductSubscriptionIOS(
            currency: "USD",
            debugDescription: "Test",
            description: "Test subscription with 14-day trial",
            displayName: "Test",
            displayNameIOS: "Test",
            displayPrice: "$9.99",
            id: "test.14days",
            introductoryPriceAsAmountIOS: "0",
            introductoryPriceIOS: "$0.00",
            introductoryPriceNumberOfPeriodsIOS: "2",  // 14 days / 7 = 2 weeks, * 1 periodCount = 2
            introductoryPricePaymentModeIOS: .freeTrial,
            introductoryPriceSubscriptionPeriodIOS: .week,  // Should be week
            isFamilyShareableIOS: false,
            jsonRepresentationIOS: "{}",
            platform: .ios,
            price: 9.99,
            subscriptionPeriodNumberIOS: "1",
            subscriptionPeriodUnitIOS: .month,
            title: "Test",
            type: .subs,
            typeIOS: .autoRenewableSubscription
        )

        XCTAssertEqual(product14Days.introductoryPriceNumberOfPeriodsIOS, "2",
            "14 days (periodCount=1) should be normalized to 2 weeks")
        XCTAssertEqual(product14Days.introductoryPriceSubscriptionPeriodIOS, .week,
            "14 days should use 'week' as the unit")

        // Test 2: Pay-as-you-go: $0.99/month for 3 months (periodCount = 3)
        let productPayAsYouGo = ProductSubscriptionIOS(
            currency: "USD",
            debugDescription: "Test",
            description: "Test subscription with pay-as-you-go",
            displayName: "Test",
            displayNameIOS: "Test",
            displayPrice: "$9.99",
            id: "test.payasyougo",
            introductoryPriceAsAmountIOS: "0.99",
            introductoryPriceIOS: "$0.99",
            introductoryPriceNumberOfPeriodsIOS: "3",  // 1 month * 3 periodCount = 3
            introductoryPricePaymentModeIOS: .payAsYouGo,
            introductoryPriceSubscriptionPeriodIOS: .month,
            isFamilyShareableIOS: false,
            jsonRepresentationIOS: "{}",
            platform: .ios,
            price: 9.99,
            subscriptionPeriodNumberIOS: "1",
            subscriptionPeriodUnitIOS: .month,
            title: "Test",
            type: .subs,
            typeIOS: .autoRenewableSubscription
        )

        XCTAssertEqual(productPayAsYouGo.introductoryPriceNumberOfPeriodsIOS, "3",
            "Pay-as-you-go: 1 month * 3 periodCount should equal 3 total periods")
        XCTAssertEqual(productPayAsYouGo.introductoryPriceSubscriptionPeriodIOS, .month,
            "Pay-as-you-go should preserve month unit")

        // Test encoding
        let dictionary14Days = OpenIapSerialization.encode(product14Days)
        XCTAssertEqual(dictionary14Days["introductoryPriceNumberOfPeriodsIOS"] as? String, "2")
        XCTAssertEqual(dictionary14Days["introductoryPriceSubscriptionPeriodIOS"] as? String, "week")

        let dictionaryPayAsYouGo = OpenIapSerialization.encode(productPayAsYouGo)
        XCTAssertEqual(dictionaryPayAsYouGo["introductoryPriceNumberOfPeriodsIOS"] as? String, "3")
        XCTAssertEqual(dictionaryPayAsYouGo["introductoryPriceSubscriptionPeriodIOS"] as? String, "month")
    }

    func testErrorCodeKebabCaseInitialization() {
        // Test kebab-case initialization (standard)
        XCTAssertEqual(ErrorCode(rawValue: "already-owned"), .alreadyOwned)
        XCTAssertEqual(ErrorCode(rawValue: "user-cancelled"), .userCancelled)
        XCTAssertEqual(ErrorCode(rawValue: "item-not-owned"), .itemNotOwned)
        XCTAssertEqual(ErrorCode(rawValue: "billing-unavailable"), .billingUnavailable)
        XCTAssertEqual(ErrorCode(rawValue: "sku-not-found"), .skuNotFound)
    }

    func testErrorCodeCamelCaseInitialization() {
        // Test camelCase initialization (react-native-iap compatibility)
        XCTAssertEqual(ErrorCode(rawValue: "AlreadyOwned"), .alreadyOwned)
        XCTAssertEqual(ErrorCode(rawValue: "UserCancelled"), .userCancelled)
        XCTAssertEqual(ErrorCode(rawValue: "ItemNotOwned"), .itemNotOwned)
        XCTAssertEqual(ErrorCode(rawValue: "BillingUnavailable"), .billingUnavailable)
        XCTAssertEqual(ErrorCode(rawValue: "SkuNotFound"), .skuNotFound)
    }

    func testErrorCodeAllCasesWithBothFormats() throws {
        // Test all error codes can be initialized with both formats
        let testCases: [(kebab: String, camel: String, expected: ErrorCode)] = [
            ("unknown", "Unknown", .unknown),
            ("user-cancelled", "UserCancelled", .userCancelled),
            ("user-error", "UserError", .userError),
            ("item-unavailable", "ItemUnavailable", .itemUnavailable),
            ("remote-error", "RemoteError", .remoteError),
            ("network-error", "NetworkError", .networkError),
            ("service-error", "ServiceError", .serviceError),
            ("purchase-verification-failed", "PurchaseVerificationFailed", .purchaseVerificationFailed),
            ("not-prepared", "NotPrepared", .notPrepared),
            ("already-owned", "AlreadyOwned", .alreadyOwned),
            ("developer-error", "DeveloperError", .developerError),
            ("deferred-payment", "DeferredPayment", .deferredPayment),
            ("purchase-error", "PurchaseError", .purchaseError),
            ("sku-not-found", "SkuNotFound", .skuNotFound),
            ("item-not-owned", "ItemNotOwned", .itemNotOwned),
            ("billing-unavailable", "BillingUnavailable", .billingUnavailable),
        ]

        for (kebab, camel, expected) in testCases {
            XCTAssertEqual(ErrorCode(rawValue: kebab), expected,
                "kebab-case '\(kebab)' should map to \(expected)")
            XCTAssertEqual(ErrorCode(rawValue: camel), expected,
                "camelCase '\(camel)' should map to \(expected)")
        }
    }

    func testErrorCodeInvalidValue() {
        // Test that invalid error codes return nil
        XCTAssertNil(ErrorCode(rawValue: "invalid-error"))
        XCTAssertNil(ErrorCode(rawValue: "InvalidError"))
        XCTAssertNil(ErrorCode(rawValue: "nonexistent"))
    }

    // MARK: - Advanced Commerce Data Tests

    func testRequestPurchaseIosPropsWithAdvancedCommerceData() throws {
        let props = RequestPurchaseIosProps(
            advancedCommerceData: "campaign_summer_2025",
            andDangerouslyFinishTransactionAutomatically: false,
            appAccountToken: "user-uuid",
            quantity: 1,
            sku: "dev.hyo.premium",
            withOffer: nil
        )

        XCTAssertEqual(props.sku, "dev.hyo.premium")
        XCTAssertEqual(props.advancedCommerceData, "campaign_summer_2025")
        XCTAssertEqual(props.appAccountToken, "user-uuid")
        XCTAssertEqual(props.quantity, 1)
        XCTAssertEqual(props.andDangerouslyFinishTransactionAutomatically, false)

        // Test encoding/decoding
        let data = try JSONEncoder().encode(props)
        let decoded = try JSONDecoder().decode(RequestPurchaseIosProps.self, from: data)
        XCTAssertEqual(decoded.advancedCommerceData, "campaign_summer_2025")
        XCTAssertEqual(decoded.sku, "dev.hyo.premium")
    }

    func testRequestSubscriptionIosPropsWithAdvancedCommerceData() throws {
        let props = RequestSubscriptionIosProps(
            advancedCommerceData: "affiliate_partner_123",
            andDangerouslyFinishTransactionAutomatically: nil,
            appAccountToken: nil,
            quantity: nil,
            sku: "dev.hyo.subscription.monthly",
            withOffer: nil
        )

        XCTAssertEqual(props.sku, "dev.hyo.subscription.monthly")
        XCTAssertEqual(props.advancedCommerceData, "affiliate_partner_123")

        // Test encoding/decoding
        let data = try JSONEncoder().encode(props)
        let decoded = try JSONDecoder().decode(RequestSubscriptionIosProps.self, from: data)
        XCTAssertEqual(decoded.advancedCommerceData, "affiliate_partner_123")
    }

    func testRequestPurchaseIosPropsWithoutAdvancedCommerceData() throws {
        let props = RequestPurchaseIosProps(
            advancedCommerceData: nil,
            andDangerouslyFinishTransactionAutomatically: nil,
            appAccountToken: nil,
            quantity: nil,
            sku: "dev.hyo.consumable",
            withOffer: nil
        )

        XCTAssertEqual(props.sku, "dev.hyo.consumable")
        XCTAssertNil(props.advancedCommerceData)

        // Test encoding/decoding
        let data = try JSONEncoder().encode(props)
        let decoded = try JSONDecoder().decode(RequestPurchaseIosProps.self, from: data)
        XCTAssertNil(decoded.advancedCommerceData)
    }

    func testRequestPurchasePropsDecoderRejectsBothBranches() throws {
        let json = """
        {
          "requestPurchase": {"apple": {"sku": "dev.hyo.coins"}},
          "requestSubscription": {"apple": {"sku": "dev.hyo.premium"}}
        }
        """

        XCTAssertThrowsError(
            try JSONDecoder().decode(
                RequestPurchaseProps.self,
                from: Data(json.utf8)
            )
        )
    }

    func testRequestPurchasePropsDecoderRejectsMismatchedType() throws {
        let json = """
        {
          "requestSubscription": {"apple": {"sku": "dev.hyo.premium"}},
          "type": "in-app"
        }
        """

        XCTAssertThrowsError(
            try JSONDecoder().decode(
                RequestPurchaseProps.self,
                from: Data(json.utf8)
            )
        )
    }

    func testRequestPurchasePropsDecoderInfersSubscriptionType() throws {
        let json = """
        {"requestSubscription": {"apple": {"sku": "dev.hyo.premium"}}}
        """
        let decoded = try JSONDecoder().decode(
            RequestPurchaseProps.self,
            from: Data(json.utf8)
        )

        XCTAssertEqual(decoded.type, .subs)
    }

    @available(iOS 15.0, macOS 14.0, tvOS 16.0, watchOS 8.0, *)
    func testResolvePurchasePropsUsesAppleField() throws {
        let props = RequestPurchaseProps(
            request: .purchase(RequestPurchasePropsByPlatforms(
                apple: RequestPurchaseIosProps(sku: "dev.hyo.apple")
            ))
        )

        let resolved = try OpenIapStoreKitModule().resolveIOSPurchaseProps(from: props)

        XCTAssertEqual(resolved.sku, "dev.hyo.apple")
    }

    @available(iOS 15.0, macOS 14.0, tvOS 16.0, watchOS 8.0, *)
    @available(iOS 15.0, macOS 14.0, tvOS 16.0, watchOS 8.0, *)
    func testResolveSubscriptionPropsUsesAppleField() throws {
        let props = RequestPurchaseProps(
            request: .subscription(RequestSubscriptionPropsByPlatforms(
                apple: RequestSubscriptionIosProps(sku: "dev.hyo.sub.apple")
            ))
        )

        let resolved = try OpenIapStoreKitModule().resolveIOSPurchaseProps(from: props)

        XCTAssertEqual(resolved.sku, "dev.hyo.sub.apple")
    }

    @available(iOS 15.0, macOS 14.0, tvOS 16.0, watchOS 8.0, *)
    func testResolvePurchasePropsRejectsMutatedQueryOnlyType() throws {
        var props = RequestPurchaseProps(
            request: .purchase(RequestPurchasePropsByPlatforms(
                apple: RequestPurchaseIosProps(sku: "dev.hyo.apple")
            ))
        )
        props.type = .all

        XCTAssertThrowsError(
            try OpenIapStoreKitModule().resolveIOSPurchaseProps(from: props)
        ) { error in
            XCTAssertEqual((error as? PurchaseError)?.code, .developerError)
        }
    }

    func testAdvancedCommerceDataJSONSerialization() throws {
        let props = RequestPurchaseIosProps(
            advancedCommerceData: "promo_code_abc",
            andDangerouslyFinishTransactionAutomatically: nil,
            appAccountToken: nil,
            quantity: nil,
            sku: "dev.hyo.premium",
            withOffer: nil
        )

        let data = try JSONEncoder().encode(props)
        let jsonString = String(data: data, encoding: .utf8)!

        XCTAssertTrue(jsonString.contains("advancedCommerceData"))
        XCTAssertTrue(jsonString.contains("promo_code_abc"))
    }

    func testAdvancedCommerceInfoPeriodSerialization() throws {
        let info = AdvancedCommerceInfoIOS(
            items: [],
            period: SubscriptionPeriodValueIOS(unit: .month, value: 1)
        )

        let data = try JSONEncoder().encode(info)
        let decoded = try JSONDecoder().decode(AdvancedCommerceInfoIOS.self, from: data)

        XCTAssertEqual(decoded.period?.unit, .month)
        XCTAssertEqual(decoded.period?.value, 1)
    }

    #if compiler(>=6.1)
    @available(iOS 18.0, macOS 15.0, tvOS 18.0, watchOS 11.0, *)
    func testStoreKitOfferTypeMappingsPreserveWinBack() {
        XCTAssertEqual(
            StoreKitTypesBridge.standardizedDiscountOfferTypeIOS(from: .introductory),
            .introductory
        )
        XCTAssertEqual(
            StoreKitTypesBridge.standardizedDiscountOfferTypeIOS(from: .promotional),
            .promotional
        )
        XCTAssertNil(StoreKitTypesBridge.standardizedDiscountOfferTypeIOS(from: .winBack))
        XCTAssertEqual(
            StoreKitTypesBridge.purchaseOfferTypeStringIOS(from: .winBack),
            SubscriptionOfferTypeIOS.winBack.rawValue
        )
    }
    #endif

    // MARK: - Subscription-Only Props Tests

    func testRequestSubscriptionIosPropsWithWinBackOffer() throws {
        let winBackOffer = WinBackOfferInputIOS(offerId: "winback_50_off")
        let props = RequestSubscriptionIosProps(
            advancedCommerceData: nil,
            andDangerouslyFinishTransactionAutomatically: nil,
            appAccountToken: nil,
            compactJWS: nil,
            promotionalOfferJWS: nil,
            quantity: nil,
            sku: "dev.hyo.subscription.monthly",
            winBackOffer: winBackOffer,
            withOffer: nil
        )

        XCTAssertEqual(props.sku, "dev.hyo.subscription.monthly")
        XCTAssertNotNil(props.winBackOffer)
        XCTAssertEqual(props.winBackOffer?.offerId, "winback_50_off")

        // Test encoding/decoding
        let data = try JSONEncoder().encode(props)
        let decoded = try JSONDecoder().decode(RequestSubscriptionIosProps.self, from: data)
        XCTAssertEqual(decoded.winBackOffer?.offerId, "winback_50_off")
    }

    func testRequestSubscriptionIosPropsWithPromotionalOfferJWS() throws {
        let jwsOffer = PromotionalOfferJWSInputIOS(jws: "eyJhbGciOiJFUzI1NiIsInR5cCI6IkpXVCJ9...", offerId: "promo_20_off")
        let props = RequestSubscriptionIosProps(
            advancedCommerceData: nil,
            andDangerouslyFinishTransactionAutomatically: nil,
            appAccountToken: nil,
            compactJWS: nil,
            promotionalOfferJWS: jwsOffer,
            quantity: nil,
            sku: "dev.hyo.subscription.yearly",
            winBackOffer: nil,
            withOffer: nil
        )

        XCTAssertEqual(props.sku, "dev.hyo.subscription.yearly")
        XCTAssertNotNil(props.promotionalOfferJWS)
        XCTAssertEqual(props.promotionalOfferJWS?.offerId, "promo_20_off")
        XCTAssertEqual(props.promotionalOfferJWS?.jws, "eyJhbGciOiJFUzI1NiIsInR5cCI6IkpXVCJ9...")

        // Test encoding/decoding
        let data = try JSONEncoder().encode(props)
        let decoded = try JSONDecoder().decode(RequestSubscriptionIosProps.self, from: data)
        XCTAssertEqual(decoded.promotionalOfferJWS?.offerId, "promo_20_off")
        XCTAssertEqual(decoded.promotionalOfferJWS?.jws, "eyJhbGciOiJFUzI1NiIsInR5cCI6IkpXVCJ9...")
    }

    func testRequestSubscriptionIosPropsWithIntroductoryOfferEligibilityCompactJWS() throws {
        let props = RequestSubscriptionIosProps(
            advancedCommerceData: nil,
            andDangerouslyFinishTransactionAutomatically: nil,
            appAccountToken: nil,
            compactJWS: "intro-eligibility-jws",
            promotionalOfferJWS: nil,
            quantity: nil,
            sku: "dev.hyo.subscription.monthly",
            winBackOffer: nil,
            withOffer: nil
        )

        XCTAssertEqual(props.sku, "dev.hyo.subscription.monthly")
        XCTAssertEqual(props.compactJWS, "intro-eligibility-jws")

        // Test encoding/decoding
        let data = try JSONEncoder().encode(props)
        let decoded = try JSONDecoder().decode(RequestSubscriptionIosProps.self, from: data)
        XCTAssertEqual(decoded.compactJWS, "intro-eligibility-jws")
    }

    func testRequestSubscriptionIosPropsWithAllSubscriptionOnlyFields() throws {
        let winBackOffer = WinBackOfferInputIOS(offerId: "winback_offer")
        let jwsOffer = PromotionalOfferJWSInputIOS(jws: "jws_token", offerId: "promo_offer")
        let discountOffer = DiscountOfferInputIOS(
            identifier: "offer123",
            keyIdentifier: "key123",
            nonce: "550e8400-e29b-41d4-a716-446655440000",
            signature: "base64signature",
            timestamp: 1704067200000
        )

        let props = RequestSubscriptionIosProps(
            advancedCommerceData: "campaign_data",
            andDangerouslyFinishTransactionAutomatically: false,
            appAccountToken: "user-uuid-123",
            billingPlanType: .monthly,
            compactJWS: "intro-eligibility-jws",
            promotionalOfferJWS: jwsOffer,
            quantity: 1,
            sku: "dev.hyo.subscription.premium",
            winBackOffer: winBackOffer,
            withOffer: discountOffer
        )

        // Verify all fields
        XCTAssertEqual(props.sku, "dev.hyo.subscription.premium")
        XCTAssertEqual(props.quantity, 1)
        XCTAssertEqual(props.appAccountToken, "user-uuid-123")
        XCTAssertEqual(props.advancedCommerceData, "campaign_data")
        XCTAssertEqual(props.andDangerouslyFinishTransactionAutomatically, false)
        XCTAssertEqual(props.billingPlanType, .monthly)
        XCTAssertEqual(props.compactJWS, "intro-eligibility-jws")
        XCTAssertEqual(props.winBackOffer?.offerId, "winback_offer")
        XCTAssertEqual(props.promotionalOfferJWS?.offerId, "promo_offer")
        XCTAssertEqual(props.withOffer?.keyIdentifier, "key123")

        // Test round-trip encoding/decoding
        let data = try JSONEncoder().encode(props)
        let decoded = try JSONDecoder().decode(RequestSubscriptionIosProps.self, from: data)

        XCTAssertEqual(decoded.sku, props.sku)
        XCTAssertEqual(decoded.billingPlanType, props.billingPlanType)
        XCTAssertEqual(decoded.compactJWS, props.compactJWS)
        XCTAssertEqual(decoded.winBackOffer?.offerId, props.winBackOffer?.offerId)
        XCTAssertEqual(decoded.promotionalOfferJWS?.offerId, props.promotionalOfferJWS?.offerId)
    }

    func testSubscriptionPropsHasSubscriptionOnlyFields() {
        // Verify that RequestSubscriptionIosProps has subscription-only fields
        let subscriptionProps = RequestSubscriptionIosProps(
            advancedCommerceData: nil,
            andDangerouslyFinishTransactionAutomatically: nil,
            appAccountToken: nil,
            billingPlanType: .upFront,
            compactJWS: "intro-eligibility-jws",
            promotionalOfferJWS: PromotionalOfferJWSInputIOS(jws: "jws", offerId: "offer"),
            quantity: nil,
            sku: "sub_sku",
            winBackOffer: WinBackOfferInputIOS(offerId: "winback"),
            withOffer: nil
        )

        // These fields exist on RequestSubscriptionIosProps
        XCTAssertEqual(subscriptionProps.compactJWS, "intro-eligibility-jws")
        XCTAssertEqual(subscriptionProps.billingPlanType, .upFront)
        XCTAssertNotNil(subscriptionProps.promotionalOfferJWS)
        XCTAssertNotNil(subscriptionProps.winBackOffer)

        // RequestPurchaseIosProps does NOT have these fields (compile-time check)
        // This is verified at compile time - if these fields were added to
        // RequestPurchaseIosProps, the code would compile differently
        let purchaseProps = RequestPurchaseIosProps(
            advancedCommerceData: nil,
            andDangerouslyFinishTransactionAutomatically: nil,
            appAccountToken: nil,
            quantity: nil,
            sku: "purchase_sku",
            withOffer: nil
        )

        // Verify purchase props only has common fields
        XCTAssertEqual(purchaseProps.sku, "purchase_sku")
        XCTAssertNil(purchaseProps.quantity)
        XCTAssertNil(purchaseProps.appAccountToken)
        XCTAssertNil(purchaseProps.advancedCommerceData)
        XCTAssertNil(purchaseProps.withOffer)
    }

    func testErrorCodeJSONDecoding() throws {
        // Test decoding from JSON with camelCase (react-native-iap format)
        let jsonCamel = """
        {
            "code": "AlreadyOwned",
            "message": "Item is already owned"
        }
        """
        let errorCamel = try JSONDecoder().decode(PurchaseError.self, from: jsonCamel.data(using: .utf8)!)
        XCTAssertEqual(errorCamel.code, .alreadyOwned)
        XCTAssertEqual(errorCamel.message, "Item is already owned")

        // Test decoding from JSON with kebab-case (standard format)
        let jsonKebab = """
        {
            "code": "already-owned",
            "message": "Item is already owned"
        }
        """
        let errorKebab = try JSONDecoder().decode(PurchaseError.self, from: jsonKebab.data(using: .utf8)!)
        XCTAssertEqual(errorKebab.code, .alreadyOwned)
        XCTAssertEqual(errorKebab.message, "Item is already owned")
    }

    // MARK: - Standardized Offer Types Tests

    func testSubscriptionOfferCreation() throws {
        let offer = SubscriptionOffer(
            basePlanIdAndroid: nil,
            currency: "USD",
            displayPrice: "$0.00",
            id: "intro_offer_001",
            keyIdentifierIOS: "key123",
            localizedPriceIOS: "$0.00",
            nonceIOS: nil,
            numberOfPeriodsIOS: 1,
            offerTagsAndroid: nil,
            offerTokenAndroid: nil,
            paymentMode: .freeTrial,
            period: SubscriptionPeriod(unit: .week, value: 1),
            periodCount: 1,
            price: 0.0,
            pricingPhasesAndroid: nil,
            signatureIOS: nil,
            timestampIOS: nil,
            type: .introductory
        )

        XCTAssertEqual(offer.id, "intro_offer_001")
        XCTAssertEqual(offer.displayPrice, "$0.00")
        XCTAssertEqual(offer.price, 0.0)
        XCTAssertEqual(offer.type, .introductory)
        XCTAssertEqual(offer.paymentMode, .freeTrial)
        XCTAssertEqual(offer.period?.unit, .week)
        XCTAssertEqual(offer.period?.value, 1)
        XCTAssertEqual(offer.periodCount, 1)
        XCTAssertEqual(offer.keyIdentifierIOS, "key123")
        XCTAssertNil(offer.offerTokenAndroid)
    }

    func testSubscriptionOfferSerialization() throws {
        let offer = SubscriptionOffer(
            basePlanIdAndroid: "monthly_base",
            currency: "USD",
            displayPrice: "$4.99",
            id: "promo_summer",
            keyIdentifierIOS: nil,
            localizedPriceIOS: "$4.99",
            nonceIOS: nil,
            numberOfPeriodsIOS: 3,
            offerTagsAndroid: ["summer", "promo"],
            offerTokenAndroid: "token_abc123",
            paymentMode: .payAsYouGo,
            period: SubscriptionPeriod(unit: .month, value: 1),
            periodCount: 3,
            price: 4.99,
            pricingPhasesAndroid: nil,
            signatureIOS: nil,
            timestampIOS: nil,
            type: .promotional
        )

        // Test encoding/decoding
        let data = try JSONEncoder().encode(offer)
        let decoded = try JSONDecoder().decode(SubscriptionOffer.self, from: data)

        XCTAssertEqual(decoded.id, "promo_summer")
        XCTAssertEqual(decoded.type, .promotional)
        XCTAssertEqual(decoded.paymentMode, .payAsYouGo)
        XCTAssertEqual(decoded.basePlanIdAndroid, "monthly_base")
        XCTAssertEqual(decoded.offerTokenAndroid, "token_abc123")
        XCTAssertEqual(decoded.offerTagsAndroid, ["summer", "promo"])
        XCTAssertEqual(decoded.period?.unit, .month)
        XCTAssertEqual(decoded.periodCount, 3)
    }

    func testDiscountOfferTypeEnum() {
        XCTAssertEqual(DiscountOfferType.introductory.rawValue, "introductory")
        XCTAssertEqual(DiscountOfferType.promotional.rawValue, "promotional")
        XCTAssertEqual(DiscountOfferType.oneTime.rawValue, "one-time")

        XCTAssertEqual(DiscountOfferType(rawValue: "introductory"), .introductory)
        XCTAssertEqual(DiscountOfferType(rawValue: "promotional"), .promotional)
        XCTAssertEqual(DiscountOfferType(rawValue: "one-time"), .oneTime)
    }

    func testPaymentModeEnum() {
        XCTAssertEqual(PaymentMode.freeTrial.rawValue, "free-trial")
        XCTAssertEqual(PaymentMode.payAsYouGo.rawValue, "pay-as-you-go")
        XCTAssertEqual(PaymentMode.payUpFront.rawValue, "pay-up-front")
        XCTAssertEqual(PaymentMode.unknown.rawValue, "unknown")

        XCTAssertEqual(PaymentMode(rawValue: "free-trial"), .freeTrial)
        XCTAssertEqual(PaymentMode(rawValue: "pay-as-you-go"), .payAsYouGo)
        XCTAssertEqual(PaymentMode(rawValue: "pay-up-front"), .payUpFront)
        XCTAssertEqual(PaymentMode(rawValue: "unknown"), .unknown)
    }

    func testSubscriptionPeriodUnitEnum() {
        XCTAssertEqual(SubscriptionPeriodUnit.day.rawValue, "day")
        XCTAssertEqual(SubscriptionPeriodUnit.week.rawValue, "week")
        XCTAssertEqual(SubscriptionPeriodUnit.month.rawValue, "month")
        XCTAssertEqual(SubscriptionPeriodUnit.year.rawValue, "year")
        XCTAssertEqual(SubscriptionPeriodUnit.unknown.rawValue, "unknown")
    }

    func testSubscriptionPeriodSerialization() throws {
        let period = SubscriptionPeriod(unit: .month, value: 3)

        let data = try JSONEncoder().encode(period)
        let decoded = try JSONDecoder().decode(SubscriptionPeriod.self, from: data)

        XCTAssertEqual(decoded.unit, .month)
        XCTAssertEqual(decoded.value, 3)
    }

    func testProductSubscriptionIOSWithSubscriptionOffers() throws {
        let standardizedOffer = SubscriptionOffer(
            basePlanIdAndroid: nil,
            currency: "USD",
            displayPrice: "$0.00",
            id: "intro_weekly",
            keyIdentifierIOS: nil,
            localizedPriceIOS: "$0.00",
            nonceIOS: nil,
            numberOfPeriodsIOS: 1,
            offerTagsAndroid: nil,
            offerTokenAndroid: nil,
            paymentMode: .freeTrial,
            period: SubscriptionPeriod(unit: .week, value: 1),
            periodCount: 1,
            price: 0.0,
            pricingPhasesAndroid: nil,
            signatureIOS: nil,
            timestampIOS: nil,
            type: .introductory
        )

        let product = ProductSubscriptionIOS(
            currency: "USD",
            debugDescription: "",
            description: "Premium subscription with offers",
            displayName: "Premium",
            displayNameIOS: "Premium",
            displayPrice: "$9.99",
            id: "dev.hyo.premium",
            introductoryPriceAsAmountIOS: "0",
            introductoryPriceIOS: "$0.00",
            introductoryPriceNumberOfPeriodsIOS: "1",
            introductoryPricePaymentModeIOS: .freeTrial,
            introductoryPriceSubscriptionPeriodIOS: .week,
            isFamilyShareableIOS: true,
            jsonRepresentationIOS: "{}",
            platform: .ios,
            price: 9.99,
            subscriptionOffers: [standardizedOffer],
            subscriptionPeriodNumberIOS: "1",
            subscriptionPeriodUnitIOS: .month,
            title: "Premium",
            type: .subs,
            typeIOS: .autoRenewableSubscription
        )

        XCTAssertNotNil(product.subscriptionOffers)
        XCTAssertEqual(product.subscriptionOffers?.count, 1)
        XCTAssertEqual(product.subscriptionOffers?.first?.id, "intro_weekly")
        XCTAssertEqual(product.subscriptionOffers?.first?.type, .introductory)
        XCTAssertEqual(product.subscriptionOffers?.first?.paymentMode, .freeTrial)

        // Test serialization
        let data = try JSONEncoder().encode(product)
        let decoded = try JSONDecoder().decode(ProductSubscriptionIOS.self, from: data)
        XCTAssertEqual(decoded.subscriptionOffers?.count, 1)
        XCTAssertEqual(decoded.subscriptionOffers?.first?.id, "intro_weekly")
    }

    func testMixedProductSerializationPreservesVariantsAndOrder() {
        let subscription = makeSampleSubscription()
        var product = makeSampleProduct()
        product.type = .inApp
        product.typeIOS = .consumable
        let result = FetchProductsResult.all([
            .productSubscription(.productSubscriptionIos(subscription)),
            .product(.productIos(product)),
        ])

        let payload = OpenIapSerialization.products(result)

        XCTAssertEqual(payload.compactMap { $0["id"] as? String }, [subscription.id, product.id])
        XCTAssertEqual(payload[0]["type"] as? String, ProductType.subs.rawValue)
        XCTAssertEqual(payload[0]["subscriptionGroupIdIOS"] as? String, "group")
        XCTAssertEqual(payload[1]["type"] as? String, ProductType.inApp.rawValue)
    }

    // MARK: - Helpers

    private func makeSampleProduct() -> ProductIOS {
        return ProductIOS(
            currency: "USD",
            debugDescription: "",
            description: "Premium subscription",
            displayName: "Premium",
            displayNameIOS: "Premium",
            displayPrice: "$9.99",
            id: "dev.hyo.premium",
            isFamilyShareableIOS: true,
            jsonRepresentationIOS: "{}",
            platform: .ios,
            price: 9.99,
            subscriptionOffers: nil,
            title: "Premium",
            type: .subs,
            typeIOS: .autoRenewableSubscription
        )
    }

    private func makeSamplePurchase() -> PurchaseIOS {
        PurchaseIOS(
            appAccountToken: nil,
            appBundleIdIOS: "dev.hyo.app",
            countryCodeIOS: "US",
            currencyCodeIOS: "USD",
            currencySymbolIOS: "$",
            environmentIOS: "Production",
            expirationDateIOS: nil,
            id: "transaction",
            ids: ["transaction"],
            isAutoRenewing: false,
            isUpgradedIOS: false,
            offerIOS: nil,
            originalTransactionDateIOS: 1,
            originalTransactionIdentifierIOS: "origin",
            ownershipTypeIOS: "purchased",
            productId: "dev.hyo.premium",
            purchaseState: .purchased,
            purchaseToken: "token",
            quantity: 1,
            quantityIOS: 1,
            reasonIOS: "purchase",
            reasonStringRepresentationIOS: "purchase",
            renewalInfoIOS: nil,
            revocationDateIOS: nil,
            revocationReasonIOS: nil,
            revocationTypeIOS: nil,
            store: .apple,
            storefrontCountryCodeIOS: "US",

            storeId: "apple",
            subscriptionGroupIdIOS: "group",
            transactionDate: 2,
            transactionId: "transaction",
            transactionReasonIOS: "PURCHASE",
            webOrderLineItemIdIOS: nil
        )
    }

    private func makeSamplePurchaseWithRenewalInfo(_ renewalInfo: RenewalInfoIOS) -> PurchaseIOS {
        PurchaseIOS(
            appAccountToken: nil,
            appBundleIdIOS: "dev.hyo.app",
            countryCodeIOS: "US",
            currencyCodeIOS: "USD",
            currencySymbolIOS: "$",
            environmentIOS: "Sandbox",
            expirationDateIOS: 1729087555000,
            id: "2000001034753679",
            ids: nil,
            isAutoRenewing: false,
            isUpgradedIOS: false,
            offerIOS: nil,
            originalTransactionDateIOS: 1729083955000,
            originalTransactionIdentifierIOS: "2000001034753679",
            ownershipTypeIOS: "purchased",
            productId: "dev.hyo.martie.premium",
            purchaseState: .purchased,
            purchaseToken: "jws_token",
            quantity: 1,
            quantityIOS: 1,
            reasonIOS: "purchase",
            reasonStringRepresentationIOS: "purchase",
            renewalInfoIOS: renewalInfo,
            revocationDateIOS: nil,
            revocationReasonIOS: nil,
            revocationTypeIOS: nil,
            store: .apple,
            storefrontCountryCodeIOS: "US",

            storeId: "apple",
            subscriptionGroupIdIOS: "21686373",
            transactionDate: 1729083955000,
            transactionId: "2000001034753679",
            transactionReasonIOS: "PURCHASE",
            webOrderLineItemIdIOS: nil
        )
    }

    private func makeSampleSubscription() -> ProductSubscriptionIOS {
        return ProductSubscriptionIOS(
            currency: "USD",
            debugDescription: "",
            description: "Premium subscription",
            displayName: "Premium",
            displayNameIOS: "Premium",
            displayPrice: "$9.99",
            id: "dev.hyo.premium",
            introductoryPriceAsAmountIOS: "0",
            introductoryPriceIOS: "$0.00",
            introductoryPriceNumberOfPeriodsIOS: "1",
            introductoryPricePaymentModeIOS: .freeTrial,
            introductoryPriceSubscriptionPeriodIOS: .month,
            isFamilyShareableIOS: true,
            jsonRepresentationIOS: "{}",
            platform: .ios,
            price: 9.99,
            subscriptionGroupIdIOS: "group",
            subscriptionOffers: nil,
            subscriptionPeriodNumberIOS: "1",
            subscriptionPeriodUnitIOS: .month,
            title: "Premium",
            type: .subs,
            typeIOS: .autoRenewableSubscription
        )
    }
}
