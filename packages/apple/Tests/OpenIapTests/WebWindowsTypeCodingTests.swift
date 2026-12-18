import XCTest
@testable import OpenIAP

/// Wire-shape checks for the hosted-checkout and Microsoft Store members of the generated unions.
final class WebWindowsTypeCodingTests: XCTestCase {
    private func purchase(_ typename: String, _ store: String, _ extra: [String: Any] = [:]) -> [String: Any] {
        let common: [String: Any] = [
            "__typename": typename, "store": store, "id": "txn", "productId": "sku", "quantity": 1,
            "isAutoRenewing": false, "purchaseState": "purchased", "transactionDate": 1.0,
        ]
        let member: [String: Any] = typename == "PurchaseWeb"
            ? ["transactionId": "txn", "isFinishedWeb": false]
            : ["isFinishedWindows": false]
        return common.merging(member) { $1 }.merging(extra) { $1 }
    }

    private func product(_ typename: String, _ platform: String, _ type: String, _ extra: [String: Any]) -> [String: Any] {
        let common: [String: Any] = [
            "__typename": typename, "id": "sku", "title": "Title", "description": "Description",
            "displayPrice": "$1.00", "currency": "USD", "platform": platform, "type": type,
        ]
        return common.merging(extra) { $1 }
    }

    private let monthly: [String: Any] = ["unit": "month", "value": 1]

    private func decode<T: Decodable>(_ type: T.Type, _ object: [String: Any]) throws -> T {
        try JSONDecoder().decode(type, from: JSONSerialization.data(withJSONObject: object))
    }

    private func dictionary<T: Encodable>(_ value: T) throws -> [String: Any] {
        try XCTUnwrap(JSONSerialization.jsonObject(with: JSONEncoder().encode(value)) as? [String: Any])
    }

    func testEachNewStoreCasePairsWithItsOwnStoreId() throws {
        for (id, store) in [("microsoft", IapStore.microsoft), ("stripe", .stripe), ("paddle", .paddle)] {
            XCTAssertEqual(IapStore(rawValue: id), store)
            let typename = store == .microsoft ? "PurchaseWindows" : "PurchaseWeb"
            let decoded = try decode(Purchase.self, purchase(typename, id))
            XCTAssertEqual(decoded.store, store)
            XCTAssertEqual(decoded.storeId, id)
            XCTAssertThrowsError(try decode(Purchase.self, purchase(typename, id, ["storeId": "other_store"])))
            XCTAssertThrowsError(try decode(Purchase.self, purchase(typename, "unknown", ["storeId": id])))
        }
    }

    func testWebPurchaseDecodesThroughTheUnionAndRoundTrips() throws {
        let wire = purchase("PurchaseWeb", "stripe", ["isFinishedWeb": true, "currentPlanId": "plan"])
        guard case let .purchaseWeb(web) = try decode(Purchase.self, wire) else { return XCTFail("Expected the web member") }
        XCTAssertEqual(web.transactionId, "txn")
        XCTAssertTrue(web.isFinishedWeb)
        XCTAssertEqual(web.currentPlanId, "plan")

        let encoded = try dictionary(Purchase.purchaseWeb(web))
        XCTAssertEqual(encoded["__typename"] as? String, "PurchaseWeb")
        XCTAssertEqual(encoded["store"] as? String, "stripe")
        guard case let .purchaseWeb(again) = try decode(Purchase.self, encoded) else { return XCTFail("Expected the web member") }
        XCTAssertEqual(again.id, web.id)

        let other = try decode(Purchase.self, purchase("PurchaseWeb", "unknown", ["storeId": "my_provider"]))
        XCTAssertEqual(other.store, .unknown)
        XCTAssertEqual(other.storeId, "my_provider")
    }

    func testWindowsPurchaseDecodesThroughTheUnionAndRoundTrips() throws {
        let wire = purchase("PurchaseWindows", "microsoft", ["isFinishedWindows": true, "expirationDateWindows": 2.0])
        guard case let .purchaseWindows(windows) = try decode(Purchase.self, wire) else { return XCTFail("Expected the Windows member") }
        XCTAssertNil(windows.transactionId)
        XCTAssertNil(windows.purchaseToken)
        XCTAssertTrue(windows.isFinishedWindows)
        XCTAssertEqual(windows.expirationDateWindows, 2.0)

        let encoded = try dictionary(Purchase.purchaseWindows(windows))
        XCTAssertEqual(encoded["__typename"] as? String, "PurchaseWindows")
        XCTAssertEqual(encoded["storeId"] as? String, "microsoft")
        guard case .purchaseWindows = try decode(Purchase.self, encoded) else { return XCTFail("Expected the Windows member") }
    }

    func testPurchaseInputDecodesTaggedPurchasesAsTheirOwnMember() throws {
        guard case .purchaseWeb = try OpenIapSerialization.purchaseInput(from: purchase("PurchaseWeb", "stripe")) else {
            return XCTFail("Expected the web member")
        }
        guard case .purchaseWindows = try OpenIapSerialization.purchaseInput(from: purchase("PurchaseWindows", "microsoft")) else {
            return XCTFail("Expected the Windows member")
        }
    }

    func testPurchaseInputReadsAnUntaggedOrUnknownTagAsIOS() throws {
        let ios: [String: Any] = ["platform": "ios", "transactionId": "txn"]
        for tag in ["Purchase", NSNull()] as [Any] {
            let wire = purchase("PurchaseIOS", "apple", ios).merging(["__typename": tag]) { $1 }
            guard case .purchaseIos = try OpenIapSerialization.purchaseInput(from: wire) else {
                return XCTFail("Expected the iOS member for tag \(tag)")
            }
        }
    }

    func testWebAndWindowsProductsSelectTheirUnionLeaf() throws {
        let web = product("ProductWeb", "web", "in-app", ["isConsumableWeb": true])
        guard case let .productWeb(webProduct) = try decode(Product.self, web) else { return XCTFail("Expected ProductWeb") }
        XCTAssertTrue(webProduct.isConsumableWeb)
        XCTAssertEqual(webProduct.platform, .web)

        let windows = product("ProductWindows", "windows", "in-app", ["storeProductIdWindows": "9NBLGGH4R315", "isConsumableWindows": false])
        guard case let .productWindows(windowsProduct) = try decode(Product.self, windows) else { return XCTFail("Expected ProductWindows") }
        XCTAssertEqual(windowsProduct.storeProductIdWindows, "9NBLGGH4R315")
        XCTAssertEqual(windowsProduct.platform, .windows)

        let webPlan = product("ProductSubscriptionWeb", "web", "subs", ["subscriptionPeriodWeb": monthly, "subscriptionTierWeb": 2])
        guard case let .productSubscriptionWeb(webSubscription) = try decode(ProductSubscription.self, webPlan) else {
            return XCTFail("Expected ProductSubscriptionWeb")
        }
        XCTAssertEqual(webSubscription.subscriptionPeriodWeb.unit, .month)
        XCTAssertEqual(webSubscription.subscriptionTierWeb, 2)

        let windowsPlan = product("ProductSubscriptionWindows", "windows", "subs", ["storeProductIdWindows": "9P7SGH34JT0R", "subscriptionPeriodWindows": monthly])
        guard case let .productSubscriptionWindows(windowsSubscription) = try decode(ProductSubscription.self, windowsPlan) else {
            return XCTFail("Expected ProductSubscriptionWindows")
        }
        XCTAssertEqual(windowsSubscription.subscriptionPeriodWindows.value, 1)

        for (wire, typename) in [(web, "ProductWeb"), (windows, "ProductWindows")] {
            guard case .product = try decode(ProductOrSubscription.self, wire) else { return XCTFail("Expected a product leaf") }
            XCTAssertEqual(try dictionary(try decode(ProductOrSubscription.self, wire))["__typename"] as? String, typename)
        }
        for (wire, typename) in [(webPlan, "ProductSubscriptionWeb"), (windowsPlan, "ProductSubscriptionWindows")] {
            guard case .productSubscription = try decode(ProductOrSubscription.self, wire) else { return XCTFail("Expected a subscription leaf") }
            XCTAssertEqual(try dictionary(try decode(ProductOrSubscription.self, wire))["__typename"] as? String, typename)
        }
        XCTAssertThrowsError(try decode(ProductSubscription.self, product("ProductSubscriptionWeb", "web", "subs", [:])))
    }

    func testActiveSubscriptionCarriesTheWebAndWindowsFields() throws {
        let wire: [String: Any] = [
            "productId": "premium", "isActive": true, "transactionId": "txn", "transactionDate": 1.0,
            "expirationDateWeb": 2.0, "willRenewWeb": false, "pendingProductIdWeb": "premium_year",
            "environmentWeb": "sandbox", "expirationDateWindows": 3.0,
        ]
        let decoded = try decode(ActiveSubscription.self, wire)
        XCTAssertEqual(decoded.expirationDateWeb, 2.0)
        XCTAssertEqual(decoded.willRenewWeb, false)
        XCTAssertEqual(decoded.pendingProductIdWeb, "premium_year")
        XCTAssertEqual(decoded.environmentWeb, "sandbox")
        XCTAssertEqual(decoded.expirationDateWindows, 3.0)

        let encoded = try dictionary(decoded)
        XCTAssertEqual(encoded["expirationDateWeb"] as? Double, 2.0)
        XCTAssertEqual(encoded["expirationDateWindows"] as? Double, 3.0)
    }
}
