import SwiftUI
import OpenIAP

/// Calls every store API that needs no purchase, sign-in, or store screen.
@available(iOS 15.0, *)
struct StoreApiCheckCard: View {
    /// `run` returns whether the store's answer makes sense, not only that it answered.
    private struct Check {
        let name: String
        let run: () async throws -> Bool
    }

    private struct Result: Identifiable {
        let name: String
        let error: String?
        var id: String { name }
    }

    @State private var isRunning = false
    @State private var results: [Result] = []

    private static let iap = OpenIapModule.shared
    private static let certifiedId = "dev.hyo.martie.certified"
    private static let subscriptionId = "dev.hyo.martie.premium"
    private static let inAppIds = ["dev.hyo.martie.10bulbs", "dev.hyo.martie.30bulbs", certifiedId]
    private static let subscriptionIds = [subscriptionId, "dev.hyo.martie.premium_year"]

    private static func fetchSubscriptions() async throws -> [ProductSubscription] {
        let request = ProductRequest(skus: subscriptionIds, type: .subs)
        guard case .subscriptions(let items) = try await iap.fetchProducts(request) else { return [] }
        return items ?? []
    }

    /// Whether the priced items have exactly these types.
    private static func loads(_ skus: [String], _ type: ProductQueryType, _ expected: Set<ProductType>) async throws -> Bool {
        let items: [any ProductCommon]
        switch try await iap.fetchProducts(ProductRequest(skus: skus, type: type)) {
        case .products(let products): items = products ?? []
        case .subscriptions(let subscriptions): items = subscriptions ?? []
        case .all(let all):
            items = (all ?? []).map { item in
                switch item {
                case .product(let product): return product
                case .productSubscription(let subscription): return subscription
                }
            }
        }
        return Set(items.filter { !$0.displayPrice.isEmpty }.map(\.type)) == expected
    }

    /// The certified product's id when the purchases list it, else nil.
    private static func certifiedIn(_ purchaseIds: [String]) -> String? {
        purchaseIds.contains(certifiedId) ? certifiedId : nil
    }

    private static let checks: [Check] = [
        Check(name: "fetchProducts all") { try await loads(inAppIds + subscriptionIds, .all, [.inApp, .subs]) },
        Check(name: "fetchProducts in-app") { try await loads(inAppIds, .inApp, [.inApp]) },
        Check(name: "fetchProducts subs") { try await loads(subscriptionIds, .subs, [.subs]) },
        Check(name: "getStorefront") { try await !iap.getStorefront().isEmpty },
        Check(name: "getAvailablePurchases") {
            try await iap.getAvailablePurchases(nil).allSatisfy { !$0.productId.isEmpty }
        },
        Check(name: "getActiveSubscriptions") {
            try await iap.getActiveSubscriptions(nil).allSatisfy { !$0.productId.isEmpty }
        },
        Check(name: "hasActiveSubscriptions") {
            let active = try await iap.getActiveSubscriptions(nil)
            return try await iap.hasActiveSubscriptions(nil) == !active.isEmpty
        },
        Check(name: "isExternalPurchaseLinkAvailable") {
            _ = try await iap.isExternalPurchaseLinkAvailable()
            return true
        },
        Check(name: "canMakePaymentsIOS") { try await iap.canMakePaymentsIOS() },
        Check(name: "currentEntitlementIOS") {
            let active = try await iap.getAvailablePurchases(PurchaseOptions(onlyIncludeActiveItemsIOS: true))
            let listed = certifiedIn(active.map(\.productId))
            return try await iap.currentEntitlementIOS(sku: certifiedId)?.productId == listed
        },
        Check(name: "latestTransactionIOS") {
            let listed = certifiedIn(try await iap.getAllTransactionsIOS().map(\.productId))
            return try await iap.latestTransactionIOS(sku: certifiedId)?.productId == listed
        },
        Check(name: "isTransactionVerifiedIOS") {
            let latest = try await iap.latestTransactionIOS(sku: certifiedId)
            return try await iap.isTransactionVerifiedIOS(sku: certifiedId) == (latest != nil)
        },
        Check(name: "getTransactionJwsIOS") {
            let latest = try await iap.latestTransactionIOS(sku: certifiedId)
            return (try await iap.getTransactionJwsIOS(sku: certifiedId) ?? "").isEmpty == (latest == nil)
        },
        Check(name: "getAllTransactionsIOS") {
            try await iap.getAllTransactionsIOS().allSatisfy { !$0.productId.isEmpty }
        },
        Check(name: "getPendingTransactionsIOS") {
            try await iap.getPendingTransactionsIOS().allSatisfy { !$0.productId.isEmpty }
        },
        Check(name: "subscriptionStatusIOS") {
            try await iap.subscriptionStatusIOS(sku: subscriptionId).allSatisfy { !$0.state.isEmpty }
        },
        Check(name: "isEligibleForIntroOfferIOS") {
            let groupId = try await fetchSubscriptions().lazy.compactMap { item -> String? in
                guard case .productSubscriptionIos(let product) = item else { return nil }
                return product.subscriptionGroupIdIOS
            }.first
            guard let groupId else { return false }
            _ = try await iap.isEligibleForIntroOfferIOS(groupID: groupId)
            return true
        },
        Check(name: "getReceiptDataIOS") { try await iap.getReceiptDataIOS() != "" },
        // Nil unless the app was opened from a promoted product.
        Check(name: "getPromotedProductIOS") { try await iap.getPromotedProductIOS()?.id != "" },
        Check(name: "canPresentExternalPurchaseNoticeIOS") {
            _ = try await iap.canPresentExternalPurchaseNoticeIOS()
            return true
        },
        Check(name: "isEligibleForExternalPurchaseCustomLinkIOS") {
            _ = try await iap.isEligibleForExternalPurchaseCustomLinkIOS()
            return true
        },
    ]

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Button(isRunning ? "Checking..." : "Check Store APIs") {
                Task { await runChecks() }
            }
            .buttonStyle(.borderedProminent)
            .disabled(isRunning)

            if !results.isEmpty && !isRunning {
                let failed = results.filter { $0.error != nil }.count
                Text("API check: \(results.count - failed) passed, \(failed) failed")
                    .font(.headline)
            }

            ForEach(results) { result in
                Text(result.error.map { "❌ \(result.name): \($0)" } ?? "✅ \(result.name)")
                    .font(.caption)
                    .foregroundColor(.secondary)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func runChecks() async {
        isRunning = true
        var finished: [Result] = []
        for check in Self.checks {
            do {
                let ok = try await check.run()
                finished.append(Result(name: check.name, error: ok ? nil : "unexpected result"))
            } catch {
                finished.append(Result(name: check.name, error: error.localizedDescription))
            }
        }
        results = finished
        isRunning = false
    }
}
