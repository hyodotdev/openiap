import XCTest
@testable import OpenIAP

/// Reads by product ID must not depend on the store still returning that product.
final class TransactionReadTests: XCTestCase {
    private let unlisted = "dev.openiap.tests.never-listed"

    func testReadsOfAnUnlistedProductReportNoTransaction() async throws {
        let module = OpenIapStoreKitModule()
        let emitted = expectation(description: "purchase error")
        emitted.isInverted = true
        let subscription = module.purchaseErrorListener { _ in emitted.fulfill() }
        defer { module.removeListener(subscription) }
        _ = try await module.initConnection()

        let latest = try await module.latestTransactionIOS(sku: unlisted)
        let entitlement = try await module.currentEntitlementIOS(sku: unlisted)
        let jws = try await module.getTransactionJwsIOS(sku: unlisted)
        let verified = try await module.isTransactionVerifiedIOS(sku: unlisted)
        XCTAssertNil(latest)
        XCTAssertNil(entitlement)
        XCTAssertNil(jws)
        XCTAssertFalse(verified)

        await fulfillment(of: [emitted], timeout: 0.2)
        _ = try await module.endConnection()
    }
}
