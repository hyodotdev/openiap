import StoreKit
import XCTest
@testable import OpenIAP

/// StoreKit values reach the wire as the strings the schema and docs promise,
/// never as Swift debug descriptions such as "RenewalState(rawValue: 1)".
final class StoreKitValueMappingTests: XCTestCase {
    func testSubscriptionStateUsesStoreKitCaseNames() {
        let expected: [(StoreKit.Product.SubscriptionInfo.RenewalState, String)] = [
            (.subscribed, "subscribed"),
            (.expired, "expired"),
            (.inBillingRetryPeriod, "inBillingRetryPeriod"),
            (.inGracePeriod, "inGracePeriod"),
            (.revoked, "revoked"),
            (.init(rawValue: 99), "unknown"),
        ]
        for (state, name) in expected {
            XCTAssertEqual(StoreKitTypesBridge.subscriptionStateIOS(from: state), name)
        }
    }

    func testPriceIncreaseStatusUsesSchemaValues() {
        XCTAssertEqual(StoreKitTypesBridge.priceIncreaseStatusIOS(from: .agreed), "AGREED")
        XCTAssertEqual(StoreKitTypesBridge.priceIncreaseStatusIOS(from: .pending), "PENDING")
        XCTAssertNil(StoreKitTypesBridge.priceIncreaseStatusIOS(from: .noIncreasePending))
    }

    func testRenewalOfferTypeUsesAppStoreNames() {
        XCTAssertEqual(StoreKitTypesBridge.offerTypeNameIOS(from: .introductory), "INTRODUCTORY")
        XCTAssertEqual(StoreKitTypesBridge.offerTypeNameIOS(from: .promotional), "PROMOTIONAL")
        XCTAssertEqual(StoreKitTypesBridge.offerTypeNameIOS(from: .code), "SUBSCRIPTION_OFFER_CODE")
        XCTAssertEqual(StoreKitTypesBridge.offerTypeNameIOS(from: .init(rawValue: 99)), "UNKNOWN")
        #if compiler(>=6.1)
        XCTAssertEqual(StoreKitTypesBridge.offerTypeNameIOS(from: .winBack), "WIN_BACK")
        #endif
    }

    func testPurchaseOfferTypeKeepsTheKebabCaseEnumSpelling() {
        var offerTypes: [(StoreKit.Transaction.OfferType, SubscriptionOfferTypeIOS)] = [
            (.introductory, .introductory),
            (.promotional, .promotional),
        ]
        #if compiler(>=6.1)
        offerTypes.append((.winBack, .winBack))
        #endif
        for (storeKitType, openIapType) in offerTypes {
            XCTAssertEqual(StoreKitTypesBridge.purchaseOfferTypeStringIOS(from: storeKitType), openIapType.rawValue)
        }
        XCTAssertEqual(StoreKitTypesBridge.purchaseOfferTypeStringIOS(from: .code), "subscription-offer-code")
        XCTAssertEqual(StoreKitTypesBridge.purchaseOfferTypeStringIOS(from: .init(rawValue: 99)), "unknown")
    }
}

final class SubscriptionIdFilterTests: XCTestCase {
    func testNilOrEmptyFilterSelectsEveryProduct() {
        XCTAssertTrue(StoreKitTypesBridge.isSelected("premium", by: nil))
        XCTAssertTrue(StoreKitTypesBridge.isSelected("premium", by: []))
    }

    func testNonEmptyFilterSelectsOnlyItsMembers() {
        XCTAssertTrue(StoreKitTypesBridge.isSelected("premium", by: ["basic", "premium"]))
        XCTAssertFalse(StoreKitTypesBridge.isSelected("premium", by: ["basic"]))
    }
}

final class SubscriptionStatusCacheTests: XCTestCase {
    private struct TransientFailure: Error {}

    func testFailedLookupIsRetriedAndSuccessIsCached() async {
        final class Calls { var count = 0 }
        let calls = Calls()
        let cache = StoreKitTypesBridge.SubscriptionStatusCache { _ in
            calls.count += 1
            if calls.count == 1 { throw TransientFailure() }
            return []
        }

        _ = await cache.statuses(for: "group")
        _ = await cache.statuses(for: "group")
        _ = await cache.statuses(for: "group")

        XCTAssertEqual(calls.count, 2, "a failure is retried; a success is loaded once")
        XCTAssertFalse(cache.isUnknown("group"), "a later success clears the failure")
    }

    /// StoreKit lists an expired subscription only in billing grace, so an unreadable status keeps access.
    func testExpiredEntitlementStaysActiveWhenItsStatusIsUnknown() async {
        let past = Date().addingTimeInterval(-60).timeIntervalSince1970 * 1000
        func isActive(_ cache: StoreKitTypesBridge.SubscriptionStatusCache) async -> Bool {
            _ = await cache.statuses(for: "group")
            return StoreKitTypesBridge.isActiveEntitlementIOS(
                expirationDate: past, renewalInfo: nil, subscriptionGroupId: "group", statusCache: cache
            )
        }

        let failing = await isActive(.init { _ in throw TransientFailure() })
        let answering = await isActive(.init { _ in [] })
        XCTAssertTrue(failing)
        XCTAssertFalse(answering)
    }
}
