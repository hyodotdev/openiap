import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_inapp_purchase/flutter_inapp_purchase.dart';

import '../constants.dart';

final _iap = FlutterInappPurchase.instance;
final _certifiedId = IapConstants.nonConsumableProductIds.first;
final _subscriptionId = IapConstants.subscriptionProductIds.first;

/// Whether the priced items have exactly these types. Google Play answers an
/// unknown SKU with a placeholder that has no price.
Future<bool> _loads(
  List<String> skus,
  ProductQueryType type,
  Set<ProductType> expected,
) async {
  final items = await _iap.fetchProducts<ProductCommon>(skus: skus, type: type);
  final priced = items.where((item) => item.displayPrice.isNotEmpty);
  return setEquals(priced.map((item) => item.type).toSet(), expected);
}

/// The certified product's id when the purchases list it, else null.
String? _certifiedIn(List<Purchase> purchases) =>
    purchases.any((purchase) => purchase.productId == _certifiedId)
        ? _certifiedId
        : null;

/// Each check returns whether the store's answer makes sense, not only that it
/// answered.
final _sharedChecks = <String, Future<bool> Function()>{
  'fetchProducts all': () => _loads(
        IapConstants.allProductIds,
        ProductQueryType.All,
        {ProductType.InApp, ProductType.Subs},
      ),
  'fetchProducts in-app': () => _loads(
        IapConstants.inAppProductIds,
        ProductQueryType.InApp,
        {ProductType.InApp},
      ),
  'fetchProducts subs': () => _loads(
        IapConstants.subscriptionProductIds,
        ProductQueryType.Subs,
        {ProductType.Subs},
      ),
  'getStorefront': () async => (await _iap.getStorefront()).isNotEmpty,
  'getAvailablePurchases': () async => (await _iap.getAvailablePurchases())
      .every((purchase) => purchase.productId.isNotEmpty),
  'getActiveSubscriptions': () async => (await _iap.getActiveSubscriptions())
      .every((subscription) => subscription.productId.isNotEmpty),
  'hasActiveSubscriptions': () async =>
      await _iap.hasActiveSubscriptions() ==
      (await _iap.getActiveSubscriptions()).isNotEmpty,
  'isExternalPurchaseLinkAvailable': () async {
    await _iap.isExternalPurchaseLinkAvailable();
    return true;
  },
};

final _androidChecks = <String, Future<bool> Function()>{
  'isBillingProgramAvailableAndroid': () async {
    const program = BillingProgramAndroid.ExternalOffer;
    final result = await _iap.isBillingProgramAvailableAndroid(program);
    return result.billingProgram == program;
  },
};

final _iosChecks = <String, Future<bool> Function()>{
  'canMakePaymentsIOS': () => _iap.canMakePaymentsIOS(),
  'currentEntitlementIOS': () async =>
      (await _iap.currentEntitlementIOS(_certifiedId))?.productId ==
      _certifiedIn(await _iap.getAvailablePurchases()),
  'latestTransactionIOS': () async =>
      (await _iap.latestTransactionIOS(_certifiedId))?.productId ==
      _certifiedIn(await _iap.getAllTransactionsIOS()),
  'isTransactionVerifiedIOS': () async =>
      await _iap.isTransactionVerifiedIOS(_certifiedId) ==
      (await _iap.latestTransactionIOS(_certifiedId) != null),
  'getTransactionJwsIOS': () async =>
      (await _iap.getTransactionJwsIOS(_certifiedId) ?? '').isEmpty ==
      (await _iap.latestTransactionIOS(_certifiedId) == null),
  'getAllTransactionsIOS': () async => (await _iap.getAllTransactionsIOS())
      .every((purchase) => purchase.productId.isNotEmpty),
  'getPendingTransactionsIOS': () async =>
      (await _iap.getPendingTransactionsIOS())
          .every((purchase) => purchase.productId.isNotEmpty),
  'subscriptionStatusIOS': () async =>
      (await _iap.subscriptionStatusIOS(_subscriptionId))
          .every((status) => status.state.isNotEmpty),
  'isEligibleForIntroOfferIOS': () async {
    final items = await _iap.fetchProducts<ProductCommon>(
      skus: [_subscriptionId],
      type: ProductQueryType.Subs,
    );
    final groupId = items
        .whereType<ProductSubscriptionIOS>()
        .map((item) => item.subscriptionGroupIdIOS)
        .nonNulls
        .firstOrNull;
    if (groupId == null) return false;
    await _iap.isEligibleForIntroOfferIOS(groupId);
    return true;
  },
  'getReceiptDataIOS': () async => await _iap.getReceiptDataIOS() != '',
  // Null unless the app was opened from a promoted product.
  'getPromotedProductIOS': () async =>
      (await _iap.getPromotedProductIOS())?.id != '',
  'canPresentExternalPurchaseNoticeIOS': () async {
    // ignore: deprecated_member_use
    await _iap.canPresentExternalPurchaseNoticeIOS();
    return true;
  },
  'isEligibleForExternalPurchaseCustomLinkIOS': () async {
    // ignore: deprecated_member_use
    await _iap.isEligibleForExternalPurchaseCustomLinkIOS();
    return true;
  },
};

/// Calls every store API that needs no purchase, sign-in, or store screen.
class StoreApiCheck extends StatefulWidget {
  const StoreApiCheck({super.key});

  @override
  State<StoreApiCheck> createState() => _StoreApiCheckState();
}

class _StoreApiCheckState extends State<StoreApiCheck> {
  bool _running = false;
  List<({String name, String? error})> _results = [];

  Future<void> _runChecks() async {
    setState(() => _running = true);
    final checks = {
      ..._sharedChecks,
      ...(Platform.isAndroid ? _androidChecks : _iosChecks),
    };
    final results = <({String name, String? error})>[];
    for (final MapEntry(key: name, value: run) in checks.entries) {
      String? error;
      try {
        if (!await run()) error = 'unexpected result';
      } catch (e) {
        error = e is PurchaseError ? e.message : e.toString();
      }
      results.add((name: name, error: error));
    }
    if (!mounted) return;
    setState(() {
      _running = false;
      _results = results;
    });
  }

  @override
  Widget build(BuildContext context) {
    final failed = _results.where((result) => result.error != null).length;
    return Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          ElevatedButton(
            onPressed: _running ? null : _runChecks,
            child: Text(_running ? 'Checking...' : 'Check Store APIs'),
          ),
          if (_results.isNotEmpty && !_running)
            Text(
              'API check: ${_results.length - failed} passed, $failed failed',
              style: const TextStyle(fontWeight: FontWeight.w600),
            ),
          for (final (:name, :error) in _results)
            Text(
              error == null ? '✅ $name' : '❌ $name: $error',
              style: TextStyle(fontSize: 12, color: Colors.grey[600]),
            ),
        ],
      ),
    );
  }
}
