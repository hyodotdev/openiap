import Foundation
import OpenIAP

// Maintain previous sample code naming expectations while using generated models
@available(iOS 15.0, *)
typealias OpenIapProduct = ProductIOS
@available(iOS 15.0, *)
typealias OpenIapPurchase = PurchaseIOS
@available(iOS 15.0, *)
typealias OpenIapError = PurchaseError

@available(iOS 15.0, *)
extension PurchaseIOS {
    func matchesVerifiedPendingTransaction(in purchases: [PurchaseIOS]) -> Bool {
        guard store == .apple, storeId == "apple", !id.isEmpty else { return false }
        return purchases.contains {
            $0.store == .apple && $0.storeId == "apple" && $0.id == id && $0.productId == productId &&
            (environmentIOS == nil || $0.environmentIOS == environmentIOS) &&
            $0.revocationDateIOS == nil && $0.isUpgradedIOS != true &&
            ($0.expirationDateIOS ?? .infinity) > Date().timeIntervalSince1970 * 1000
        }
    }

    func acceptsIapkitVerification(_ result: RequestVerifyPurchaseWithIapkitResult?, isConsumable: Bool) -> Bool {
        guard let result, result.isValid, matchesIapkitIdentity(result) else { return false }
        return result.state == (isConsumable ? .readyToConsume : .entitled)
    }

    /// IAPKit's settled no: this transaction expired or was refunded. The App Store
    /// hands an unfinished transaction back instead of selling the product again,
    /// so it is finished without granting anything.
    func isSettledInvalidIapkitVerification(_ result: RequestVerifyPurchaseWithIapkitResult?) -> Bool {
        guard let result, !result.isValid, matchesIapkitIdentity(result) else { return false }
        return result.state == .expired || result.state == .canceled
    }

    private func matchesIapkitIdentity(_ result: RequestVerifyPurchaseWithIapkitResult) -> Bool {
        guard result.store == .apple, result.storeId == storeId, result.productId == productId else { return false }
        if let expected = environmentIOS { return result.environment == expected }
        return true
    }

    var isSubscription: Bool {
        if expirationDateIOS != nil { return true }
        if isAutoRenewing { return true }
        // Newly purchased subscriptions can report neither expiration nor auto-renew yet,
        // but StoreKit always adds the subscription group identifier for them.
        if let groupId = subscriptionGroupIdIOS, groupId.isEmpty == false { return true }
        return false
    }
}

@available(iOS 15.0, *)
extension OpenIAP.Purchase {
    func asIOS() -> OpenIapPurchase? {
        if case let .purchaseIos(value) = self {
            return value
        }
        return nil
    }
}
