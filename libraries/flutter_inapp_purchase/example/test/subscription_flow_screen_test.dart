import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_dotenv/flutter_dotenv.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_inapp_purchase/flutter_inapp_purchase.dart';
import 'package:platform/platform.dart';
import 'package:flutter_inapp_purchase_example/src/app_purchase_flow.dart';
import 'package:flutter_inapp_purchase_example/src/screens/subscription_flow_screen.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  const channel = MethodChannel('flutter_inapp');

  late List<MethodCall> log;
  late List<Map<String, dynamic>> ownership;
  late List<Map<String, dynamic>> active;
  Map<String, dynamic>? playProduct;
  PlatformException? recoveryFailure;
  PlatformException? manageFailure;
  final flows = <AppPurchaseFlow>[];

  Widget screen(String operatingSystem) {
    final purchases = AppPurchaseFlow(
      FlutterInappPurchase(
        platform: FakePlatform(operatingSystem: operatingSystem),
      ),
    );
    flows.add(purchases);
    return MaterialApp(home: SubscriptionFlowScreen(purchases: purchases));
  }

  Future<void> deliver(Purchase purchase) async {
    await TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .handlePlatformMessage(
      channel.name,
      const StandardMethodCodec().encodeMethodCall(
        MethodCall('purchase-updated', jsonEncode(purchase.toJson())),
      ),
      (_) {},
    );
  }

  setUp(() {
    log = <MethodCall>[];
    ownership = [];
    active = [];
    playProduct = null;
    recoveryFailure = null;
    manageFailure = null;
    dotenv.loadFromString(isOptional: true);
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(channel, (MethodCall call) async {
      log.add(call);
      switch (call.method) {
        case 'initConnection':
          return true;
        case 'fetchProducts':
          final args = call.arguments as Map<dynamic, dynamic>?;
          final type = (args?['type']?.toString() ?? 'subs')
              .replaceAll('-', '')
              .toLowerCase();
          if (type == 'subs') {
            if (playProduct != null) return [playProduct];
            return <Map<String, dynamic>>[
              <String, dynamic>{
                'platform': 'ios',
                'id': 'dev.hyo.martie.premium',
                'productId': 'dev.hyo.martie.premium',
                'title': 'Premium Monthly',
                'description': 'Unlock premium access',
                'currency': 'USD',
                'displayPrice': '\$4.99',
                'price': '4.99',
                'type': 'subs',
                'displayNameIOS': 'Premium Monthly',
                'isFamilyShareableIOS': false,
                'jsonRepresentationIOS': '{}',
                'typeIOS': 'AUTO_RENEWABLE_SUBSCRIPTION',
                'subscriptionGroupIdIOS': 'group1',
                'subscriptionOffers': <Map<String, dynamic>>[],
              },
            ];
          }
          return [];
        case 'getAvailableItems':
        case 'getPendingTransactionsIOS':
          if (recoveryFailure != null) throw recoveryFailure!;
          return ownership;
        case 'getActiveSubscriptions':
          return active;
        case 'deepLinkToSubscriptions':
          if (manageFailure != null) throw manageFailure!;
          return null;
        case 'verifyPurchaseWithProvider':
          return {
            'provider': 'iapkit',
            'iapkit': {
              'store': 'google',
              'storeId': 'play',
              'isValid': true,
              'state': 'entitled',
              'productId': 'dev.hyo.martie.premium',
            },
          };
        case 'requestPurchase':
        case 'finishTransaction':
          return null;
        case 'endConnection':
          return true;
      }
      return null;
    });
  });

  // The listener's native cleanup after dispose starts from a real microtask,
  // so let real async run before the test ends.
  Future<void> closeScreen(WidgetTester tester) async {
    await tester.pumpWidget(const SizedBox.shrink());
    for (final purchases in flows) {
      purchases.dispose();
    }
    flows.clear();
    await tester.runAsync(() => Future<void>.delayed(Duration.zero));
    await tester.pumpAndSettle();
  }

  tearDown(() {
    debugDefaultTargetPlatformOverride = null;
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(channel, null);
  });

  for (final unsupported in [true, false]) {
    testWidgets(
        'subscription recovery reports only genuine failures ($unsupported)',
        (tester) async {
      recoveryFailure = PlatformException(
        code: unsupported ? 'feature-not-supported' : 'service-error',
        message: 'Recovery unavailable',
      );
      debugDefaultTargetPlatformOverride = TargetPlatform.iOS;
      try {
        await tester.pumpWidget(screen('ios'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Ignore'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Local (IAPKit)'));
        await tester.pumpAndSettle();
        expect(log.where((call) => call.method == 'getPendingTransactionsIOS'),
            isNotEmpty);
        expect(find.textContaining('Purchase recovery failed'),
            unsupported ? findsNothing : findsOneWidget);
        expect(
            log.where((call) => call.method == 'finishTransaction'), isEmpty);
      } finally {
        debugDefaultTargetPlatformOverride = null;
        await closeScreen(tester);
      }
    });
  }

  testWidgets('opens subscription management and shows its error',
      (tester) async {
    await tester.pumpWidget(screen('ios'));
    await tester.pumpAndSettle();
    final manage = find.text('Manage Subscriptions');
    await tester.ensureVisible(manage);
    await tester.tap(manage);
    await tester.pumpAndSettle();
    expect(
      log.where((call) => call.method == 'deepLinkToSubscriptions'),
      hasLength(1),
    );

    manageFailure = PlatformException(
      code: 'service-error',
      message: 'Store unavailable',
      details: 'Response code 2',
    );
    await tester.ensureVisible(manage);
    await tester.tap(manage);
    await tester.pumpAndSettle();
    expect(
      find.text(
        '❌ Purchase Error\n'
        'Code: service-error\n'
        'Message: Failed to open subscription management [service-error]: '
        'Store unavailable\n'
        'Debug: Response code 2',
      ),
      findsOneWidget,
    );
    await closeScreen(tester);
  });

  testWidgets('an inactive subscription grants no access', (tester) async {
    active = [
      const ActiveSubscription(
        productId: 'dev.hyo.martie.premium',
        transactionId: 'pending-subscription',
        transactionDate: 1,
        isActive: false,
      ).toJson(),
    ];
    await tester.pumpWidget(screen('ios'));
    await tester.pumpAndSettle();
    expect(find.text('No active subscriptions found'), findsOneWidget);
    expect(find.text('Subscribe'), findsOneWidget);
    expect(log.where((call) => call.method == 'finishTransaction'), isEmpty);
    await closeScreen(tester);
  });

  testWidgets('renders subscriptions and leaves pending callbacks unfinished',
      (tester) async {
    await tester.pumpWidget(screen('ios'));
    await tester.pumpAndSettle();

    expect(log.where((call) => call.method == 'fetchProducts'), isNotEmpty);
    expect(find.text('Premium Monthly'), findsOneWidget);

    await deliver(
      const PurchaseIOS(
        id: 'pending-subscription',
        transactionId: 'pending-subscription',
        productId: 'dev.hyo.martie.premium',
        purchaseToken: 'test-jws',
        purchaseState: PurchaseState.Pending,
        transactionDate: 1,
        quantity: 1,
        isAutoRenewing: true,
        store: IapStore.Apple,
        storeId: 'apple',
      ),
    );
    await tester.pumpAndSettle();
    expect(log.where((call) => call.method == 'finishTransaction'), isEmpty);
    expect(log.where((call) => call.method == 'verifyPurchaseWithProvider'),
        isEmpty);
    expect(find.textContaining('Payment is pending'), findsOneWidget);

    await closeScreen(tester);
  });

  testWidgets('shows a Play plan change that waits for payment',
      (tester) async {
    debugDefaultTargetPlatformOverride = TargetPlatform.android;
    dotenv.loadFromString(envString: 'IAPKIT_API_KEY=widget-test-public-key');
    try {
      await tester.pumpWidget(screen('android'));
      await tester.pumpAndSettle();

      await deliver(
        const PurchaseAndroid(
          id: 'GPA.1',
          productId: 'dev.hyo.martie.premium',
          purchaseToken: 'play-token',
          purchaseState: PurchaseState.Purchased,
          isAcknowledgedAndroid: true,
          pendingPurchaseUpdateAndroid: PendingPurchaseUpdateAndroid(
            products: ['dev.hyo.martie.premium_year'],
            purchaseToken: 'change-token',
          ),
          transactionDate: 1,
          quantity: 1,
          isAutoRenewing: true,
          store: IapStore.Google,
          storeId: 'play',
        ),
      );
      await tester.pumpAndSettle();

      expect(
        find.textContaining(
          'Plan change to dev.hyo.martie.premium_year is pending. '
          'dev.hyo.martie.premium stays active until it applies.',
        ),
        findsOneWidget,
      );
      // Acknowledged already, so nothing is left to finish.
      expect(log.where((call) => call.method == 'finishTransaction'), isEmpty);
    } finally {
      debugDefaultTargetPlatformOverride = null;
      await closeScreen(tester);
    }
  });

  testWidgets('sends the plan Play owns even when the screen has not loaded it',
      (tester) async {
    debugDefaultTargetPlatformOverride = TargetPlatform.android;
    active = [];
    try {
      await tester.pumpWidget(screen('android'));
      await tester.pumpAndSettle();
      ownership = [
        PurchaseAndroid(
          id: 'current',
          productId: 'dev.hyo.martie.premium_year',
          purchaseToken: 'current-token',
          purchaseState: PurchaseState.Purchased,
          isAcknowledgedAndroid: true,
          transactionDate: 1,
          quantity: 1,
          isAutoRenewing: true,
          store: IapStore.Google,
          storeId: 'play',
        ).toJson(),
      ];

      await tester.ensureVisible(find.text('Subscribe'));
      await tester.tap(find.text('Subscribe'));
      await tester.pumpAndSettle();

      final request =
          log.singleWhere((call) => call.method == 'requestPurchase');
      final arguments = request.arguments as Map<dynamic, dynamic>;
      expect(arguments['purchaseToken'], 'current-token');
      expect(
        arguments['subscriptionProductReplacementParams'],
        {
          'oldProductId': 'dev.hyo.martie.premium_year',
          'replacementMode': 'with-time-proration',
        },
      );
    } finally {
      debugDefaultTargetPlatformOverride = null;
      await closeScreen(tester);
    }
  });

  // Play lists a prepaid plan first, so that is the one it sells.
  Map<String, dynamic> prepaidFirst() {
    SubscriptionOffer offer(String price, int recurrenceMode) =>
        SubscriptionOffer(
          id: price,
          displayPrice: 'offer $price',
          price: 1,
          type: DiscountOfferType.Promotional,
          pricingPhasesAndroid: PricingPhasesAndroid(pricingPhaseList: [
            PricingPhaseAndroid(
              billingCycleCount: 0,
              billingPeriod: 'P1M',
              formattedPrice: price,
              priceAmountMicros: '1',
              priceCurrencyCode: 'USD',
              recurrenceMode: recurrenceMode,
            ),
          ]),
        );
    return ProductSubscriptionAndroid(
      id: 'dev.hyo.martie.premium',
      title: 'Premium Monthly',
      nameAndroid: 'Premium Monthly',
      description: 'Unlock premium access',
      currency: 'USD',
      displayPrice: r'$99.99',
      subscriptionOffers: [offer(r'$7.77', 3), offer(r'$99.99', 1)],
    ).toJson();
  }

  testWidgets('prices the plan Play sells when it lists a prepaid one first',
      (tester) async {
    debugDefaultTargetPlatformOverride = TargetPlatform.android;
    playProduct = prepaidFirst();
    try {
      await tester.pumpWidget(screen('android'));
      await tester.pumpAndSettle();
      expect(find.text(r'$7.77'), findsOneWidget);
      expect(find.text(r'$99.99'), findsNothing);
    } finally {
      debugDefaultTargetPlatformOverride = null;
      await closeScreen(tester);
    }
  });

  for (final (store, prepaid) in [
    (IapStore.Google, false),
    (IapStore.Google, true),
    (IapStore.Amazon, false),
  ]) {
    testWidgets(
        'replaces the current plan in place only on Play '
        '($store${prepaid ? ', prepaid' : ''})', (tester) async {
      debugDefaultTargetPlatformOverride = TargetPlatform.android;
      if (prepaid) playProduct = prepaidFirst();
      active = [
        const ActiveSubscription(
          productId: 'dev.hyo.martie.premium_year',
          purchaseToken: 'current-token',
          transactionId: 'current',
          transactionDate: 1,
          isActive: true,
        ).toJson(),
      ];
      ownership = [
        PurchaseAndroid(
          id: 'current',
          productId: 'dev.hyo.martie.premium_year',
          purchaseToken: 'current-token',
          purchaseState: PurchaseState.Purchased,
          isAcknowledgedAndroid: true,
          transactionDate: 1,
          quantity: 1,
          isAutoRenewing: true,
          store: store,
          storeId: store == IapStore.Google ? 'play' : 'amazon',
        ).toJson(),
      ];
      final onPlay = store == IapStore.Google;
      try {
        await tester.pumpWidget(screen('android'));
        await tester.pumpAndSettle();
        expect(
          find.text('Proration Mode (Test):'),
          onPlay ? findsOneWidget : findsNothing,
        );

        await tester.ensureVisible(find.text('Upgrade/Downgrade'));
        await tester.tap(find.text('Upgrade/Downgrade'));
        await tester.pumpAndSettle();

        final request =
            log.singleWhere((call) => call.method == 'requestPurchase');
        final arguments = request.arguments as Map<dynamic, dynamic>;
        expect(arguments['skus'], ['dev.hyo.martie.premium']);
        expect(arguments['purchaseToken'], onPlay ? 'current-token' : null);
        expect(
          arguments['subscriptionProductReplacementParams'],
          onPlay
              ? {
                  'oldProductId': 'dev.hyo.martie.premium_year',
                  'replacementMode':
                      prepaid ? 'charge-full-price' : 'with-time-proration',
                }
              : null,
        );
      } finally {
        debugDefaultTargetPlatformOverride = null;
        await closeScreen(tester);
      }
    });
  }
}
