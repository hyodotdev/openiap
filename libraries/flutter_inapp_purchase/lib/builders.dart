import 'package:flutter_inapp_purchase/types.dart';

/// Builder for iOS-specific purchase props
class RequestPurchaseIosBuilder {
  String sku = '';
  bool? andDangerouslyFinishTransactionAutomatically;
  String? appAccountToken;
  int? quantity;
  DiscountOfferInputIOS? withOffer;
  String? advancedCommerceData;

  /// Win-back offer to apply when this builder is used with subscriptions
  /// (iOS 18+)
  WinBackOfferInputIOS? winBackOffer;

  /// JWS promotional offer when this builder is used with subscriptions
  /// (iOS 15+, WWDC 2025)
  PromotionalOfferJWSInputIOS? promotionalOfferJWS;

  /// Billing plan for annual subscriptions with monthly commitment (iOS 26.4+)
  SubscriptionBillingPlanTypeIOS? billingPlanType;

  /// Compact JWS for overriding introductory offer eligibility when this
  /// builder is used with subscriptions (iOS 15+)
  String? compactJWS;

  RequestPurchaseIosBuilder();

  RequestPurchaseIosProps build() {
    return RequestPurchaseIosProps(
      sku: sku,
      andDangerouslyFinishTransactionAutomatically:
          andDangerouslyFinishTransactionAutomatically,
      appAccountToken: appAccountToken,
      quantity: quantity,
      withOffer: withOffer,
      advancedCommerceData: advancedCommerceData,
    );
  }
}

/// Builder for iOS-specific subscription props
class RequestSubscriptionIosBuilder {
  String sku = '';
  bool? andDangerouslyFinishTransactionAutomatically;
  String? appAccountToken;
  int? quantity;
  DiscountOfferInputIOS? withOffer;
  String? advancedCommerceData;

  /// Win-back offer to apply (iOS 18+)
  WinBackOfferInputIOS? winBackOffer;

  /// JWS promotional offer (iOS 15+, WWDC 2025)
  PromotionalOfferJWSInputIOS? promotionalOfferJWS;

  /// Billing plan for annual subscriptions with monthly commitment (iOS 26.4+)
  SubscriptionBillingPlanTypeIOS? billingPlanType;

  /// Compact JWS for overriding introductory offer eligibility (iOS 15+)
  String? compactJWS;

  RequestSubscriptionIosBuilder();

  RequestSubscriptionIosProps build() {
    return RequestSubscriptionIosProps(
      sku: sku,
      andDangerouslyFinishTransactionAutomatically:
          andDangerouslyFinishTransactionAutomatically,
      appAccountToken: appAccountToken,
      quantity: quantity,
      withOffer: withOffer,
      advancedCommerceData: advancedCommerceData,
      billingPlanType: billingPlanType,
      winBackOffer: winBackOffer,
      promotionalOfferJWS: promotionalOfferJWS,
      compactJWS: compactJWS,
    );
  }
}

/// Builder for Android purchase props
class RequestPurchaseAndroidBuilder {
  List<String> skus = const [];
  String? obfuscatedAccountId;
  String? obfuscatedProfileId;
  bool? isOfferPersonalized;
  String? offerToken;
  DeveloperBillingOptionParamsAndroid? developerBillingOption;

  RequestPurchaseAndroidBuilder();

  RequestPurchaseAndroidProps build() {
    return RequestPurchaseAndroidProps(
      skus: skus,
      obfuscatedAccountId: obfuscatedAccountId,
      obfuscatedProfileId: obfuscatedProfileId,
      isOfferPersonalized: isOfferPersonalized,
      offerToken: offerToken,
      developerBillingOption: developerBillingOption,
    );
  }
}

/// Builder for Android subscription props
class RequestSubscriptionAndroidBuilder {
  List<String> skus = const [];
  List<AndroidSubscriptionOfferInput> subscriptionOffers = const [];
  String? obfuscatedAccountId;
  String? obfuscatedProfileId;
  String? purchaseToken;
  String? originalExternalTransactionId;
  bool? isOfferPersonalized;
  SubscriptionProductReplacementParamsAndroid?
      subscriptionProductReplacementParams;
  DeveloperBillingOptionParamsAndroid? developerBillingOption;

  RequestSubscriptionAndroidBuilder();

  RequestSubscriptionAndroidProps build() {
    return RequestSubscriptionAndroidProps(
      skus: skus,
      subscriptionOffers:
          subscriptionOffers.isEmpty ? null : subscriptionOffers,
      obfuscatedAccountId: obfuscatedAccountId,
      obfuscatedProfileId: obfuscatedProfileId,
      purchaseToken: purchaseToken,
      originalExternalTransactionId: originalExternalTransactionId,
      isOfferPersonalized: isOfferPersonalized,
      subscriptionProductReplacementParams:
          subscriptionProductReplacementParams,
      developerBillingOption: developerBillingOption,
    );
  }
}

/// Unified purchase parameter builder
class RequestPurchaseBuilder {
  final RequestPurchaseIosBuilder ios = RequestPurchaseIosBuilder();
  final RequestPurchaseAndroidBuilder android = RequestPurchaseAndroidBuilder();
  ProductQueryType _type = ProductQueryType.InApp;

  ProductQueryType get type => _type;

  set type(Object value) {
    if (value is ProductQueryType) {
      if (value == ProductQueryType.All) {
        throw ArgumentError(
          'ProductQueryType.All is not supported in RequestPurchaseBuilder. '
          'Use RequestSubscriptionBuilder or specify ProductType.InApp/ProductType.Subs explicitly.',
        );
      }
      _type = value;
      return;
    }
    if (value is ProductType) {
      _type = value == ProductType.InApp
          ? ProductQueryType.InApp
          : ProductQueryType.Subs;
      return;
    }
    if (value is String) {
      switch (value.trim().toLowerCase()) {
        case 'in-app':
          _type = ProductQueryType.InApp;
          return;
        case 'subs':
          _type = ProductQueryType.Subs;
          return;
        default:
          throw ArgumentError(
            'Unsupported purchase type: $value. Use in-app or subs.',
          );
      }
    }
    throw ArgumentError('Unsupported type assignment: $value');
  }

  RequestPurchaseBuilder();

  /// Play reads a subscription's offer token from its offer list, one per SKU.
  static List<AndroidSubscriptionOfferInput>? _androidSubscriptionOffers(
    RequestPurchaseAndroidProps props,
  ) {
    final offerToken = props.offerToken;
    if (offerToken == null || offerToken.isEmpty) return null;
    if (props.skus.length != 1) {
      throw ArgumentError(
        'android.offerToken applies to one subscription SKU. '
        'Use RequestSubscriptionBuilder with subscriptionOffers for several.',
      );
    }
    return [
      AndroidSubscriptionOfferInput(
        offerToken: offerToken,
        sku: props.skus.single,
      ),
    ];
  }

  RequestPurchaseProps build() {
    final iosProps = ios.sku.isNotEmpty ? ios.build() : null;
    final androidProps = android.skus.isNotEmpty ? android.build() : null;

    if (_type == ProductQueryType.InApp) {
      return RequestPurchaseProps.inApp((
        apple: iosProps,
        google: androidProps,
      ));
    }

    if (_type == ProductQueryType.Subs) {
      final iosSub = iosProps == null
          ? null
          : RequestSubscriptionIosProps(
              sku: iosProps.sku,
              andDangerouslyFinishTransactionAutomatically:
                  iosProps.andDangerouslyFinishTransactionAutomatically,
              appAccountToken: iosProps.appAccountToken,
              quantity: iosProps.quantity,
              withOffer: iosProps.withOffer,
              advancedCommerceData: iosProps.advancedCommerceData,
              billingPlanType: ios.billingPlanType,
              winBackOffer: ios.winBackOffer,
              promotionalOfferJWS: ios.promotionalOfferJWS,
              compactJWS: ios.compactJWS,
            );

      final androidSub = androidProps == null
          ? null
          : RequestSubscriptionAndroidProps(
              skus: androidProps.skus,
              isOfferPersonalized: androidProps.isOfferPersonalized,
              obfuscatedAccountId: androidProps.obfuscatedAccountId,
              obfuscatedProfileId: androidProps.obfuscatedProfileId,
              subscriptionOffers: _androidSubscriptionOffers(androidProps),
              developerBillingOption: androidProps.developerBillingOption,
            );

      return RequestPurchaseProps.subs((
        apple: iosSub,
        google: androidSub,
      ));
    }

    throw ArgumentError(
      'ProductQueryType.All is not supported in RequestPurchaseBuilder. '
      'Use RequestSubscriptionBuilder or specify ProductType.InApp/ProductType.Subs explicitly.',
    );
  }
}

typedef IosPurchaseBuilder = void Function(RequestPurchaseIosBuilder builder);
typedef AndroidPurchaseBuilder = void Function(
    RequestPurchaseAndroidBuilder builder);
typedef IosSubscriptionBuilder = void Function(
    RequestSubscriptionIosBuilder builder);
typedef AndroidSubscriptionBuilder = void Function(
    RequestSubscriptionAndroidBuilder builder);
typedef RequestBuilder = void Function(RequestPurchaseBuilder builder);

extension RequestPurchaseBuilderExtension on RequestPurchaseBuilder {
  RequestPurchaseBuilder withIOS(IosPurchaseBuilder configure) {
    configure(ios);
    return this;
  }

  RequestPurchaseBuilder withAndroid(AndroidPurchaseBuilder configure) {
    configure(android);
    return this;
  }
}

mixin RequestPurchaseBuilderApi {
  MutationRequestPurchaseHandler get requestPurchase;

  /// DSL-like request purchase method with builder pattern.
  Future<void> requestPurchaseWithBuilder({
    required RequestBuilder build,
  }) async {
    final builder = RequestPurchaseBuilder();
    build(builder);
    final props = builder.build();

    await requestPurchase(props);
  }
}

class RequestSubscriptionBuilder {
  RequestSubscriptionBuilder();

  final RequestSubscriptionIosBuilder ios = RequestSubscriptionIosBuilder();
  final RequestSubscriptionAndroidBuilder android =
      RequestSubscriptionAndroidBuilder();

  RequestSubscriptionBuilder withIOS(IosSubscriptionBuilder configure) {
    configure(ios);
    return this;
  }

  RequestSubscriptionBuilder withAndroid(AndroidSubscriptionBuilder configure) {
    configure(android);
    return this;
  }

  RequestPurchaseProps build() {
    final iosProps = ios.sku.isNotEmpty ? ios.build() : null;
    final androidProps = android.skus.isNotEmpty ? android.build() : null;

    return RequestPurchaseProps.subs((
      apple: iosProps,
      google: androidProps,
    ));
  }
}
