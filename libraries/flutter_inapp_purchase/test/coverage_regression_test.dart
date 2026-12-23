import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_inapp_purchase/flutter_inapp_purchase.dart';
import 'package:flutter_inapp_purchase/types.dart' as types;
import 'package:flutter_test/flutter_test.dart';
import 'package:platform/platform.dart';

typedef _IapCall = Future<dynamic> Function(FlutterInappPurchase iap);

class _FailureCase {
  const _FailureCase(this.name, this.call, {this.invalidResponse = 7});

  final String name;
  final _IapCall call;
  final dynamic invalidResponse;
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  const channel = MethodChannel('flutter_inapp');
  late DebugPrintCallback previousDebugPrint;

  setUp(() {
    previousDebugPrint = debugPrint;
    debugPrint = (String? _, {int? wrapWidth}) {};
  });

  tearDown(() {
    debugPrint = previousDebugPrint;
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(channel, null);
  });

  final appleFailureCases = <_FailureCase>[
    _FailureCase('storefront', (iap) => iap.getStorefront()),
    _FailureCase('sync', (iap) => iap.syncIOS()),
    _FailureCase(
      'intro offer eligibility',
      (iap) => iap.isEligibleForIntroOfferIOS('group'),
    ),
    _FailureCase('can make payments', (iap) => iap.canMakePaymentsIOS()),
    _FailureCase(
      'subscription status',
      (iap) => iap.subscriptionStatusIOS('premium'),
      invalidResponse: '{',
    ),
    _FailureCase('clear transactions', (iap) => iap.clearTransactionIOS()),
    _FailureCase(
      'promoted product',
      (iap) => iap.getPromotedProductIOS(),
      invalidResponse: const <String, dynamic>{'id': true},
    ),
    _FailureCase('app transaction', (iap) => iap.getAppTransactionIOS()),
    _FailureCase(
      'code redemption',
      (iap) => iap.openRedeemOfferCode(),
    ),
    _FailureCase(
      'refund request',
      (iap) => iap.beginRefundRequestIOS('premium'),
    ),
    _FailureCase(
      'manage subscriptions',
      (iap) => iap.showManageSubscriptionsIOS(),
      invalidResponse: 'not-json',
    ),
    _FailureCase(
      'pending transactions',
      (iap) => iap.getPendingTransactionsIOS(),
      invalidResponse: 'not-json',
    ),
    _FailureCase(
      'all transactions',
      (iap) => iap.getAllTransactionsIOS(),
      invalidResponse: 'not-json',
    ),
    _FailureCase(
      'current entitlement',
      (iap) => iap.currentEntitlementIOS('premium'),
    ),
    _FailureCase(
      'latest transaction',
      (iap) => iap.latestTransactionIOS('premium'),
    ),
    _FailureCase(
      'transaction verification',
      (iap) => iap.isTransactionVerifiedIOS('premium'),
    ),
    _FailureCase(
      'transaction JWS',
      (iap) => iap.getTransactionJwsIOS('premium'),
    ),
    _FailureCase('receipt data', (iap) => iap.getReceiptDataIOS()),
    _FailureCase(
      'external notice eligibility',
      (iap) => iap.canPresentExternalPurchaseNoticeIOS(),
    ),
    _FailureCase(
      'external notice sheet',
      (iap) => iap.presentExternalPurchaseNoticeSheetIOS(),
    ),
    _FailureCase(
      'external purchase link',
      (iap) => iap.presentExternalPurchaseLinkIOS('https://example.test'),
    ),
    _FailureCase(
      'custom-link eligibility',
      (iap) => iap.isEligibleForExternalPurchaseCustomLinkIOS(),
    ),
    _FailureCase(
      'custom-link token',
      (iap) => iap.getExternalPurchaseCustomLinkTokenIOS(
        types.ExternalPurchaseCustomLinkTokenTypeIOS.Acquisition,
      ),
    ),
    _FailureCase(
      'custom-link notice',
      (iap) => iap.showExternalPurchaseCustomLinkNoticeIOS(
        types.ExternalPurchaseCustomLinkNoticeTypeIOS.Browser,
      ),
    ),
  ];

  group('Apple wrapper failure coverage', () {
    for (final testCase in appleFailureCases) {
      test('${testCase.name} converts PlatformException', () async {
        TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
            .setMockMethodCallHandler(channel, (_) async {
          throw PlatformException(
            code: 'service-error',
            message: '${testCase.name} failed',
          );
        });
        final iap = FlutterInappPurchase.private(
          FakePlatform(operatingSystem: 'ios'),
        );

        await expectLater(testCase.call(iap), throwsA(isA<PurchaseError>()));
      });

      test('${testCase.name} converts unexpected exceptions', () async {
        TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
            .setMockMethodCallHandler(channel, (_) async {
          return testCase.invalidResponse;
        });
        final iap = FlutterInappPurchase.private(
          FakePlatform(operatingSystem: 'ios'),
        );

        await expectLater(testCase.call(iap), throwsA(isA<PurchaseError>()));
      });
    }
  });

  group('platform fallback coverage', () {
    test('Apple-only helpers return documented Android fallbacks', () async {
      final iap = FlutterInappPurchase.private(
        FakePlatform(operatingSystem: 'android'),
      );

      expect(await iap.syncIOS(), isFalse);
      expect(await iap.isEligibleForIntroOfferIOS('group'), isFalse);
      expect(await iap.canMakePaymentsIOS(), isFalse);
      expect(await iap.subscriptionStatusIOS('premium'), isEmpty);
      expect(await iap.clearTransactionIOS(), isFalse);
      expect(await iap.getPromotedProductIOS(), isNull);
      expect(await iap.getAppTransactionIOS(), isNull);
      expect(await iap.getPendingTransactionsIOS(), isEmpty);
      expect(await iap.getAllTransactionsIOS(), isEmpty);
      expect(await iap.currentEntitlementIOS('premium'), isNull);
      expect(await iap.latestTransactionIOS('premium'), isNull);
      expect(await iap.isTransactionVerifiedIOS('premium'), isFalse);
      expect(await iap.getTransactionJwsIOS('premium'), isNull);
      expect(await iap.getReceiptDataIOS(), isNull);
      expect(await iap.canPresentExternalPurchaseNoticeIOS(), isFalse);
      expect(
        (await iap.presentExternalPurchaseNoticeSheetIOS()).result,
        types.ExternalPurchaseNoticeAction.Dismissed,
      );
      expect(
        (await iap.presentExternalPurchaseLinkIOS('https://example.test'))
            .success,
        isFalse,
      );
      expect(await iap.isEligibleForExternalPurchaseCustomLinkIOS(), isFalse);
      expect(
        (await iap.getExternalPurchaseCustomLinkTokenIOS(
          types.ExternalPurchaseCustomLinkTokenTypeIOS.Acquisition,
        ))
            .token,
        isNull,
      );
      expect(
        (await iap.showExternalPurchaseCustomLinkNoticeIOS(
          types.ExternalPurchaseCustomLinkNoticeTypeIOS.Browser,
        ))
            .continued,
        isFalse,
      );
    });

    test('Android-only helpers reject Apple callers', () async {
      final iap = FlutterInappPurchase.private(
        FakePlatform(operatingSystem: 'ios'),
      );

      await expectLater(
        iap.acknowledgePurchaseAndroid('opaque'),
        throwsA(isA<PurchaseError>()),
      );
      await expectLater(
        iap.consumePurchaseAndroid('opaque'),
        throwsA(isA<PurchaseError>()),
      );
      await expectLater(
        iap.createBillingProgramReportingDetailsAndroid(
          types.BillingProgramAndroid.ExternalOffer,
        ),
        throwsA(isA<PurchaseError>()),
      );
      await expectLater(
        iap.getBillingChoiceInfoAndroid(
          const types.GetBillingChoiceInfoParamsAndroid(),
        ),
        throwsA(isA<PurchaseError>()),
      );
      await expectLater(
        iap.showBillingProgramInformationDialogAndroid(
          const types.BillingProgramInformationDialogParamsAndroid(
            externalTransactionToken: 'opaque',
          ),
        ),
        throwsA(isA<PurchaseError>()),
      );
      await expectLater(
        iap.showInAppMessagesAndroid(),
        throwsA(isA<PurchaseError>()),
      );
    });
  });

  group('Android wrapper fallback coverage', () {
    test('native errors return safe acknowledge and consume results', () async {
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(channel, (_) async {
        throw StateError('native failure');
      });
      final iap = FlutterInappPurchase.private(
        FakePlatform(operatingSystem: 'android'),
      );

      expect(await iap.acknowledgePurchaseAndroid('opaque'), isFalse);
      expect(await iap.consumePurchaseAndroid('opaque'), isFalse);
      expect(
        (await iap.isBillingProgramAvailableAndroid(
          types.BillingProgramAndroid.ExternalOffer,
        ))
            .isAvailable,
        isFalse,
      );
      await expectLater(
        iap.openRedeemOfferCode(),
        throwsA(isA<PurchaseError>()),
      );
    });

    final androidFailureCases = <_FailureCase>[
      _FailureCase(
        'Alternative Billing Only availability',
        (iap) => iap.isBillingProgramAvailableAndroid(
          types.BillingProgramAndroid.AlternativeBillingOnly,
        ),
      ),
      _FailureCase(
        'reporting details',
        (iap) => iap.createBillingProgramReportingDetailsAndroid(
          types.BillingProgramAndroid.ExternalOffer,
        ),
      ),
      _FailureCase(
        'Billing Choice info',
        (iap) => iap.getBillingChoiceInfoAndroid(
          const types.GetBillingChoiceInfoParamsAndroid(),
        ),
      ),
      _FailureCase(
        'billing program dialog',
        (iap) => iap.showBillingProgramInformationDialogAndroid(
          const types.BillingProgramInformationDialogParamsAndroid(
            externalTransactionToken: 'opaque',
          ),
        ),
      ),
      _FailureCase(
        'Alternative Billing Only dialog',
        (iap) => iap.showAlternativeBillingOnlyInformationDialogAndroid(),
      ),
      _FailureCase(
        'in-app messages',
        (iap) => iap.showInAppMessagesAndroid(),
      ),
      _FailureCase(
        'external link',
        (iap) => iap.launchExternalLinkAndroid(_externalLinkParams()),
      ),
      _FailureCase(
        'active subscription check',
        (iap) => iap.hasActiveSubscriptions(),
      ),
      _FailureCase(
        'external purchase link availability',
        (iap) => iap.isExternalPurchaseLinkAvailable(),
      ),
    ];

    for (final testCase in androidFailureCases) {
      test('${testCase.name} converts PlatformException', () async {
        TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
            .setMockMethodCallHandler(channel, (_) async {
          throw PlatformException(
            code: 'service-error',
            message: '${testCase.name} failed',
          );
        });
        final iap = FlutterInappPurchase.private(
          FakePlatform(operatingSystem: 'android'),
        );

        await expectLater(
          testCase.call(iap),
          throwsA(
            isA<PurchaseError>().having(
              (error) => error.code,
              'code',
              ErrorCode.ServiceError,
            ),
          ),
        );
      });

      test('${testCase.name} converts unexpected exceptions', () async {
        TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
            .setMockMethodCallHandler(channel, (_) async {
          return testCase.invalidResponse;
        });
        final iap = FlutterInappPurchase.private(
          FakePlatform(operatingSystem: 'android'),
        );

        await expectLater(testCase.call(iap), throwsA(isA<PurchaseError>()));
      });
    }

    test('null native results take documented defaults', () async {
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(channel, (_) async => null);
      final iap = FlutterInappPurchase.private(
        FakePlatform(operatingSystem: 'android'),
      );

      // No confirmation from native is not a success.
      expect(await iap.acknowledgePurchaseAndroid('opaque'), isFalse);
      expect(await iap.consumePurchaseAndroid('opaque'), isFalse);
      expect(
        (await iap.isBillingProgramAvailableAndroid(
          types.BillingProgramAndroid.ExternalOffer,
        ))
            .isAvailable,
        isFalse,
      );
      expect(
        (await iap.showInAppMessagesAndroid()).responseCode,
        types.InAppMessageResponseCodeAndroid.NoActionNeeded,
      );
      expect(
          await iap.launchExternalLinkAndroid(_externalLinkParams()), isFalse);
      expect(await iap.openRedeemOfferCode(), isNull);
    });
  });

  group('transaction completion coverage', () {
    test('Android acknowledge and consume report only a confirmed success',
        () async {
      final responses = <String, Object?>{
        'confirmed': '{"responseCode":0}',
        'map': <Object?, Object?>{'responseCode': 0},
        'bool': true,
        'rejected': '{"responseCode":6}',
        'malformed': '{',
        'false': false,
      };
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(channel, (call) async {
        return responses[(call.arguments as Map)['purchaseToken']];
      });
      final iap = FlutterInappPurchase.private(
        FakePlatform(operatingSystem: 'android'),
      );

      for (final entry in responses.entries) {
        final confirmed = <String>{'confirmed', 'map', 'bool'}.contains(
          entry.key,
        );
        expect(
          await iap.acknowledgePurchaseAndroid(entry.key),
          confirmed,
          reason: entry.key,
        );
        expect(
          await iap.consumePurchaseAndroid(entry.key),
          confirmed,
          reason: entry.key,
        );
      }
    });

    test('Android finish goes through native finishTransaction', () async {
      final calls = <MethodCall>[];
      var reject = true;
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(channel, (call) async {
        calls.add(call);
        if (call.method == 'finishTransaction' && reject) {
          throw PlatformException(code: 'service-error');
        }
        return null;
      });
      final iap = FlutterInappPurchase.private(
        FakePlatform(operatingSystem: 'android'),
      );
      List<Object?> finishes() => calls
          .where((call) => call.method == 'finishTransaction')
          .map((call) => (call.arguments as Map)['isConsumable'])
          .toList();

      await expectLater(
        iap.finishTransaction(purchase: _androidPurchase(null)),
        throwsA(isA<PurchaseError>()),
      );
      expect(finishes(), isEmpty);

      // A rejected acknowledgement throws and is retried on the next finish.
      await expectLater(
        iap.finishTransaction(purchase: _androidPurchase('ack')),
        throwsA(
          isA<PurchaseError>().having(
            (error) => error.code,
            'code',
            ErrorCode.ServiceError,
          ),
        ),
      );
      reject = false;
      await iap.finishTransaction(purchase: _androidPurchase('ack'));
      // A confirmed acknowledgement is not sent again.
      await iap.finishTransaction(purchase: _androidPurchase('ack'));
      expect(finishes(), <Object?>[false, false]);

      await iap.finishTransaction(
        purchase: _androidPurchase('consume'),
        isConsumable: true,
      );
      expect(finishes(), <Object?>[false, false, true]);
      final payload = (calls.last.arguments as Map)['purchase'] as Map;
      expect(payload['purchaseToken'], 'consume');
      expect(
        calls.where((call) => call.method.endsWith('PurchaseAndroid')),
        isEmpty,
      );
    });

    test('Android finish logs never include the purchase token', () async {
      const token = 'secret-purchase-token';
      final logs = <String>[];
      debugPrint = (String? message, {int? wrapWidth}) {
        if (message != null) logs.add(message);
      };
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(channel, (_) async => null);
      final iap = FlutterInappPurchase.private(
        FakePlatform(operatingSystem: 'android'),
      );

      await iap.finishTransaction(
        purchase: _androidPurchase(token),
        isConsumable: true,
      );
      await iap.finishTransaction(purchase: _androidPurchase(token));

      expect(logs.where((log) => log.contains('premium')), hasLength(2));
      expect(logs.where((log) => log.contains(token)), isEmpty);
    });

    test('finishes Apple transactions and rejects unsupported platforms',
        () async {
      final calls = <MethodCall>[];
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(channel, (call) async {
        calls.add(call);
        return null;
      });
      final ios = FlutterInappPurchase.private(
        FakePlatform(operatingSystem: 'ios'),
      );
      final linux = FlutterInappPurchase.private(
        FakePlatform(operatingSystem: 'linux'),
      );

      await ios.finishTransaction(
        purchase: _iosPurchase(),
        isConsumable: false,
      );
      expect(calls.single.method, 'finishTransaction');
      await expectLater(
        linux.finishTransaction(purchase: _iosPurchase()),
        throwsA(
          isA<PurchaseError>().having(
            (error) => error.code,
            'code',
            ErrorCode.IapNotAvailable,
          ),
        ),
      );
    });
  });

  group('native event coverage', () {
    const codec = StandardMethodCodec();

    test('a failed listener-options call reaches the stream as PurchaseError',
        () async {
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(channel, (_) async {
        throw PlatformException(code: 'service-error');
      });
      final iap = FlutterInappPurchase.private(
        FakePlatform(operatingSystem: 'ios'),
      );
      final streamErrors = <Object>[];

      final subscription = iap
          .purchaseUpdatedListenerWithOptions(
            const types.PurchaseUpdatedListenerOptions(
              dedupeTransactionIOS: true,
            ),
          )
          .listen((_) {}, onError: streamErrors.add);
      await pumpEventQueue();
      await subscription.cancel();

      expect(
        streamErrors.single,
        isA<PurchaseError>().having(
          (error) => error.code,
          'code',
          ErrorCode.ServiceError,
        ),
      );
    });

    Future<void> send(String method, Object? arguments) async {
      await TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .handlePlatformMessage(
        'flutter_inapp',
        codec.encodeMethodCall(MethodCall(method, arguments)),
        (_) {},
      );
    }

    test('emits user-choice and subscription billing-issue events', () async {
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(channel, (_) async => true);
      final iap = FlutterInappPurchase.private(
        FakePlatform(operatingSystem: 'android'),
      );
      await iap.initConnection();
      final userChoice = iap.userChoiceBillingAndroid.first;
      final billingIssue = iap.subscriptionBillingIssueListener.first;

      await send(
        'user-choice-billing-android',
        jsonEncode(<String, dynamic>{
          'externalTransactionToken': 'opaque',
          'products': <String>['premium'],
        }),
      );
      await send(
        'subscription-billing-issue',
        jsonEncode(_androidPurchaseJson('billing-issue')),
      );

      expect((await userChoice).products, <String>['premium']);
      expect((await billingIssue).productId, 'premium');
    });

    test('receives native events before initConnection', () async {
      final iap = FlutterInappPurchase.private(
        FakePlatform(operatingSystem: 'android'),
      );
      final purchase = iap.purchaseUpdatedListener.first;

      await send(
        'purchase-updated',
        jsonEncode(_androidPurchaseJson('early')),
      );

      expect((await purchase).productId, 'premium');
    });

    test('replays a promoted product that arrived before any listener',
        () async {
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(channel, (_) async => true);
      final iap = FlutterInappPurchase.private(
        FakePlatform(operatingSystem: 'ios'),
      );
      // Native attaches its promoted-product listener in initConnection.
      await iap.initConnection();

      await send('iap-promoted-product', 'com.example.promoted');

      expect(await iap.purchasePromoted.first, 'com.example.promoted');
    });

    test('forgets a held promoted product once bought or disconnected',
        () async {
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(channel, (_) async => true);
      final iap = FlutterInappPurchase.private(
        FakePlatform(operatingSystem: 'ios'),
      );
      final received = <String?>[];
      Future<void> listenBriefly() async {
        final subscription = iap.purchasePromoted.listen(received.add);
        await Future<void>.delayed(Duration.zero);
        await subscription.cancel();
      }

      Future<void> deliverCoins(String id, {double at = 1}) => send(
            'purchase-updated',
            jsonEncode(<String, dynamic>{
              'id': id,
              'transactionId': id,
              'productId': 'coins',
              'platform': 'ios',
              'store': 'apple',
              'storeId': 'apple',
              'purchaseState': 'purchased',
              'quantity': 1,
              'isAutoRenewing': false,
              'transactionDate': at,
            }),
          );

      await iap.initConnection();
      await send('iap-promoted-product', 'coins');
      await deliverCoins('unfinished-tx');
      await listenBriefly();
      expect(received, ['coins'], reason: 'an old transaction keeps the tap');
      received.clear();

      await send('iap-promoted-product', 'coins');
      await iap.requestPurchase(
        const types.RequestPurchaseProps.inApp((
          apple: types.RequestPurchaseIosProps(sku: 'coins'),
          google: null,
        )),
      );
      await deliverCoins('older-tx');
      await listenBriefly();
      expect(received, ['coins'], reason: 'so does one during the request');
      received.clear();

      await send('iap-promoted-product', 'coins');
      await deliverCoins(
        'tx-1',
        at: DateTime.now().millisecondsSinceEpoch.toDouble(),
      );
      await listenBriefly();

      await send('iap-promoted-product', 'coins');
      await iap.endConnection();
      await iap.initConnection();
      await listenBriefly();

      expect(received, isEmpty);
    });

    test('an instance that never connected leaves the live connection open',
        () async {
      final calls = <String>[];
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(channel, (call) async {
        calls.add(call.method);
        // Android reports a normal connect with the same event as a reconnect.
        if (call.method == 'initConnection') {
          await send('connection-updated', '{"connected":true}');
        }
        return true;
      });
      final platform = FakePlatform(operatingSystem: 'android');
      final connected = FlutterInappPurchase.private(platform);
      await connected.initConnection();

      expect(
        await FlutterInappPurchase.private(platform).endConnection(),
        isFalse,
      );
      expect(calls, ['initConnection']);
    });

    test('closes a client Android reopened after a drop', () async {
      final calls = <String>[];
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(channel, (call) async {
        calls.add(call.method);
        return true;
      });
      final iap = FlutterInappPurchase.private(
        FakePlatform(operatingSystem: 'android'),
      );
      await iap.initConnection();
      await send('connection-updated', '{"connected":false}');
      expect(await iap.endConnection(), isFalse);

      await send('connection-updated', '{"connected":true}');
      expect(await iap.endConnection(), isTrue);
      expect(await iap.endConnection(), isFalse);
      expect(calls, ['initConnection', 'endConnection']);
    });

    test('keeps a transaction that arrives while listener options attach',
        () async {
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(channel, (call) async {
        if (call.method == 'setPurchaseUpdatedListenerOptions') {
          await send(
            'purchase-updated',
            jsonEncode(<String, dynamic>{
              'id': 'tx-2',
              'transactionId': 'tx-2',
              'productId': 'coins',
              'platform': 'ios',
              'store': 'apple',
              'storeId': 'apple',
              'purchaseState': 'purchased',
              'quantity': 1,
              'isAutoRenewing': false,
              'transactionDate': 1.0,
            }),
          );
        }
        return true;
      });
      final iap = FlutterInappPurchase.private(
        FakePlatform(operatingSystem: 'ios'),
      );
      await iap.initConnection();

      final purchase = await iap
          .purchaseUpdatedListenerWithOptions(
            const PurchaseUpdatedListenerOptions(dedupeTransactionIOS: true),
          )
          .first
          .timeout(const Duration(seconds: 1));

      expect(purchase.id, 'tx-2');
    });

    test('every instance receives native events', () async {
      final first = FlutterInappPurchase.private(
        FakePlatform(operatingSystem: 'android'),
      );
      final second = FlutterInappPurchase.private(
        FakePlatform(operatingSystem: 'android'),
      );
      final received = Future.wait([
        first.purchaseUpdatedListener.first,
        second.purchaseUpdatedListener.first,
      ]);

      await send(
        'purchase-updated',
        jsonEncode(_androidPurchaseJson('shared')),
      );

      expect((await received).map((p) => p.productId), ['premium', 'premium']);
    });

    test('any instance skips finishing a purchase delivered as acknowledged',
        () async {
      final calls = <String>[];
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(channel, (call) async {
        calls.add(call.method);
        return true;
      });
      final finisher = FlutterInappPurchase.private(
        FakePlatform(operatingSystem: 'android'),
      );
      final purchase = finisher.purchaseUpdatedListener.first;
      // The channel handler now belongs to this other instance.
      FlutterInappPurchase.private(FakePlatform(operatingSystem: 'android'))
          .purchaseUpdatedListener;

      await send(
        'purchase-updated',
        jsonEncode({
          ..._androidPurchaseJson('acknowledged'),
          'isAcknowledgedAndroid': true,
        }),
      );
      await finisher.finishTransaction(purchase: await purchase);

      expect(calls, isNot(contains('finishTransaction')));
    });

    test('a dropped connection resets every instance', () async {
      final calls = <String>[];
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(channel, (call) async {
        calls.add(call.method);
        return true;
      });
      final first = FlutterInappPurchase.private(
        FakePlatform(operatingSystem: 'android'),
      );
      final second = FlutterInappPurchase.private(
        FakePlatform(operatingSystem: 'android'),
      );
      await first.initConnection();
      await second.initConnection();

      await send('connection-updated', jsonEncode({'connected': false}));
      await first.initConnection();
      await second.initConnection();
      expect(calls.where((m) => m == 'initConnection'), hasLength(4));
    });

    test('ending the connection on one instance resets the others', () async {
      final calls = <String>[];
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(channel, (call) async {
        calls.add(call.method);
        return true;
      });
      final first = FlutterInappPurchase.private(
        FakePlatform(operatingSystem: 'android'),
      );
      final second = FlutterInappPurchase.private(
        FakePlatform(operatingSystem: 'android'),
      );
      await first.initConnection();
      await second.initConnection();

      expect(await first.endConnection(), isTrue);
      expect(await second.endConnection(), isFalse);
      await second.initConnection();
      expect(calls.where((m) => m == 'initConnection'), hasLength(3));
    });

    test('a replay after another instance ended the connection is delivered',
        () async {
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(channel, (_) async => true);
      final ender = FlutterInappPurchase.private(
        FakePlatform(operatingSystem: 'ios'),
      );
      final listener = FlutterInappPurchase.private(
        FakePlatform(operatingSystem: 'ios'),
      );
      await ender.initConnection();
      await listener.initConnection();
      final delivered = <String>[];
      final subscription = listener.purchaseUpdatedListener.listen(
        (purchase) => delivered.add(purchase.id),
      );
      Future<void> deliver() => send(
            'purchase-updated',
            jsonEncode(<String, dynamic>{
              'id': 'transaction-t',
              'transactionId': 'transaction-t',
              'productId': 'premium',
              'purchaseState': 'purchased',
              'quantity': 1,
              'isAutoRenewing': false,
              'store': 'apple',
              'storeId': 'apple',
              'transactionDate': 1,
            }),
          );

      await deliver();
      await ender.endConnection();
      await listener.endConnection();
      await listener.initConnection();
      await deliver();
      await pumpEventQueue();

      expect(delivered, <String>['transaction-t', 'transaction-t']);
      await subscription.cancel();
    });

    test('an unused instance does not take events from the one in use',
        () async {
      final inUse = FlutterInappPurchase.private(
        FakePlatform(operatingSystem: 'android'),
      );
      final purchase = inUse.purchaseUpdatedListener.first;
      FlutterInappPurchase.private(FakePlatform(operatingSystem: 'android'));

      await send(
        'purchase-updated',
        jsonEncode(_androidPurchaseJson('in-use')),
      );

      expect((await purchase).productId, 'premium');
    });

    test('a dropped connection makes initConnection reconnect', () async {
      final calls = <String>[];
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(channel, (call) async {
        calls.add(call.method);
        return true;
      });
      final iap = FlutterInappPurchase.private(
        FakePlatform(operatingSystem: 'android'),
      );

      await iap.initConnection();
      await iap.initConnection();
      expect(calls.where((m) => m == 'initConnection'), hasLength(1));

      await send('connection-updated', jsonEncode({'connected': false}));
      await iap.initConnection();
      expect(calls.where((m) => m == 'initConnection'), hasLength(2));
    });

    test('isolates malformed native events and rejects unknown methods',
        () async {
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(channel, (_) async => true);
      final iap = FlutterInappPurchase.private(
        FakePlatform(operatingSystem: 'android'),
      );
      await iap.initConnection();

      await send('user-choice-billing-android', '{');
      await send('developer-provided-billing-android', '{');
      await send('subscription-billing-issue', '{');
      await send('purchase-updated', '{');
      await send('unknown-event', null);
    });
  });

  test('generated handler bundles expose every implemented bridge', () {
    final iap = FlutterInappPurchase.private(
      FakePlatform(operatingSystem: 'android'),
    );
    final query = iap.queryHandlers;
    final mutation = iap.mutationHandlers;
    final subscription = iap.subscriptionHandlers;

    expect(
      iap.purchaseUpdatedListenerWithOptions(null),
      isA<Stream<types.Purchase>>(),
    );

    expect(query.fetchProducts, isNotNull);
    expect(query.getBillingChoiceInfoAndroid, isNotNull);
    expect(query.isExternalPurchaseLinkAvailable, isNotNull);
    expect(mutation.acknowledgePurchaseAndroid, isNotNull);
    expect(mutation.beginRefundRequestIOS, isNotNull);
    expect(mutation.consumePurchaseAndroid, isNotNull);
    expect(mutation.createBillingProgramReportingDetailsAndroid, isNotNull);
    expect(mutation.deepLinkToSubscriptions, isNotNull);
    expect(mutation.endConnection, isNotNull);
    expect(mutation.finishTransaction, isNotNull);
    expect(mutation.initConnection, isNotNull);
    expect(mutation.isBillingProgramAvailableAndroid, isNotNull);
    expect(mutation.launchExternalLinkAndroid, isNotNull);
    expect(mutation.openExternalPurchaseLink, isNotNull);
    expect(mutation.openRedeemOfferCode, isNotNull);
    expect(mutation.requestPurchase, isNotNull);
    expect(mutation.restorePurchases, isNotNull);
    expect(
      mutation.showAlternativeBillingOnlyInformationDialogAndroid,
      isNotNull,
    );
    expect(mutation.showBillingProgramInformationDialogAndroid, isNotNull);
    expect(mutation.showInAppMessagesAndroid, isNotNull);
    expect(mutation.showManageSubscriptionsIOS, isNotNull);
    expect(mutation.syncIOS, isNotNull);
    expect(mutation.verifyPurchase, isNotNull);
    expect(mutation.clearTransactionIOS, isNotNull);
    expect(mutation.presentExternalPurchaseNoticeSheetIOS, isNotNull);
    expect(mutation.presentExternalPurchaseLinkIOS, isNotNull);
    expect(mutation.showExternalPurchaseCustomLinkNoticeIOS, isNotNull);
    expect(mutation.verifyPurchaseWithProvider, isNotNull);
    expect(subscription.promotedProductIOS, isNotNull);
    expect(subscription.purchaseError, isNotNull);
    expect(subscription.purchaseUpdated, isNotNull);
    expect(subscription.subscriptionBillingIssue, isNotNull);
    expect(subscription.userChoiceBillingAndroid, isNotNull);
    expect(subscription.developerProvidedBillingAndroid, isNotNull);
  });

  test('generated Android handlers forward named arguments', () async {
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(channel, (call) async {
      switch (call.method) {
        case 'launchExternalLinkAndroid':
          return true;
        case 'getBillingChoiceInfoAndroid':
          return jsonEncode(<String, dynamic>{
            'playBillingChoiceImageUrl': 'https://example.test/choice.png',
          });
        case 'createBillingProgramReportingDetailsAndroid':
          return jsonEncode(<String, dynamic>{
            'billingProgram': 'external-offer',
            'externalTransactionToken': 'opaque',
          });
        case 'showBillingProgramInformationDialogAndroid':
          return jsonEncode(<String, dynamic>{'responseCode': 0});
        case 'showInAppMessagesAndroid':
          return jsonEncode(<String, dynamic>{
            'responseCode': 'no-action-needed',
          });
      }
      return null;
    });
    final iap = FlutterInappPurchase.private(
      FakePlatform(operatingSystem: 'android'),
    );
    final query = iap.queryHandlers;
    final mutation = iap.mutationHandlers;

    await query.getBillingChoiceInfoAndroid!(
      billingProgram: types.BillingProgramAndroid.BillingChoice,
      playBillingChoiceImageLayout:
          types.BillingChoiceImageLayoutAndroid.RectangularFourByOne,
      userLocale: 'en-US',
    );
    await mutation.launchExternalLinkAndroid!(
      billingProgram: types.BillingProgramAndroid.ExternalOffer,
      launchMode:
          types.ExternalLinkLaunchModeAndroid.LaunchInExternalBrowserOrApp,
      linkType: types.ExternalLinkTypeAndroid.LinkToDigitalContentOffer,
      linkUri: 'https://example.test',
      externalTransactionToken: 'opaque',
    );
    await mutation.createBillingProgramReportingDetailsAndroid!(
      program: types.BillingProgramAndroid.ExternalOffer,
      developerBillingType: types.DeveloperBillingTypeAndroid.ExternalLink,
    );
    await mutation.showBillingProgramInformationDialogAndroid!(
      billingProgram: types.BillingProgramAndroid.BillingChoice,
      externalTransactionToken: 'opaque',
    );
    await mutation.showInAppMessagesAndroid!(
      categories: const <types.InAppMessageCategoryAndroid>[
        types.InAppMessageCategoryAndroid.Transactional,
      ],
    );
  });

  test('generated subscription handlers deliver native events', () async {
    const codec = StandardMethodCodec();
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(channel, (_) async => true);
    final iap = FlutterInappPurchase.private(
      FakePlatform(operatingSystem: 'android'),
    );
    await iap.initConnection();
    final handlers = iap.subscriptionHandlers;

    Future<void> send(String method, Object? arguments) async {
      await TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .handlePlatformMessage(
        channel.name,
        codec.encodeMethodCall(MethodCall(method, arguments)),
        (_) {},
      );
    }

    final promoted = handlers.promotedProductIOS!();
    await send('iap-promoted-product', 'premium');
    expect(await promoted, 'premium');

    final purchaseError = handlers.purchaseError!();
    await send(
      'purchase-error',
      jsonEncode(<String, dynamic>{
        'code': 'service-error',
        'debugMessage': 'native debug',
        'message': 'store unavailable',
        'productId': 'premium',
        'responseCode': 7,
      }),
    );
    final mappedError = await purchaseError;
    expect(mappedError.code, types.ErrorCode.ServiceError);
    expect(mappedError.debugMessage, 'native debug');
    expect(mappedError.message, 'store unavailable');
    expect(mappedError.productId, 'premium');
    expect(mappedError.responseCode, 7);

    final purchaseUpdated = handlers.purchaseUpdated!();
    await send('purchase-updated', jsonEncode(_androidPurchaseJson('updated')));
    expect((await purchaseUpdated).purchaseToken, 'updated');

    final billingIssue = handlers.subscriptionBillingIssue!();
    await send(
      'subscription-billing-issue',
      jsonEncode(_androidPurchaseJson('billing-issue')),
    );
    expect((await billingIssue).purchaseToken, 'billing-issue');

    final userChoice = handlers.userChoiceBillingAndroid!();
    await send(
      'user-choice-billing-android',
      jsonEncode(<String, dynamic>{
        'externalTransactionToken': 'opaque',
        'products': <String>['premium'],
      }),
    );
    expect((await userChoice).products, <String>['premium']);

    final developerProvided = handlers.developerProvidedBillingAndroid!();
    await send(
      'developer-provided-billing-android',
      jsonEncode(<String, dynamic>{
        'linkUri': 'https://example.test/checkout',
        'products': <Map<String, dynamic>>[
          <String, dynamic>{'id': 'premium', 'type': 'subs'},
        ],
      }),
    );
    expect((await developerProvided).products.single.id, 'premium');
  });
}

types.LaunchExternalLinkParamsAndroid _externalLinkParams() {
  return const types.LaunchExternalLinkParamsAndroid(
    billingProgram: types.BillingProgramAndroid.ExternalOffer,
    launchMode:
        types.ExternalLinkLaunchModeAndroid.LaunchInExternalBrowserOrApp,
    linkType: types.ExternalLinkTypeAndroid.LinkToDigitalContentOffer,
    linkUri: 'https://example.test',
  );
}

types.PurchaseAndroid _androidPurchase(String? token) {
  return types.PurchaseAndroid(
    id: token ?? 'missing-token',
    isAutoRenewing: false,
    productId: 'premium',
    purchaseState: types.PurchaseState.Purchased,
    purchaseToken: token,
    quantity: 1,
    store: types.IapStore.Google,
    storeId: 'play',
    transactionDate: 1,
  );
}

types.PurchaseIOS _iosPurchase() {
  return const types.PurchaseIOS(
    id: 'apple-transaction',
    isAutoRenewing: false,
    productId: 'premium',
    purchaseState: types.PurchaseState.Purchased,
    quantity: 1,
    store: types.IapStore.Apple,
    storeId: 'apple',
    transactionDate: 1,
    transactionId: 'apple-transaction',
  );
}

Map<String, dynamic> _androidPurchaseJson(String token) {
  return <String, dynamic>{
    'id': token,
    'isAutoRenewing': false,
    'productId': 'premium',
    'purchaseState': 'purchased',
    'purchaseToken': token,
    'quantity': 1,
    'store': 'google',
    'storeId': 'play',
    'transactionDate': 1,
  };
}
