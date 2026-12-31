import 'package:flutter_inapp_purchase/flutter_inapp_purchase.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test(
      'published root confirmation helpers remain callable until the next major',
      () async {
    const purchase = PurchaseIOS(
      id: 'tx-premium',
      transactionId: 'tx-premium',
      productId: 'premium',
      store: IapStore.Apple,
      storeId: 'apple',
      purchaseState: PurchaseState.Purchased,
      transactionDate: 1,
      quantity: 1,
      isAutoRenewing: false,
      purchaseToken: 'synthetic-jws',
    );
    final result = VerifyPurchaseWithProviderResult.fromJson({
      'provider': 'iapkit',
      'iapkit': {
        'store': 'apple',
        'storeId': 'apple',
        'isValid': true,
        'state': 'entitled',
        'productId': 'premium'
      },
    });
    const options = IapkitConfirmationOptions();
    // ignore: deprecated_member_use_from_same_package
    final props = toIapkitVerificationProps(purchase, options);
    expect(props.iapkit?.apple?.jws, 'synthetic-jws');
    // ignore: deprecated_member_use_from_same_package
    expect(readIapkitVerification(result, purchase, isConsumable: false),
        isA<PurchaseEntitled>());
    // ignore: deprecated_member_use_from_same_package
    final iapkit = createIapkitConfirmation((_) async => result, options);
    expect(
        await iapkit(purchase, isConsumable: false), isA<PurchaseEntitled>());
    // ignore: deprecated_member_use_from_same_package
    final device = createDeviceConfirmationIOS(() async => [purchase]);
    expect(
        await device(purchase, isConsumable: false), isA<PurchaseEntitled>());
  });

  test('IAPKit refuses hosted checkout and Microsoft Store purchases', () {
    const web = PurchaseWeb(
      id: 'txn',
      isAutoRenewing: false,
      isFinishedWeb: false,
      productId: 'premium',
      purchaseState: PurchaseState.Purchased,
      purchaseToken: 'cs_test_1',
      quantity: 1,
      store: IapStore.Stripe,
      storeId: 'stripe',
      transactionDate: 0,
      transactionId: 'txn',
    );
    const paddle = PurchaseWeb(
      id: 'txn',
      isAutoRenewing: false,
      isFinishedWeb: false,
      productId: 'premium',
      purchaseState: PurchaseState.Purchased,
      purchaseToken: 'txn_1',
      quantity: 1,
      store: IapStore.Paddle,
      storeId: 'paddle',
      transactionDate: 0,
      transactionId: 'txn',
    );
    const windows = PurchaseWindows(
      id: 'license',
      isAutoRenewing: false,
      isFinishedWindows: true,
      productId: 'premium',
      purchaseState: PurchaseState.Purchased,
      quantity: 1,
      store: IapStore.Microsoft,
      storeId: 'microsoft',
      transactionDate: 0,
    );
    for (final purchase in <Purchase>[web, paddle, windows]) {
      expect(
        // ignore: deprecated_member_use_from_same_package
        () => toIapkitVerificationProps(
            purchase, const IapkitConfirmationOptions()),
        throwsA(isA<PurchaseError>()
            .having((e) => e.code, 'code', ErrorCode.FeatureNotSupported)
            .having((e) => e.message, 'message',
                contains('@hyodotdev/openiap-web'))),
      );
    }
  });

  test('an IAPKit verdict never grants a store this confirmer cannot finish',
      () {
    VerifyPurchaseWithProviderResult entitled(String store, String storeId) =>
        VerifyPurchaseWithProviderResult.fromJson({
          'provider': 'iapkit',
          'iapkit': {
            'store': store,
            'storeId': storeId,
            'isValid': true,
            'state': 'entitled',
            'productId': 'premium'
          },
        });
    PurchaseWeb web(IapStore store, String storeId) => PurchaseWeb(
          id: 'txn',
          isAutoRenewing: false,
          isFinishedWeb: false,
          productId: 'premium',
          purchaseState: PurchaseState.Purchased,
          purchaseToken: 'token',
          quantity: 1,
          store: store,
          storeId: storeId,
          transactionDate: 0,
          transactionId: 'txn',
        );
    const windows = PurchaseWindows(
      id: 'license',
      isAutoRenewing: false,
      isFinishedWindows: true,
      productId: 'premium',
      purchaseState: PurchaseState.Purchased,
      quantity: 1,
      store: IapStore.Microsoft,
      storeId: 'microsoft',
      transactionDate: 0,
    );
    const apple = PurchaseIOS(
      id: 'tx-premium',
      transactionId: 'tx-premium',
      productId: 'premium',
      store: IapStore.Apple,
      storeId: 'apple',
      purchaseState: PurchaseState.Purchased,
      transactionDate: 1,
      quantity: 1,
      isAutoRenewing: false,
      purchaseToken: 'synthetic-jws',
    );
    final cases = <(
      Purchase,
      VerifyPurchaseWithProviderResult,
      IapkitConfirmationOptions
    )>[
      (
        web(IapStore.Stripe, 'stripe'),
        entitled('stripe', 'stripe'),
        const IapkitConfirmationOptions()
      ),
      (
        web(IapStore.Paddle, 'paddle'),
        entitled('paddle', 'paddle'),
        const IapkitConfirmationOptions()
      ),
      (
        windows,
        entitled('microsoft', 'microsoft'),
        const IapkitConfirmationOptions()
      ),
      // A verifyAs that names no store this confirmer knows grants nothing.
      (
        apple,
        entitled('apple', 'apple'),
        IapkitConfirmationOptions(verifyAs: (_) => IapStore.Unknown)
      ),
    ];
    for (final (purchase, result, options) in cases) {
      expect(
        // ignore: deprecated_member_use_from_same_package
        () => readIapkitVerification(result, purchase,
            isConsumable: false, options: options),
        throwsA(isA<PurchaseError>()
            .having((e) => e.code, 'code', ErrorCode.PurchaseVerificationFailed)
            .having((e) => e.message, 'message', contains('cannot grant'))),
        reason: purchase.store.value,
      );
    }
  });
}
