import 'package:flutter_inapp_purchase/builders.dart';
import 'package:flutter_inapp_purchase/types.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('RequestPurchaseIosBuilder', () {
    test('builds RequestPurchaseIosProps with all fields', () {
      final builder = RequestPurchaseIosBuilder()
        ..sku = 'com.example.product'
        ..appAccountToken = 'user123'
        ..quantity = 2
        ..andDangerouslyFinishTransactionAutomatically = true
        ..advancedCommerceData = 'campaign_data';

      final props = builder.build();

      expect(props.sku, 'com.example.product');
      expect(props.appAccountToken, 'user123');
      expect(props.quantity, 2);
      expect(props.andDangerouslyFinishTransactionAutomatically, true);
      expect(props.advancedCommerceData, 'campaign_data');
    });

    test('builds with minimal fields', () {
      final builder = RequestPurchaseIosBuilder()..sku = 'product_id';

      final props = builder.build();

      expect(props.sku, 'product_id');
      expect(props.appAccountToken, isNull);
      expect(props.quantity, isNull);
    });
  });

  group('RequestSubscriptionIosBuilder', () {
    test('builds RequestSubscriptionIosProps with all fields', () {
      final builder = RequestSubscriptionIosBuilder()
        ..sku = 'com.example.subscription'
        ..appAccountToken = 'user456'
        ..quantity = 1
        ..advancedCommerceData = 'sub_campaign'
        ..billingPlanType = SubscriptionBillingPlanTypeIOS.Monthly;

      final props = builder.build();

      expect(props.sku, 'com.example.subscription');
      expect(props.appAccountToken, 'user456');
      expect(props.quantity, 1);
      expect(props.advancedCommerceData, 'sub_campaign');
      expect(props.billingPlanType, SubscriptionBillingPlanTypeIOS.Monthly);
    });
  });

  group('RequestPurchaseAndroidBuilder', () {
    test('builds RequestPurchaseAndroidProps with all fields', () {
      final builder = RequestPurchaseAndroidBuilder()
        ..skus = ['sku1', 'sku2']
        ..obfuscatedAccountId = 'account123'
        ..obfuscatedProfileId = 'profile456'
        ..isOfferPersonalized = true
        ..offerToken = 'offer123';

      final props = builder.build();

      expect(props.skus, ['sku1', 'sku2']);
      expect(props.obfuscatedAccountId, 'account123');
      expect(props.obfuscatedProfileId, 'profile456');
      expect(props.isOfferPersonalized, true);
      expect(props.offerToken, 'offer123');
    });

    test('builds with developerBillingOption', () {
      final builder = RequestPurchaseAndroidBuilder()
        ..skus = ['product']
        ..developerBillingOption = const DeveloperBillingOptionParamsAndroid(
          billingProgram: BillingProgramAndroid.ExternalPayments,
          launchMode:
              DeveloperBillingLaunchModeAndroid.LaunchInExternalBrowserOrApp,
          linkUri: 'https://example.com',
        );

      final props = builder.build();

      expect(props.developerBillingOption, isNotNull);
      expect(
        props.developerBillingOption!.billingProgram,
        BillingProgramAndroid.ExternalPayments,
      );
    });
  });

  group('RequestSubscriptionAndroidBuilder', () {
    test('builds RequestSubscriptionAndroidProps with all fields', () {
      final builder = RequestSubscriptionAndroidBuilder()
        ..skus = ['sub_sku']
        ..purchaseToken = 'old_token'
        ..originalExternalTransactionId = 'original-external-id'
        ..obfuscatedAccountId = 'acc'
        ..obfuscatedProfileId = 'prof'
        ..subscriptionProductReplacementParams =
            const SubscriptionProductReplacementParamsAndroid(
          oldProductId: 'old_product',
          replacementMode: SubscriptionReplacementModeAndroid.Deferred,
        );

      final props = builder.build();

      expect(props.skus, ['sub_sku']);
      expect(props.purchaseToken, 'old_token');
      expect(props.originalExternalTransactionId, 'original-external-id');
      expect(props.subscriptionProductReplacementParams?.oldProductId,
          'old_product');
    });

    test('builds with empty subscriptionOffers returns null', () {
      final builder = RequestSubscriptionAndroidBuilder()
        ..skus = ['sub']
        ..subscriptionOffers = [];

      final props = builder.build();

      expect(props.subscriptionOffers, isNull);
    });

    test('builds with subscriptionOffers', () {
      final builder = RequestSubscriptionAndroidBuilder()
        ..skus = ['sub']
        ..subscriptionOffers = const [
          AndroidSubscriptionOfferInput(sku: 'sub', offerToken: 'offer123'),
        ];

      final props = builder.build();

      expect(props.subscriptionOffers, isNotNull);
      expect(props.subscriptionOffers!.length, 1);
    });
  });

  group('RequestPurchaseBuilder', () {
    test('builds InApp purchase with apple/google fields', () {
      final builder = RequestPurchaseBuilder()
        ..ios.sku = 'ios_product'
        ..android.skus = ['android_product']
        ..type = ProductQueryType.InApp;

      final props = builder.build();

      expect(props, isA<RequestPurchaseProps>());

      final json = props.toJson();
      expect(json['requestPurchase'], isNotNull);
      expect(json['requestPurchase']['apple'], isNotNull);
      expect(json['requestPurchase']['google'], isNotNull);
      expect(json['requestPurchase']['ios'], isNull);
      expect(json['requestPurchase']['android'], isNull);
    });

    test('builds Subs purchase with apple/google fields', () {
      final builder = RequestPurchaseBuilder()
        ..ios.sku = 'ios_sub'
        ..android.skus = ['android_sub']
        ..type = ProductQueryType.Subs;

      final props = builder.build();

      expect(props, isA<RequestPurchaseProps>());

      final json = props.toJson();
      expect(json['requestSubscription'], isNotNull);
    });

    test('build() keeps the Android offer token for a subscription', () {
      final builder = RequestPurchaseBuilder()
        ..type = ProductQueryType.Subs
        ..android.skus = ['android_sub']
        ..android.offerToken = 'intro';

      final google = (builder.build().toJson()['requestSubscription']
          as Map<String, dynamic>)['google'] as Map<String, dynamic>;
      expect(google['subscriptionOffers'], [
        {'offerToken': 'intro', 'sku': 'android_sub'},
      ]);

      builder.android.skus = ['android_sub', 'other_sub'];
      expect(builder.build, throwsArgumentError);
    });

    test('type setter accepts ProductType', () {
      final builder = RequestPurchaseBuilder()
        ..ios.sku = 'product'
        ..type = ProductType.Subs;

      expect(builder.type, ProductQueryType.Subs);
    });

    test('type setter accepts String', () {
      final builder = RequestPurchaseBuilder()..ios.sku = 'product';

      builder.type = 'subs';
      expect(builder.type, ProductQueryType.Subs);

      builder.type = 'in-app';
      expect(builder.type, ProductQueryType.InApp);
    });

    test('type setter rejects query-only and unknown strings', () {
      final builder = RequestPurchaseBuilder();

      expect(() => builder.type = 'all', throwsArgumentError);
      expect(() => builder.type = 'subscription', throwsArgumentError);
      expect(() => builder.type = 'inapp', throwsArgumentError);
    });

    test('type setter throws for ProductQueryType.All', () {
      final builder = RequestPurchaseBuilder();

      expect(() => builder.type = ProductQueryType.All, throwsArgumentError);
    });

    test('type setter throws for unsupported types', () {
      final builder = RequestPurchaseBuilder();

      expect(() => builder.type = 123, throwsArgumentError);
    });

    test('build throws for ProductQueryType.All', () {
      final builder = RequestPurchaseBuilder()..ios.sku = 'product';
      // Force internal type to All (should not happen normally)
      // This test ensures the build method handles edge cases

      // The only way to test this is through the setter which throws
      expect(() => builder.type = ProductQueryType.All, throwsArgumentError);
    });

    test('withIOS extension method works', () {
      final builder = RequestPurchaseBuilder()
          .withIOS((ios) => ios.sku = 'ios_product')
          .withAndroid((android) => android.skus = ['android_product']);

      expect(builder.ios.sku, 'ios_product');
      expect(builder.android.skus, ['android_product']);
    });

    test('builds with empty ios returns null apple field', () {
      final builder = RequestPurchaseBuilder()
        ..android.skus = ['product']
        ..type = ProductQueryType.InApp;

      final props = builder.build();
      final json = props.toJson();

      expect(json['requestPurchase']['apple'], isNull);
      expect(json['requestPurchase']['google'], isNotNull);
    });

    test('builds subscription with advancedCommerceData', () {
      final builder = RequestPurchaseBuilder()
        ..ios.sku = 'sub'
        ..ios.advancedCommerceData = 'campaign'
        ..type = ProductQueryType.Subs;

      final props = builder.build();
      expect(props, isA<RequestPurchaseProps>());
      final json = props.toJson();
      expect(
        json['requestSubscription']['apple']['advancedCommerceData'],
        'campaign',
      );
    });

    test('builds subscription with iOS billing plan type', () {
      final builder = RequestPurchaseBuilder()
        ..ios.sku = 'sub'
        ..ios.billingPlanType = SubscriptionBillingPlanTypeIOS.Monthly
        ..type = ProductQueryType.Subs;

      final props = builder.build();
      final json = props.toJson();

      expect(
        json['requestSubscription']['apple']['billingPlanType'],
        'monthly',
      );
    });
  });

  group('RequestSubscriptionBuilder', () {
    test('builds subscription with apple/google fields', () {
      final builder = RequestSubscriptionBuilder()
        ..ios.sku = 'ios_sub'
        ..android.skus = ['android_sub'];

      final props = builder.build();

      expect(props, isA<RequestPurchaseProps>());

      final json = props.toJson();
      expect(json['requestSubscription'], isNotNull);
    });

    test('withIOS and withAndroid work correctly', () {
      final builder = RequestSubscriptionBuilder()
          .withIOS((ios) => ios.sku = 'sub_ios')
          .withAndroid((android) => android.skus = ['sub_android']);

      expect(builder.ios.sku, 'sub_ios');
      expect(builder.android.skus, ['sub_android']);
    });

    test('builds with empty skus returns null fields', () {
      final builder = RequestSubscriptionBuilder();

      final props = builder.build();
      final json = props.toJson();

      expect(json['requestSubscription']['apple'], isNull);
      expect(json['requestSubscription']['google'], isNull);
    });
  });
}
