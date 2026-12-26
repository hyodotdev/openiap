// ============================================================================
// AUTO-GENERATED TYPES — DO NOT EDIT DIRECTLY
// Refresh this file with the generated-types workflow documented for your checkout.
// ============================================================================

// ignore_for_file: unused_element, unused_field

import 'dart:async';

abstract final class StoreIds {
  static const String apple = 'apple';
  static const String play = 'play';
  static const String horizon = 'horizon';
  static const String amazon = 'amazon';
  static const String microsoft = 'microsoft';
  static const String stripe = 'stripe';
  static const String paddle = 'paddle';
}

String _resolveStoreId(IapStore store, dynamic value) {
  final official = switch (store) {
    IapStore.Apple => 'apple',
    IapStore.Google => 'play',
    IapStore.Horizon => 'horizon',
    IapStore.Amazon => 'amazon',
    IapStore.Microsoft => 'microsoft',
    IapStore.Stripe => 'stripe',
    IapStore.Paddle => 'paddle',
    IapStore.Unknown => null,
  };
  final id = value ?? official;
  if (id is! String || (official != null ? id != official : RegExp(r'^[a-z][a-z0-9_]*$').firstMatch(id)?.end != id.length || const {'auto', 'none', 'unknown', 'apple', 'play', 'google', 'horizon', 'amazon', 'microsoft', 'stripe', 'paddle', 'ios', 'android', 'windows', 'web'}.contains(id))) {
    throw const FormatException('Invalid store identity');
  }
  return id;
}

// MARK: - Enums

/// App acquisition verdict; unknown means no trustworthy decision is available.
enum AppOwnershipStatus {
  Licensed('licensed'),
  Unlicensed('unlicensed'),
  Unknown('unknown');

  const AppOwnershipStatus(this.value);
  final String value;

  static AppOwnershipStatus? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'licensed':
        return AppOwnershipStatus.Licensed;
      case 'unlicensed':
        return AppOwnershipStatus.Unlicensed;
      case 'unknown':
        return AppOwnershipStatus.Unknown;
    }
    return null;
  }

  factory AppOwnershipStatus.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    return AppOwnershipStatus.Unknown;
  }

  factory AppOwnershipStatus.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown AppOwnershipStatus input value: $value');
  }

  String toJson() => value;
}

/// Why the ownership check is inconclusive.
enum AppOwnershipVerificationReason {
  BackendVerificationRequired('backend-verification-required'),
  VerificationFailed('verification-failed'),
  NetworkError('network-error'),
  ServiceError('service-error'),
  Unsupported('unsupported');

  const AppOwnershipVerificationReason(this.value);
  final String value;

  static AppOwnershipVerificationReason? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'backend-verification-required':
      case 'backendverificationrequired':
        return AppOwnershipVerificationReason.BackendVerificationRequired;
      case 'verification-failed':
      case 'verificationfailed':
        return AppOwnershipVerificationReason.VerificationFailed;
      case 'network-error':
      case 'networkerror':
        return AppOwnershipVerificationReason.NetworkError;
      case 'service-error':
      case 'serviceerror':
        return AppOwnershipVerificationReason.ServiceError;
      case 'unsupported':
        return AppOwnershipVerificationReason.Unsupported;
    }
    return null;
  }

  factory AppOwnershipVerificationReason.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown AppOwnershipVerificationReason value: $value');
  }

  factory AppOwnershipVerificationReason.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown AppOwnershipVerificationReason input value: $value');
  }

  String toJson() => value;
}

/// Play Billing choice image layout (Android)
/// Available in OpenIAP 2.1.0 / openiap-google 2.3.0 (requires Play Billing 9.1.0+).
enum BillingChoiceImageLayoutAndroid {
  /// Rectangular image with a 4:1 aspect ratio.
  RectangularFourByOne('rectangular-four-by-one'),
  /// Rectangular image with a 3:1 aspect ratio.
  RectangularThreeByOne('rectangular-three-by-one'),
  /// Rectangular image with a 2:2 aspect ratio.
  RectangularTwoByTwo('rectangular-two-by-two');

  const BillingChoiceImageLayoutAndroid(this.value);
  final String value;

  static BillingChoiceImageLayoutAndroid? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'rectangular-four-by-one':
        return BillingChoiceImageLayoutAndroid.RectangularFourByOne;
      case 'rectangular-three-by-one':
        return BillingChoiceImageLayoutAndroid.RectangularThreeByOne;
      case 'rectangular-two-by-two':
        return BillingChoiceImageLayoutAndroid.RectangularTwoByTwo;
    }
    return null;
  }

  factory BillingChoiceImageLayoutAndroid.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown BillingChoiceImageLayoutAndroid value: $value');
  }

  factory BillingChoiceImageLayoutAndroid.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown BillingChoiceImageLayoutAndroid input value: $value');
  }

  String toJson() => value;
}

/// Choice screen renderer for Billing Choice availability (Android)
/// Available in OpenIAP 2.1.0 / openiap-google 2.3.0 (requires Play Billing 9.1.0+).
enum BillingChoiceScreenTypeAndroid {
  /// Unspecified choice screen type.
  Unspecified('unspecified'),
  /// Choice screen is rendered by the developer app.
  DeveloperRendered('developer-rendered'),
  /// Choice screen is rendered by Google Play.
  GoogleRendered('google-rendered');

  const BillingChoiceScreenTypeAndroid(this.value);
  final String value;

  static BillingChoiceScreenTypeAndroid? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'unspecified':
        return BillingChoiceScreenTypeAndroid.Unspecified;
      case 'developer-rendered':
        return BillingChoiceScreenTypeAndroid.DeveloperRendered;
      case 'google-rendered':
        return BillingChoiceScreenTypeAndroid.GoogleRendered;
    }
    return null;
  }

  factory BillingChoiceScreenTypeAndroid.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown BillingChoiceScreenTypeAndroid value: $value');
  }

  factory BillingChoiceScreenTypeAndroid.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown BillingChoiceScreenTypeAndroid input value: $value');
  }

  String toJson() => value;
}

/// Billing program types for Google Play Billing Programs (Android)
/// Available in Google Play Billing Library 8.2.0 (External Offer and External Content Link
/// integrations require 8.2.1+), EXTERNAL_PAYMENTS added in 8.3.0,
/// BILLING_CHOICE added in OpenIAP 2.1.0 / openiap-google 2.3.0
/// (requires Play Billing 9.1.0+).
enum BillingProgramAndroid {
  /// No billing program. In InitConnectionConfig, it selects the standard client,
  /// and programs queued with enableBillingProgramAndroid stay.
  Unspecified('unspecified'),
  /// User Choice Billing program.
  /// User can select between Google Play Billing or alternative billing.
  /// Available in Google Play Billing Library 6.1.0+
  UserChoiceBilling('user-choice-billing'),
  /// External Content Links program.
  /// Allows linking to external content outside the app.
  /// Available in Google Play Billing Library 8.2.0+
  ExternalContentLink('external-content-link'),
  /// External Offers program.
  /// Allows offering digital content purchases outside the app.
  /// Available in Google Play Billing Library 8.2.0+
  ExternalOffer('external-offer'),
  /// External Payments program (Japan only).
  /// Allows presenting a side-by-side choice between Google Play Billing and developer's external payment option.
  /// Users can choose to complete the purchase on the developer's website.
  /// Available in Google Play Billing Library 8.3.0+
  ExternalPayments('external-payments'),
  /// Billing Choice program.
  /// Allows presenting Google Play Billing alongside an alternative in-app billing system or external web link.
  /// Available in OpenIAP 2.1.0 / openiap-google 2.3.0 (requires Play Billing 9.1.0+).
  BillingChoice('billing-choice'),
  /// Google Play Alternative Billing Only. Use a dedicated connection, show the
  /// information dialog, and obtain a reporting token before starting checkout.
  /// Available in OpenIAP 1.4.0 / openiap-google 4.1.0.
  AlternativeBillingOnly('alternative-billing-only');

  const BillingProgramAndroid(this.value);
  final String value;

  static BillingProgramAndroid? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'unspecified':
        return BillingProgramAndroid.Unspecified;
      case 'user-choice-billing':
        return BillingProgramAndroid.UserChoiceBilling;
      case 'external-content-link':
        return BillingProgramAndroid.ExternalContentLink;
      case 'external-offer':
        return BillingProgramAndroid.ExternalOffer;
      case 'external-payments':
        return BillingProgramAndroid.ExternalPayments;
      case 'billing-choice':
        return BillingProgramAndroid.BillingChoice;
      case 'alternative-billing-only':
        return BillingProgramAndroid.AlternativeBillingOnly;
    }
    return null;
  }

  factory BillingProgramAndroid.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown BillingProgramAndroid value: $value');
  }

  factory BillingProgramAndroid.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown BillingProgramAndroid input value: $value');
  }

  String toJson() => value;
}

/// Launch mode for developer billing option (Android)
/// Determines how the external payment URL is launched
/// Available in Google Play Billing Library 8.3.0+
enum DeveloperBillingLaunchModeAndroid {
  /// Unspecified launch mode. Do not use.
  Unspecified('unspecified'),
  /// Google Play will launch the link in an external browser or eligible app.
  /// Use this when you want Play to handle launching the external payment URL.
  LaunchInExternalBrowserOrApp('launch-in-external-browser-or-app'),
  /// The caller app will launch the link after Play returns control.
  /// Use this when you want to handle launching the external payment URL yourself.
  CallerWillLaunchLink('caller-will-launch-link');

  const DeveloperBillingLaunchModeAndroid(this.value);
  final String value;

  static DeveloperBillingLaunchModeAndroid? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'unspecified':
        return DeveloperBillingLaunchModeAndroid.Unspecified;
      case 'launch-in-external-browser-or-app':
        return DeveloperBillingLaunchModeAndroid.LaunchInExternalBrowserOrApp;
      case 'caller-will-launch-link':
        return DeveloperBillingLaunchModeAndroid.CallerWillLaunchLink;
    }
    return null;
  }

  factory DeveloperBillingLaunchModeAndroid.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown DeveloperBillingLaunchModeAndroid value: $value');
  }

  factory DeveloperBillingLaunchModeAndroid.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown DeveloperBillingLaunchModeAndroid input value: $value');
  }

  String toJson() => value;
}

/// Developer-provided billing destination type for Billing Program reporting details (Android)
/// Available in OpenIAP 2.1.0 / openiap-google 2.3.0 (requires Play Billing 9.1.0+).
enum DeveloperBillingTypeAndroid {
  /// Unspecified developer billing type. Do not use.
  DeveloperBillingTypeUnspecified('developer-billing-type-unspecified'),
  /// Developer-provided billing via native in-app experience.
  InApp('in-app'),
  /// Developer-provided billing via external link or embedded web browsing.
  ExternalLink('external-link');

  const DeveloperBillingTypeAndroid(this.value);
  final String value;

  static DeveloperBillingTypeAndroid? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'developer-billing-type-unspecified':
        return DeveloperBillingTypeAndroid.DeveloperBillingTypeUnspecified;
      case 'in-app':
        return DeveloperBillingTypeAndroid.InApp;
      case 'external-link':
        return DeveloperBillingTypeAndroid.ExternalLink;
    }
    return null;
  }

  factory DeveloperBillingTypeAndroid.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown DeveloperBillingTypeAndroid value: $value');
  }

  factory DeveloperBillingTypeAndroid.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown DeveloperBillingTypeAndroid input value: $value');
  }

  String toJson() => value;
}

/// Discount offer type enumeration.
/// Categorizes the type of discount or promotional offer.
enum DiscountOfferType {
  /// Introductory offer for new subscribers (first-time purchase discount)
  Introductory('introductory'),
  /// Promotional offer for existing or returning subscribers
  Promotional('promotional'),
  /// One-time product discount (Android only, Google Play Billing 8.0+)
  OneTime('one-time');

  const DiscountOfferType(this.value);
  final String value;

  static DiscountOfferType? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'introductory':
        return DiscountOfferType.Introductory;
      case 'promotional':
        return DiscountOfferType.Promotional;
      case 'one-time':
      case 'onetime':
        return DiscountOfferType.OneTime;
    }
    return null;
  }

  factory DiscountOfferType.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown DiscountOfferType value: $value');
  }

  factory DiscountOfferType.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown DiscountOfferType input value: $value');
  }

  String toJson() => value;
}

enum ErrorCode {
  Unknown('unknown'),
  UserCancelled('user-cancelled'),
  UserError('user-error'),
  ItemUnavailable('item-unavailable'),
  RemoteError('remote-error'),
  NetworkError('network-error'),
  ServiceError('service-error'),
  PurchaseVerificationFailed('purchase-verification-failed'),
  PurchaseVerificationFinished('purchase-verification-finished'),
  PurchaseVerificationFinishFailed('purchase-verification-finish-failed'),
  NotPrepared('not-prepared'),
  NotEnded('not-ended'),
  AlreadyOwned('already-owned'),
  DeveloperError('developer-error'),
  BillingResponseJsonParseError('billing-response-json-parse-error'),
  DeferredPayment('deferred-payment'),
  Interrupted('interrupted'),
  IapNotAvailable('iap-not-available'),
  PurchaseError('purchase-error'),
  SyncError('sync-error'),
  TransactionValidationFailed('transaction-validation-failed'),
  ActivityUnavailable('activity-unavailable'),
  AlreadyPrepared('already-prepared'),
  Pending('pending'),
  ConnectionClosed('connection-closed'),
  InitConnection('init-connection'),
  ServiceDisconnected('service-disconnected'),
  ServiceTimeout('service-timeout'),
  QueryProduct('query-product'),
  SkuNotFound('sku-not-found'),
  SkuOfferMismatch('sku-offer-mismatch'),
  ItemNotOwned('item-not-owned'),
  BillingUnavailable('billing-unavailable'),
  FeatureNotSupported('feature-not-supported'),
  EmptySkuList('empty-sku-list'),
  /// @deprecated No store reports it. Scheduled for removal in client protocol 3.0.0.
  @Deprecated('No store reports it. Scheduled for removal in client protocol 3.0.0.')
  DuplicatePurchase('duplicate-purchase'),
  /// A second purchase request while one is still running. The first purchase
  /// continues; this is not a failure of it.
  PurchaseInProgress('purchase-in-progress');

  const ErrorCode(this.value);
  final String value;

  static ErrorCode? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'unknown':
        return ErrorCode.Unknown;
      case 'user-cancelled':
      case 'usercancelled':
        return ErrorCode.UserCancelled;
      case 'user-error':
      case 'usererror':
        return ErrorCode.UserError;
      case 'item-unavailable':
      case 'itemunavailable':
        return ErrorCode.ItemUnavailable;
      case 'remote-error':
      case 'remoteerror':
        return ErrorCode.RemoteError;
      case 'network-error':
      case 'networkerror':
        return ErrorCode.NetworkError;
      case 'service-error':
      case 'serviceerror':
        return ErrorCode.ServiceError;
      case 'purchase-verification-failed':
      case 'purchaseverificationfailed':
        return ErrorCode.PurchaseVerificationFailed;
      case 'purchase-verification-finished':
      case 'purchaseverificationfinished':
        return ErrorCode.PurchaseVerificationFinished;
      case 'purchase-verification-finish-failed':
      case 'purchaseverificationfinishfailed':
        return ErrorCode.PurchaseVerificationFinishFailed;
      case 'not-prepared':
      case 'notprepared':
        return ErrorCode.NotPrepared;
      case 'not-ended':
      case 'notended':
        return ErrorCode.NotEnded;
      case 'already-owned':
      case 'alreadyowned':
        return ErrorCode.AlreadyOwned;
      case 'developer-error':
      case 'developererror':
        return ErrorCode.DeveloperError;
      case 'billing-response-json-parse-error':
      case 'billingresponsejsonparseerror':
        return ErrorCode.BillingResponseJsonParseError;
      case 'deferred-payment':
      case 'deferredpayment':
        return ErrorCode.DeferredPayment;
      case 'interrupted':
        return ErrorCode.Interrupted;
      case 'iap-not-available':
      case 'iapnotavailable':
        return ErrorCode.IapNotAvailable;
      case 'purchase-error':
      case 'purchaseerror':
        return ErrorCode.PurchaseError;
      case 'sync-error':
      case 'syncerror':
        return ErrorCode.SyncError;
      case 'transaction-validation-failed':
      case 'transactionvalidationfailed':
        return ErrorCode.TransactionValidationFailed;
      case 'activity-unavailable':
      case 'activityunavailable':
        return ErrorCode.ActivityUnavailable;
      case 'already-prepared':
      case 'alreadyprepared':
        return ErrorCode.AlreadyPrepared;
      case 'pending':
        return ErrorCode.Pending;
      case 'connection-closed':
      case 'connectionclosed':
        return ErrorCode.ConnectionClosed;
      case 'init-connection':
      case 'initconnection':
        return ErrorCode.InitConnection;
      case 'service-disconnected':
      case 'servicedisconnected':
        return ErrorCode.ServiceDisconnected;
      case 'service-timeout':
      case 'servicetimeout':
        return ErrorCode.ServiceTimeout;
      case 'query-product':
      case 'queryproduct':
        return ErrorCode.QueryProduct;
      case 'sku-not-found':
      case 'skunotfound':
        return ErrorCode.SkuNotFound;
      case 'sku-offer-mismatch':
      case 'skuoffermismatch':
        return ErrorCode.SkuOfferMismatch;
      case 'item-not-owned':
      case 'itemnotowned':
        return ErrorCode.ItemNotOwned;
      case 'billing-unavailable':
      case 'billingunavailable':
        return ErrorCode.BillingUnavailable;
      case 'feature-not-supported':
      case 'featurenotsupported':
        return ErrorCode.FeatureNotSupported;
      case 'empty-sku-list':
      case 'emptyskulist':
        return ErrorCode.EmptySkuList;
      case 'duplicate-purchase':
      case 'duplicatepurchase':
        return ErrorCode.DuplicatePurchase;
      case 'purchase-in-progress':
      case 'purchaseinprogress':
        return ErrorCode.PurchaseInProgress;
    }
    return null;
  }

  factory ErrorCode.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    return ErrorCode.Unknown;
  }

  factory ErrorCode.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown ErrorCode input value: $value');
  }

  String toJson() => value;
}

/// Launch mode for external link flow (Android)
/// Determines how the external URL is launched
/// Introduced in Google Play Billing Library 8.2.0. External Offer and External Content Link
/// integrations require 8.2.1+ and fresh details immediately before every redirect session.
enum ExternalLinkLaunchModeAndroid {
  /// Unspecified launch mode. Do not use.
  Unspecified('unspecified'),
  /// Play will launch the URL in an external browser or eligible app
  LaunchInExternalBrowserOrApp('launch-in-external-browser-or-app'),
  /// Play will not launch the URL. The app handles launching the URL after Play returns control.
  CallerWillLaunchLink('caller-will-launch-link');

  const ExternalLinkLaunchModeAndroid(this.value);
  final String value;

  static ExternalLinkLaunchModeAndroid? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'unspecified':
        return ExternalLinkLaunchModeAndroid.Unspecified;
      case 'launch-in-external-browser-or-app':
        return ExternalLinkLaunchModeAndroid.LaunchInExternalBrowserOrApp;
      case 'caller-will-launch-link':
        return ExternalLinkLaunchModeAndroid.CallerWillLaunchLink;
    }
    return null;
  }

  factory ExternalLinkLaunchModeAndroid.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown ExternalLinkLaunchModeAndroid value: $value');
  }

  factory ExternalLinkLaunchModeAndroid.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown ExternalLinkLaunchModeAndroid input value: $value');
  }

  String toJson() => value;
}

/// Link type for external link flow (Android)
/// Specifies the type of external link destination
/// Available in Google Play Billing Library 8.2.0+
enum ExternalLinkTypeAndroid {
  /// Unspecified link type. Do not use.
  Unspecified('unspecified'),
  /// The link will direct users to a digital content offer
  LinkToDigitalContentOffer('link-to-digital-content-offer'),
  /// The link will direct users to download an app
  LinkToAppDownload('link-to-app-download');

  const ExternalLinkTypeAndroid(this.value);
  final String value;

  static ExternalLinkTypeAndroid? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'unspecified':
        return ExternalLinkTypeAndroid.Unspecified;
      case 'link-to-digital-content-offer':
        return ExternalLinkTypeAndroid.LinkToDigitalContentOffer;
      case 'link-to-app-download':
        return ExternalLinkTypeAndroid.LinkToAppDownload;
    }
    return null;
  }

  factory ExternalLinkTypeAndroid.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown ExternalLinkTypeAndroid value: $value');
  }

  factory ExternalLinkTypeAndroid.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown ExternalLinkTypeAndroid input value: $value');
  }

  String toJson() => value;
}

/// Notice types for ExternalPurchaseCustomLink (iOS 18.1+).
/// Determines the style of disclosure notice to display.
/// Reference: https://developer.apple.com/documentation/storekit/externalpurchasecustomlink/noticetype
enum ExternalPurchaseCustomLinkNoticeTypeIOS {
  /// Notice type indicating external purchases will be displayed in a browser
  /// or destination of the app's choice.
  Browser('browser');

  const ExternalPurchaseCustomLinkNoticeTypeIOS(this.value);
  final String value;

  static ExternalPurchaseCustomLinkNoticeTypeIOS? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'browser':
        return ExternalPurchaseCustomLinkNoticeTypeIOS.Browser;
    }
    return null;
  }

  factory ExternalPurchaseCustomLinkNoticeTypeIOS.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown ExternalPurchaseCustomLinkNoticeTypeIOS value: $value');
  }

  factory ExternalPurchaseCustomLinkNoticeTypeIOS.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown ExternalPurchaseCustomLinkNoticeTypeIOS input value: $value');
  }

  String toJson() => value;
}

/// Token types for ExternalPurchaseCustomLink (iOS 18.1+).
/// Used to request different types of external purchase tokens for reporting to Apple.
/// Reference: https://developer.apple.com/documentation/storekit/externalpurchasecustomlink/token(for:)
enum ExternalPurchaseCustomLinkTokenTypeIOS {
  /// Acquisition reporting token for the EU custom link flow.
  Acquisition('acquisition'),
  /// Services reporting token for the EU custom link flow.
  Services('services'),
  /// Token for an in-app payment provider in Japan (iOS 26.4+) and Brazil (iOS 26.5+).
  /// Available in OpenIAP 1.4.0 / openiap-apple 4.1.0.
  InApp('in-app'),
  /// Token for a payment on the developer's website in Japan (iOS 26.4+) and Brazil (iOS 26.5+).
  /// Available in OpenIAP 1.4.0 / openiap-apple 4.1.0.
  LinkOut('link-out');

  const ExternalPurchaseCustomLinkTokenTypeIOS(this.value);
  final String value;

  static ExternalPurchaseCustomLinkTokenTypeIOS? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'acquisition':
        return ExternalPurchaseCustomLinkTokenTypeIOS.Acquisition;
      case 'services':
        return ExternalPurchaseCustomLinkTokenTypeIOS.Services;
      case 'in-app':
      case 'inapp':
        return ExternalPurchaseCustomLinkTokenTypeIOS.InApp;
      case 'link-out':
      case 'linkout':
        return ExternalPurchaseCustomLinkTokenTypeIOS.LinkOut;
    }
    return null;
  }

  factory ExternalPurchaseCustomLinkTokenTypeIOS.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown ExternalPurchaseCustomLinkTokenTypeIOS value: $value');
  }

  factory ExternalPurchaseCustomLinkTokenTypeIOS.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown ExternalPurchaseCustomLinkTokenTypeIOS input value: $value');
  }

  String toJson() => value;
}

/// Outcome of openExternalPurchaseLink.
/// Available in Client Protocol 1.5.0 / openiap-apple 4.2.0 / openiap-google 4.2.0.
enum ExternalPurchaseLinkStatus {
  /// The user continued past the store disclosure and the link was opened
  Opened('opened'),
  /// The user dismissed the store disclosure; nothing was opened
  Cancelled('cancelled'),
  /// The store program is not enabled or the user is not eligible; nothing was shown
  Unavailable('unavailable');

  const ExternalPurchaseLinkStatus(this.value);
  final String value;

  static ExternalPurchaseLinkStatus? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'opened':
        return ExternalPurchaseLinkStatus.Opened;
      case 'cancelled':
        return ExternalPurchaseLinkStatus.Cancelled;
      case 'unavailable':
        return ExternalPurchaseLinkStatus.Unavailable;
    }
    return null;
  }

  factory ExternalPurchaseLinkStatus.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown ExternalPurchaseLinkStatus value: $value');
  }

  factory ExternalPurchaseLinkStatus.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown ExternalPurchaseLinkStatus input value: $value');
  }

  String toJson() => value;
}

/// User actions on external purchase notice sheet (iOS 17.4+)
enum ExternalPurchaseNoticeAction {
  /// User chose to continue to external purchase
  Continue('continue'),
  /// User dismissed the notice sheet
  Dismissed('dismissed');

  const ExternalPurchaseNoticeAction(this.value);
  final String value;

  static ExternalPurchaseNoticeAction? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'continue':
        return ExternalPurchaseNoticeAction.Continue;
      case 'dismissed':
        return ExternalPurchaseNoticeAction.Dismissed;
    }
    return null;
  }

  factory ExternalPurchaseNoticeAction.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown ExternalPurchaseNoticeAction value: $value');
  }

  factory ExternalPurchaseNoticeAction.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown ExternalPurchaseNoticeAction input value: $value');
  }

  String toJson() => value;
}

enum IapEvent {
  PurchaseUpdated('purchase-updated'),
  PurchaseError('purchase-error'),
  PromotedProductIOS('promoted-product-ios'),
  UserChoiceBillingAndroid('user-choice-billing-android'),
  /// Fired for External Payments (8.3.0+) and Google-rendered Billing Choice
  /// developer billing selections on Android. Billing Choice is available in
  /// OpenIAP 2.1.0 / openiap-google 2.3.0 (requires Play Billing 9.1.0+).
  DeveloperProvidedBillingAndroid('developer-provided-billing-android'),
  /// Fired when a subscription enters a billing-issue state that requires user attention.
  /// A StoreKit billing-retry subscription may no longer be a current entitlement.
  /// Cross-platform unification of StoreKit 2 Message.billingIssue (iOS 16.4+,
  /// Mac Catalyst 16.4+, visionOS 1.0+) and
  /// Play Billing 8.1+ isSuspended. NOT emitted by Amazon Appstore or the Horizon
  /// flavor, whose Billing Compatibility SDK implements only Play Billing 7.0.
  SubscriptionBillingIssue('subscription-billing-issue');

  const IapEvent(this.value);
  final String value;

  static IapEvent? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'purchase-updated':
      case 'purchaseupdated':
        return IapEvent.PurchaseUpdated;
      case 'purchase-error':
      case 'purchaseerror':
        return IapEvent.PurchaseError;
      case 'promoted-product-ios':
      case 'promotedproductios':
        return IapEvent.PromotedProductIOS;
      case 'user-choice-billing-android':
      case 'userchoicebillingandroid':
        return IapEvent.UserChoiceBillingAndroid;
      case 'developer-provided-billing-android':
      case 'developerprovidedbillingandroid':
        return IapEvent.DeveloperProvidedBillingAndroid;
      case 'subscription-billing-issue':
      case 'subscriptionbillingissue':
        return IapEvent.SubscriptionBillingIssue;
    }
    return null;
  }

  factory IapEvent.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown IapEvent value: $value');
  }

  factory IapEvent.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown IapEvent input value: $value');
  }

  String toJson() => value;
}

/// Serialization format of a public IAPKit product client payload.
enum IapkitClientPayloadFormat {
  Toml('toml'),
  Json('json'),
  Text('text');

  const IapkitClientPayloadFormat(this.value);
  final String value;

  static IapkitClientPayloadFormat? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'toml':
        return IapkitClientPayloadFormat.Toml;
      case 'json':
        return IapkitClientPayloadFormat.Json;
      case 'text':
        return IapkitClientPayloadFormat.Text;
    }
    return null;
  }

  factory IapkitClientPayloadFormat.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown IapkitClientPayloadFormat value: $value');
  }

  factory IapkitClientPayloadFormat.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown IapkitClientPayloadFormat input value: $value');
  }

  String toJson() => value;
}

/// Unified purchase states from IAPKit verification response.
enum IapkitPurchaseState {
  /// User is entitled to the product (purchase is complete and active).
  Entitled('entitled'),
  /// Receipt is valid but still needs server acknowledgment.
  PendingAcknowledgment('pending-acknowledgment'),
  /// Purchase is in progress or awaiting confirmation.
  Pending('pending'),
  /// Purchase was cancelled or refunded.
  Canceled('canceled'),
  /// Subscription or entitlement has expired.
  Expired('expired'),
  /// Consumable purchase is ready to be fulfilled.
  ReadyToConsume('ready-to-consume'),
  /// Consumable item has been fulfilled/consumed.
  Consumed('consumed'),
  /// Purchase state could not be determined.
  Unknown('unknown'),
  /// Purchase receipt is not authentic (fraudulent or tampered).
  Inauthentic('inauthentic');

  const IapkitPurchaseState(this.value);
  final String value;

  static IapkitPurchaseState? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'entitled':
        return IapkitPurchaseState.Entitled;
      case 'pending-acknowledgment':
        return IapkitPurchaseState.PendingAcknowledgment;
      case 'pending':
        return IapkitPurchaseState.Pending;
      case 'canceled':
        return IapkitPurchaseState.Canceled;
      case 'expired':
        return IapkitPurchaseState.Expired;
      case 'ready-to-consume':
        return IapkitPurchaseState.ReadyToConsume;
      case 'consumed':
        return IapkitPurchaseState.Consumed;
      case 'unknown':
        return IapkitPurchaseState.Unknown;
      case 'inauthentic':
        return IapkitPurchaseState.Inauthentic;
    }
    return null;
  }

  factory IapkitPurchaseState.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    return IapkitPurchaseState.Unknown;
  }

  factory IapkitPurchaseState.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown IapkitPurchaseState input value: $value');
  }

  String toJson() => value;
}

/// The purchase API family that produced a value, not the device's operating
/// system. Who charged the buyer is the `store`.
/// IOS covers every Apple platform and Android every Android store. Web is the
/// app's own hosted checkout with a payment provider such as Stripe or Paddle,
/// used where no app store bills: a browser, Linux, and desktop apps you
/// distribute yourself, Windows included. Windows is the Microsoft Store, for a
/// Windows app the Store distributes.
/// Web and Windows are available in Client Protocol 2.0.0.
enum IapPlatform {
  IOS('ios'),
  Android('android'),
  Web('web'),
  Windows('windows');

  const IapPlatform(this.value);
  final String value;

  static IapPlatform? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'ios':
        return IapPlatform.IOS;
      case 'android':
        return IapPlatform.Android;
      case 'web':
        return IapPlatform.Web;
      case 'windows':
        return IapPlatform.Windows;
    }
    return null;
  }

  factory IapPlatform.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown IapPlatform value: $value');
  }

  factory IapPlatform.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown IapPlatform input value: $value');
  }

  String toJson() => value;
}

/// Store discriminator. A store this repository ships has a case; any other provider is Unknown with its own storeId.
/// Microsoft, Stripe, and Paddle are available in Client Protocol 2.0.0.
enum IapStore {
  Unknown('unknown'),
  Apple('apple'),
  Google('google'),
  Horizon('horizon'),
  Amazon('amazon'),
  Microsoft('microsoft'),
  Stripe('stripe'),
  Paddle('paddle');

  const IapStore(this.value);
  final String value;

  static IapStore? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'unknown':
        return IapStore.Unknown;
      case 'apple':
        return IapStore.Apple;
      case 'google':
        return IapStore.Google;
      case 'horizon':
        return IapStore.Horizon;
      case 'amazon':
        return IapStore.Amazon;
      case 'microsoft':
        return IapStore.Microsoft;
      case 'stripe':
        return IapStore.Stripe;
      case 'paddle':
        return IapStore.Paddle;
    }
    return null;
  }

  factory IapStore.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    return IapStore.Unknown;
  }

  factory IapStore.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown IapStore input value: $value');
  }

  String toJson() => value;
}

/// High-level in-app message category (Android)
/// Available in OpenIAP 2.1.0 / openiap-google 2.3.0
/// (upstream API available since Play Billing 4.1.0).
enum InAppMessageCategoryAndroid {
  /// Unknown in-app message category.
  UnknownInAppMessageCategoryId('unknown-in-app-message-category-id'),
  /// Transactional billing messages, such as payment issues or pending price-change confirmations.
  Transactional('transactional');

  const InAppMessageCategoryAndroid(this.value);
  final String value;

  static InAppMessageCategoryAndroid? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'unknown-in-app-message-category-id':
        return InAppMessageCategoryAndroid.UnknownInAppMessageCategoryId;
      case 'transactional':
        return InAppMessageCategoryAndroid.Transactional;
    }
    return null;
  }

  factory InAppMessageCategoryAndroid.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    return InAppMessageCategoryAndroid.UnknownInAppMessageCategoryId;
  }

  factory InAppMessageCategoryAndroid.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown InAppMessageCategoryAndroid input value: $value');
  }

  String toJson() => value;
}

/// Response code from Play billing in-app messages (Android)
/// Available in OpenIAP 2.1.0 / openiap-google 2.3.0
/// (upstream API available since Play Billing 4.1.0).
enum InAppMessageResponseCodeAndroid {
  /// Flow finished and no developer action is needed.
  NoActionNeeded('no-action-needed'),
  /// Subscription status changed and the purchase token should be checked.
  SubscriptionStatusUpdated('subscription-status-updated');

  const InAppMessageResponseCodeAndroid(this.value);
  final String value;

  static InAppMessageResponseCodeAndroid? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'no-action-needed':
        return InAppMessageResponseCodeAndroid.NoActionNeeded;
      case 'subscription-status-updated':
        return InAppMessageResponseCodeAndroid.SubscriptionStatusUpdated;
    }
    return null;
  }

  factory InAppMessageResponseCodeAndroid.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown InAppMessageResponseCodeAndroid value: $value');
  }

  factory InAppMessageResponseCodeAndroid.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown InAppMessageResponseCodeAndroid input value: $value');
  }

  String toJson() => value;
}

/// Payment mode for subscription offers.
/// Determines how the user pays during the offer period.
enum PaymentMode {
  /// Free trial period - no charge during offer
  FreeTrial('free-trial'),
  /// Pay each period at reduced price
  PayAsYouGo('pay-as-you-go'),
  /// Pay full discounted amount upfront
  PayUpFront('pay-up-front'),
  /// Unknown or unspecified payment mode
  Unknown('unknown');

  const PaymentMode(this.value);
  final String value;

  static PaymentMode? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'free-trial':
      case 'freetrial':
        return PaymentMode.FreeTrial;
      case 'pay-as-you-go':
      case 'payasyougo':
        return PaymentMode.PayAsYouGo;
      case 'pay-up-front':
      case 'payupfront':
        return PaymentMode.PayUpFront;
      case 'unknown':
        return PaymentMode.Unknown;
    }
    return null;
  }

  factory PaymentMode.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    return PaymentMode.Unknown;
  }

  factory PaymentMode.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown PaymentMode input value: $value');
  }

  String toJson() => value;
}

enum PaymentModeIOS {
  Empty('empty'),
  FreeTrial('free-trial'),
  PayAsYouGo('pay-as-you-go'),
  PayUpFront('pay-up-front');

  const PaymentModeIOS(this.value);
  final String value;

  static PaymentModeIOS? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'empty':
        return PaymentModeIOS.Empty;
      case 'free-trial':
      case 'freetrial':
        return PaymentModeIOS.FreeTrial;
      case 'pay-as-you-go':
      case 'payasyougo':
        return PaymentModeIOS.PayAsYouGo;
      case 'pay-up-front':
      case 'payupfront':
        return PaymentModeIOS.PayUpFront;
    }
    return null;
  }

  factory PaymentModeIOS.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown PaymentModeIOS value: $value');
  }

  factory PaymentModeIOS.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown PaymentModeIOS input value: $value');
  }

  String toJson() => value;
}

enum ProductQueryType {
  InApp('in-app'),
  Subs('subs'),
  All('all');

  const ProductQueryType(this.value);
  final String value;

  static ProductQueryType? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'in-app':
      case 'inapp':
        return ProductQueryType.InApp;
      case 'subs':
        return ProductQueryType.Subs;
      case 'all':
        return ProductQueryType.All;
    }
    return null;
  }

  factory ProductQueryType.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown ProductQueryType value: $value');
  }

  factory ProductQueryType.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown ProductQueryType input value: $value');
  }

  String toJson() => value;
}

/// Status code for individual products returned from queryProductDetailsAsync (Android)
/// Prior to 8.0, products that couldn't be fetched were simply not returned.
/// With 8.0+, these products are returned with a status code explaining why.
/// Available in Google Play Billing Library 8.0.0+
enum ProductStatusAndroid {
  /// Product was successfully fetched
  Ok('ok'),
  /// Product not found - the SKU doesn't exist in the Play Console
  NotFound('not-found'),
  /// No offers available for the user - product exists but user is not eligible for any offers
  NoOffersAvailable('no-offers-available'),
  /// Unknown error occurred while fetching the product
  Unknown('unknown');

  const ProductStatusAndroid(this.value);
  final String value;

  static ProductStatusAndroid? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'ok':
        return ProductStatusAndroid.Ok;
      case 'not-found':
        return ProductStatusAndroid.NotFound;
      case 'no-offers-available':
        return ProductStatusAndroid.NoOffersAvailable;
      case 'unknown':
        return ProductStatusAndroid.Unknown;
    }
    return null;
  }

  factory ProductStatusAndroid.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    return ProductStatusAndroid.Unknown;
  }

  factory ProductStatusAndroid.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown ProductStatusAndroid input value: $value');
  }

  String toJson() => value;
}

enum ProductType {
  InApp('in-app'),
  Subs('subs');

  const ProductType(this.value);
  final String value;

  static ProductType? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'in-app':
      case 'inapp':
        return ProductType.InApp;
      case 'subs':
        return ProductType.Subs;
    }
    return null;
  }

  factory ProductType.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown ProductType value: $value');
  }

  factory ProductType.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown ProductType input value: $value');
  }

  String toJson() => value;
}

enum ProductTypeIOS {
  Consumable('consumable'),
  NonConsumable('non-consumable'),
  AutoRenewableSubscription('auto-renewable-subscription'),
  NonRenewingSubscription('non-renewing-subscription'),
  /// A group of independently purchasable subscriptions sold together (Apple 27+).
  SubscriptionBundle('subscription-bundle'),
  /// A group of subscriptions that are available only as one suite (Apple 27+).
  SubscriptionSuite('subscription-suite');

  const ProductTypeIOS(this.value);
  final String value;

  static ProductTypeIOS? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'consumable':
        return ProductTypeIOS.Consumable;
      case 'non-consumable':
      case 'nonconsumable':
        return ProductTypeIOS.NonConsumable;
      case 'auto-renewable-subscription':
      case 'autorenewablesubscription':
        return ProductTypeIOS.AutoRenewableSubscription;
      case 'non-renewing-subscription':
      case 'nonrenewingsubscription':
        return ProductTypeIOS.NonRenewingSubscription;
      case 'subscription-bundle':
      case 'subscriptionbundle':
        return ProductTypeIOS.SubscriptionBundle;
      case 'subscription-suite':
      case 'subscriptionsuite':
        return ProductTypeIOS.SubscriptionSuite;
    }
    return null;
  }

  factory ProductTypeIOS.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown ProductTypeIOS value: $value');
  }

  factory ProductTypeIOS.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown ProductTypeIOS input value: $value');
  }

  String toJson() => value;
}

enum PurchaseState {
  Pending('pending'),
  Purchased('purchased'),
  Unknown('unknown');

  const PurchaseState(this.value);
  final String value;

  static PurchaseState? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'pending':
        return PurchaseState.Pending;
      case 'purchased':
        return PurchaseState.Purchased;
      case 'unknown':
        return PurchaseState.Unknown;
    }
    return null;
  }

  factory PurchaseState.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    return PurchaseState.Unknown;
  }

  factory PurchaseState.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown PurchaseState input value: $value');
  }

  String toJson() => value;
}

enum PurchaseVerificationProvider {
  Iapkit('iapkit');

  const PurchaseVerificationProvider(this.value);
  final String value;

  static PurchaseVerificationProvider? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'iapkit':
        return PurchaseVerificationProvider.Iapkit;
    }
    return null;
  }

  factory PurchaseVerificationProvider.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown PurchaseVerificationProvider value: $value');
  }

  factory PurchaseVerificationProvider.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown PurchaseVerificationProvider input value: $value');
  }

  String toJson() => value;
}

/// Sub-response codes for more granular purchase error information (Android)
/// Available in Google Play Billing Library 8.0.0+
enum SubResponseCodeAndroid {
  /// No specific sub-response code applies
  NoApplicableSubResponseCode('no-applicable-sub-response-code'),
  /// User's payment method has insufficient funds
  PaymentDeclinedDueToInsufficientFunds('payment-declined-due-to-insufficient-funds'),
  /// User doesn't meet subscription offer eligibility requirements
  UserIneligible('user-ineligible');

  const SubResponseCodeAndroid(this.value);
  final String value;

  static SubResponseCodeAndroid? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'no-applicable-sub-response-code':
        return SubResponseCodeAndroid.NoApplicableSubResponseCode;
      case 'payment-declined-due-to-insufficient-funds':
        return SubResponseCodeAndroid.PaymentDeclinedDueToInsufficientFunds;
      case 'user-ineligible':
        return SubResponseCodeAndroid.UserIneligible;
    }
    return null;
  }

  factory SubResponseCodeAndroid.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown SubResponseCodeAndroid value: $value');
  }

  factory SubResponseCodeAndroid.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown SubResponseCodeAndroid input value: $value');
  }

  String toJson() => value;
}

enum SubscriptionBillingPlanTypeIOS {
  /// Unknown or unsupported billing plan type.
  Unknown('unknown'),
  /// Monthly billing with a 12-month commitment.
  Monthly('monthly'),
  /// Up-front billing for the full subscription period.
  UpFront('up-front');

  const SubscriptionBillingPlanTypeIOS(this.value);
  final String value;

  static SubscriptionBillingPlanTypeIOS? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'unknown':
        return SubscriptionBillingPlanTypeIOS.Unknown;
      case 'monthly':
        return SubscriptionBillingPlanTypeIOS.Monthly;
      case 'up-front':
      case 'upfront':
        return SubscriptionBillingPlanTypeIOS.UpFront;
    }
    return null;
  }

  factory SubscriptionBillingPlanTypeIOS.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    return SubscriptionBillingPlanTypeIOS.Unknown;
  }

  factory SubscriptionBillingPlanTypeIOS.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown SubscriptionBillingPlanTypeIOS input value: $value');
  }

  String toJson() => value;
}

enum SubscriptionOfferTypeIOS {
  Introductory('introductory'),
  Promotional('promotional'),
  /// Win-back offer type (iOS 18+)
  /// Used to re-engage churned subscribers with a discount or free trial.
  WinBack('win-back');

  const SubscriptionOfferTypeIOS(this.value);
  final String value;

  static SubscriptionOfferTypeIOS? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'introductory':
        return SubscriptionOfferTypeIOS.Introductory;
      case 'promotional':
        return SubscriptionOfferTypeIOS.Promotional;
      case 'win-back':
      case 'winback':
        return SubscriptionOfferTypeIOS.WinBack;
    }
    return null;
  }

  factory SubscriptionOfferTypeIOS.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown SubscriptionOfferTypeIOS value: $value');
  }

  factory SubscriptionOfferTypeIOS.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown SubscriptionOfferTypeIOS input value: $value');
  }

  String toJson() => value;
}

enum SubscriptionPeriodIOS {
  Day('day'),
  Week('week'),
  Month('month'),
  Year('year'),
  Empty('empty');

  const SubscriptionPeriodIOS(this.value);
  final String value;

  static SubscriptionPeriodIOS? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'day':
        return SubscriptionPeriodIOS.Day;
      case 'week':
        return SubscriptionPeriodIOS.Week;
      case 'month':
        return SubscriptionPeriodIOS.Month;
      case 'year':
        return SubscriptionPeriodIOS.Year;
      case 'empty':
        return SubscriptionPeriodIOS.Empty;
    }
    return null;
  }

  factory SubscriptionPeriodIOS.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown SubscriptionPeriodIOS value: $value');
  }

  factory SubscriptionPeriodIOS.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown SubscriptionPeriodIOS input value: $value');
  }

  String toJson() => value;
}

/// Subscription period unit for cross-platform use.
enum SubscriptionPeriodUnit {
  Day('day'),
  Week('week'),
  Month('month'),
  Year('year'),
  Unknown('unknown');

  const SubscriptionPeriodUnit(this.value);
  final String value;

  static SubscriptionPeriodUnit? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'day':
        return SubscriptionPeriodUnit.Day;
      case 'week':
        return SubscriptionPeriodUnit.Week;
      case 'month':
        return SubscriptionPeriodUnit.Month;
      case 'year':
        return SubscriptionPeriodUnit.Year;
      case 'unknown':
        return SubscriptionPeriodUnit.Unknown;
    }
    return null;
  }

  factory SubscriptionPeriodUnit.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    return SubscriptionPeriodUnit.Unknown;
  }

  factory SubscriptionPeriodUnit.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown SubscriptionPeriodUnit input value: $value');
  }

  String toJson() => value;
}

/// Replacement mode for subscription changes (Android)
/// These modes determine how the subscription replacement affects billing.
/// Available in Google Play Billing Library 8.1.0+
enum SubscriptionReplacementModeAndroid {
  /// Unknown replacement mode. Do not use.
  UnknownReplacementMode('unknown-replacement-mode'),
  /// Replacement takes effect immediately, and the new expiration time will be prorated.
  WithTimeProration('with-time-proration'),
  /// Replacement takes effect immediately, and the billing cycle remains the same.
  ChargeProratedPrice('charge-prorated-price'),
  /// Replacement takes effect immediately, and the user is charged full price immediately.
  ChargeFullPrice('charge-full-price'),
  /// Replacement takes effect immediately, and the new price is charged at the next renewal.
  WithoutProration('without-proration'),
  /// Replacement takes effect when the old plan expires, and the new price is charged then.
  Deferred('deferred'),
  /// Keep the existing payment schedule unchanged for the item (8.1.0+)
  KeepExisting('keep-existing');

  const SubscriptionReplacementModeAndroid(this.value);
  final String value;

  static SubscriptionReplacementModeAndroid? _fromKnownJson(String value) {
    final normalized = value.toLowerCase().replaceAll('_', '-');
    switch (normalized) {
      case 'unknown-replacement-mode':
        return SubscriptionReplacementModeAndroid.UnknownReplacementMode;
      case 'with-time-proration':
        return SubscriptionReplacementModeAndroid.WithTimeProration;
      case 'charge-prorated-price':
        return SubscriptionReplacementModeAndroid.ChargeProratedPrice;
      case 'charge-full-price':
        return SubscriptionReplacementModeAndroid.ChargeFullPrice;
      case 'without-proration':
        return SubscriptionReplacementModeAndroid.WithoutProration;
      case 'deferred':
        return SubscriptionReplacementModeAndroid.Deferred;
      case 'keep-existing':
        return SubscriptionReplacementModeAndroid.KeepExisting;
    }
    return null;
  }

  factory SubscriptionReplacementModeAndroid.fromJson(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    return SubscriptionReplacementModeAndroid.UnknownReplacementMode;
  }

  factory SubscriptionReplacementModeAndroid.fromJsonStrict(String value) {
    final known = _fromKnownJson(value);
    if (known != null) return known;
    throw ArgumentError('Unknown SubscriptionReplacementModeAndroid input value: $value');
  }

  String toJson() => value;
}

// MARK: - Interfaces

abstract class ProductCommon {
  String get currency;
  String? get debugDescription;
  String get description;
  String? get displayName;
  String get displayPrice;
  String get id;
  IapPlatform get platform;
  double? get price;
  String get title;
  ProductType get type;
}

abstract class PurchaseCommon {
  /// The current plan identifier. This is:
  /// - On Android: the basePlanId (e.g., "premium", "premium-year")
  /// - On iOS: the productId (e.g., "com.example.premium_monthly", "com.example.premium_yearly")
  /// - On web: the productId; null for a one-time purchase
  /// - On Windows: always null; use productId
  /// This provides a unified way to identify which specific plan/tier the user is subscribed to.
  String? get currentPlanId;
  String get id;
  List<String>? get ids;
  /// Legacy Boolean renewal hint; it cannot represent unknown. Use nullable platform renewal metadata or backend status for renewal decisions.
  bool get isAutoRenewing;
  String get productId;
  PurchaseState get purchaseState;
  /// Unified purchase token: iOS JWS, Android purchaseToken, Stripe Checkout Session id, or Paddle transaction id. Always null for the Microsoft Store.
  String? get purchaseToken;
  int get quantity;
  /// Store where purchase was made
  IapStore get store;
  /// Stable store id: apple, play, horizon, amazon, microsoft, a hosted-checkout provider such as stripe or paddle, or a community provider id.
  String get storeId;
  /// Unix timestamp in milliseconds since January 1, 1970 UTC.
  double get transactionDate;
}

/// Validity shared by every store-specific purchase verification result.
abstract class VerifyPurchaseResultCommon {
  /// Whether the purchase is valid, without inspecting the concrete result variant.
  bool get isValid;
}

// MARK: - Objects

class ActiveSubscription {
  const ActiveSubscription({
    this.autoRenewingAndroid,
    this.basePlanIdAndroid,
    this.currentPlanId,
    this.daysUntilExpirationIOS,
    this.environmentIOS,
    this.environmentWeb,
    this.expirationDateIOS,
    this.expirationDateWeb,
    this.expirationDateWindows,
    required this.isActive,
    this.pendingProductIdWeb,
    required this.productId,
    this.purchaseToken,
    this.purchaseTokenAndroid,
    this.renewalInfoIOS,
    required this.transactionDate,
    required this.transactionId,
    this.willRenewWeb,
  });

  /// Store-reported automatic-renewal status; null when unavailable. This is not proof of entitlement.
  final bool? autoRenewingAndroid;
  final String? basePlanIdAndroid;
  /// The current plan identifier. This is:
  /// - On Android: the basePlanId (e.g., "premium", "premium-year")
  /// - On iOS: the productId (e.g., "com.example.premium_monthly", "com.example.premium_yearly")
  /// - On web and Windows: the productId
  /// This provides a unified way to identify which specific plan/tier the user is subscribed to.
  final String? currentPlanId;
  final double? daysUntilExpirationIOS;
  final String? environmentIOS;
  /// Payment provider environment, such as "sandbox" or "production". Hosted checkout only.
  /// Available in Client Protocol 2.0.0.
  final String? environmentWeb;
  final double? expirationDateIOS;
  /// End of the paid period, in Unix milliseconds. Hosted checkout only.
  /// Available in Client Protocol 2.0.0.
  final double? expirationDateWeb;
  /// When the Store license expires, in Unix milliseconds. Microsoft Store only.
  /// Available in Client Protocol 2.0.0.
  final double? expirationDateWindows;
  final bool isActive;
  /// Plan that replaces the current one at the next renewal; null when none is scheduled. Hosted checkout only.
  /// Available in Client Protocol 2.0.0.
  final String? pendingProductIdWeb;
  final String productId;
  final String? purchaseToken;
  /// Required for subscription upgrade/downgrade on Android
  final String? purchaseTokenAndroid;
  /// Renewal information from StoreKit 2 (iOS only). Contains details about subscription renewal status,
  /// pending upgrades/downgrades, and auto-renewal preferences.
  final RenewalInfoIOS? renewalInfoIOS;
  /// Unix timestamp in milliseconds since January 1, 1970 UTC; 0 on Windows, where the Store reports no purchase time.
  final double transactionDate;
  /// The transaction id of the purchase behind the subscription. The Microsoft
  /// Store issues no transaction id, so a Windows subscription carries the id of
  /// its `PurchaseWindows`, the 12-character product Store ID.
  final String transactionId;
  /// Whether the subscription renews at expirationDateWeb; false once it is set to cancel. Hosted checkout only.
  /// Available in Client Protocol 2.0.0.
  final bool? willRenewWeb;

  factory ActiveSubscription.fromJson(Map<String, dynamic> json) {
    return ActiveSubscription(
      autoRenewingAndroid: json['autoRenewingAndroid'] as bool?,
      basePlanIdAndroid: json['basePlanIdAndroid'] as String?,
      currentPlanId: json['currentPlanId'] as String?,
      daysUntilExpirationIOS: (json['daysUntilExpirationIOS'] as num?)?.toDouble(),
      environmentIOS: json['environmentIOS'] as String?,
      environmentWeb: json['environmentWeb'] as String?,
      expirationDateIOS: (json['expirationDateIOS'] as num?)?.toDouble(),
      expirationDateWeb: (json['expirationDateWeb'] as num?)?.toDouble(),
      expirationDateWindows: (json['expirationDateWindows'] as num?)?.toDouble(),
      isActive: json['isActive'] as bool,
      pendingProductIdWeb: json['pendingProductIdWeb'] as String?,
      productId: json['productId'] as String,
      purchaseToken: json['purchaseToken'] as String?,
      purchaseTokenAndroid: json['purchaseTokenAndroid'] as String?,
      renewalInfoIOS: json['renewalInfoIOS'] != null ? RenewalInfoIOS.fromJson(json['renewalInfoIOS'] as Map<String, dynamic>) : null,
      transactionDate: (json['transactionDate'] as num).toDouble(),
      transactionId: json['transactionId'] as String,
      willRenewWeb: json['willRenewWeb'] as bool?,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'ActiveSubscription',
      'autoRenewingAndroid': autoRenewingAndroid,
      'basePlanIdAndroid': basePlanIdAndroid,
      'currentPlanId': currentPlanId,
      'daysUntilExpirationIOS': daysUntilExpirationIOS,
      'environmentIOS': environmentIOS,
      'environmentWeb': environmentWeb,
      'expirationDateIOS': expirationDateIOS,
      'expirationDateWeb': expirationDateWeb,
      'expirationDateWindows': expirationDateWindows,
      'isActive': isActive,
      'pendingProductIdWeb': pendingProductIdWeb,
      'productId': productId,
      'purchaseToken': purchaseToken,
      'purchaseTokenAndroid': purchaseTokenAndroid,
      'renewalInfoIOS': renewalInfoIOS?.toJson(),
      'transactionDate': transactionDate,
      'transactionId': transactionId,
      'willRenewWeb': willRenewWeb,
    };
  }
}

/// Advanced Commerce metadata from a transaction (iOS 18.4+).
/// Contains item details, tax information, and refund data for purchases
/// made through the Advanced Commerce API using generic SKUs.
/// Only present for transactions that use the Advanced Commerce API.
class AdvancedCommerceInfoIOS {
  const AdvancedCommerceInfoIOS({
    this.description,
    this.displayName,
    this.estimatedTax,
    required this.items,
    this.period,
    this.requestReferenceId,
    this.taxCode,
    this.taxExclusivePrice,
    this.taxRate,
  });

  /// Optional description
  final String? description;
  /// Optional display name
  final String? displayName;
  /// Estimated tax amount (decimal string)
  final String? estimatedTax;
  /// The items purchased as part of this transaction
  final List<AdvancedCommerceItemIOS> items;
  /// Subscription period for this transaction.
  /// Available in OpenIAP 3.1.0 / openiap-apple 3.1.0
  /// (requires iOS 18.4+, macOS 15.4+, tvOS 18.4+, watchOS 11.4+,
  /// or visionOS 2.4+).
  final SubscriptionPeriodValueIOS? period;
  /// Request reference identifier for tracking
  final String? requestReferenceId;
  /// Tax code for the transaction
  final String? taxCode;
  /// Price excluding tax (decimal string)
  final String? taxExclusivePrice;
  /// Tax rate applied (decimal string)
  final String? taxRate;

  factory AdvancedCommerceInfoIOS.fromJson(Map<String, dynamic> json) {
    return AdvancedCommerceInfoIOS(
      description: json['description'] as String?,
      displayName: json['displayName'] as String?,
      estimatedTax: json['estimatedTax'] as String?,
      items: (json['items'] as List<dynamic>).map((e) => AdvancedCommerceItemIOS.fromJson(e as Map<String, dynamic>)).toList(),
      period: json['period'] is Map<String, dynamic> ? SubscriptionPeriodValueIOS._tryFromJson(json['period'] as Map<String, dynamic>) : null,
      requestReferenceId: json['requestReferenceId'] as String?,
      taxCode: json['taxCode'] as String?,
      taxExclusivePrice: json['taxExclusivePrice'] as String?,
      taxRate: json['taxRate'] as String?,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'AdvancedCommerceInfoIOS',
      'description': description,
      'displayName': displayName,
      'estimatedTax': estimatedTax,
      'items': items.map((e) => e.toJson()).toList(),
      'period': period?.toJson(),
      'requestReferenceId': requestReferenceId,
      'taxCode': taxCode,
      'taxExclusivePrice': taxExclusivePrice,
      'taxRate': taxRate,
    };
  }
}

/// Details of an Advanced Commerce item (iOS 18.4+).
class AdvancedCommerceItemDetailsIOS {
  const AdvancedCommerceItemDetailsIOS({
    this.jsonRepresentation,
  });

  /// JSON representation of the item details
  final String? jsonRepresentation;

  factory AdvancedCommerceItemDetailsIOS.fromJson(Map<String, dynamic> json) {
    return AdvancedCommerceItemDetailsIOS(
      jsonRepresentation: json['jsonRepresentation'] as String?,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'AdvancedCommerceItemDetailsIOS',
      'jsonRepresentation': jsonRepresentation,
    };
  }
}

/// An item purchased through the Advanced Commerce API (iOS 18.4+).
/// Represents a developer-defined product within a generic SKU transaction.
class AdvancedCommerceItemIOS {
  const AdvancedCommerceItemIOS({
    this.details,
    this.refunds,
    this.revocationDate,
  });

  /// The item's detail information
  final AdvancedCommerceItemDetailsIOS? details;
  /// Refunds issued for this item, if any
  final List<AdvancedCommerceRefundIOS>? refunds;
  /// Date access to this item was revoked (milliseconds since epoch)
  final double? revocationDate;

  factory AdvancedCommerceItemIOS.fromJson(Map<String, dynamic> json) {
    return AdvancedCommerceItemIOS(
      details: json['details'] != null ? AdvancedCommerceItemDetailsIOS.fromJson(json['details'] as Map<String, dynamic>) : null,
      refunds: (json['refunds'] as List<dynamic>?) == null ? null : (json['refunds'] as List<dynamic>?)!.map((e) => AdvancedCommerceRefundIOS.fromJson(e as Map<String, dynamic>)).toList(),
      revocationDate: (json['revocationDate'] as num?)?.toDouble(),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'AdvancedCommerceItemIOS',
      'details': details?.toJson(),
      'refunds': refunds == null ? null : refunds!.map((e) => e.toJson()).toList(),
      'revocationDate': revocationDate,
    };
  }
}

/// Refund information for an Advanced Commerce item (iOS 18.4+).
class AdvancedCommerceRefundIOS {
  const AdvancedCommerceRefundIOS({
    this.jsonRepresentation,
  });

  /// JSON representation of the refund details
  final String? jsonRepresentation;

  factory AdvancedCommerceRefundIOS.fromJson(Map<String, dynamic> json) {
    return AdvancedCommerceRefundIOS(
      jsonRepresentation: json['jsonRepresentation'] as String?,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'AdvancedCommerceRefundIOS',
      'jsonRepresentation': jsonRepresentation,
    };
  }
}

/// App acquisition evidence; unknown must never be treated as unlicensed.
class AppOwnershipVerificationResult {
  const AppOwnershipVerificationResult({
    this.appTransactionIOS,
    this.integrityTokenAndroid,
    this.reason,
    this.signedAppTransactionIOS,
    required this.status,
    required this.storeId,
  });

  final AppTransaction? appTransactionIOS;
  /// Encrypted Play Integrity evidence; collecting it does not grant a license.
  final String? integrityTokenAndroid;
  final AppOwnershipVerificationReason? reason;
  /// Signed AppTransaction evidence for Apple backend verification.
  final String? signedAppTransactionIOS;
  final AppOwnershipStatus status;
  final String storeId;

  factory AppOwnershipVerificationResult.fromJson(Map<String, dynamic> json) {
    return AppOwnershipVerificationResult(
      appTransactionIOS: json['appTransactionIOS'] != null ? AppTransaction.fromJson(json['appTransactionIOS'] as Map<String, dynamic>) : null,
      integrityTokenAndroid: json['integrityTokenAndroid'] as String?,
      reason: json['reason'] != null ? AppOwnershipVerificationReason.fromJson(json['reason'] as String) : null,
      signedAppTransactionIOS: json['signedAppTransactionIOS'] as String?,
      status: AppOwnershipStatus.fromJson(json['status'] as String),
      storeId: json['storeId'] as String,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'AppOwnershipVerificationResult',
      'appTransactionIOS': appTransactionIOS?.toJson(),
      'integrityTokenAndroid': integrityTokenAndroid,
      'reason': reason?.toJson(),
      'signedAppTransactionIOS': signedAppTransactionIOS,
      'status': status.toJson(),
      'storeId': storeId,
    };
  }
}

class AppTransaction {
  const AppTransaction({
    required this.appId,
    this.appTransactionId,
    required this.appVersion,
    required this.appVersionId,
    required this.bundleId,
    required this.deviceVerification,
    required this.deviceVerificationNonce,
    required this.environment,
    required this.originalAppVersion,
    this.originalPlatform,
    required this.originalPurchaseDate,
    this.preorderDate,
    this.revocationDate,
    required this.signedDate,
    this.storeType,
  });

  final double appId;
  final String? appTransactionId;
  final String appVersion;
  final double appVersionId;
  final String bundleId;
  final String deviceVerification;
  final String deviceVerificationNonce;
  final String environment;
  final String originalAppVersion;
  /// Original App Store platform raw value. Xcode 27 adds the back-deployed managed
  /// acquisition-platform value.
  final String? originalPlatform;
  final double originalPurchaseDate;
  final double? preorderDate;
  /// Date the app-acquisition transaction was revoked (epoch milliseconds).
  /// Available through the Xcode 27 SDK and back-deployed to Apple 16+.
  final double? revocationDate;
  final double signedDate;
  /// Store channel of the original app purchase: consumer, education, enterprise,
  /// or another future StoreKit value (Apple 27+).
  final String? storeType;

  factory AppTransaction.fromJson(Map<String, dynamic> json) {
    return AppTransaction(
      appId: (json['appId'] as num).toDouble(),
      appTransactionId: json['appTransactionId'] as String?,
      appVersion: json['appVersion'] as String,
      appVersionId: (json['appVersionId'] as num).toDouble(),
      bundleId: json['bundleId'] as String,
      deviceVerification: json['deviceVerification'] as String,
      deviceVerificationNonce: json['deviceVerificationNonce'] as String,
      environment: json['environment'] as String,
      originalAppVersion: json['originalAppVersion'] as String,
      originalPlatform: json['originalPlatform'] as String?,
      originalPurchaseDate: (json['originalPurchaseDate'] as num).toDouble(),
      preorderDate: (json['preorderDate'] as num?)?.toDouble(),
      revocationDate: (json['revocationDate'] as num?)?.toDouble(),
      signedDate: (json['signedDate'] as num).toDouble(),
      storeType: json['storeType'] as String?,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'AppTransaction',
      'appId': appId,
      'appTransactionId': appTransactionId,
      'appVersion': appVersion,
      'appVersionId': appVersionId,
      'bundleId': bundleId,
      'deviceVerification': deviceVerification,
      'deviceVerificationNonce': deviceVerificationNonce,
      'environment': environment,
      'originalAppVersion': originalAppVersion,
      'originalPlatform': originalPlatform,
      'originalPurchaseDate': originalPurchaseDate,
      'preorderDate': preorderDate,
      'revocationDate': revocationDate,
      'signedDate': signedDate,
      'storeType': storeType,
    };
  }
}

/// Display information for developer-rendered Billing Choice screens (Android)
/// Available in OpenIAP 2.1.0 / openiap-google 2.3.0 (requires Play Billing 9.1.0+).
class BillingChoiceInfoAndroid {
  const BillingChoiceInfoAndroid({
    required this.playBillingChoiceImageUrl,
    this.playBillingLoyaltyInfo,
  });

  /// URL for the Play Billing choice image matching the requested layout.
  final String playBillingChoiceImageUrl;
  /// Play Loyalty information for the user.
  final String? playBillingLoyaltyInfo;

  factory BillingChoiceInfoAndroid.fromJson(Map<String, dynamic> json) {
    return BillingChoiceInfoAndroid(
      playBillingChoiceImageUrl: json['playBillingChoiceImageUrl'] as String,
      playBillingLoyaltyInfo: json['playBillingLoyaltyInfo'] as String?,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'BillingChoiceInfoAndroid',
      'playBillingChoiceImageUrl': playBillingChoiceImageUrl,
      'playBillingLoyaltyInfo': playBillingLoyaltyInfo,
    };
  }
}

/// Result of checking billing program availability (Android)
/// Available in Google Play Billing Library 8.2.0+
class BillingProgramAvailabilityResultAndroid {
  const BillingProgramAvailabilityResultAndroid({
    required this.billingProgram,
    this.choiceScreenType,
    required this.isAvailable,
    this.isExternalLinkAvailable,
  });

  /// The billing program that was checked
  final BillingProgramAndroid billingProgram;
  /// Billing Choice screen renderer. Populated only for available BILLING_CHOICE results.
  /// Available in OpenIAP 2.1.0 / openiap-google 2.3.0.
  final BillingChoiceScreenTypeAndroid? choiceScreenType;
  /// Whether the billing program is available for the user
  final bool isAvailable;
  /// Whether external-link payment is available for Billing Choice.
  /// Populated only for available BILLING_CHOICE results.
  /// Available in OpenIAP 2.1.0 / openiap-google 2.3.0.
  final bool? isExternalLinkAvailable;

  factory BillingProgramAvailabilityResultAndroid.fromJson(Map<String, dynamic> json) {
    return BillingProgramAvailabilityResultAndroid(
      billingProgram: BillingProgramAndroid.fromJson(json['billingProgram'] as String),
      choiceScreenType: json['choiceScreenType'] != null ? BillingChoiceScreenTypeAndroid.fromJson(json['choiceScreenType'] as String) : null,
      isAvailable: json['isAvailable'] as bool,
      isExternalLinkAvailable: json['isExternalLinkAvailable'] as bool?,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'BillingProgramAvailabilityResultAndroid',
      'billingProgram': billingProgram.toJson(),
      'choiceScreenType': choiceScreenType?.toJson(),
      'isAvailable': isAvailable,
      'isExternalLinkAvailable': isExternalLinkAvailable,
    };
  }
}

/// Reporting details for transactions made outside of Google Play Billing (Android)
/// Contains the external transaction token needed for reporting
/// Available in Google Play Billing Library 8.2.0+
class BillingProgramReportingDetailsAndroid {
  const BillingProgramReportingDetailsAndroid({
    required this.billingProgram,
    required this.externalTransactionToken,
  });

  /// The billing program that the reporting details are associated with
  final BillingProgramAndroid billingProgram;
  /// External transaction token used to report transactions made outside of Google Play Billing.
  /// Do not cache it for a later redirect session. For External Offer, the same token may report
  /// multiple purchases made during the session that generated it.
  final String externalTransactionToken;

  factory BillingProgramReportingDetailsAndroid.fromJson(Map<String, dynamic> json) {
    return BillingProgramReportingDetailsAndroid(
      billingProgram: BillingProgramAndroid.fromJson(json['billingProgram'] as String),
      externalTransactionToken: json['externalTransactionToken'] as String,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'BillingProgramReportingDetailsAndroid',
      'billingProgram': billingProgram.toJson(),
      'externalTransactionToken': externalTransactionToken,
    };
  }
}

/// Extended billing result with sub-response code (Android)
/// Available in Google Play Billing Library 8.0.0+
class BillingResultAndroid {
  const BillingResultAndroid({
    this.debugMessage,
    required this.responseCode,
    this.subResponseCode,
  });

  /// Debug message from the billing library
  final String? debugMessage;
  /// The response code from the billing operation
  final int responseCode;
  /// Sub-response code for more granular error information (8.0+).
  /// Provides additional context when responseCode indicates an error.
  final SubResponseCodeAndroid? subResponseCode;

  factory BillingResultAndroid.fromJson(Map<String, dynamic> json) {
    return BillingResultAndroid(
      debugMessage: json['debugMessage'] as String?,
      responseCode: json['responseCode'] as int,
      subResponseCode: json['subResponseCode'] != null ? SubResponseCodeAndroid.fromJson(json['subResponseCode'] as String) : null,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'BillingResultAndroid',
      'debugMessage': debugMessage,
      'responseCode': responseCode,
      'subResponseCode': subResponseCode?.toJson(),
    };
  }
}

/// Metadata for one auto-renewable subscription included in an Apple
/// subscription bundle (Apple 27+).
class BundledSubscriptionIOS {
  const BundledSubscriptionIOS({
    required this.description,
    required this.displayName,
    required this.displayPrice,
    required this.id,
    required this.isFamilyShareable,
    required this.price,
    required this.subscriptionGroupDisplayName,
    required this.subscriptionGroupId,
    required this.subscriptionGroupLevel,
  });

  final String description;
  final String displayName;
  final String displayPrice;
  final String id;
  final bool isFamilyShareable;
  final double price;
  final String subscriptionGroupDisplayName;
  final String subscriptionGroupId;
  final int subscriptionGroupLevel;

  factory BundledSubscriptionIOS.fromJson(Map<String, dynamic> json) {
    return BundledSubscriptionIOS(
      description: json['description'] as String,
      displayName: json['displayName'] as String,
      displayPrice: json['displayPrice'] as String,
      id: json['id'] as String,
      isFamilyShareable: json['isFamilyShareable'] as bool,
      price: (json['price'] as num).toDouble(),
      subscriptionGroupDisplayName: json['subscriptionGroupDisplayName'] as String,
      subscriptionGroupId: json['subscriptionGroupId'] as String,
      subscriptionGroupLevel: json['subscriptionGroupLevel'] as int,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'BundledSubscriptionIOS',
      'description': description,
      'displayName': displayName,
      'displayPrice': displayPrice,
      'id': id,
      'isFamilyShareable': isFamilyShareable,
      'price': price,
      'subscriptionGroupDisplayName': subscriptionGroupDisplayName,
      'subscriptionGroupId': subscriptionGroupId,
      'subscriptionGroupLevel': subscriptionGroupLevel,
    };
  }
}

/// Details provided when user selects developer billing option (Android)
/// Received via DeveloperProvidedBillingListener callback
/// Available in Google Play Billing Library 8.3.0+
class DeveloperProvidedBillingDetailsAndroid {
  const DeveloperProvidedBillingDetailsAndroid({
    this.externalTransactionToken,
    this.linkUri,
    this.originalExternalTransactionId,
    required this.products,
  });

  /// External transaction token used to report transactions made through developer billing.
  /// Nullable for flows such as external payments where no token is returned.
  final String? externalTransactionToken;
  /// URI to launch for an external-link Billing Choice flow, when provided by
  /// Google Play.
  final String? linkUri;
  /// Original external transaction ID when replacing a subscription that was
  /// purchased through developer billing.
  final String? originalExternalTransactionId;
  /// Products selected for the developer billing flow.
  final List<DeveloperProvidedBillingProductAndroid> products;

  factory DeveloperProvidedBillingDetailsAndroid.fromJson(Map<String, dynamic> json) {
    return DeveloperProvidedBillingDetailsAndroid(
      externalTransactionToken: json['externalTransactionToken'] as String?,
      linkUri: json['linkUri'] as String?,
      originalExternalTransactionId: json['originalExternalTransactionId'] as String?,
      products: (json['products'] as List<dynamic>).map((e) => DeveloperProvidedBillingProductAndroid.fromJson(e as Map<String, dynamic>)).toList(),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'DeveloperProvidedBillingDetailsAndroid',
      'externalTransactionToken': externalTransactionToken,
      'linkUri': linkUri,
      'originalExternalTransactionId': originalExternalTransactionId,
      'products': products.map((e) => e.toJson()).toList(),
    };
  }
}

/// Product selected for developer-provided billing (Android 9.0+).
class DeveloperProvidedBillingProductAndroid {
  const DeveloperProvidedBillingProductAndroid({
    required this.id,
    this.offerToken,
    required this.type,
  });

  /// Product identifier.
  final String id;
  /// Subscription offer token, when applicable.
  final String? offerToken;
  /// Google Play product type (in-app or subscription).
  final ProductType type;

  factory DeveloperProvidedBillingProductAndroid.fromJson(Map<String, dynamic> json) {
    return DeveloperProvidedBillingProductAndroid(
      id: json['id'] as String,
      offerToken: json['offerToken'] as String?,
      type: ProductType.fromJson(json['type'] as String),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'DeveloperProvidedBillingProductAndroid',
      'id': id,
      'offerToken': offerToken,
      'type': type.toJson(),
    };
  }
}

/// Discount amount details for one-time purchase offers (Android)
/// Available in Google Play Billing Library 8.0+
class DiscountAmountAndroid {
  const DiscountAmountAndroid({
    required this.discountAmountMicros,
    required this.formattedDiscountAmount,
  });

  /// Discount amount in micro-units (1,000,000 = 1 unit of currency)
  final String discountAmountMicros;
  /// Formatted discount amount with currency sign (e.g., "$4.99")
  final String formattedDiscountAmount;

  factory DiscountAmountAndroid.fromJson(Map<String, dynamic> json) {
    return DiscountAmountAndroid(
      discountAmountMicros: json['discountAmountMicros'] as String,
      formattedDiscountAmount: json['formattedDiscountAmount'] as String,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'DiscountAmountAndroid',
      'discountAmountMicros': discountAmountMicros,
      'formattedDiscountAmount': formattedDiscountAmount,
    };
  }
}

/// Discount display information for one-time purchase offers (Android)
/// Available in Google Play Billing Library 8.0+
class DiscountDisplayInfoAndroid {
  const DiscountDisplayInfoAndroid({
    this.discountAmount,
    this.percentageDiscount,
  });

  /// Absolute discount amount details
  /// Only returned for fixed amount discounts
  final DiscountAmountAndroid? discountAmount;
  /// Percentage discount (e.g., 33 for 33% off)
  /// Only returned for percentage-based discounts
  final int? percentageDiscount;

  factory DiscountDisplayInfoAndroid.fromJson(Map<String, dynamic> json) {
    return DiscountDisplayInfoAndroid(
      discountAmount: json['discountAmount'] != null ? DiscountAmountAndroid.fromJson(json['discountAmount'] as Map<String, dynamic>) : null,
      percentageDiscount: json['percentageDiscount'] as int?,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'DiscountDisplayInfoAndroid',
      'discountAmount': discountAmount?.toJson(),
      'percentageDiscount': percentageDiscount,
    };
  }
}

/// Standardized one-time product discount offer.
/// Provides a platform-neutral OpenIAP shape for Google Play one-time product
/// purchase options and offers.
///
/// Currently populated only on Android (Google Play Billing 8.0+).
/// iOS does not populate this type.
///
/// @see https://openiap.dev/docs/types/discount-offer
class DiscountOffer {
  const DiscountOffer({
    required this.currency,
    this.discountAmountMicrosAndroid,
    required this.displayPrice,
    this.formattedDiscountAmountAndroid,
    this.fullPriceMicrosAndroid,
    this.id,
    this.limitedQuantityInfoAndroid,
    this.offerTagsAndroid,
    this.offerTokenAndroid,
    this.percentageDiscountAndroid,
    this.preorderDetailsAndroid,
    required this.price,
    this.purchaseOptionIdAndroid,
    this.rentalDetailsAndroid,
    required this.type,
    this.validTimeWindowAndroid,
  });

  /// Currency code (ISO 4217, e.g., "USD")
  final String currency;
  /// [Android] Fixed discount amount in micro-units.
  /// Only present for fixed amount discounts.
  final String? discountAmountMicrosAndroid;
  /// Formatted display price string (e.g., "$4.99")
  final String displayPrice;
  /// [Android] Formatted discount amount including its currency sign (e.g., "$5.00").
  final String? formattedDiscountAmountAndroid;
  /// [Android] Original full price in micro-units before discount.
  /// Divide by 1,000,000 to get the actual price.
  /// Use for displaying strikethrough original price.
  final String? fullPriceMicrosAndroid;
  /// Unique identifier for the offer.
  /// - iOS: Not applicable (one-time discounts not supported)
  /// - Android: offerId from the Google Play one-time purchase option
  final String? id;
  /// [Android] Limited quantity information.
  /// Contains maximumQuantity and remainingQuantity.
  final LimitedQuantityInfoAndroid? limitedQuantityInfoAndroid;
  /// [Android] List of tags associated with this offer.
  final List<String>? offerTagsAndroid;
  /// [Android] Offer token required for purchase.
  /// Must be passed to requestPurchase() when purchasing with this offer.
  final String? offerTokenAndroid;
  /// [Android] Percentage discount (e.g., 33 for 33% off).
  /// Only present for percentage-based discounts.
  final int? percentageDiscountAndroid;
  /// [Android] Pre-order details if this is a pre-order offer.
  /// Available in Google Play Billing Library 8.1.0+
  final PreorderDetailsAndroid? preorderDetailsAndroid;
  /// Numeric price value
  final double price;
  /// [Android] Purchase option ID for this offer.
  /// Used to identify which purchase option the user selected.
  /// Available in Google Play Billing Library 8.0+
  final String? purchaseOptionIdAndroid;
  /// [Android] Rental details if this is a rental offer.
  final RentalDetailsAndroid? rentalDetailsAndroid;
  /// Offer category. DiscountOffer currently represents Android one-time product
  /// offers and is populated as OneTime. Introductory and Promotional are used by
  /// SubscriptionOffer.
  final DiscountOfferType type;
  /// [Android] Valid time window for the offer.
  /// Contains startTimeMillis and endTimeMillis.
  final ValidTimeWindowAndroid? validTimeWindowAndroid;

  factory DiscountOffer.fromJson(Map<String, dynamic> json) {
    return DiscountOffer(
      currency: json['currency'] as String,
      discountAmountMicrosAndroid: json['discountAmountMicrosAndroid'] as String?,
      displayPrice: json['displayPrice'] as String,
      formattedDiscountAmountAndroid: json['formattedDiscountAmountAndroid'] as String?,
      fullPriceMicrosAndroid: json['fullPriceMicrosAndroid'] as String?,
      id: json['id'] as String?,
      limitedQuantityInfoAndroid: json['limitedQuantityInfoAndroid'] != null ? LimitedQuantityInfoAndroid.fromJson(json['limitedQuantityInfoAndroid'] as Map<String, dynamic>) : null,
      offerTagsAndroid: (json['offerTagsAndroid'] as List<dynamic>?) == null ? null : (json['offerTagsAndroid'] as List<dynamic>?)!.map((e) => e as String).toList(),
      offerTokenAndroid: json['offerTokenAndroid'] as String?,
      percentageDiscountAndroid: json['percentageDiscountAndroid'] as int?,
      preorderDetailsAndroid: json['preorderDetailsAndroid'] != null ? PreorderDetailsAndroid.fromJson(json['preorderDetailsAndroid'] as Map<String, dynamic>) : null,
      price: (json['price'] as num).toDouble(),
      purchaseOptionIdAndroid: json['purchaseOptionIdAndroid'] as String?,
      rentalDetailsAndroid: json['rentalDetailsAndroid'] != null ? RentalDetailsAndroid.fromJson(json['rentalDetailsAndroid'] as Map<String, dynamic>) : null,
      type: DiscountOfferType.fromJson(json['type'] as String),
      validTimeWindowAndroid: json['validTimeWindowAndroid'] != null ? ValidTimeWindowAndroid.fromJson(json['validTimeWindowAndroid'] as Map<String, dynamic>) : null,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'DiscountOffer',
      'currency': currency,
      'discountAmountMicrosAndroid': discountAmountMicrosAndroid,
      'displayPrice': displayPrice,
      'formattedDiscountAmountAndroid': formattedDiscountAmountAndroid,
      'fullPriceMicrosAndroid': fullPriceMicrosAndroid,
      'id': id,
      'limitedQuantityInfoAndroid': limitedQuantityInfoAndroid?.toJson(),
      'offerTagsAndroid': offerTagsAndroid,
      'offerTokenAndroid': offerTokenAndroid,
      'percentageDiscountAndroid': percentageDiscountAndroid,
      'preorderDetailsAndroid': preorderDetailsAndroid?.toJson(),
      'price': price,
      'purchaseOptionIdAndroid': purchaseOptionIdAndroid,
      'rentalDetailsAndroid': rentalDetailsAndroid?.toJson(),
      'type': type.toJson(),
      'validTimeWindowAndroid': validTimeWindowAndroid?.toJson(),
    };
  }
}

class EntitlementIOS {
  const EntitlementIOS({
    required this.jsonRepresentation,
    required this.sku,
    required this.transactionId,
  });

  final String jsonRepresentation;
  final String sku;
  final String transactionId;

  factory EntitlementIOS.fromJson(Map<String, dynamic> json) {
    return EntitlementIOS(
      jsonRepresentation: json['jsonRepresentation'] as String,
      sku: json['sku'] as String,
      transactionId: json['transactionId'] as String,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'EntitlementIOS',
      'jsonRepresentation': jsonRepresentation,
      'sku': sku,
      'transactionId': transactionId,
    };
  }
}

/// Result of showing ExternalPurchaseCustomLink notice (iOS 18.1+).
class ExternalPurchaseCustomLinkNoticeResultIOS {
  const ExternalPurchaseCustomLinkNoticeResultIOS({
    required this.continued,
    this.error,
  });

  /// Whether the user chose to continue to external purchase
  final bool continued;
  /// Optional error message if the presentation failed
  final String? error;

  factory ExternalPurchaseCustomLinkNoticeResultIOS.fromJson(Map<String, dynamic> json) {
    return ExternalPurchaseCustomLinkNoticeResultIOS(
      continued: json['continued'] as bool,
      error: json['error'] as String?,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'ExternalPurchaseCustomLinkNoticeResultIOS',
      'continued': continued,
      'error': error,
    };
  }
}

/// Result of requesting an ExternalPurchaseCustomLink token (iOS 18.1+).
class ExternalPurchaseCustomLinkTokenResultIOS {
  const ExternalPurchaseCustomLinkTokenResultIOS({
    this.error,
    this.token,
  });

  /// Optional error message if token retrieval failed
  final String? error;
  /// The external purchase token string.
  /// Report this token to Apple's External Purchase Server API.
  final String? token;

  factory ExternalPurchaseCustomLinkTokenResultIOS.fromJson(Map<String, dynamic> json) {
    return ExternalPurchaseCustomLinkTokenResultIOS(
      error: json['error'] as String?,
      token: json['token'] as String?,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'ExternalPurchaseCustomLinkTokenResultIOS',
      'error': error,
      'token': token,
    };
  }
}

/// Result of openExternalPurchaseLink.
/// Available in Client Protocol 1.5.0 / openiap-apple 4.2.0 / openiap-google 4.2.0.
class ExternalPurchaseLinkResult {
  const ExternalPurchaseLinkResult({
    required this.platform,
    this.reportToken,
    required this.status,
  });

  /// Platform that produced reportToken
  final IapPlatform platform;
  /// Token to report from your server: Play's externalTransactionToken or Apple's
  /// external purchase token. Present only when status is Opened.
  final String? reportToken;
  /// What happened to the link
  final ExternalPurchaseLinkStatus status;

  factory ExternalPurchaseLinkResult.fromJson(Map<String, dynamic> json) {
    return ExternalPurchaseLinkResult(
      platform: IapPlatform.fromJson(json['platform'] as String),
      reportToken: json['reportToken'] as String?,
      status: ExternalPurchaseLinkStatus.fromJson(json['status'] as String),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'ExternalPurchaseLinkResult',
      'platform': platform.toJson(),
      'reportToken': reportToken,
      'status': status.toJson(),
    };
  }
}

/// Result of presenting an external purchase link
class ExternalPurchaseLinkResultIOS {
  const ExternalPurchaseLinkResultIOS({
    this.error,
    required this.success,
  });

  /// Optional error message if the presentation failed
  final String? error;
  /// Whether the user completed the external purchase flow
  final bool success;

  factory ExternalPurchaseLinkResultIOS.fromJson(Map<String, dynamic> json) {
    return ExternalPurchaseLinkResultIOS(
      error: json['error'] as String?,
      success: json['success'] as bool,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'ExternalPurchaseLinkResultIOS',
      'error': error,
      'success': success,
    };
  }
}

/// Result of presenting external purchase notice sheet (iOS 17.4+)
/// Returns the token when user continues to external purchase.
class ExternalPurchaseNoticeResultIOS {
  const ExternalPurchaseNoticeResultIOS({
    this.error,
    this.externalPurchaseToken,
    required this.result,
  });

  /// Optional error message if the presentation failed
  final String? error;
  /// External purchase token returned when user continues (iOS 17.4+).
  /// This token should be reported to Apple's External Purchase Server API.
  /// Only present when result is Continue.
  final String? externalPurchaseToken;
  /// Notice result indicating user action
  final ExternalPurchaseNoticeAction result;

  factory ExternalPurchaseNoticeResultIOS.fromJson(Map<String, dynamic> json) {
    return ExternalPurchaseNoticeResultIOS(
      error: json['error'] as String?,
      externalPurchaseToken: json['externalPurchaseToken'] as String?,
      result: ExternalPurchaseNoticeAction.fromJson(json['result'] as String),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'ExternalPurchaseNoticeResultIOS',
      'error': error,
      'externalPurchaseToken': externalPurchaseToken,
      'result': result.toJson(),
    };
  }
}

abstract class FetchProductsResult {
  const FetchProductsResult();
}

class FetchProductsResultAll extends FetchProductsResult {
  const FetchProductsResultAll(this.value);
  final List<ProductOrSubscription>? value;
}

class FetchProductsResultProducts extends FetchProductsResult {
  const FetchProductsResultProducts(this.value);
  final List<Product>? value;
}

class FetchProductsResultSubscriptions extends FetchProductsResult {
  const FetchProductsResultSubscriptions(this.value);
  final List<ProductSubscription>? value;
}

/// Public app-facing data attached to one store product in IAPKit.
/// Never place credentials, signing keys, or server-authoritative rules here.
class IapkitProductClientPayload {
  const IapkitProductClientPayload({
    required this.body,
    required this.format,
    required this.updatedAt,
    required this.version,
  });

  final String body;
  final IapkitClientPayloadFormat format;
  final double updatedAt;
  final double version;

  factory IapkitProductClientPayload.fromJson(Map<String, dynamic> json) {
    return IapkitProductClientPayload(
      body: json['body'] as String,
      format: IapkitClientPayloadFormat.fromJson(json['format'] as String),
      updatedAt: (json['updatedAt'] as num).toDouble(),
      version: (json['version'] as num).toDouble(),
    );
  }

  static IapkitProductClientPayload? _tryFromJson(Map<String, dynamic> json) {
    try {
      return IapkitProductClientPayload.fromJson(json);
    } on ArgumentError {
      return null;
    } on TypeError {
      return null;
    }
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'IapkitProductClientPayload',
      'body': body,
      'format': format.toJson(),
      'updatedAt': updatedAt,
      'version': version,
    };
  }
}

/// Result from showing Play billing in-app messages (Android)
/// Available in OpenIAP 2.1.0 / openiap-google 2.3.0
/// (upstream API available since Play Billing 4.1.0).
class InAppMessageResultAndroid {
  const InAppMessageResultAndroid({
    this.purchaseToken,
    required this.responseCode,
  });

  /// Purchase token returned when a subscription status changed.
  final String? purchaseToken;
  /// Response code for the in-app messaging flow.
  final InAppMessageResponseCodeAndroid responseCode;

  factory InAppMessageResultAndroid.fromJson(Map<String, dynamic> json) {
    return InAppMessageResultAndroid(
      purchaseToken: json['purchaseToken'] as String?,
      responseCode: InAppMessageResponseCodeAndroid.fromJson(json['responseCode'] as String),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'InAppMessageResultAndroid',
      'purchaseToken': purchaseToken,
      'responseCode': responseCode.toJson(),
    };
  }
}

/// Installment plan details for subscription offers (Android)
/// Contains information about the installment plan commitment.
/// Available in Google Play Billing Library 7.0+
class InstallmentPlanDetailsAndroid {
  const InstallmentPlanDetailsAndroid({
    required this.commitmentPaymentsCount,
    required this.subsequentCommitmentPaymentsCount,
  });

  /// Committed payments count after a user signs up for this subscription plan.
  /// For example, for a monthly subscription with commitmentPaymentsCount of 12,
  /// users will be charged monthly for 12 months after signup.
  final int commitmentPaymentsCount;
  /// Subsequent committed payments count after the subscription plan renews.
  /// For example, for a monthly subscription with subsequentCommitmentPaymentsCount of 12,
  /// users will be committed to another 12 monthly payments when the plan renews.
  /// Returns 0 if the installment plan has no subsequent commitment (reverts to normal plan).
  final int subsequentCommitmentPaymentsCount;

  factory InstallmentPlanDetailsAndroid.fromJson(Map<String, dynamic> json) {
    return InstallmentPlanDetailsAndroid(
      commitmentPaymentsCount: json['commitmentPaymentsCount'] as int,
      subsequentCommitmentPaymentsCount: json['subsequentCommitmentPaymentsCount'] as int,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'InstallmentPlanDetailsAndroid',
      'commitmentPaymentsCount': commitmentPaymentsCount,
      'subsequentCommitmentPaymentsCount': subsequentCommitmentPaymentsCount,
    };
  }
}

/// Limited quantity information for one-time purchase offers (Android)
/// Available in Google Play Billing Library 8.0+
class LimitedQuantityInfoAndroid {
  const LimitedQuantityInfoAndroid({
    required this.maximumQuantity,
    required this.remainingQuantity,
  });

  /// Maximum quantity a user can purchase
  final int maximumQuantity;
  /// Remaining quantity the user can still purchase
  final int remainingQuantity;

  factory LimitedQuantityInfoAndroid.fromJson(Map<String, dynamic> json) {
    return LimitedQuantityInfoAndroid(
      maximumQuantity: json['maximumQuantity'] as int,
      remainingQuantity: json['remainingQuantity'] as int,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'LimitedQuantityInfoAndroid',
      'maximumQuantity': maximumQuantity,
      'remainingQuantity': remainingQuantity,
    };
  }
}

/// New products and token of a pending subscription change on Google Play
/// (Billing Library 7.0+) or Amazon.
class PendingPurchaseUpdateAndroid {
  const PendingPurchaseUpdateAndroid({
    required this.products,
    required this.purchaseToken,
  });

  /// Product IDs of the pending change.
  final List<String> products;
  /// On Google Play, the token of the pending change; on Amazon, the current receipt ID.
  final String purchaseToken;

  factory PendingPurchaseUpdateAndroid.fromJson(Map<String, dynamic> json) {
    return PendingPurchaseUpdateAndroid(
      products: (json['products'] as List<dynamic>).map((e) => e as String).toList(),
      purchaseToken: json['purchaseToken'] as String,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'PendingPurchaseUpdateAndroid',
      'products': products,
      'purchaseToken': purchaseToken,
    };
  }
}

/// Pre-order details for one-time purchase products (Android)
/// Available in Google Play Billing Library 8.1.0+
class PreorderDetailsAndroid {
  const PreorderDetailsAndroid({
    required this.preorderPresaleEndTimeMillis,
    required this.preorderReleaseTimeMillis,
  });

  /// Pre-order presale end time in milliseconds since epoch.
  /// This is when the presale period ends and the product will be released.
  final String preorderPresaleEndTimeMillis;
  /// Pre-order release time in milliseconds since epoch.
  /// This is when the product will be available to users who pre-ordered.
  final String preorderReleaseTimeMillis;

  factory PreorderDetailsAndroid.fromJson(Map<String, dynamic> json) {
    return PreorderDetailsAndroid(
      preorderPresaleEndTimeMillis: json['preorderPresaleEndTimeMillis'] as String,
      preorderReleaseTimeMillis: json['preorderReleaseTimeMillis'] as String,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'PreorderDetailsAndroid',
      'preorderPresaleEndTimeMillis': preorderPresaleEndTimeMillis,
      'preorderReleaseTimeMillis': preorderReleaseTimeMillis,
    };
  }
}

class PricingPhaseAndroid {
  const PricingPhaseAndroid({
    required this.billingCycleCount,
    required this.billingPeriod,
    required this.formattedPrice,
    required this.priceAmountMicros,
    required this.priceCurrencyCode,
    required this.recurrenceMode,
  });

  final int billingCycleCount;
  final String billingPeriod;
  final String formattedPrice;
  final String priceAmountMicros;
  final String priceCurrencyCode;
  final int recurrenceMode;

  factory PricingPhaseAndroid.fromJson(Map<String, dynamic> json) {
    return PricingPhaseAndroid(
      billingCycleCount: json['billingCycleCount'] as int,
      billingPeriod: json['billingPeriod'] as String,
      formattedPrice: json['formattedPrice'] as String,
      priceAmountMicros: json['priceAmountMicros'] as String,
      priceCurrencyCode: json['priceCurrencyCode'] as String,
      recurrenceMode: json['recurrenceMode'] as int,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'PricingPhaseAndroid',
      'billingCycleCount': billingCycleCount,
      'billingPeriod': billingPeriod,
      'formattedPrice': formattedPrice,
      'priceAmountMicros': priceAmountMicros,
      'priceCurrencyCode': priceCurrencyCode,
      'recurrenceMode': recurrenceMode,
    };
  }
}

class PricingPhasesAndroid {
  const PricingPhasesAndroid({
    required this.pricingPhaseList,
  });

  final List<PricingPhaseAndroid> pricingPhaseList;

  factory PricingPhasesAndroid.fromJson(Map<String, dynamic> json) {
    return PricingPhasesAndroid(
      pricingPhaseList: (json['pricingPhaseList'] as List<dynamic>).map((e) => PricingPhaseAndroid.fromJson(e as Map<String, dynamic>)).toList(),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'PricingPhasesAndroid',
      'pricingPhaseList': pricingPhaseList.map((e) => e.toJson()).toList(),
    };
  }
}

class ProductAndroid extends Product implements ProductCommon {
  const ProductAndroid({
    required this.currency,
    this.debugDescription,
    required this.description,
    this.discountOffers,
    this.displayName,
    required this.displayPrice,
    required this.id,
    required this.nameAndroid,
    this.platform = IapPlatform.Android,
    this.price,
    this.productStatusAndroid,
    this.subscriptionOffers,
    required this.title,
    this.type = ProductType.InApp,
  });

  final String currency;
  final String? debugDescription;
  final String description;
  /// Standardized Android one-time product purchase options and offers.
  /// Native metadata uses Android-suffixed fields.
  /// @see https://openiap.dev/docs/types/discount-offer
  final List<DiscountOffer>? discountOffers;
  final String? displayName;
  final String displayPrice;
  final String id;
  final String nameAndroid;
  final IapPlatform platform;
  final double? price;
  /// Product-level status code indicating fetch result (Android 8.0+)
  /// OK = product fetched successfully
  /// NOT_FOUND = SKU doesn't exist
  /// NO_OFFERS_AVAILABLE = user not eligible for any offers
  /// Available in Google Play Billing Library 8.0.0+
  final ProductStatusAndroid? productStatusAndroid;
  /// Standardized subscription offers.
  /// Cross-platform type with Android-specific fields using suffix.
  /// @see https://openiap.dev/docs/types/subscription-offer
  final List<SubscriptionOffer>? subscriptionOffers;
  final String title;
  final ProductType type;

  factory ProductAndroid.fromJson(Map<String, dynamic> json) {
    return ProductAndroid(
      currency: json['currency'] as String,
      debugDescription: json['debugDescription'] as String?,
      description: json['description'] as String,
      discountOffers: (json['discountOffers'] as List<dynamic>?) == null ? null : (json['discountOffers'] as List<dynamic>?)!.map((e) => DiscountOffer.fromJson(e as Map<String, dynamic>)).toList(),
      displayName: json['displayName'] as String?,
      displayPrice: json['displayPrice'] as String,
      id: json['id'] as String,
      nameAndroid: json['nameAndroid'] as String,
      platform: IapPlatform.fromJson(json['platform'] as String),
      price: (json['price'] as num?)?.toDouble(),
      productStatusAndroid: json['productStatusAndroid'] != null ? ProductStatusAndroid.fromJson(json['productStatusAndroid'] as String) : null,
      subscriptionOffers: (json['subscriptionOffers'] as List<dynamic>?) == null ? null : (json['subscriptionOffers'] as List<dynamic>?)!.map((e) => SubscriptionOffer.fromJson(e as Map<String, dynamic>)).toList(),
      title: json['title'] as String,
      type: ProductType.fromJson(json['type'] as String),
    );
  }

  @override
  Map<String, dynamic> toJson() {
    return {
      '__typename': 'ProductAndroid',
      'currency': currency,
      'debugDescription': debugDescription,
      'description': description,
      'discountOffers': discountOffers == null ? null : discountOffers!.map((e) => e.toJson()).toList(),
      'displayName': displayName,
      'displayPrice': displayPrice,
      'id': id,
      'nameAndroid': nameAndroid,
      'platform': platform.toJson(),
      'price': price,
      'productStatusAndroid': productStatusAndroid?.toJson(),
      'subscriptionOffers': subscriptionOffers == null ? null : subscriptionOffers!.map((e) => e.toJson()).toList(),
      'title': title,
      'type': type.toJson(),
    };
  }
}

class ProductIOS extends Product implements ProductCommon {
  const ProductIOS({
    required this.currency,
    this.debugDescription,
    required this.description,
    this.displayName,
    required this.displayNameIOS,
    required this.displayPrice,
    required this.id,
    required this.isFamilyShareableIOS,
    required this.jsonRepresentationIOS,
    this.platform = IapPlatform.IOS,
    this.price,
    this.pricingTermsIOS,
    this.subscriptionOffers,
    required this.title,
    this.type = ProductType.InApp,
    required this.typeIOS,
  });

  final String currency;
  final String? debugDescription;
  final String description;
  final String? displayName;
  final String displayNameIOS;
  final String displayPrice;
  final String id;
  final bool isFamilyShareableIOS;
  final String jsonRepresentationIOS;
  final IapPlatform platform;
  final double? price;
  /// iOS 26.4+ subscription pricing terms, including billing plan metadata for
  /// monthly subscriptions with a 12-month commitment.
  final List<SubscriptionPricingTermsIOS>? pricingTermsIOS;
  /// Standardized subscription offers.
  /// Cross-platform type with iOS-specific fields using suffix.
  /// Note: iOS does not support one-time product discounts.
  /// @see https://openiap.dev/docs/types/subscription-offer
  final List<SubscriptionOffer>? subscriptionOffers;
  final String title;
  final ProductType type;
  final ProductTypeIOS typeIOS;

  factory ProductIOS.fromJson(Map<String, dynamic> json) {
    return ProductIOS(
      currency: json['currency'] as String,
      debugDescription: json['debugDescription'] as String?,
      description: json['description'] as String,
      displayName: json['displayName'] as String?,
      displayNameIOS: json['displayNameIOS'] as String,
      displayPrice: json['displayPrice'] as String,
      id: json['id'] as String,
      isFamilyShareableIOS: json['isFamilyShareableIOS'] as bool,
      jsonRepresentationIOS: json['jsonRepresentationIOS'] as String,
      platform: IapPlatform.fromJson(json['platform'] as String),
      price: (json['price'] as num?)?.toDouble(),
      pricingTermsIOS: (json['pricingTermsIOS'] as List<dynamic>?) == null ? null : (json['pricingTermsIOS'] as List<dynamic>?)!.map((e) => SubscriptionPricingTermsIOS.fromJson(e as Map<String, dynamic>)).toList(),
      subscriptionOffers: (json['subscriptionOffers'] as List<dynamic>?) == null ? null : (json['subscriptionOffers'] as List<dynamic>?)!.map((e) => SubscriptionOffer.fromJson(e as Map<String, dynamic>)).toList(),
      title: json['title'] as String,
      type: ProductType.fromJson(json['type'] as String),
      typeIOS: ProductTypeIOS.fromJson(json['typeIOS'] as String),
    );
  }

  @override
  Map<String, dynamic> toJson() {
    return {
      '__typename': 'ProductIOS',
      'currency': currency,
      'debugDescription': debugDescription,
      'description': description,
      'displayName': displayName,
      'displayNameIOS': displayNameIOS,
      'displayPrice': displayPrice,
      'id': id,
      'isFamilyShareableIOS': isFamilyShareableIOS,
      'jsonRepresentationIOS': jsonRepresentationIOS,
      'platform': platform.toJson(),
      'price': price,
      'pricingTermsIOS': pricingTermsIOS == null ? null : pricingTermsIOS!.map((e) => e.toJson()).toList(),
      'subscriptionOffers': subscriptionOffers == null ? null : subscriptionOffers!.map((e) => e.toJson()).toList(),
      'title': title,
      'type': type.toJson(),
      'typeIOS': typeIOS.toJson(),
    };
  }
}

class ProductSubscriptionAndroid extends ProductSubscription implements ProductCommon {
  const ProductSubscriptionAndroid({
    required this.currency,
    this.debugDescription,
    required this.description,
    this.displayName,
    required this.displayPrice,
    required this.id,
    required this.nameAndroid,
    this.platform = IapPlatform.Android,
    this.price,
    this.productStatusAndroid,
    required this.subscriptionOffers,
    required this.title,
    this.type = ProductType.Subs,
  });

  final String currency;
  final String? debugDescription;
  final String description;
  final String? displayName;
  final String displayPrice;
  final String id;
  final String nameAndroid;
  final IapPlatform platform;
  final double? price;
  /// Product-level status code indicating fetch result (Android 8.0+)
  /// OK = product fetched successfully
  /// NOT_FOUND = SKU doesn't exist
  /// NO_OFFERS_AVAILABLE = user not eligible for any offers
  /// Available in Google Play Billing Library 8.0.0+
  final ProductStatusAndroid? productStatusAndroid;
  /// Standardized subscription offers.
  /// Cross-platform type with Android-specific fields using suffix.
  /// @see https://openiap.dev/docs/types/subscription-offer
  final List<SubscriptionOffer> subscriptionOffers;
  final String title;
  final ProductType type;

  factory ProductSubscriptionAndroid.fromJson(Map<String, dynamic> json) {
    return ProductSubscriptionAndroid(
      currency: json['currency'] as String,
      debugDescription: json['debugDescription'] as String?,
      description: json['description'] as String,
      displayName: json['displayName'] as String?,
      displayPrice: json['displayPrice'] as String,
      id: json['id'] as String,
      nameAndroid: json['nameAndroid'] as String,
      platform: IapPlatform.fromJson(json['platform'] as String),
      price: (json['price'] as num?)?.toDouble(),
      productStatusAndroid: json['productStatusAndroid'] != null ? ProductStatusAndroid.fromJson(json['productStatusAndroid'] as String) : null,
      subscriptionOffers: (json['subscriptionOffers'] as List<dynamic>).map((e) => SubscriptionOffer.fromJson(e as Map<String, dynamic>)).toList(),
      title: json['title'] as String,
      type: ProductType.fromJson(json['type'] as String),
    );
  }

  @override
  Map<String, dynamic> toJson() {
    return {
      '__typename': 'ProductSubscriptionAndroid',
      'currency': currency,
      'debugDescription': debugDescription,
      'description': description,
      'displayName': displayName,
      'displayPrice': displayPrice,
      'id': id,
      'nameAndroid': nameAndroid,
      'platform': platform.toJson(),
      'price': price,
      'productStatusAndroid': productStatusAndroid?.toJson(),
      'subscriptionOffers': subscriptionOffers.map((e) => e.toJson()).toList(),
      'title': title,
      'type': type.toJson(),
    };
  }
}

class ProductSubscriptionIOS extends ProductSubscription implements ProductCommon {
  const ProductSubscriptionIOS({
    this.bundledSubscriptionsIOS,
    required this.currency,
    this.debugDescription,
    required this.description,
    this.displayName,
    required this.displayNameIOS,
    required this.displayPrice,
    required this.id,
    this.introductoryPriceAsAmountIOS,
    this.introductoryPriceIOS,
    this.introductoryPriceNumberOfPeriodsIOS,
    required this.introductoryPricePaymentModeIOS,
    this.introductoryPriceSubscriptionPeriodIOS,
    required this.isFamilyShareableIOS,
    required this.jsonRepresentationIOS,
    this.platform = IapPlatform.IOS,
    this.price,
    this.pricingTermsIOS,
    this.subscriptionGroupIdIOS,
    this.subscriptionOffers,
    this.subscriptionPeriodNumberIOS,
    this.subscriptionPeriodUnitIOS,
    required this.title,
    this.type = ProductType.Subs,
    required this.typeIOS,
  });

  /// Subscriptions included in this Apple subscription bundle. Empty or null for
  /// every other product type (Apple 27+).
  final List<BundledSubscriptionIOS>? bundledSubscriptionsIOS;
  final String currency;
  final String? debugDescription;
  final String description;
  final String? displayName;
  final String displayNameIOS;
  final String displayPrice;
  final String id;
  final String? introductoryPriceAsAmountIOS;
  final String? introductoryPriceIOS;
  final String? introductoryPriceNumberOfPeriodsIOS;
  final PaymentModeIOS introductoryPricePaymentModeIOS;
  final SubscriptionPeriodIOS? introductoryPriceSubscriptionPeriodIOS;
  final bool isFamilyShareableIOS;
  final String jsonRepresentationIOS;
  final IapPlatform platform;
  final double? price;
  /// iOS 26.4+ subscription pricing terms, including billing plan metadata for
  /// monthly subscriptions with a 12-month commitment.
  final List<SubscriptionPricingTermsIOS>? pricingTermsIOS;
  /// App Store subscription group identifier for intro-offer eligibility checks.
  final String? subscriptionGroupIdIOS;
  /// Standardized subscription offers.
  /// Cross-platform type with iOS-specific fields using suffix.
  /// @see https://openiap.dev/docs/types/subscription-offer
  final List<SubscriptionOffer>? subscriptionOffers;
  final String? subscriptionPeriodNumberIOS;
  final SubscriptionPeriodIOS? subscriptionPeriodUnitIOS;
  final String title;
  final ProductType type;
  final ProductTypeIOS typeIOS;

  factory ProductSubscriptionIOS.fromJson(Map<String, dynamic> json) {
    return ProductSubscriptionIOS(
      bundledSubscriptionsIOS: (json['bundledSubscriptionsIOS'] as List<dynamic>?) == null ? null : (json['bundledSubscriptionsIOS'] as List<dynamic>?)!.map((e) => BundledSubscriptionIOS.fromJson(e as Map<String, dynamic>)).toList(),
      currency: json['currency'] as String,
      debugDescription: json['debugDescription'] as String?,
      description: json['description'] as String,
      displayName: json['displayName'] as String?,
      displayNameIOS: json['displayNameIOS'] as String,
      displayPrice: json['displayPrice'] as String,
      id: json['id'] as String,
      introductoryPriceAsAmountIOS: json['introductoryPriceAsAmountIOS'] as String?,
      introductoryPriceIOS: json['introductoryPriceIOS'] as String?,
      introductoryPriceNumberOfPeriodsIOS: json['introductoryPriceNumberOfPeriodsIOS'] as String?,
      introductoryPricePaymentModeIOS: PaymentModeIOS.fromJson(json['introductoryPricePaymentModeIOS'] as String),
      introductoryPriceSubscriptionPeriodIOS: json['introductoryPriceSubscriptionPeriodIOS'] != null ? SubscriptionPeriodIOS.fromJson(json['introductoryPriceSubscriptionPeriodIOS'] as String) : null,
      isFamilyShareableIOS: json['isFamilyShareableIOS'] as bool,
      jsonRepresentationIOS: json['jsonRepresentationIOS'] as String,
      platform: IapPlatform.fromJson(json['platform'] as String),
      price: (json['price'] as num?)?.toDouble(),
      pricingTermsIOS: (json['pricingTermsIOS'] as List<dynamic>?) == null ? null : (json['pricingTermsIOS'] as List<dynamic>?)!.map((e) => SubscriptionPricingTermsIOS.fromJson(e as Map<String, dynamic>)).toList(),
      subscriptionGroupIdIOS: json['subscriptionGroupIdIOS'] as String?,
      subscriptionOffers: (json['subscriptionOffers'] as List<dynamic>?) == null ? null : (json['subscriptionOffers'] as List<dynamic>?)!.map((e) => SubscriptionOffer.fromJson(e as Map<String, dynamic>)).toList(),
      subscriptionPeriodNumberIOS: json['subscriptionPeriodNumberIOS'] as String?,
      subscriptionPeriodUnitIOS: json['subscriptionPeriodUnitIOS'] != null ? SubscriptionPeriodIOS.fromJson(json['subscriptionPeriodUnitIOS'] as String) : null,
      title: json['title'] as String,
      type: ProductType.fromJson(json['type'] as String),
      typeIOS: ProductTypeIOS.fromJson(json['typeIOS'] as String),
    );
  }

  @override
  Map<String, dynamic> toJson() {
    return {
      '__typename': 'ProductSubscriptionIOS',
      'bundledSubscriptionsIOS': bundledSubscriptionsIOS == null ? null : bundledSubscriptionsIOS!.map((e) => e.toJson()).toList(),
      'currency': currency,
      'debugDescription': debugDescription,
      'description': description,
      'displayName': displayName,
      'displayNameIOS': displayNameIOS,
      'displayPrice': displayPrice,
      'id': id,
      'introductoryPriceAsAmountIOS': introductoryPriceAsAmountIOS,
      'introductoryPriceIOS': introductoryPriceIOS,
      'introductoryPriceNumberOfPeriodsIOS': introductoryPriceNumberOfPeriodsIOS,
      'introductoryPricePaymentModeIOS': introductoryPricePaymentModeIOS.toJson(),
      'introductoryPriceSubscriptionPeriodIOS': introductoryPriceSubscriptionPeriodIOS?.toJson(),
      'isFamilyShareableIOS': isFamilyShareableIOS,
      'jsonRepresentationIOS': jsonRepresentationIOS,
      'platform': platform.toJson(),
      'price': price,
      'pricingTermsIOS': pricingTermsIOS == null ? null : pricingTermsIOS!.map((e) => e.toJson()).toList(),
      'subscriptionGroupIdIOS': subscriptionGroupIdIOS,
      'subscriptionOffers': subscriptionOffers == null ? null : subscriptionOffers!.map((e) => e.toJson()).toList(),
      'subscriptionPeriodNumberIOS': subscriptionPeriodNumberIOS,
      'subscriptionPeriodUnitIOS': subscriptionPeriodUnitIOS?.toJson(),
      'title': title,
      'type': type.toJson(),
      'typeIOS': typeIOS.toJson(),
    };
  }
}

/// Subscription plan sold through hosted checkout.
/// Available in Client Protocol 2.0.0.
class ProductSubscriptionWeb extends ProductSubscription implements ProductCommon {
  const ProductSubscriptionWeb({
    required this.currency,
    this.debugDescription,
    required this.description,
    this.displayName,
    required this.displayPrice,
    required this.id,
    this.platform = IapPlatform.Web,
    this.price,
    this.subscriptionOffers,
    required this.subscriptionPeriodWeb,
    this.subscriptionTierWeb,
    required this.title,
    this.type = ProductType.Subs,
  });

  final String currency;
  final String? debugDescription;
  final String description;
  final String? displayName;
  final String displayPrice;
  final String id;
  final IapPlatform platform;
  final double? price;
  /// Standardized subscription offers, such as a trial; null when the plan has none.
  final List<SubscriptionOffer>? subscriptionOffers;
  /// Billing period of the plan.
  final SubscriptionPeriod subscriptionPeriodWeb;
  /// Orders the plans of one subscription: moving to a higher tier is an upgrade. Null when plans are unordered.
  final int? subscriptionTierWeb;
  final String title;
  final ProductType type;

  factory ProductSubscriptionWeb.fromJson(Map<String, dynamic> json) {
    return ProductSubscriptionWeb(
      currency: json['currency'] as String,
      debugDescription: json['debugDescription'] as String?,
      description: json['description'] as String,
      displayName: json['displayName'] as String?,
      displayPrice: json['displayPrice'] as String,
      id: json['id'] as String,
      platform: IapPlatform.fromJson(json['platform'] as String),
      price: (json['price'] as num?)?.toDouble(),
      subscriptionOffers: (json['subscriptionOffers'] as List<dynamic>?) == null ? null : (json['subscriptionOffers'] as List<dynamic>?)!.map((e) => SubscriptionOffer.fromJson(e as Map<String, dynamic>)).toList(),
      subscriptionPeriodWeb: SubscriptionPeriod.fromJson(json['subscriptionPeriodWeb'] as Map<String, dynamic>),
      subscriptionTierWeb: json['subscriptionTierWeb'] as int?,
      title: json['title'] as String,
      type: ProductType.fromJson(json['type'] as String),
    );
  }

  @override
  Map<String, dynamic> toJson() {
    return {
      '__typename': 'ProductSubscriptionWeb',
      'currency': currency,
      'debugDescription': debugDescription,
      'description': description,
      'displayName': displayName,
      'displayPrice': displayPrice,
      'id': id,
      'platform': platform.toJson(),
      'price': price,
      'subscriptionOffers': subscriptionOffers == null ? null : subscriptionOffers!.map((e) => e.toJson()).toList(),
      'subscriptionPeriodWeb': subscriptionPeriodWeb.toJson(),
      'subscriptionTierWeb': subscriptionTierWeb,
      'title': title,
      'type': type.toJson(),
    };
  }
}

/// Subscription add-on sold through the Microsoft Store.
/// Available in Client Protocol 2.0.0.
class ProductSubscriptionWindows extends ProductSubscription implements ProductCommon {
  const ProductSubscriptionWindows({
    required this.currency,
    this.debugDescription,
    required this.description,
    this.displayName,
    required this.displayPrice,
    required this.id,
    this.platform = IapPlatform.Windows,
    this.price,
    required this.storeProductIdWindows,
    this.subscriptionOffers,
    required this.subscriptionPeriodWindows,
    required this.title,
    this.type = ProductType.Subs,
  });

  final String currency;
  final String? debugDescription;
  final String description;
  final String? displayName;
  final String displayPrice;
  /// The add-on's product ID in Partner Center.
  final String id;
  final IapPlatform platform;
  final double? price;
  /// Store ID of the add-on, the id the Store's own APIs take.
  final String storeProductIdWindows;
  /// Standardized subscription offers; always null for now, since the adapter does not read trials.
  final List<SubscriptionOffer>? subscriptionOffers;
  /// Billing period of the subscription. A unit shorter than a day reads as Unknown.
  final SubscriptionPeriod subscriptionPeriodWindows;
  final String title;
  final ProductType type;

  factory ProductSubscriptionWindows.fromJson(Map<String, dynamic> json) {
    return ProductSubscriptionWindows(
      currency: json['currency'] as String,
      debugDescription: json['debugDescription'] as String?,
      description: json['description'] as String,
      displayName: json['displayName'] as String?,
      displayPrice: json['displayPrice'] as String,
      id: json['id'] as String,
      platform: IapPlatform.fromJson(json['platform'] as String),
      price: (json['price'] as num?)?.toDouble(),
      storeProductIdWindows: json['storeProductIdWindows'] as String,
      subscriptionOffers: (json['subscriptionOffers'] as List<dynamic>?) == null ? null : (json['subscriptionOffers'] as List<dynamic>?)!.map((e) => SubscriptionOffer.fromJson(e as Map<String, dynamic>)).toList(),
      subscriptionPeriodWindows: SubscriptionPeriod.fromJson(json['subscriptionPeriodWindows'] as Map<String, dynamic>),
      title: json['title'] as String,
      type: ProductType.fromJson(json['type'] as String),
    );
  }

  @override
  Map<String, dynamic> toJson() {
    return {
      '__typename': 'ProductSubscriptionWindows',
      'currency': currency,
      'debugDescription': debugDescription,
      'description': description,
      'displayName': displayName,
      'displayPrice': displayPrice,
      'id': id,
      'platform': platform.toJson(),
      'price': price,
      'storeProductIdWindows': storeProductIdWindows,
      'subscriptionOffers': subscriptionOffers == null ? null : subscriptionOffers!.map((e) => e.toJson()).toList(),
      'subscriptionPeriodWindows': subscriptionPeriodWindows.toJson(),
      'title': title,
      'type': type.toJson(),
    };
  }
}

/// One-time product sold through hosted checkout.
/// Available in Client Protocol 2.0.0.
class ProductWeb extends Product implements ProductCommon {
  const ProductWeb({
    required this.currency,
    this.debugDescription,
    required this.description,
    this.displayName,
    required this.displayPrice,
    required this.id,
    required this.isConsumableWeb,
    this.platform = IapPlatform.Web,
    this.price,
    this.subscriptionOffers,
    required this.title,
    this.type = ProductType.InApp,
  });

  final String currency;
  final String? debugDescription;
  final String description;
  final String? displayName;
  final String displayPrice;
  final String id;
  /// Whether finishing the purchase consumes it, so the product can be bought again.
  final bool isConsumableWeb;
  final IapPlatform platform;
  final double? price;
  /// Standardized subscription offers; null for a one-time product.
  final List<SubscriptionOffer>? subscriptionOffers;
  final String title;
  final ProductType type;

  factory ProductWeb.fromJson(Map<String, dynamic> json) {
    return ProductWeb(
      currency: json['currency'] as String,
      debugDescription: json['debugDescription'] as String?,
      description: json['description'] as String,
      displayName: json['displayName'] as String?,
      displayPrice: json['displayPrice'] as String,
      id: json['id'] as String,
      isConsumableWeb: json['isConsumableWeb'] as bool,
      platform: IapPlatform.fromJson(json['platform'] as String),
      price: (json['price'] as num?)?.toDouble(),
      subscriptionOffers: (json['subscriptionOffers'] as List<dynamic>?) == null ? null : (json['subscriptionOffers'] as List<dynamic>?)!.map((e) => SubscriptionOffer.fromJson(e as Map<String, dynamic>)).toList(),
      title: json['title'] as String,
      type: ProductType.fromJson(json['type'] as String),
    );
  }

  @override
  Map<String, dynamic> toJson() {
    return {
      '__typename': 'ProductWeb',
      'currency': currency,
      'debugDescription': debugDescription,
      'description': description,
      'displayName': displayName,
      'displayPrice': displayPrice,
      'id': id,
      'isConsumableWeb': isConsumableWeb,
      'platform': platform.toJson(),
      'price': price,
      'subscriptionOffers': subscriptionOffers == null ? null : subscriptionOffers!.map((e) => e.toJson()).toList(),
      'title': title,
      'type': type.toJson(),
    };
  }
}

/// One-time add-on sold through the Microsoft Store.
/// Available in Client Protocol 2.0.0.
class ProductWindows extends Product implements ProductCommon {
  const ProductWindows({
    required this.currency,
    this.debugDescription,
    required this.description,
    this.displayName,
    required this.displayPrice,
    required this.id,
    required this.isConsumableWindows,
    this.platform = IapPlatform.Windows,
    this.price,
    required this.storeProductIdWindows,
    this.subscriptionOffers,
    required this.title,
    this.type = ProductType.InApp,
  });

  final String currency;
  final String? debugDescription;
  final String description;
  final String? displayName;
  final String displayPrice;
  /// The add-on's product ID in Partner Center.
  final String id;
  /// Whether the add-on is a consumable; finishing its purchase reports it fulfilled, so it can be bought again.
  final bool isConsumableWindows;
  final IapPlatform platform;
  final double? price;
  /// Store ID of the add-on, the id the Store's own APIs take.
  final String storeProductIdWindows;
  /// Standardized subscription offers; null for a one-time product.
  final List<SubscriptionOffer>? subscriptionOffers;
  final String title;
  final ProductType type;

  factory ProductWindows.fromJson(Map<String, dynamic> json) {
    return ProductWindows(
      currency: json['currency'] as String,
      debugDescription: json['debugDescription'] as String?,
      description: json['description'] as String,
      displayName: json['displayName'] as String?,
      displayPrice: json['displayPrice'] as String,
      id: json['id'] as String,
      isConsumableWindows: json['isConsumableWindows'] as bool,
      platform: IapPlatform.fromJson(json['platform'] as String),
      price: (json['price'] as num?)?.toDouble(),
      storeProductIdWindows: json['storeProductIdWindows'] as String,
      subscriptionOffers: (json['subscriptionOffers'] as List<dynamic>?) == null ? null : (json['subscriptionOffers'] as List<dynamic>?)!.map((e) => SubscriptionOffer.fromJson(e as Map<String, dynamic>)).toList(),
      title: json['title'] as String,
      type: ProductType.fromJson(json['type'] as String),
    );
  }

  @override
  Map<String, dynamic> toJson() {
    return {
      '__typename': 'ProductWindows',
      'currency': currency,
      'debugDescription': debugDescription,
      'description': description,
      'displayName': displayName,
      'displayPrice': displayPrice,
      'id': id,
      'isConsumableWindows': isConsumableWindows,
      'platform': platform.toJson(),
      'price': price,
      'storeProductIdWindows': storeProductIdWindows,
      'subscriptionOffers': subscriptionOffers == null ? null : subscriptionOffers!.map((e) => e.toJson()).toList(),
      'title': title,
      'type': type.toJson(),
    };
  }
}

class PurchaseAndroid extends Purchase implements PurchaseCommon {
  const PurchaseAndroid({
    this.autoRenewingAndroid,
    this.currentPlanId,
    this.dataAndroid,
    this.developerPayloadAndroid,
    required this.id,
    this.ids,
    this.isAcknowledgedAndroid,
    required this.isAutoRenewing,
    this.isSuspendedAndroid,
    this.obfuscatedAccountIdAndroid,
    this.obfuscatedProfileIdAndroid,
    this.packageNameAndroid,
    this.pendingPurchaseUpdateAndroid,
    required this.productId,
    required this.purchaseState,
    this.purchaseToken,
    required this.quantity,
    this.signatureAndroid,
    required this.store,
    required this.storeId,
    required this.transactionDate,
    this.transactionId,
    this.userIdAmazon,
    this.userMarketplaceAmazon,
    this.isAlternativeBilling,
  });

  /// Store-reported automatic-renewal status; null when unavailable. This is not proof of entitlement.
  final bool? autoRenewingAndroid;
  final String? currentPlanId;
  final String? dataAndroid;
  final String? developerPayloadAndroid;
  final String id;
  final List<String>? ids;
  final bool? isAcknowledgedAndroid;
  /// Legacy Boolean renewal hint. Set false when the store cannot report renewal; keep autoRenewingAndroid null to preserve unknown.
  final bool isAutoRenewing;
  /// Whether the subscription is suspended (Android)
  /// A suspended subscription means the user's payment method failed and they need to fix it.
  /// Users should be directed to the subscription center to resolve the issue.
  /// Do NOT grant entitlements for suspended subscriptions.
  /// Available in Google Play Billing Library 8.1.0+
  final bool? isSuspendedAndroid;
  final String? obfuscatedAccountIdAndroid;
  final String? obfuscatedProfileIdAndroid;
  final String? packageNameAndroid;
  /// Subscription change that is not in effect yet; null when none is pending.
  /// On Google Play (Billing Library 7.0+), when purchaseState is purchased, the requested
  /// change is still unpaid. On Amazon, it is a term change deferred to the next renewal,
  /// on the current receipt. Keep the current plan's access only while it stays active.
  /// Start the requested change only when it takes effect: on Google Play when its own token
  /// is reported as purchased, on Amazon at the next renewal.
  final PendingPurchaseUpdateAndroid? pendingPurchaseUpdateAndroid;
  final String productId;
  final PurchaseState purchaseState;
  final String? purchaseToken;
  final int quantity;
  final String? signatureAndroid;
  /// Store where purchase was made
  final IapStore store;
  /// Stable store id: apple, play, horizon, amazon, or a community provider id.
  final String storeId;
  /// Unix timestamp in milliseconds since January 1, 1970 UTC.
  final double transactionDate;
  final String? transactionId;
  /// Amazon Appstore user id (PurchaseResponse.getUserData().getUserId()).
  /// Only populated on the Amazon flavor; required for server-side Amazon RVS
  /// receipt verification (userId + receiptId). Null on Google Play and Horizon.
  final String? userIdAmazon;
  /// Amazon Appstore marketplace (PurchaseResponse.getUserData().getMarketplace()),
  /// for example "US" or "FR". Only populated on the Amazon flavor.
  final String? userMarketplaceAmazon;
  @Deprecated('Not part of the OpenIAP schema and never set by native code. It will be removed in the next major release.')
  final bool? isAlternativeBilling;

  factory PurchaseAndroid.fromJson(Map<String, dynamic> json) {
    final store = IapStore.fromJson(json['store'] as String);
    return PurchaseAndroid(
      autoRenewingAndroid: json['autoRenewingAndroid'] as bool?,
      currentPlanId: json['currentPlanId'] as String?,
      dataAndroid: json['dataAndroid'] as String?,
      developerPayloadAndroid: json['developerPayloadAndroid'] as String?,
      id: json['id'] as String,
      ids: (json['ids'] as List<dynamic>?) == null ? null : (json['ids'] as List<dynamic>?)!.map((e) => e as String).toList(),
      isAcknowledgedAndroid: json['isAcknowledgedAndroid'] as bool?,
      isAutoRenewing: json['isAutoRenewing'] as bool,
      isSuspendedAndroid: json['isSuspendedAndroid'] as bool?,
      obfuscatedAccountIdAndroid: json['obfuscatedAccountIdAndroid'] as String?,
      obfuscatedProfileIdAndroid: json['obfuscatedProfileIdAndroid'] as String?,
      packageNameAndroid: json['packageNameAndroid'] as String?,
      pendingPurchaseUpdateAndroid: json['pendingPurchaseUpdateAndroid'] != null ? PendingPurchaseUpdateAndroid.fromJson(json['pendingPurchaseUpdateAndroid'] as Map<String, dynamic>) : null,
      productId: json['productId'] as String,
      purchaseState: PurchaseState.fromJson(json['purchaseState'] as String),
      purchaseToken: json['purchaseToken'] as String?,
      quantity: json['quantity'] as int,
      signatureAndroid: json['signatureAndroid'] as String?,
      store: store,
      storeId: _resolveStoreId(store, json['storeId']),
      transactionDate: (json['transactionDate'] as num).toDouble(),
      transactionId: json['transactionId'] as String?,
      userIdAmazon: json['userIdAmazon'] as String?,
      userMarketplaceAmazon: json['userMarketplaceAmazon'] as String?,
      isAlternativeBilling: json['isAlternativeBilling'] as bool?,
    );
  }

  @override
  Map<String, dynamic> toJson() {
    return {
      '__typename': 'PurchaseAndroid',
      'autoRenewingAndroid': autoRenewingAndroid,
      'currentPlanId': currentPlanId,
      'dataAndroid': dataAndroid,
      'developerPayloadAndroid': developerPayloadAndroid,
      'id': id,
      'ids': ids,
      'isAcknowledgedAndroid': isAcknowledgedAndroid,
      'isAutoRenewing': isAutoRenewing,
      'isSuspendedAndroid': isSuspendedAndroid,
      'obfuscatedAccountIdAndroid': obfuscatedAccountIdAndroid,
      'obfuscatedProfileIdAndroid': obfuscatedProfileIdAndroid,
      'packageNameAndroid': packageNameAndroid,
      'pendingPurchaseUpdateAndroid': pendingPurchaseUpdateAndroid?.toJson(),
      'productId': productId,
      'purchaseState': purchaseState.toJson(),
      'purchaseToken': purchaseToken,
      'quantity': quantity,
      'signatureAndroid': signatureAndroid,
      'store': store.toJson(),
      'storeId': storeId,
      'transactionDate': transactionDate,
      'transactionId': transactionId,
      'userIdAmazon': userIdAmazon,
      'userMarketplaceAmazon': userMarketplaceAmazon,
      'isAlternativeBilling': isAlternativeBilling,
    };
  }
}

class PurchaseError {
  const PurchaseError({
    required this.code,
    this.debugMessage,
    this.isEmptyProductList,
    required this.message,
    this.productId,
    this.productIds,
    this.productType,
    this.responseCode,
    this.subResponseCodeAndroid,
  });

  final ErrorCode code;
  final String? debugMessage;
  final bool? isEmptyProductList;
  final String message;
  final String? productId;
  final List<String>? productIds;
  final String? productType;
  final int? responseCode;
  final SubResponseCodeAndroid? subResponseCodeAndroid;

  factory PurchaseError.fromJson(Map<String, dynamic> json) {
    return PurchaseError(
      code: ErrorCode.fromJson(json['code'] as String),
      debugMessage: json['debugMessage'] as String?,
      isEmptyProductList: json['isEmptyProductList'] as bool?,
      message: json['message'] as String,
      productId: json['productId'] as String?,
      productIds: (json['productIds'] as List<dynamic>?) == null ? null : (json['productIds'] as List<dynamic>?)!.map((e) => e as String).toList(),
      productType: json['productType'] as String?,
      responseCode: json['responseCode'] as int?,
      subResponseCodeAndroid: json['subResponseCodeAndroid'] != null ? SubResponseCodeAndroid.fromJson(json['subResponseCodeAndroid'] as String) : null,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'PurchaseError',
      'code': code.toJson(),
      'debugMessage': debugMessage,
      'isEmptyProductList': isEmptyProductList,
      'message': message,
      'productId': productId,
      'productIds': productIds,
      'productType': productType,
      'responseCode': responseCode,
      'subResponseCodeAndroid': subResponseCodeAndroid?.toJson(),
    };
  }
}

class PurchaseIOS extends Purchase implements PurchaseCommon {
  const PurchaseIOS({
    this.advancedCommerceInfoIOS,
    this.appAccountToken,
    this.appBundleIdIOS,
    this.billingPlanTypeIOS,
    this.bundleOriginalTransactionIdIOS,
    this.bundleProductIdIOS,
    this.bundleSubscriptionGroupIdIOS,
    this.bundleTransactionIdIOS,
    this.commitmentInfoIOS,
    this.countryCodeIOS,
    this.currencyCodeIOS,
    this.currencySymbolIOS,
    this.currentPlanId,
    this.environmentIOS,
    this.expirationDateIOS,
    required this.id,
    this.ids,
    required this.isAutoRenewing,
    this.isUpgradedIOS,
    this.offerIOS,
    this.originalTransactionDateIOS,
    this.originalTransactionIdentifierIOS,
    this.ownershipTypeIOS,
    this.previousOriginalTransactionIdIOS,
    required this.productId,
    required this.purchaseState,
    this.purchaseToken,
    required this.quantity,
    this.quantityIOS,
    this.reasonIOS,
    this.reasonStringRepresentationIOS,
    this.renewalInfoIOS,
    this.revocationDateIOS,
    this.revocationReasonIOS,
    this.revocationTypeIOS,
    required this.store,
    this.storefrontCountryCodeIOS,
    required this.storeId,
    this.subscriptionGroupIdIOS,
    required this.transactionDate,
    required this.transactionId,
    this.transactionReasonIOS,
    this.webOrderLineItemIdIOS,
    this.isAlternativeBilling,
  });

  /// Advanced Commerce API metadata (iOS 18.4+).
  /// Present only for transactions that use the Advanced Commerce API.
  /// Contains item details, tax information, and refund data for generic SKU purchases.
  final AdvancedCommerceInfoIOS? advancedCommerceInfoIOS;
  final String? appAccountToken;
  final String? appBundleIdIOS;
  /// iOS 26.4+ billing plan selected for this transaction.
  final SubscriptionBillingPlanTypeIOS? billingPlanTypeIOS;
  /// Original transaction identifier for the subscription bundle that produced
  /// this transaction (Apple 27+ SDK; back-deployed by StoreKit).
  final String? bundleOriginalTransactionIdIOS;
  /// Product identifier of the subscription bundle that produced this transaction.
  final String? bundleProductIdIOS;
  /// Subscription-group identifier of the bundle that produced this transaction.
  final String? bundleSubscriptionGroupIdIOS;
  /// Bundle transaction identifier associated with this component transaction.
  final String? bundleTransactionIdIOS;
  /// iOS 26.4+ progress information for monthly subscriptions with a 12-month commitment.
  final TransactionCommitmentInfoIOS? commitmentInfoIOS;
  final String? countryCodeIOS;
  final String? currencyCodeIOS;
  final String? currencySymbolIOS;
  final String? currentPlanId;
  final String? environmentIOS;
  final double? expirationDateIOS;
  final String id;
  final List<String>? ids;
  /// Legacy Boolean renewal hint; use renewalInfoIOS or backend status for reported renewal state.
  final bool isAutoRenewing;
  final bool? isUpgradedIOS;
  final PurchaseOfferIOS? offerIOS;
  final double? originalTransactionDateIOS;
  final String? originalTransactionIdentifierIOS;
  /// purchased, family_shared, or the back-deployed assigned value Xcode 27 adds.
  final String? ownershipTypeIOS;
  /// Original transaction identifier replaced when moving between a standalone
  /// subscription and a subscription bundle.
  final String? previousOriginalTransactionIdIOS;
  final String productId;
  final PurchaseState purchaseState;
  final String? purchaseToken;
  final int quantity;
  final int? quantityIOS;
  final String? reasonIOS;
  final String? reasonStringRepresentationIOS;
  final RenewalInfoIOS? renewalInfoIOS;
  final double? revocationDateIOS;
  /// Normalized StoreKit revocation reason, including upgraded_to_bundle.
  final String? revocationReasonIOS;
  /// StoreKit revocation type, including assignment-revocation on Apple 26.4+
  /// when compiled with the Xcode 27 SDK.
  final String? revocationTypeIOS;
  /// Store where purchase was made
  final IapStore store;
  final String? storefrontCountryCodeIOS;
  /// Stable store id: apple, play, horizon, amazon, or a community provider id.
  final String storeId;
  final String? subscriptionGroupIdIOS;
  /// Unix timestamp in milliseconds since January 1, 1970 UTC.
  final double transactionDate;
  final String transactionId;
  /// PURCHASE, RENEWAL or UPGRADE; for a revoked transaction, the revocation reason.
  final String? transactionReasonIOS;
  final String? webOrderLineItemIdIOS;
  @Deprecated('Not part of the OpenIAP schema and never set by native code. It will be removed in the next major release.')
  final bool? isAlternativeBilling;

  factory PurchaseIOS.fromJson(Map<String, dynamic> json) {
    final store = IapStore.fromJson(json['store'] as String);
    return PurchaseIOS(
      advancedCommerceInfoIOS: json['advancedCommerceInfoIOS'] != null ? AdvancedCommerceInfoIOS.fromJson(json['advancedCommerceInfoIOS'] as Map<String, dynamic>) : null,
      appAccountToken: json['appAccountToken'] as String?,
      appBundleIdIOS: json['appBundleIdIOS'] as String?,
      billingPlanTypeIOS: json['billingPlanTypeIOS'] != null ? SubscriptionBillingPlanTypeIOS.fromJson(json['billingPlanTypeIOS'] as String) : null,
      bundleOriginalTransactionIdIOS: json['bundleOriginalTransactionIdIOS'] as String?,
      bundleProductIdIOS: json['bundleProductIdIOS'] as String?,
      bundleSubscriptionGroupIdIOS: json['bundleSubscriptionGroupIdIOS'] as String?,
      bundleTransactionIdIOS: json['bundleTransactionIdIOS'] as String?,
      commitmentInfoIOS: json['commitmentInfoIOS'] != null ? TransactionCommitmentInfoIOS.fromJson(json['commitmentInfoIOS'] as Map<String, dynamic>) : null,
      countryCodeIOS: json['countryCodeIOS'] as String?,
      currencyCodeIOS: json['currencyCodeIOS'] as String?,
      currencySymbolIOS: json['currencySymbolIOS'] as String?,
      currentPlanId: json['currentPlanId'] as String?,
      environmentIOS: json['environmentIOS'] as String?,
      expirationDateIOS: (json['expirationDateIOS'] as num?)?.toDouble(),
      id: json['id'] as String,
      ids: (json['ids'] as List<dynamic>?) == null ? null : (json['ids'] as List<dynamic>?)!.map((e) => e as String).toList(),
      isAutoRenewing: json['isAutoRenewing'] as bool,
      isUpgradedIOS: json['isUpgradedIOS'] as bool?,
      offerIOS: json['offerIOS'] != null ? PurchaseOfferIOS.fromJson(json['offerIOS'] as Map<String, dynamic>) : null,
      originalTransactionDateIOS: (json['originalTransactionDateIOS'] as num?)?.toDouble(),
      originalTransactionIdentifierIOS: json['originalTransactionIdentifierIOS'] as String?,
      ownershipTypeIOS: json['ownershipTypeIOS'] as String?,
      previousOriginalTransactionIdIOS: json['previousOriginalTransactionIdIOS'] as String?,
      productId: json['productId'] as String,
      purchaseState: PurchaseState.fromJson(json['purchaseState'] as String),
      purchaseToken: json['purchaseToken'] as String?,
      quantity: json['quantity'] as int,
      quantityIOS: json['quantityIOS'] as int?,
      reasonIOS: json['reasonIOS'] as String?,
      reasonStringRepresentationIOS: json['reasonStringRepresentationIOS'] as String?,
      renewalInfoIOS: json['renewalInfoIOS'] != null ? RenewalInfoIOS.fromJson(json['renewalInfoIOS'] as Map<String, dynamic>) : null,
      revocationDateIOS: (json['revocationDateIOS'] as num?)?.toDouble(),
      revocationReasonIOS: json['revocationReasonIOS'] as String?,
      revocationTypeIOS: json['revocationTypeIOS'] as String?,
      store: store,
      storefrontCountryCodeIOS: json['storefrontCountryCodeIOS'] as String?,
      storeId: _resolveStoreId(store, json['storeId']),
      subscriptionGroupIdIOS: json['subscriptionGroupIdIOS'] as String?,
      transactionDate: (json['transactionDate'] as num).toDouble(),
      transactionId: json['transactionId'] as String,
      transactionReasonIOS: json['transactionReasonIOS'] as String?,
      webOrderLineItemIdIOS: json['webOrderLineItemIdIOS'] as String?,
      isAlternativeBilling: json['isAlternativeBilling'] as bool?,
    );
  }

  @override
  Map<String, dynamic> toJson() {
    return {
      '__typename': 'PurchaseIOS',
      'advancedCommerceInfoIOS': advancedCommerceInfoIOS?.toJson(),
      'appAccountToken': appAccountToken,
      'appBundleIdIOS': appBundleIdIOS,
      'billingPlanTypeIOS': billingPlanTypeIOS?.toJson(),
      'bundleOriginalTransactionIdIOS': bundleOriginalTransactionIdIOS,
      'bundleProductIdIOS': bundleProductIdIOS,
      'bundleSubscriptionGroupIdIOS': bundleSubscriptionGroupIdIOS,
      'bundleTransactionIdIOS': bundleTransactionIdIOS,
      'commitmentInfoIOS': commitmentInfoIOS?.toJson(),
      'countryCodeIOS': countryCodeIOS,
      'currencyCodeIOS': currencyCodeIOS,
      'currencySymbolIOS': currencySymbolIOS,
      'currentPlanId': currentPlanId,
      'environmentIOS': environmentIOS,
      'expirationDateIOS': expirationDateIOS,
      'id': id,
      'ids': ids,
      'isAutoRenewing': isAutoRenewing,
      'isUpgradedIOS': isUpgradedIOS,
      'offerIOS': offerIOS?.toJson(),
      'originalTransactionDateIOS': originalTransactionDateIOS,
      'originalTransactionIdentifierIOS': originalTransactionIdentifierIOS,
      'ownershipTypeIOS': ownershipTypeIOS,
      'previousOriginalTransactionIdIOS': previousOriginalTransactionIdIOS,
      'productId': productId,
      'purchaseState': purchaseState.toJson(),
      'purchaseToken': purchaseToken,
      'quantity': quantity,
      'quantityIOS': quantityIOS,
      'reasonIOS': reasonIOS,
      'reasonStringRepresentationIOS': reasonStringRepresentationIOS,
      'renewalInfoIOS': renewalInfoIOS?.toJson(),
      'revocationDateIOS': revocationDateIOS,
      'revocationReasonIOS': revocationReasonIOS,
      'revocationTypeIOS': revocationTypeIOS,
      'store': store.toJson(),
      'storefrontCountryCodeIOS': storefrontCountryCodeIOS,
      'storeId': storeId,
      'subscriptionGroupIdIOS': subscriptionGroupIdIOS,
      'transactionDate': transactionDate,
      'transactionId': transactionId,
      'transactionReasonIOS': transactionReasonIOS,
      'webOrderLineItemIdIOS': webOrderLineItemIdIOS,
      'isAlternativeBilling': isAlternativeBilling,
    };
  }
}

class PurchaseOfferIOS {
  const PurchaseOfferIOS({
    required this.id,
    required this.paymentMode,
    required this.type,
  });

  final String id;
  final String paymentMode;
  final String type;

  factory PurchaseOfferIOS.fromJson(Map<String, dynamic> json) {
    return PurchaseOfferIOS(
      id: json['id'] as String,
      paymentMode: json['paymentMode'] as String,
      type: json['type'] as String,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'PurchaseOfferIOS',
      'id': id,
      'paymentMode': paymentMode,
      'type': type,
    };
  }
}

/// Purchase the hosted-checkout server confirmed with the payment provider.
/// The store is Stripe or Paddle with the matching storeId; another payment provider is Unknown with its own storeId.
/// Available in Client Protocol 2.0.0.
class PurchaseWeb extends Purchase implements PurchaseCommon {
  const PurchaseWeb({
    this.currentPlanId,
    required this.id,
    this.ids,
    required this.isAutoRenewing,
    required this.isFinishedWeb,
    required this.productId,
    required this.purchaseState,
    this.purchaseToken,
    required this.quantity,
    required this.store,
    required this.storeId,
    required this.transactionDate,
    required this.transactionId,
  });

  final String? currentPlanId;
  final String id;
  final List<String>? ids;
  /// Legacy Boolean renewal hint; true for a subscription purchase.
  final bool isAutoRenewing;
  /// False until finishTransaction; a finished consumable leaves the available purchases.
  final bool isFinishedWeb;
  final String productId;
  final PurchaseState purchaseState;
  /// The payment provider's checkout reference that IAPKit verifies: a Stripe Checkout Session id or a Paddle transaction id.
  final String? purchaseToken;
  final int quantity;
  /// Store where purchase was made
  final IapStore store;
  /// Stable id of the payment provider behind the checkout, such as stripe or paddle.
  final String storeId;
  /// Unix timestamp in milliseconds since January 1, 1970 UTC.
  final double transactionDate;
  /// Same value as id, so code reading transactionId from any purchase keeps working.
  final String transactionId;

  factory PurchaseWeb.fromJson(Map<String, dynamic> json) {
    final store = IapStore.fromJson(json['store'] as String);
    return PurchaseWeb(
      currentPlanId: json['currentPlanId'] as String?,
      id: json['id'] as String,
      ids: (json['ids'] as List<dynamic>?) == null ? null : (json['ids'] as List<dynamic>?)!.map((e) => e as String).toList(),
      isAutoRenewing: json['isAutoRenewing'] as bool,
      isFinishedWeb: json['isFinishedWeb'] as bool,
      productId: json['productId'] as String,
      purchaseState: PurchaseState.fromJson(json['purchaseState'] as String),
      purchaseToken: json['purchaseToken'] as String?,
      quantity: json['quantity'] as int,
      store: store,
      storeId: _resolveStoreId(store, json['storeId']),
      transactionDate: (json['transactionDate'] as num).toDouble(),
      transactionId: json['transactionId'] as String,
    );
  }

  @override
  Map<String, dynamic> toJson() {
    return {
      '__typename': 'PurchaseWeb',
      'currentPlanId': currentPlanId,
      'id': id,
      'ids': ids,
      'isAutoRenewing': isAutoRenewing,
      'isFinishedWeb': isFinishedWeb,
      'productId': productId,
      'purchaseState': purchaseState.toJson(),
      'purchaseToken': purchaseToken,
      'quantity': quantity,
      'store': store.toJson(),
      'storeId': storeId,
      'transactionDate': transactionDate,
      'transactionId': transactionId,
    };
  }
}

/// Purchase read from the Microsoft Store on the signed-in Microsoft account.
/// The store is always Microsoft and storeId is microsoft.
/// Available in Client Protocol 2.0.0.
class PurchaseWindows extends Purchase implements PurchaseCommon {
  const PurchaseWindows({
    this.currentPlanId,
    this.expirationDateWindows,
    required this.id,
    this.ids,
    required this.isAutoRenewing,
    required this.isFinishedWindows,
    required this.productId,
    required this.purchaseState,
    this.purchaseToken,
    required this.quantity,
    required this.store,
    required this.storeId,
    required this.transactionDate,
    this.transactionId,
  });

  /// Always null: a Windows plan is its add-on, so use productId.
  final String? currentPlanId;
  /// When the license expires, in Unix milliseconds; null when it never expires or its expiry is not known yet, as for a subscription just bought.
  final double? expirationDateWindows;
  /// Identifies the purchase on this device. The Store's client API issues no transaction id:
  /// an owned add-on uses its 12-character product Store ID (the license's SKU suffix dropped), a consumable an id the adapter generates.
  final String id;
  final List<String>? ids;
  /// Legacy Boolean renewal hint; true for a subscription purchase.
  final bool isAutoRenewing;
  /// False until finishTransaction; true for a license read back from the Store. Finishing a consumable reports it fulfilled.
  final bool isFinishedWindows;
  final String productId;
  final PurchaseState purchaseState;
  /// Always null: the Store's client API returns no receipt.
  final String? purchaseToken;
  final int quantity;
  /// Store where purchase was made
  final IapStore store;
  /// Always microsoft.
  final String storeId;
  /// When the app saw the purchase complete, in Unix milliseconds; 0 for a purchase read back from the Store, which reports no purchase time.
  final double transactionDate;
  /// Always null: the Store's client API issues no transaction id.
  final String? transactionId;

  factory PurchaseWindows.fromJson(Map<String, dynamic> json) {
    final store = IapStore.fromJson(json['store'] as String);
    return PurchaseWindows(
      currentPlanId: json['currentPlanId'] as String?,
      expirationDateWindows: (json['expirationDateWindows'] as num?)?.toDouble(),
      id: json['id'] as String,
      ids: (json['ids'] as List<dynamic>?) == null ? null : (json['ids'] as List<dynamic>?)!.map((e) => e as String).toList(),
      isAutoRenewing: json['isAutoRenewing'] as bool,
      isFinishedWindows: json['isFinishedWindows'] as bool,
      productId: json['productId'] as String,
      purchaseState: PurchaseState.fromJson(json['purchaseState'] as String),
      purchaseToken: json['purchaseToken'] as String?,
      quantity: json['quantity'] as int,
      store: store,
      storeId: _resolveStoreId(store, json['storeId']),
      transactionDate: (json['transactionDate'] as num).toDouble(),
      transactionId: json['transactionId'] as String?,
    );
  }

  @override
  Map<String, dynamic> toJson() {
    return {
      '__typename': 'PurchaseWindows',
      'currentPlanId': currentPlanId,
      'expirationDateWindows': expirationDateWindows,
      'id': id,
      'ids': ids,
      'isAutoRenewing': isAutoRenewing,
      'isFinishedWindows': isFinishedWindows,
      'productId': productId,
      'purchaseState': purchaseState.toJson(),
      'purchaseToken': purchaseToken,
      'quantity': quantity,
      'store': store.toJson(),
      'storeId': storeId,
      'transactionDate': transactionDate,
      'transactionId': transactionId,
    };
  }
}

class RefundResultIOS {
  const RefundResultIOS({
    this.message,
    required this.status,
  });

  final String? message;
  final String status;

  factory RefundResultIOS.fromJson(Map<String, dynamic> json) {
    return RefundResultIOS(
      message: json['message'] as String?,
      status: json['status'] as String,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'RefundResultIOS',
      'message': message,
      'status': status,
    };
  }
}

class RenewalCommitmentInfoIOS {
  const RenewalCommitmentInfoIOS({
    required this.commitmentAutoRenewProductId,
    required this.commitmentAutoRenewStatus,
    required this.commitmentRenewalBillingPlanType,
    required this.commitmentRenewalDate,
    required this.commitmentRenewalPrice,
  });

  final String commitmentAutoRenewProductId;
  final bool commitmentAutoRenewStatus;
  final SubscriptionBillingPlanTypeIOS commitmentRenewalBillingPlanType;
  final double commitmentRenewalDate;
  final double commitmentRenewalPrice;

  factory RenewalCommitmentInfoIOS.fromJson(Map<String, dynamic> json) {
    return RenewalCommitmentInfoIOS(
      commitmentAutoRenewProductId: json['commitmentAutoRenewProductId'] as String,
      commitmentAutoRenewStatus: json['commitmentAutoRenewStatus'] as bool,
      commitmentRenewalBillingPlanType: SubscriptionBillingPlanTypeIOS.fromJson(json['commitmentRenewalBillingPlanType'] as String),
      commitmentRenewalDate: (json['commitmentRenewalDate'] as num).toDouble(),
      commitmentRenewalPrice: (json['commitmentRenewalPrice'] as num).toDouble(),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'RenewalCommitmentInfoIOS',
      'commitmentAutoRenewProductId': commitmentAutoRenewProductId,
      'commitmentAutoRenewStatus': commitmentAutoRenewStatus,
      'commitmentRenewalBillingPlanType': commitmentRenewalBillingPlanType.toJson(),
      'commitmentRenewalDate': commitmentRenewalDate,
      'commitmentRenewalPrice': commitmentRenewalPrice,
    };
  }
}

/// Subscription renewal information from Product.SubscriptionInfo.RenewalInfo
/// https://developer.apple.com/documentation/storekit/product/subscriptioninfo/renewalinfo
class RenewalInfoIOS {
  const RenewalInfoIOS({
    this.autoRenewPreference,
    this.bundleOriginalTransactionId,
    this.bundleProductId,
    this.bundleSubscriptionGroupId,
    this.commitmentInfo,
    this.expirationReason,
    this.gracePeriodExpirationDate,
    this.isInBillingRetry,
    this.jsonRepresentation,
    this.pendingUpgradeProductId,
    this.priceIncreaseStatus,
    this.renewalBillingPlanType,
    this.renewalDate,
    this.renewalOfferId,
    this.renewalOfferType,
    required this.willAutoRenew,
    this.willUnbundle,
  });

  final String? autoRenewPreference;
  /// Original transaction identifier for the bundle used by the next renewal.
  final String? bundleOriginalTransactionId;
  /// Product identifier for the bundle used by the next renewal.
  final String? bundleProductId;
  /// Subscription-group identifier for the bundle used by the next renewal.
  final String? bundleSubscriptionGroupId;
  /// iOS 26.4+ renewal commitment metadata for monthly subscriptions with a
  /// 12-month commitment.
  final RenewalCommitmentInfoIOS? commitmentInfo;
  /// StoreKit's raw integer expiration-reason value represented as a string.
  /// Xcode 27 adds the back-deployed unbundled case. Preserve unknown future values.
  final String? expirationReason;
  /// Grace period expiration date (milliseconds since epoch)
  /// When set, subscription is in grace period (billing issue but still has access)
  final double? gracePeriodExpirationDate;
  /// True if subscription failed to renew due to billing issue and is retrying
  /// StoreKit exposes this directly as RenewalInfo.isInBillingRetry.
  final bool? isInBillingRetry;
  final String? jsonRepresentation;
  /// Product ID that will be used on next renewal (when user upgrades/downgrades)
  /// If set and different from current productId, subscription will change on expiration
  final String? pendingUpgradeProductId;
  /// User's response to subscription price increase
  /// Possible values: "AGREED", "PENDING", null (no price increase)
  final String? priceIncreaseStatus;
  /// iOS 26.4+ billing plan that will renew after the current period.
  final SubscriptionBillingPlanTypeIOS? renewalBillingPlanType;
  /// Expected renewal date (milliseconds since epoch)
  /// For active subscriptions, when the next renewal/charge will occur
  final double? renewalDate;
  /// Offer ID applied to next renewal (promotional offer, subscription offer code, etc.)
  final String? renewalOfferId;
  /// Type of offer applied to next renewal
  /// Possible values: "PROMOTIONAL", "SUBSCRIPTION_OFFER_CODE", "WIN_BACK", etc.
  final String? renewalOfferType;
  final bool willAutoRenew;
  /// Whether this subscription will leave its bundle and renew standalone.
  final bool? willUnbundle;

  factory RenewalInfoIOS.fromJson(Map<String, dynamic> json) {
    return RenewalInfoIOS(
      autoRenewPreference: json['autoRenewPreference'] as String?,
      bundleOriginalTransactionId: json['bundleOriginalTransactionId'] as String?,
      bundleProductId: json['bundleProductId'] as String?,
      bundleSubscriptionGroupId: json['bundleSubscriptionGroupId'] as String?,
      commitmentInfo: json['commitmentInfo'] != null ? RenewalCommitmentInfoIOS.fromJson(json['commitmentInfo'] as Map<String, dynamic>) : null,
      expirationReason: json['expirationReason'] as String?,
      gracePeriodExpirationDate: (json['gracePeriodExpirationDate'] as num?)?.toDouble(),
      isInBillingRetry: json['isInBillingRetry'] as bool?,
      jsonRepresentation: json['jsonRepresentation'] as String?,
      pendingUpgradeProductId: json['pendingUpgradeProductId'] as String?,
      priceIncreaseStatus: json['priceIncreaseStatus'] as String?,
      renewalBillingPlanType: json['renewalBillingPlanType'] != null ? SubscriptionBillingPlanTypeIOS.fromJson(json['renewalBillingPlanType'] as String) : null,
      renewalDate: (json['renewalDate'] as num?)?.toDouble(),
      renewalOfferId: json['renewalOfferId'] as String?,
      renewalOfferType: json['renewalOfferType'] as String?,
      willAutoRenew: json['willAutoRenew'] as bool,
      willUnbundle: json['willUnbundle'] as bool?,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'RenewalInfoIOS',
      'autoRenewPreference': autoRenewPreference,
      'bundleOriginalTransactionId': bundleOriginalTransactionId,
      'bundleProductId': bundleProductId,
      'bundleSubscriptionGroupId': bundleSubscriptionGroupId,
      'commitmentInfo': commitmentInfo?.toJson(),
      'expirationReason': expirationReason,
      'gracePeriodExpirationDate': gracePeriodExpirationDate,
      'isInBillingRetry': isInBillingRetry,
      'jsonRepresentation': jsonRepresentation,
      'pendingUpgradeProductId': pendingUpgradeProductId,
      'priceIncreaseStatus': priceIncreaseStatus,
      'renewalBillingPlanType': renewalBillingPlanType?.toJson(),
      'renewalDate': renewalDate,
      'renewalOfferId': renewalOfferId,
      'renewalOfferType': renewalOfferType,
      'willAutoRenew': willAutoRenew,
      'willUnbundle': willUnbundle,
    };
  }
}

/// Rental details for one-time purchase products that can be rented (Android)
/// Available in Google Play Billing Library 8.0+
class RentalDetailsAndroid {
  const RentalDetailsAndroid({
    this.rentalExpirationPeriod,
    required this.rentalPeriod,
  });

  /// Rental expiration period in ISO 8601 format
  /// Time after rental period ends when user can still extend
  final String? rentalExpirationPeriod;
  /// Rental period in ISO 8601 format (e.g., P7D for 7 days)
  final String rentalPeriod;

  factory RentalDetailsAndroid.fromJson(Map<String, dynamic> json) {
    return RentalDetailsAndroid(
      rentalExpirationPeriod: json['rentalExpirationPeriod'] as String?,
      rentalPeriod: json['rentalPeriod'] as String,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'RentalDetailsAndroid',
      'rentalExpirationPeriod': rentalExpirationPeriod,
      'rentalPeriod': rentalPeriod,
    };
  }
}

abstract class RequestPurchaseResult {
  const RequestPurchaseResult();
}

class RequestPurchaseResultPurchase extends RequestPurchaseResult {
  const RequestPurchaseResultPurchase(this.value);
  final Purchase? value;
}

class RequestPurchaseResultPurchases extends RequestPurchaseResult {
  const RequestPurchaseResultPurchases(this.value);
  final List<Purchase>? value;
}

class RequestVerifyPurchaseWithIapkitResult {
  const RequestVerifyPurchaseWithIapkitResult({
    this.clientPayload,
    this.environment,
    required this.isValid,
    this.productId,
    required this.state,
    required this.store,
    required this.storeId,
  });

  /// Available in OpenIAP 2.4.0 / openiap-apple 2.4.1 / openiap-google 2.4.1.
  /// Public product payload when includeClientPayload was requested, the
  /// Apple or Google receipt is valid, and a payload exists for that product.
  final IapkitProductClientPayload? clientPayload;
  /// Available in OpenIAP 3.2.0 / openiap-apple 3.2.0 / openiap-google 3.3.0.
  /// Purchase environment returned by IAPKit. Apple, Google, Amazon, Stripe, and
  /// Paddle return `Sandbox` or `Production` when it is known; the Microsoft Store
  /// always returns `Production`. Horizon returns `Sandbox` only when this request
  /// set `sandbox`, a label Meta does not confirm. SDKs forward
  /// this string opaquely, including unknown values; apps match a store-verified
  /// environment before fulfillment.
  final String? environment;
  /// True when the purchase is valid and actionable.
  /// Only entitled, pending-acknowledgment, or ready-to-consume return true.
  /// Callers must still match productId and use the platform plus app-owned product
  /// type to choose the fulfillment path. A Microsoft Store subscription returns no
  /// productId: grant the product the request's storeProductId belongs to.
  final bool isValid;
  /// Available in OpenIAP 2.4.0 / openiap-apple 2.4.1 / openiap-google 2.4.1.
  /// Store-verified product identifier when the provider returns one.
  final String? productId;
  /// The current state of the purchase.
  final IapkitPurchaseState state;
  final IapStore store;
  /// Stable store id: apple, play, horizon, amazon, microsoft, stripe, paddle, or a community provider id.
  final String storeId;

  factory RequestVerifyPurchaseWithIapkitResult.fromJson(Map<String, dynamic> json) {
    final store = IapStore.fromJson(json['store'] as String);
    return RequestVerifyPurchaseWithIapkitResult(
      clientPayload: json['clientPayload'] is Map<String, dynamic> ? IapkitProductClientPayload._tryFromJson(json['clientPayload'] as Map<String, dynamic>) : null,
      environment: json['environment'] as String?,
      isValid: json['isValid'] as bool,
      productId: json['productId'] as String?,
      state: IapkitPurchaseState.fromJson(json['state'] as String),
      store: store,
      storeId: _resolveStoreId(store, json['storeId']),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'RequestVerifyPurchaseWithIapkitResult',
      'clientPayload': clientPayload?.toJson(),
      'environment': environment,
      'isValid': isValid,
      'productId': productId,
      'state': state.toJson(),
      'store': store.toJson(),
      'storeId': storeId,
    };
  }
}

/// Store-provider contract shared by the Apple and Android native bindings.
/// coreVersion names the native contract build; clientProtocolVersion names the
/// Client Protocol build. Capabilities use the conformance provider profile ids.
class StoreProviderDescriptor {
  const StoreProviderDescriptor({
    required this.capabilities,
    required this.clientProtocolVersion,
    required this.coreVersion,
    required this.platform,
    required this.storeId,
  });

  final List<String> capabilities;
  final String clientProtocolVersion;
  final String coreVersion;
  final IapPlatform platform;
  final String storeId;

  factory StoreProviderDescriptor.fromJson(Map<String, dynamic> json) {
    return StoreProviderDescriptor(
      capabilities: (json['capabilities'] as List<dynamic>).map((e) => e as String).toList(),
      clientProtocolVersion: json['clientProtocolVersion'] as String,
      coreVersion: json['coreVersion'] as String,
      platform: IapPlatform.fromJson(json['platform'] as String),
      storeId: json['storeId'] as String,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'StoreProviderDescriptor',
      'capabilities': capabilities,
      'clientProtocolVersion': clientProtocolVersion,
      'coreVersion': coreVersion,
      'platform': platform.toJson(),
      'storeId': storeId,
    };
  }
}

class SubscriptionCommitmentInfoIOS {
  const SubscriptionCommitmentInfoIOS({
    required this.displayPrice,
    required this.period,
    required this.price,
  });

  final String displayPrice;
  final SubscriptionPeriodValueIOS period;
  final double price;

  factory SubscriptionCommitmentInfoIOS.fromJson(Map<String, dynamic> json) {
    return SubscriptionCommitmentInfoIOS(
      displayPrice: json['displayPrice'] as String,
      period: SubscriptionPeriodValueIOS.fromJson(json['period'] as Map<String, dynamic>),
      price: (json['price'] as num).toDouble(),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'SubscriptionCommitmentInfoIOS',
      'displayPrice': displayPrice,
      'period': period.toJson(),
      'price': price,
    };
  }
}

/// Standardized subscription discount/promotional offer.
/// Provides a unified interface for subscription offers across iOS and Android.
///
/// Both platforms support subscription offers with different implementations:
/// - iOS: Introductory offers, promotional offers with server-side signatures
/// - Android: Offer tokens with pricing phases
///
/// @see https://openiap.dev/docs/types/subscription-offer
class SubscriptionOffer {
  const SubscriptionOffer({
    this.basePlanIdAndroid,
    this.currency,
    required this.displayPrice,
    required this.id,
    this.installmentPlanDetailsAndroid,
    this.keyIdentifierIOS,
    this.localizedPriceIOS,
    this.nonceIOS,
    this.numberOfPeriodsIOS,
    this.offerTagsAndroid,
    this.offerTokenAndroid,
    this.paymentMode,
    this.period,
    this.periodCount,
    required this.price,
    this.pricingPhasesAndroid,
    this.signatureIOS,
    this.timestampIOS,
    required this.type,
  });

  /// [Android] Base plan identifier.
  /// Identifies which base plan this offer belongs to.
  final String? basePlanIdAndroid;
  /// Currency code (ISO 4217, e.g., "USD")
  final String? currency;
  /// Formatted display price string (e.g., "$9.99/month")
  final String displayPrice;
  /// Unique identifier for the offer.
  /// - iOS: Discount identifier from App Store Connect
  /// - Android: offerId from the Google Play subscription offer
  final String id;
  /// [Android] Installment plan details for this subscription offer.
  /// Only set for installment subscription plans; null for non-installment plans.
  /// Available in Google Play Billing Library 7.0+
  final InstallmentPlanDetailsAndroid? installmentPlanDetailsAndroid;
  /// [iOS] Key identifier for signature validation.
  /// Used with server-side signature generation for promotional offers.
  final String? keyIdentifierIOS;
  /// [iOS] Localized price string.
  final String? localizedPriceIOS;
  /// [iOS] Cryptographic nonce (UUID) for signature validation.
  /// Must be generated server-side for each purchase attempt.
  final String? nonceIOS;
  /// [iOS] Number of billing periods for this discount.
  final int? numberOfPeriodsIOS;
  /// [Android] List of tags associated with this offer.
  final List<String>? offerTagsAndroid;
  /// [Android] Offer token required for purchase.
  /// Must be passed to requestPurchase() when purchasing with this offer.
  final String? offerTokenAndroid;
  /// Payment mode during the offer period
  final PaymentMode? paymentMode;
  /// Subscription period for this offer
  final SubscriptionPeriod? period;
  /// Number of periods the offer applies
  final int? periodCount;
  /// Numeric price value
  final double price;
  /// [Android] Pricing phases for this subscription offer.
  /// Contains detailed pricing information for each phase (trial, intro, regular).
  final PricingPhasesAndroid? pricingPhasesAndroid;
  /// [iOS] Server-generated signature for promotional offer validation.
  /// Required when applying promotional offers on iOS.
  final String? signatureIOS;
  /// [iOS] Timestamp when the signature was generated.
  /// Used for signature validation.
  final double? timestampIOS;
  /// Type of subscription offer (Introductory or Promotional)
  final DiscountOfferType type;

  factory SubscriptionOffer.fromJson(Map<String, dynamic> json) {
    return SubscriptionOffer(
      basePlanIdAndroid: json['basePlanIdAndroid'] as String?,
      currency: json['currency'] as String?,
      displayPrice: json['displayPrice'] as String,
      id: json['id'] as String,
      installmentPlanDetailsAndroid: json['installmentPlanDetailsAndroid'] != null ? InstallmentPlanDetailsAndroid.fromJson(json['installmentPlanDetailsAndroid'] as Map<String, dynamic>) : null,
      keyIdentifierIOS: json['keyIdentifierIOS'] as String?,
      localizedPriceIOS: json['localizedPriceIOS'] as String?,
      nonceIOS: json['nonceIOS'] as String?,
      numberOfPeriodsIOS: json['numberOfPeriodsIOS'] as int?,
      offerTagsAndroid: (json['offerTagsAndroid'] as List<dynamic>?) == null ? null : (json['offerTagsAndroid'] as List<dynamic>?)!.map((e) => e as String).toList(),
      offerTokenAndroid: json['offerTokenAndroid'] as String?,
      paymentMode: json['paymentMode'] != null ? PaymentMode.fromJson(json['paymentMode'] as String) : null,
      period: json['period'] != null ? SubscriptionPeriod.fromJson(json['period'] as Map<String, dynamic>) : null,
      periodCount: json['periodCount'] as int?,
      price: (json['price'] as num).toDouble(),
      pricingPhasesAndroid: json['pricingPhasesAndroid'] != null ? PricingPhasesAndroid.fromJson(json['pricingPhasesAndroid'] as Map<String, dynamic>) : null,
      signatureIOS: json['signatureIOS'] as String?,
      timestampIOS: (json['timestampIOS'] as num?)?.toDouble(),
      type: DiscountOfferType.fromJson(json['type'] as String),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'SubscriptionOffer',
      'basePlanIdAndroid': basePlanIdAndroid,
      'currency': currency,
      'displayPrice': displayPrice,
      'id': id,
      'installmentPlanDetailsAndroid': installmentPlanDetailsAndroid?.toJson(),
      'keyIdentifierIOS': keyIdentifierIOS,
      'localizedPriceIOS': localizedPriceIOS,
      'nonceIOS': nonceIOS,
      'numberOfPeriodsIOS': numberOfPeriodsIOS,
      'offerTagsAndroid': offerTagsAndroid,
      'offerTokenAndroid': offerTokenAndroid,
      'paymentMode': paymentMode?.toJson(),
      'period': period?.toJson(),
      'periodCount': periodCount,
      'price': price,
      'pricingPhasesAndroid': pricingPhasesAndroid?.toJson(),
      'signatureIOS': signatureIOS,
      'timestampIOS': timestampIOS,
      'type': type.toJson(),
    };
  }
}

/// Subscription period value combining unit and count.
class SubscriptionPeriod {
  const SubscriptionPeriod({
    required this.unit,
    required this.value,
  });

  /// The period unit (day, week, month, year)
  final SubscriptionPeriodUnit unit;
  /// The number of units (e.g., 1 for monthly, 3 for quarterly)
  final int value;

  factory SubscriptionPeriod.fromJson(Map<String, dynamic> json) {
    return SubscriptionPeriod(
      unit: SubscriptionPeriodUnit.fromJson(json['unit'] as String),
      value: json['value'] as int,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'SubscriptionPeriod',
      'unit': unit.toJson(),
      'value': value,
    };
  }
}

class SubscriptionPeriodValueIOS {
  const SubscriptionPeriodValueIOS({
    required this.unit,
    required this.value,
  });

  final SubscriptionPeriodIOS unit;
  final int value;

  factory SubscriptionPeriodValueIOS.fromJson(Map<String, dynamic> json) {
    return SubscriptionPeriodValueIOS(
      unit: SubscriptionPeriodIOS.fromJson(json['unit'] as String),
      value: json['value'] as int,
    );
  }

  static SubscriptionPeriodValueIOS? _tryFromJson(Map<String, dynamic> json) {
    try {
      return SubscriptionPeriodValueIOS.fromJson(json);
    } on ArgumentError {
      return null;
    } on TypeError {
      return null;
    }
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'SubscriptionPeriodValueIOS',
      'unit': unit.toJson(),
      'value': value,
    };
  }
}

class SubscriptionPricingTermsIOS {
  const SubscriptionPricingTermsIOS({
    required this.billingDisplayPrice,
    required this.billingPeriod,
    required this.billingPlanType,
    required this.billingPrice,
    required this.commitmentInfo,
    this.subscriptionOffers,
  });

  final String billingDisplayPrice;
  final SubscriptionPeriodValueIOS billingPeriod;
  final SubscriptionBillingPlanTypeIOS billingPlanType;
  final double billingPrice;
  final SubscriptionCommitmentInfoIOS commitmentInfo;
  final List<SubscriptionOffer>? subscriptionOffers;

  factory SubscriptionPricingTermsIOS.fromJson(Map<String, dynamic> json) {
    return SubscriptionPricingTermsIOS(
      billingDisplayPrice: json['billingDisplayPrice'] as String,
      billingPeriod: SubscriptionPeriodValueIOS.fromJson(json['billingPeriod'] as Map<String, dynamic>),
      billingPlanType: SubscriptionBillingPlanTypeIOS.fromJson(json['billingPlanType'] as String),
      billingPrice: (json['billingPrice'] as num).toDouble(),
      commitmentInfo: SubscriptionCommitmentInfoIOS.fromJson(json['commitmentInfo'] as Map<String, dynamic>),
      subscriptionOffers: (json['subscriptionOffers'] as List<dynamic>?) == null ? null : (json['subscriptionOffers'] as List<dynamic>?)!.map((e) => SubscriptionOffer.fromJson(e as Map<String, dynamic>)).toList(),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'SubscriptionPricingTermsIOS',
      'billingDisplayPrice': billingDisplayPrice,
      'billingPeriod': billingPeriod.toJson(),
      'billingPlanType': billingPlanType.toJson(),
      'billingPrice': billingPrice,
      'commitmentInfo': commitmentInfo.toJson(),
      'subscriptionOffers': subscriptionOffers == null ? null : subscriptionOffers!.map((e) => e.toJson()).toList(),
    };
  }
}

class SubscriptionStatusIOS {
  const SubscriptionStatusIOS({
    this.renewalInfo,
    required this.state,
  });

  final RenewalInfoIOS? renewalInfo;
  final String state;

  factory SubscriptionStatusIOS.fromJson(Map<String, dynamic> json) {
    return SubscriptionStatusIOS(
      renewalInfo: json['renewalInfo'] != null ? RenewalInfoIOS.fromJson(json['renewalInfo'] as Map<String, dynamic>) : null,
      state: json['state'] as String,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'SubscriptionStatusIOS',
      'renewalInfo': renewalInfo?.toJson(),
      'state': state,
    };
  }
}

class TransactionCommitmentInfoIOS {
  const TransactionCommitmentInfoIOS({
    required this.billingPeriodNumber,
    required this.commitmentExpiresDate,
    required this.commitmentPrice,
    required this.totalBillingPeriods,
  });

  final int billingPeriodNumber;
  final double commitmentExpiresDate;
  final double commitmentPrice;
  final int totalBillingPeriods;

  factory TransactionCommitmentInfoIOS.fromJson(Map<String, dynamic> json) {
    return TransactionCommitmentInfoIOS(
      billingPeriodNumber: json['billingPeriodNumber'] as int,
      commitmentExpiresDate: (json['commitmentExpiresDate'] as num).toDouble(),
      commitmentPrice: (json['commitmentPrice'] as num).toDouble(),
      totalBillingPeriods: json['totalBillingPeriods'] as int,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'TransactionCommitmentInfoIOS',
      'billingPeriodNumber': billingPeriodNumber,
      'commitmentExpiresDate': commitmentExpiresDate,
      'commitmentPrice': commitmentPrice,
      'totalBillingPeriods': totalBillingPeriods,
    };
  }
}

/// User Choice Billing event details (Android)
/// Fired when a user selects alternative billing in the User Choice Billing dialog
class UserChoiceBillingDetails {
  const UserChoiceBillingDetails({
    required this.externalTransactionToken,
    this.originalExternalTransactionId,
    this.productDetailsAndroid,
    required this.products,
  });

  /// Token that must be reported to Google Play within 24 hours
  final String externalTransactionToken;
  /// External transaction ID of the originating subscription when the user is
  /// upgrading or downgrading a developer-billed subscription. Available in
  /// OpenIAP 2.3.0 / openiap-google 2.3.1 (requires Play Billing 9.1+).
  final String? originalExternalTransactionId;
  /// Structured product details selected in the user-choice flow, including the
  /// product type and offer token. Legacy payloads may omit this field; use
  /// products as the product-ID fallback. Available in OpenIAP 2.3.0 /
  /// openiap-google 2.3.1 (requires Play Billing 9.1+).
  final List<DeveloperProvidedBillingProductAndroid>? productDetailsAndroid;
  /// List of product IDs selected by the user
  final List<String> products;

  factory UserChoiceBillingDetails.fromJson(Map<String, dynamic> json) {
    return UserChoiceBillingDetails(
      externalTransactionToken: json['externalTransactionToken'] as String,
      originalExternalTransactionId: json['originalExternalTransactionId'] as String?,
      productDetailsAndroid: (json['productDetailsAndroid'] as List<dynamic>?) == null ? null : (json['productDetailsAndroid'] as List<dynamic>?)!.map((e) => DeveloperProvidedBillingProductAndroid.fromJson(e as Map<String, dynamic>)).toList(),
      products: (json['products'] as List<dynamic>).map((e) => e as String).toList(),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'UserChoiceBillingDetails',
      'externalTransactionToken': externalTransactionToken,
      'originalExternalTransactionId': originalExternalTransactionId,
      'productDetailsAndroid': productDetailsAndroid == null ? null : productDetailsAndroid!.map((e) => e.toJson()).toList(),
      'products': products,
    };
  }
}

/// Valid time window for when an offer is available (Android)
/// Available in Google Play Billing Library 8.0+
class ValidTimeWindowAndroid {
  const ValidTimeWindowAndroid({
    required this.endTimeMillis,
    required this.startTimeMillis,
  });

  /// End time in milliseconds since epoch
  final String endTimeMillis;
  /// Start time in milliseconds since epoch
  final String startTimeMillis;

  factory ValidTimeWindowAndroid.fromJson(Map<String, dynamic> json) {
    return ValidTimeWindowAndroid(
      endTimeMillis: json['endTimeMillis'] as String,
      startTimeMillis: json['startTimeMillis'] as String,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'ValidTimeWindowAndroid',
      'endTimeMillis': endTimeMillis,
      'startTimeMillis': startTimeMillis,
    };
  }
}

class VerifyPurchaseResultAndroid extends VerifyPurchaseResult implements VerifyPurchaseResultCommon {
  const VerifyPurchaseResultAndroid({
    required this.autoRenewing,
    required this.betaProduct,
    this.cancelDate,
    this.cancelReason,
    this.deferredDate,
    this.deferredSku,
    required this.freeTrialEndDate,
    required this.gracePeriodEndDate,
    required this.isValid,
    required this.parentProductId,
    required this.productId,
    required this.productType,
    required this.purchaseDate,
    required this.quantity,
    required this.receiptId,
    required this.renewalDate,
    required this.term,
    required this.termSku,
    required this.testTransaction,
  });

  final bool autoRenewing;
  final bool betaProduct;
  final double? cancelDate;
  final String? cancelReason;
  final double? deferredDate;
  final String? deferredSku;
  final double freeTrialEndDate;
  final double gracePeriodEndDate;
  /// Whether the purchase is valid. Uniform across every VerifyPurchaseResult
  /// variant so callers can gate entitlement without inspecting the concrete type.
  final bool isValid;
  final String parentProductId;
  final String productId;
  final String productType;
  final double purchaseDate;
  final int quantity;
  final String receiptId;
  final double renewalDate;
  final String term;
  final String termSku;
  final bool testTransaction;

  factory VerifyPurchaseResultAndroid.fromJson(Map<String, dynamic> json) {
    return VerifyPurchaseResultAndroid(
      autoRenewing: json['autoRenewing'] as bool,
      betaProduct: json['betaProduct'] as bool,
      cancelDate: (json['cancelDate'] as num?)?.toDouble(),
      cancelReason: json['cancelReason'] as String?,
      deferredDate: (json['deferredDate'] as num?)?.toDouble(),
      deferredSku: json['deferredSku'] as String?,
      freeTrialEndDate: (json['freeTrialEndDate'] as num).toDouble(),
      gracePeriodEndDate: (json['gracePeriodEndDate'] as num).toDouble(),
      isValid: json['isValid'] as bool,
      parentProductId: json['parentProductId'] as String,
      productId: json['productId'] as String,
      productType: json['productType'] as String,
      purchaseDate: (json['purchaseDate'] as num).toDouble(),
      quantity: json['quantity'] as int,
      receiptId: json['receiptId'] as String,
      renewalDate: (json['renewalDate'] as num).toDouble(),
      term: json['term'] as String,
      termSku: json['termSku'] as String,
      testTransaction: json['testTransaction'] as bool,
    );
  }

  @override
  Map<String, dynamic> toJson() {
    return {
      '__typename': 'VerifyPurchaseResultAndroid',
      'autoRenewing': autoRenewing,
      'betaProduct': betaProduct,
      'cancelDate': cancelDate,
      'cancelReason': cancelReason,
      'deferredDate': deferredDate,
      'deferredSku': deferredSku,
      'freeTrialEndDate': freeTrialEndDate,
      'gracePeriodEndDate': gracePeriodEndDate,
      'isValid': isValid,
      'parentProductId': parentProductId,
      'productId': productId,
      'productType': productType,
      'purchaseDate': purchaseDate,
      'quantity': quantity,
      'receiptId': receiptId,
      'renewalDate': renewalDate,
      'term': term,
      'termSku': termSku,
      'testTransaction': testTransaction,
    };
  }
}

/// Result from Meta Horizon verify_entitlement API.
/// Returns verification status and grant time for the entitlement.
class VerifyPurchaseResultHorizon extends VerifyPurchaseResult implements VerifyPurchaseResultCommon {
  const VerifyPurchaseResultHorizon({
    this.grantTime,
    required this.isValid,
  });

  /// Unix timestamp (seconds) when the entitlement was granted.
  final double? grantTime;
  /// Whether the purchase is valid. Uniform across every VerifyPurchaseResult
  /// variant so callers can gate entitlement without inspecting the concrete type.
  final bool isValid;

  factory VerifyPurchaseResultHorizon.fromJson(Map<String, dynamic> json) {
    return VerifyPurchaseResultHorizon(
      grantTime: (json['grantTime'] as num?)?.toDouble(),
      isValid: json['isValid'] as bool,
    );
  }

  @override
  Map<String, dynamic> toJson() {
    return {
      '__typename': 'VerifyPurchaseResultHorizon',
      'grantTime': grantTime,
      'isValid': isValid,
    };
  }
}

class VerifyPurchaseResultIOS extends VerifyPurchaseResult implements VerifyPurchaseResultCommon {
  const VerifyPurchaseResultIOS({
    required this.isValid,
    required this.jwsRepresentation,
    this.latestTransaction,
    required this.receiptData,
  });

  /// Whether the receipt is valid
  final bool isValid;
  /// JWS representation
  final String jwsRepresentation;
  /// Latest transaction if available
  final Purchase? latestTransaction;
  /// Receipt data string
  final String receiptData;

  factory VerifyPurchaseResultIOS.fromJson(Map<String, dynamic> json) {
    return VerifyPurchaseResultIOS(
      isValid: json['isValid'] as bool,
      jwsRepresentation: json['jwsRepresentation'] as String,
      latestTransaction: json['latestTransaction'] != null ? Purchase.fromJson(json['latestTransaction'] as Map<String, dynamic>) : null,
      receiptData: json['receiptData'] as String,
    );
  }

  @override
  Map<String, dynamic> toJson() {
    return {
      '__typename': 'VerifyPurchaseResultIOS',
      'isValid': isValid,
      'jwsRepresentation': jwsRepresentation,
      'latestTransaction': latestTransaction?.toJson(),
      'receiptData': receiptData,
    };
  }
}

class VerifyPurchaseWithProviderError {
  const VerifyPurchaseWithProviderError({
    this.code,
    required this.message,
  });

  final String? code;
  final String message;

  factory VerifyPurchaseWithProviderError.fromJson(Map<String, dynamic> json) {
    return VerifyPurchaseWithProviderError(
      code: json['code'] as String?,
      message: json['message'] as String,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'VerifyPurchaseWithProviderError',
      'code': code,
      'message': message,
    };
  }
}

class VerifyPurchaseWithProviderResult {
  const VerifyPurchaseWithProviderResult({
    this.errors,
    this.iapkit,
    required this.provider,
  });

  /// Error details if verification failed
  final List<VerifyPurchaseWithProviderError>? errors;
  /// IAPKit verification result
  final RequestVerifyPurchaseWithIapkitResult? iapkit;
  final PurchaseVerificationProvider provider;

  factory VerifyPurchaseWithProviderResult.fromJson(Map<String, dynamic> json) {
    return VerifyPurchaseWithProviderResult(
      errors: (json['errors'] as List<dynamic>?) == null ? null : (json['errors'] as List<dynamic>?)!.map((e) => VerifyPurchaseWithProviderError.fromJson(e as Map<String, dynamic>)).toList(),
      iapkit: json['iapkit'] != null ? RequestVerifyPurchaseWithIapkitResult.fromJson(json['iapkit'] as Map<String, dynamic>) : null,
      provider: PurchaseVerificationProvider.fromJson(json['provider'] as String),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '__typename': 'VerifyPurchaseWithProviderResult',
      'errors': errors == null ? null : errors!.map((e) => e.toJson()).toList(),
      'iapkit': iapkit?.toJson(),
      'provider': provider.toJson(),
    };
  }
}

typedef VoidResult = void;

// MARK: - Input Objects

class AndroidSubscriptionOfferInput {
  const AndroidSubscriptionOfferInput({
    required this.offerToken,
    required this.sku,
  });

  /// Offer token
  final String offerToken;
  /// Product SKU
  final String sku;

  factory AndroidSubscriptionOfferInput.fromJson(Map<String, dynamic> json) {
    return AndroidSubscriptionOfferInput(
      offerToken: json['offerToken'] as String,
      sku: json['sku'] as String,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'offerToken': offerToken,
      'sku': sku,
    };
  }
}

/// Parameters for showing a billing program information dialog (Android)
/// Available in OpenIAP 2.1.0 / openiap-google 2.3.0 (requires Play Billing 9.1.0+).
class BillingProgramInformationDialogParamsAndroid {
  const BillingProgramInformationDialogParamsAndroid({
    this.billingProgram = BillingProgramAndroid.BillingChoice,
    required this.externalTransactionToken,
  });

  /// Billing program. Currently only BILLING_CHOICE is supported.
  final BillingProgramAndroid billingProgram;
  /// External transaction token returned by the Billing Choice reporting-details flow.
  final String externalTransactionToken;

  factory BillingProgramInformationDialogParamsAndroid.fromJson(Map<String, dynamic> json) {
    return BillingProgramInformationDialogParamsAndroid(
      billingProgram: json['billingProgram'] != null ? BillingProgramAndroid.fromJsonStrict(json['billingProgram'] as String) : BillingProgramAndroid.BillingChoice,
      externalTransactionToken: json['externalTransactionToken'] as String,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'billingProgram': billingProgram.toJson(),
      'externalTransactionToken': externalTransactionToken,
    };
  }
}

class DeepLinkOptions {
  const DeepLinkOptions({
    this.packageNameAndroid,
    this.skuAndroid,
  });

  /// Android package name to target (required on Android)
  final String? packageNameAndroid;
  /// Android SKU to open (required on Android)
  final String? skuAndroid;

  factory DeepLinkOptions.fromJson(Map<String, dynamic> json) {
    return DeepLinkOptions(
      packageNameAndroid: json['packageNameAndroid'] as String?,
      skuAndroid: json['skuAndroid'] as String?,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'packageNameAndroid': packageNameAndroid,
      'skuAndroid': skuAndroid,
    };
  }
}

/// Parameters for a developer billing option in a purchase flow (Android).
/// Used with BillingFlowParams for external payments (8.3.0+) and Billing Choice
/// (OpenIAP 2.1.0 / openiap-google 2.3.0; requires Play Billing 9.1.0+).
/// Only billingProgram is required; link fields are used when the selected program
/// links outside the app.
class DeveloperBillingOptionParamsAndroid {
  const DeveloperBillingOptionParamsAndroid({
    required this.billingProgram,
    this.externalTransactionToken,
    this.launchMode,
    this.linkUri,
  });

  /// The billing program. Use EXTERNAL_PAYMENTS or BILLING_CHOICE.
  final BillingProgramAndroid billingProgram;
  /// A pre-generated external transaction token for a Billing Choice external-link
  /// flow. Omit it when Google Play should provide the token in the callback.
  final String? externalTransactionToken;
  /// The launch mode for the external payment link.
  /// Required only when the selected billing program links outside the app.
  final DeveloperBillingLaunchModeAndroid? launchMode;
  /// The URI where the external payment will be processed.
  /// Required only when the selected billing program links outside the app.
  final String? linkUri;

  factory DeveloperBillingOptionParamsAndroid.fromJson(Map<String, dynamic> json) {
    return DeveloperBillingOptionParamsAndroid(
      billingProgram: BillingProgramAndroid.fromJsonStrict(json['billingProgram'] as String),
      externalTransactionToken: json['externalTransactionToken'] as String?,
      launchMode: json['launchMode'] != null ? DeveloperBillingLaunchModeAndroid.fromJsonStrict(json['launchMode'] as String) : null,
      linkUri: json['linkUri'] as String?,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'billingProgram': billingProgram.toJson(),
      'externalTransactionToken': externalTransactionToken,
      'launchMode': launchMode?.toJson(),
      'linkUri': linkUri,
    };
  }
}

class DiscountOfferInputIOS {
  const DiscountOfferInputIOS({
    required this.identifier,
    required this.keyIdentifier,
    required this.nonce,
    required this.signature,
    required this.timestamp,
  });

  /// Discount identifier
  final String identifier;
  /// Key identifier for validation
  final String keyIdentifier;
  /// Cryptographic nonce
  final String nonce;
  /// Signature for validation
  final String signature;
  /// Timestamp of discount offer
  final double timestamp;

  factory DiscountOfferInputIOS.fromJson(Map<String, dynamic> json) {
    return DiscountOfferInputIOS(
      identifier: json['identifier'] as String,
      keyIdentifier: json['keyIdentifier'] as String,
      nonce: json['nonce'] as String,
      signature: json['signature'] as String,
      timestamp: (json['timestamp'] as num).toDouble(),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'identifier': identifier,
      'keyIdentifier': keyIdentifier,
      'nonce': nonce,
      'signature': signature,
      'timestamp': timestamp,
    };
  }
}

/// Apple options for openExternalPurchaseLink.
/// Available in Client Protocol 1.5.0 / openiap-apple 4.2.0.
class ExternalPurchaseLinkIosProps {
  const ExternalPurchaseLinkIosProps({
    this.tokenType,
  });

  /// ExternalPurchaseCustomLink token type on iOS 18.1+. Defaults to Acquisition;
  /// use LinkOut in Japan and Brazil. Ignored on iOS 17.4 to 18.0, where the
  /// notice sheet returns the token.
  final ExternalPurchaseCustomLinkTokenTypeIOS? tokenType;

  factory ExternalPurchaseLinkIosProps.fromJson(Map<String, dynamic> json) {
    return ExternalPurchaseLinkIosProps(
      tokenType: json['tokenType'] != null ? ExternalPurchaseCustomLinkTokenTypeIOS.fromJsonStrict(json['tokenType'] as String) : null,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'tokenType': tokenType?.toJson(),
    };
  }
}

/// Request for openExternalPurchaseLink.
/// On Google Play the link opens as LINK_TO_DIGITAL_CONTENT_OFFER. For another
/// link type, such as LINK_TO_APP_DOWNLOAD, call launchExternalLinkAndroid with
/// the external-offer billing program instead.
/// Available in Client Protocol 1.5.0 / openiap-apple 4.2.0 / openiap-google 4.2.0.
class ExternalPurchaseLinkRequest {
  const ExternalPurchaseLinkRequest({
    this.apple,
    required this.url,
  });

  /// Apple-specific options
  final ExternalPurchaseLinkIosProps? apple;
  /// External purchase URL. On iOS 17.4 to 18.0 it must match the
  /// SKExternalPurchase link in Info.plist.
  final String url;

  factory ExternalPurchaseLinkRequest.fromJson(Map<String, dynamic> json) {
    return ExternalPurchaseLinkRequest(
      apple: json['apple'] != null ? ExternalPurchaseLinkIosProps.fromJson(json['apple'] as Map<String, dynamic>) : null,
      url: json['url'] as String,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'apple': apple?.toJson(),
      'url': url,
    };
  }
}

/// Parameters for fetching Billing Choice display information (Android)
/// Available in OpenIAP 2.1.0 / openiap-google 2.3.0 (requires Play Billing 9.1.0+).
class GetBillingChoiceInfoParamsAndroid {
  const GetBillingChoiceInfoParamsAndroid({
    this.billingProgram = BillingProgramAndroid.BillingChoice,
    this.playBillingChoiceImageLayout = BillingChoiceImageLayoutAndroid.RectangularFourByOne,
    this.userLocale,
  });

  /// Billing program. Currently only BILLING_CHOICE is supported.
  final BillingProgramAndroid billingProgram;
  /// Desired Play Billing choice image layout.
  final BillingChoiceImageLayoutAndroid playBillingChoiceImageLayout;
  /// BCP 47 locale tag. If omitted, Play Billing uses the user's default locale.
  final String? userLocale;

  factory GetBillingChoiceInfoParamsAndroid.fromJson(Map<String, dynamic> json) {
    return GetBillingChoiceInfoParamsAndroid(
      billingProgram: json['billingProgram'] != null ? BillingProgramAndroid.fromJsonStrict(json['billingProgram'] as String) : BillingProgramAndroid.BillingChoice,
      playBillingChoiceImageLayout: json['playBillingChoiceImageLayout'] != null ? BillingChoiceImageLayoutAndroid.fromJsonStrict(json['playBillingChoiceImageLayout'] as String) : BillingChoiceImageLayoutAndroid.RectangularFourByOne,
      userLocale: json['userLocale'] as String?,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'billingProgram': billingProgram.toJson(),
      'playBillingChoiceImageLayout': playBillingChoiceImageLayout.toJson(),
      'userLocale': userLocale,
    };
  }
}

/// Parameters for showing Play billing in-app messages (Android)
/// Available in OpenIAP 2.1.0 / openiap-google 2.3.0
/// (upstream API available since Play Billing 4.1.0).
class InAppMessageParamsAndroid {
  const InAppMessageParamsAndroid({
    this.categories = const [InAppMessageCategoryAndroid.Transactional],
  });

  /// In-app message categories to show. Defaults to transactional messages.
  final List<InAppMessageCategoryAndroid>? categories;

  factory InAppMessageParamsAndroid.fromJson(Map<String, dynamic> json) {
    return InAppMessageParamsAndroid(
      categories: (json['categories'] as List<dynamic>?) == null ? const [InAppMessageCategoryAndroid.Transactional] : (json['categories'] as List<dynamic>?)!.map((e) => InAppMessageCategoryAndroid.fromJsonStrict(e as String)).toList(),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'categories': categories == null ? null : categories!.map((e) => e.toJson()).toList(),
    };
  }
}

/// Connection initialization configuration
class InitConnectionConfig {
  const InitConnectionConfig({
    this.billingChoiceScreenTypeAndroid = BillingChoiceScreenTypeAndroid.GoogleRendered,
    this.enableBillingProgramAndroid,
  });

  /// Billing Choice renderer configured in Play Console. Available in OpenIAP
  /// 2.1.0 / openiap-google 2.3.0 (requires Play Billing 9.1.0+).
  /// GOOGLE_RENDERED registers the developer-provided billing listener so OpenIAP
  /// can emit the selection event. DEVELOPER_RENDERED omits that listener so the
  /// app can render its own choice screen and use the reporting/dialog/link APIs.
  /// Must match choiceScreenType returned by isBillingProgramAvailableAndroid.
  /// Defaults to GOOGLE_RENDERED.
  final BillingChoiceScreenTypeAndroid? billingChoiceScreenTypeAndroid;
  /// Enable a specific billing program for Android (7.0+)
  /// When set, enables the specified billing program for external transactions.
  /// - USER_CHOICE_BILLING: User can select between Google Play or alternative (7.0+)
  /// - EXTERNAL_CONTENT_LINK: Link to external content (introduced in 8.2.0; use 8.2.1+)
  /// - EXTERNAL_OFFER: External offers for digital content (introduced in 8.2.0; use 8.2.1+)
  /// - EXTERNAL_PAYMENTS: Developer provided billing, Japan only (8.3.0+)
  /// - BILLING_CHOICE: Google-rendered or developer-rendered billing choice
  ///   (OpenIAP 2.1.0 / openiap-google 2.3.0; requires Play Billing 9.1.0+)
  /// - ALTERNATIVE_BILLING_ONLY: Exclusive Google Play connection for in-app alternative billing
  final BillingProgramAndroid? enableBillingProgramAndroid;

  factory InitConnectionConfig.fromJson(Map<String, dynamic> json) {
    return InitConnectionConfig(
      billingChoiceScreenTypeAndroid: json['billingChoiceScreenTypeAndroid'] != null ? BillingChoiceScreenTypeAndroid.fromJsonStrict(json['billingChoiceScreenTypeAndroid'] as String) : BillingChoiceScreenTypeAndroid.GoogleRendered,
      enableBillingProgramAndroid: json['enableBillingProgramAndroid'] != null ? BillingProgramAndroid.fromJsonStrict(json['enableBillingProgramAndroid'] as String) : null,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'billingChoiceScreenTypeAndroid': billingChoiceScreenTypeAndroid?.toJson(),
      'enableBillingProgramAndroid': enableBillingProgramAndroid?.toJson(),
    };
  }
}

/// Parameters for launching an external link (Android)
/// Used with launchExternalLink to initiate external offer, app install, or
/// developer-rendered Billing Choice flows
/// Available in Google Play Billing Library 8.2.0+
class LaunchExternalLinkParamsAndroid {
  const LaunchExternalLinkParamsAndroid({
    required this.billingProgram,
    this.externalTransactionToken,
    required this.launchMode,
    required this.linkType,
    required this.linkUri,
  });

  /// The billing program (EXTERNAL_CONTENT_LINK, EXTERNAL_OFFER, or BILLING_CHOICE)
  final BillingProgramAndroid billingProgram;
  /// External transaction token for a developer-rendered Billing Choice external-link
  /// flow. Available in OpenIAP 2.1.0 / openiap-google 2.3.0
  /// (requires Play Billing 9.1.0+). Generate it with createBillingProgramReportingDetailsAndroid.
  final String? externalTransactionToken;
  /// The external link launch mode
  final ExternalLinkLaunchModeAndroid launchMode;
  /// The type of the external link
  final ExternalLinkTypeAndroid linkType;
  /// The URI where the content will be accessed from
  final String linkUri;

  factory LaunchExternalLinkParamsAndroid.fromJson(Map<String, dynamic> json) {
    return LaunchExternalLinkParamsAndroid(
      billingProgram: BillingProgramAndroid.fromJsonStrict(json['billingProgram'] as String),
      externalTransactionToken: json['externalTransactionToken'] as String?,
      launchMode: ExternalLinkLaunchModeAndroid.fromJsonStrict(json['launchMode'] as String),
      linkType: ExternalLinkTypeAndroid.fromJsonStrict(json['linkType'] as String),
      linkUri: json['linkUri'] as String,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'billingProgram': billingProgram.toJson(),
      'externalTransactionToken': externalTransactionToken,
      'launchMode': launchMode.toJson(),
      'linkType': linkType.toJson(),
      'linkUri': linkUri,
    };
  }
}

/// Standard Play Integrity request bound to a backend challenge.
class PlayIntegrityParamsAndroid {
  const PlayIntegrityParamsAndroid({
    required this.cloudProjectNumber,
    required this.requestHash,
  });

  /// Google Cloud project number as decimal text, not the project ID.
  final String cloudProjectNumber;
  /// Hash of the server challenge and request data; at most 500 UTF-8 bytes.
  final String requestHash;

  factory PlayIntegrityParamsAndroid.fromJson(Map<String, dynamic> json) {
    return PlayIntegrityParamsAndroid(
      cloudProjectNumber: json['cloudProjectNumber'] as String,
      requestHash: json['requestHash'] as String,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'cloudProjectNumber': cloudProjectNumber,
      'requestHash': requestHash,
    };
  }
}

class ProductRequest {
  const ProductRequest({
    required this.skus,
    this.type = ProductQueryType.InApp,
  });

  final List<String> skus;
  final ProductQueryType? type;

  factory ProductRequest.fromJson(Map<String, dynamic> json) {
    return ProductRequest(
      skus: (json['skus'] as List<dynamic>).map((e) => e as String).toList(),
      type: json['type'] != null ? ProductQueryType.fromJsonStrict(json['type'] as String) : ProductQueryType.InApp,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'skus': skus,
      'type': type?.toJson(),
    };
  }
}

/// JWS promotional offer input for iOS 15+ (StoreKit 2, WWDC 2025).
/// New signature format using compact JWS string for promotional offers.
/// This provides a simpler alternative to the legacy signature-based promotional offers.
/// Back-deployed to iOS 15.
class PromotionalOfferJWSInputIOS {
  const PromotionalOfferJWSInputIOS({
    required this.jws,
    required this.offerId,
  });

  /// Compact JWS string signed by your server.
  /// The JWS should contain the promotional offer signature data.
  /// Format: header.payload.signature (base64url encoded)
  final String jws;
  /// The promotional offer identifier from App Store Connect
  final String offerId;

  factory PromotionalOfferJWSInputIOS.fromJson(Map<String, dynamic> json) {
    return PromotionalOfferJWSInputIOS(
      jws: json['jws'] as String,
      offerId: json['offerId'] as String,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'jws': jws,
      'offerId': offerId,
    };
  }
}

typedef PurchaseInput = Purchase;

class PurchaseOptions {
  const PurchaseOptions({
    this.alsoPublishToEventListenerIOS,
    this.includeSuspendedAndroid,
    this.onlyIncludeActiveItemsIOS,
  });

  /// Also emit results through the iOS event listeners
  final bool? alsoPublishToEventListenerIOS;
  /// Include suspended subscriptions in the result (Android 8.1+).
  /// Suspended subscriptions have isSuspendedAndroid=true and should NOT be granted entitlements.
  /// Users should be directed to the subscription center to resolve payment issues.
  /// Default: false (only active subscriptions are returned)
  final bool? includeSuspendedAndroid;
  /// Limit to currently active items on iOS
  final bool? onlyIncludeActiveItemsIOS;

  factory PurchaseOptions.fromJson(Map<String, dynamic> json) {
    return PurchaseOptions(
      alsoPublishToEventListenerIOS: json['alsoPublishToEventListenerIOS'] as bool?,
      includeSuspendedAndroid: json['includeSuspendedAndroid'] as bool?,
      onlyIncludeActiveItemsIOS: json['onlyIncludeActiveItemsIOS'] as bool?,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'alsoPublishToEventListenerIOS': alsoPublishToEventListenerIOS,
      'includeSuspendedAndroid': includeSuspendedAndroid,
      'onlyIncludeActiveItemsIOS': onlyIncludeActiveItemsIOS,
    };
  }
}

class PurchaseUpdatedListenerOptions {
  const PurchaseUpdatedListenerOptions({
    this.dedupeTransactionIOS,
  });

  /// iOS only. Defaults to true. When false, listener callbacks also receive
  /// StoreKit replay events for a transaction ID that was already emitted during
  /// the current connection session. Android ignores this option.
  final bool? dedupeTransactionIOS;

  factory PurchaseUpdatedListenerOptions.fromJson(Map<String, dynamic> json) {
    return PurchaseUpdatedListenerOptions(
      dedupeTransactionIOS: json['dedupeTransactionIOS'] as bool?,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'dedupeTransactionIOS': dedupeTransactionIOS,
    };
  }
}

class RequestPurchaseAndroidProps {
  const RequestPurchaseAndroidProps({
    this.developerBillingOption,
    this.isOfferPersonalized,
    this.obfuscatedAccountId,
    this.obfuscatedProfileId,
    this.offerToken,
    required this.skus,
  });

  /// Developer billing option parameters for external payments and Billing Choice.
  /// Billing Choice is available in OpenIAP 2.1.0 / openiap-google 2.3.0
  /// (requires Play Billing 9.1.0+).
  final DeveloperBillingOptionParamsAndroid? developerBillingOption;
  /// Personalized offer flag.
  /// When true, indicates the price was customized for this user.
  final bool? isOfferPersonalized;
  /// Obfuscated account ID
  final String? obfuscatedAccountId;
  /// Obfuscated profile ID
  final String? obfuscatedProfileId;
  /// Offer token for one-time purchase discounts (8.0+).
  /// Pass the offerToken from discountOffers
  /// to apply a discount offer to the purchase.
  final String? offerToken;
  /// List of product SKUs
  final List<String> skus;

  factory RequestPurchaseAndroidProps.fromJson(Map<String, dynamic> json) {
    return RequestPurchaseAndroidProps(
      developerBillingOption: json['developerBillingOption'] != null ? DeveloperBillingOptionParamsAndroid.fromJson(json['developerBillingOption'] as Map<String, dynamic>) : null,
      isOfferPersonalized: json['isOfferPersonalized'] as bool?,
      obfuscatedAccountId: json['obfuscatedAccountId'] as String?,
      obfuscatedProfileId: json['obfuscatedProfileId'] as String?,
      offerToken: json['offerToken'] as String?,
      skus: (json['skus'] as List<dynamic>).map((e) => e as String).toList(),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'developerBillingOption': developerBillingOption?.toJson(),
      'isOfferPersonalized': isOfferPersonalized,
      'obfuscatedAccountId': obfuscatedAccountId,
      'obfuscatedProfileId': obfuscatedProfileId,
      'offerToken': offerToken,
      'skus': skus,
    };
  }
}

class RequestPurchaseIosProps {
  const RequestPurchaseIosProps({
    this.advancedCommerceData,
    this.andDangerouslyFinishTransactionAutomatically,
    this.appAccountToken,
    this.quantity,
    required this.sku,
    this.withOffer,
  });

  /// Advanced commerce data token (iOS 15+).
  /// Used with StoreKit 2's Product.PurchaseOption.custom API for passing
  /// campaign tokens, affiliate IDs, or other attribution data.
  /// The data is formatted as JSON: {"signatureInfo": {"token": "<value>"}}
  final String? advancedCommerceData;
  /// Auto-finish transaction (dangerous)
  final bool? andDangerouslyFinishTransactionAutomatically;
  /// App account token for user tracking
  final String? appAccountToken;
  /// Purchase quantity
  final int? quantity;
  /// Product SKU
  final String sku;
  /// Promotional offer to apply (subscriptions only, ignored for one-time purchases).
  /// iOS only supports promotional offers for auto-renewable subscriptions.
  final DiscountOfferInputIOS? withOffer;

  factory RequestPurchaseIosProps.fromJson(Map<String, dynamic> json) {
    return RequestPurchaseIosProps(
      advancedCommerceData: json['advancedCommerceData'] as String?,
      andDangerouslyFinishTransactionAutomatically: json['andDangerouslyFinishTransactionAutomatically'] as bool?,
      appAccountToken: json['appAccountToken'] as String?,
      quantity: json['quantity'] as int?,
      sku: json['sku'] as String,
      withOffer: json['withOffer'] != null ? DiscountOfferInputIOS.fromJson(json['withOffer'] as Map<String, dynamic>) : null,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'advancedCommerceData': advancedCommerceData,
      'andDangerouslyFinishTransactionAutomatically': andDangerouslyFinishTransactionAutomatically,
      'appAccountToken': appAccountToken,
      'quantity': quantity,
      'sku': sku,
      'withOffer': withOffer?.toJson(),
    };
  }
}

sealed class RequestPurchaseProps {
  const RequestPurchaseProps._();

  /// Per-platform purchase request props
  const factory RequestPurchaseProps.inApp(({
    RequestPurchaseIosProps? apple,
    RequestPurchaseAndroidProps? google,
  }) props) = _InAppPurchase;

  /// Per-platform subscription request props
  const factory RequestPurchaseProps.subs(({
    RequestSubscriptionIosProps? apple,
    RequestSubscriptionAndroidProps? google,
  }) props) = _SubsPurchase;

  Map<String, dynamic> toJson();
}

class _InAppPurchase extends RequestPurchaseProps {
  const _InAppPurchase(this.props) : super._();
  final ({
    RequestPurchaseIosProps? apple,
    RequestPurchaseAndroidProps? google,
  }) props;

  @override
  Map<String, dynamic> toJson() {
    return {
      'requestPurchase': {
        if (props.apple != null) 'apple': props.apple!.toJson(),
        if (props.google != null) 'google': props.google!.toJson(),
      },
      'type': ProductQueryType.InApp.toJson(),
    };
  }
}

class _SubsPurchase extends RequestPurchaseProps {
  const _SubsPurchase(this.props) : super._();
  final ({
    RequestSubscriptionIosProps? apple,
    RequestSubscriptionAndroidProps? google,
  }) props;

  @override
  Map<String, dynamic> toJson() {
    return {
      'requestSubscription': {
        if (props.apple != null) 'apple': props.apple!.toJson(),
        if (props.google != null) 'google': props.google!.toJson(),
      },
      'type': ProductQueryType.Subs.toJson(),
    };
  }
}

/// Platform-specific purchase request parameters.
///
/// Note: "Platforms" refers to the SDK/OS level (apple, google), not the store.
/// - apple: Uses the selected Apple-platform provider (App Store by default)
/// - google: Uses the selected Android provider (Play, Horizon, Amazon, or community)
class RequestPurchasePropsByPlatforms {
  const RequestPurchasePropsByPlatforms({
    this.apple,
    this.google,
  });

  /// Apple-specific purchase parameters
  final RequestPurchaseIosProps? apple;
  /// Google-specific purchase parameters
  final RequestPurchaseAndroidProps? google;

  factory RequestPurchasePropsByPlatforms.fromJson(Map<String, dynamic> json) {
    return RequestPurchasePropsByPlatforms(
      apple: json['apple'] != null ? RequestPurchaseIosProps.fromJson(json['apple'] as Map<String, dynamic>) : null,
      google: json['google'] != null ? RequestPurchaseAndroidProps.fromJson(json['google'] as Map<String, dynamic>) : null,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'apple': apple?.toJson(),
      'google': google?.toJson(),
    };
  }
}

class RequestSubscriptionAndroidProps {
  const RequestSubscriptionAndroidProps({
    this.developerBillingOption,
    this.isOfferPersonalized,
    this.obfuscatedAccountId,
    this.obfuscatedProfileId,
    this.originalExternalTransactionId,
    this.purchaseToken,
    required this.skus,
    this.subscriptionOffers,
    this.subscriptionProductReplacementParams,
  });

  /// Developer billing option parameters for external payments and Billing Choice.
  /// Billing Choice is available in OpenIAP 2.1.0 / openiap-google 2.3.0
  /// (requires Play Billing 9.1.0+).
  final DeveloperBillingOptionParamsAndroid? developerBillingOption;
  /// Personalized offer flag.
  /// When true, indicates the price was customized for this user.
  final bool? isOfferPersonalized;
  /// Obfuscated account ID
  final String? obfuscatedAccountId;
  /// Obfuscated profile ID
  final String? obfuscatedProfileId;
  /// Original external transaction ID for replacing a subscription that was
  /// purchased through developer billing. Available in OpenIAP 2.1.0 /
  /// openiap-google 2.3.0 (requires Play Billing 9.1.0+).
  final String? originalExternalTransactionId;
  /// Purchase token for upgrades/downgrades
  final String? purchaseToken;
  /// List of subscription SKUs
  final List<String> skus;
  /// Subscription offers
  final List<AndroidSubscriptionOfferInput>? subscriptionOffers;
  /// Product-level replacement parameters (8.1.0+)
  /// Use this instead of replacementMode for item-level replacement
  /// This singular form requires skus to contain exactly one target product.
  /// Multi-item subscription changes need a per-target replacement mapping and
  /// are rejected rather than applying one oldProductId to multiple products.
  final SubscriptionProductReplacementParamsAndroid? subscriptionProductReplacementParams;

  factory RequestSubscriptionAndroidProps.fromJson(Map<String, dynamic> json) {
    return RequestSubscriptionAndroidProps(
      developerBillingOption: json['developerBillingOption'] != null ? DeveloperBillingOptionParamsAndroid.fromJson(json['developerBillingOption'] as Map<String, dynamic>) : null,
      isOfferPersonalized: json['isOfferPersonalized'] as bool?,
      obfuscatedAccountId: json['obfuscatedAccountId'] as String?,
      obfuscatedProfileId: json['obfuscatedProfileId'] as String?,
      originalExternalTransactionId: json['originalExternalTransactionId'] as String?,
      purchaseToken: json['purchaseToken'] as String?,
      skus: (json['skus'] as List<dynamic>).map((e) => e as String).toList(),
      subscriptionOffers: (json['subscriptionOffers'] as List<dynamic>?) == null ? null : (json['subscriptionOffers'] as List<dynamic>?)!.map((e) => AndroidSubscriptionOfferInput.fromJson(e as Map<String, dynamic>)).toList(),
      subscriptionProductReplacementParams: json['subscriptionProductReplacementParams'] != null ? SubscriptionProductReplacementParamsAndroid.fromJson(json['subscriptionProductReplacementParams'] as Map<String, dynamic>) : null,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'developerBillingOption': developerBillingOption?.toJson(),
      'isOfferPersonalized': isOfferPersonalized,
      'obfuscatedAccountId': obfuscatedAccountId,
      'obfuscatedProfileId': obfuscatedProfileId,
      'originalExternalTransactionId': originalExternalTransactionId,
      'purchaseToken': purchaseToken,
      'skus': skus,
      'subscriptionOffers': subscriptionOffers == null ? null : subscriptionOffers!.map((e) => e.toJson()).toList(),
      'subscriptionProductReplacementParams': subscriptionProductReplacementParams?.toJson(),
    };
  }
}

class RequestSubscriptionIosProps {
  const RequestSubscriptionIosProps({
    this.advancedCommerceData,
    this.andDangerouslyFinishTransactionAutomatically,
    this.appAccountToken,
    this.billingPlanType,
    this.compactJWS,
    this.promotionalOfferJWS,
    this.quantity,
    required this.sku,
    this.winBackOffer,
    this.withOffer,
  });

  /// Advanced commerce data token (iOS 15+).
  /// Used with StoreKit 2's Product.PurchaseOption.custom API for passing
  /// campaign tokens, affiliate IDs, or other attribution data.
  /// The data is formatted as JSON: {"signatureInfo": {"token": "<value>"}}
  final String? advancedCommerceData;
  final bool? andDangerouslyFinishTransactionAutomatically;
  final String? appAccountToken;
  /// Billing plan to use when purchasing an annual subscription that offers
  /// monthly billing with a 12-month commitment (iOS 26.4+).
  final SubscriptionBillingPlanTypeIOS? billingPlanType;
  /// Compact JWS string for overriding introductory offer eligibility
  /// (iOS 15+, WWDC 2025). When nil, the system determines eligibility.
  /// Generate the JWS on your server and pass it to StoreKit's
  /// introductoryOfferEligibility(compactJWS:) purchase option.
  final String? compactJWS;
  /// JWS promotional offer (iOS 15+, WWDC 2025).
  /// New signature format using compact JWS string for promotional offers.
  /// Back-deployed to iOS 15.
  final PromotionalOfferJWSInputIOS? promotionalOfferJWS;
  final int? quantity;
  final String sku;
  /// Win-back offer to apply (iOS 18+)
  /// Used to re-engage churned subscribers with a discount or free trial.
  /// The offer is available when the customer is eligible and can be discovered
  /// via StoreKit Message (automatic) or subscription offer APIs.
  final WinBackOfferInputIOS? winBackOffer;
  /// Promotional offer to apply for subscription purchases.
  /// Requires server-signed offer with nonce, timestamp, keyId, and signature.
  final DiscountOfferInputIOS? withOffer;

  factory RequestSubscriptionIosProps.fromJson(Map<String, dynamic> json) {
    return RequestSubscriptionIosProps(
      advancedCommerceData: json['advancedCommerceData'] as String?,
      andDangerouslyFinishTransactionAutomatically: json['andDangerouslyFinishTransactionAutomatically'] as bool?,
      appAccountToken: json['appAccountToken'] as String?,
      billingPlanType: json['billingPlanType'] != null ? SubscriptionBillingPlanTypeIOS.fromJsonStrict(json['billingPlanType'] as String) : null,
      compactJWS: json['compactJWS'] as String?,
      promotionalOfferJWS: json['promotionalOfferJWS'] != null ? PromotionalOfferJWSInputIOS.fromJson(json['promotionalOfferJWS'] as Map<String, dynamic>) : null,
      quantity: json['quantity'] as int?,
      sku: json['sku'] as String,
      winBackOffer: json['winBackOffer'] != null ? WinBackOfferInputIOS.fromJson(json['winBackOffer'] as Map<String, dynamic>) : null,
      withOffer: json['withOffer'] != null ? DiscountOfferInputIOS.fromJson(json['withOffer'] as Map<String, dynamic>) : null,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'advancedCommerceData': advancedCommerceData,
      'andDangerouslyFinishTransactionAutomatically': andDangerouslyFinishTransactionAutomatically,
      'appAccountToken': appAccountToken,
      'billingPlanType': billingPlanType?.toJson(),
      'compactJWS': compactJWS,
      'promotionalOfferJWS': promotionalOfferJWS?.toJson(),
      'quantity': quantity,
      'sku': sku,
      'winBackOffer': winBackOffer?.toJson(),
      'withOffer': withOffer?.toJson(),
    };
  }
}

/// Platform-specific subscription request parameters.
///
/// Note: "Platforms" refers to the SDK/OS level (apple, google), not the store.
/// - apple: Uses the selected Apple-platform provider (App Store by default)
/// - google: Uses the selected Android provider (Play, Horizon, Amazon, or community)
class RequestSubscriptionPropsByPlatforms {
  const RequestSubscriptionPropsByPlatforms({
    this.apple,
    this.google,
  });

  /// Apple-specific subscription parameters
  final RequestSubscriptionIosProps? apple;
  /// Google-specific subscription parameters
  final RequestSubscriptionAndroidProps? google;

  factory RequestSubscriptionPropsByPlatforms.fromJson(Map<String, dynamic> json) {
    return RequestSubscriptionPropsByPlatforms(
      apple: json['apple'] != null ? RequestSubscriptionIosProps.fromJson(json['apple'] as Map<String, dynamic>) : null,
      google: json['google'] != null ? RequestSubscriptionAndroidProps.fromJson(json['google'] as Map<String, dynamic>) : null,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'apple': apple?.toJson(),
      'google': google?.toJson(),
    };
  }
}

class RequestVerifyPurchaseWithIapkitAmazonProps {
  const RequestVerifyPurchaseWithIapkitAmazonProps({
    this.expectedProductId,
    required this.receiptId,
    this.sandbox,
    this.userId,
  });

  /// Available in OpenIAP 3.2.0 / openiap-apple 3.2.0 / openiap-google 3.3.0.
  /// Optional Amazon product id that must match the product id verified by RVS.
  final String? expectedProductId;
  /// Amazon Appstore receipt id returned by PurchaseResponse.getReceipt().getReceiptId().
  final String receiptId;
  /// Use Amazon RVS Cloud Sandbox for App Tester receipts.
  final bool? sandbox;
  /// Amazon Appstore user id returned by PurchaseResponse.getUserData().getUserId().
  final String? userId;

  factory RequestVerifyPurchaseWithIapkitAmazonProps.fromJson(Map<String, dynamic> json) {
    return RequestVerifyPurchaseWithIapkitAmazonProps(
      expectedProductId: json['expectedProductId'] as String?,
      receiptId: json['receiptId'] as String,
      sandbox: json['sandbox'] as bool?,
      userId: json['userId'] as String?,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'expectedProductId': expectedProductId,
      'receiptId': receiptId,
      'sandbox': sandbox,
      'userId': userId,
    };
  }
}

class RequestVerifyPurchaseWithIapkitAppleProps {
  const RequestVerifyPurchaseWithIapkitAppleProps({
    required this.jws,
  });

  /// The JWS token returned with the purchase response.
  final String jws;

  factory RequestVerifyPurchaseWithIapkitAppleProps.fromJson(Map<String, dynamic> json) {
    return RequestVerifyPurchaseWithIapkitAppleProps(
      jws: json['jws'] as String,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'jws': jws,
    };
  }
}

class RequestVerifyPurchaseWithIapkitGoogleProps {
  const RequestVerifyPurchaseWithIapkitGoogleProps({
    required this.purchaseToken,
  });

  /// The token provided to the user's device when the product or subscription was purchased.
  final String purchaseToken;

  factory RequestVerifyPurchaseWithIapkitGoogleProps.fromJson(Map<String, dynamic> json) {
    return RequestVerifyPurchaseWithIapkitGoogleProps(
      purchaseToken: json['purchaseToken'] as String,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'purchaseToken': purchaseToken,
    };
  }
}

class RequestVerifyPurchaseWithIapkitHorizonProps {
  const RequestVerifyPurchaseWithIapkitHorizonProps({
    this.sandbox,
    required this.sku,
    this.userId,
  });

  /// Available in Client Protocol 1.6.0 / openiap-apple 4.3.0 / openiap-google 4.3.0.
  /// Marks a purchase verified from a development build: `true` makes IAPKit show
  /// it as Sandbox, and `false` clears that. When omitted, the openiap-google
  /// Horizon module sets it from whether the app is debuggable. It is the app's
  /// own dashboard label, which Meta does not confirm, and never affects whether
  /// the purchase is valid.
  /// See: https://openiap.dev/docs/types/verify-purchase-with-provider-props#request-verify-purchase-with-iapkit-horizon-props
  final bool? sandbox;
  /// Meta Horizon product or subscription SKU.
  final String sku;
  /// Meta app-scoped user ID. The openiap-google Horizon module resolves the logged-in user when omitted.
  final String? userId;

  factory RequestVerifyPurchaseWithIapkitHorizonProps.fromJson(Map<String, dynamic> json) {
    return RequestVerifyPurchaseWithIapkitHorizonProps(
      sandbox: json['sandbox'] as bool?,
      sku: json['sku'] as String,
      userId: json['userId'] as String?,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'sandbox': sandbox,
      'sku': sku,
      'userId': userId,
    };
  }
}

/// Available in Client Protocol 2.0.0.
/// Verifies a Microsoft Store add-on through the Microsoft Store collection and purchase services.
/// `purchaseKey` is required for a subscription.
/// The app makes the keys on the device: it gets service tickets from IAPKit's
/// `POST /v1/microsoft/service-tickets` and turns them into keys with
/// `store_id_keys` in the `openiap-win` crate. IAPKit verifies durables, subscriptions, and
/// developer-managed consumables, which stay `ready-to-consume` until fulfilled;
/// it does not support Store-managed consumables.
class RequestVerifyPurchaseWithIapkitMicrosoftProps {
  const RequestVerifyPurchaseWithIapkitMicrosoftProps({
    required this.collectionsKey,
    required this.productId,
    this.purchaseKey,
    required this.storeProductId,
  });

  /// Microsoft Store ID key from `StoreContext.GetCustomerCollectionsIdAsync`.
  final String collectionsKey;
  /// The add-on's product id as set in Partner Center.
  final String productId;
  /// Microsoft Store ID key from `StoreContext.GetCustomerPurchaseIdAsync`. Required for a subscription.
  final String? purchaseKey;
  /// The add-on's 12-character Store ID, which the Store's collection and subscription services report instead of the product id.
  final String storeProductId;

  factory RequestVerifyPurchaseWithIapkitMicrosoftProps.fromJson(Map<String, dynamic> json) {
    return RequestVerifyPurchaseWithIapkitMicrosoftProps(
      collectionsKey: json['collectionsKey'] as String,
      productId: json['productId'] as String,
      purchaseKey: json['purchaseKey'] as String?,
      storeProductId: json['storeProductId'] as String,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'collectionsKey': collectionsKey,
      'productId': productId,
      'purchaseKey': purchaseKey,
      'storeProductId': storeProductId,
    };
  }
}

/// Available in Client Protocol 2.0.0.
/// Verifies a hosted-checkout purchase paid through Paddle.
class RequestVerifyPurchaseWithIapkitPaddleProps {
  const RequestVerifyPurchaseWithIapkitPaddleProps({
    this.expectedProductId,
    required this.transactionId,
  });

  /// Optional product id that must match the product the transaction paid for, as for Amazon: `PurchaseWeb.productId`.
  final String? expectedProductId;
  /// The Paddle transaction id (`txn_…`) that paid the purchase: `PurchaseWeb.purchaseToken`.
  final String transactionId;

  factory RequestVerifyPurchaseWithIapkitPaddleProps.fromJson(Map<String, dynamic> json) {
    return RequestVerifyPurchaseWithIapkitPaddleProps(
      expectedProductId: json['expectedProductId'] as String?,
      transactionId: json['transactionId'] as String,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'expectedProductId': expectedProductId,
      'transactionId': transactionId,
    };
  }
}

/// Platform-specific verification parameters for IAPKit.
///
/// - apple: Verifies via App Store (JWS token)
/// - google: Verifies via Play Store (purchase token)
/// - horizon: Verifies via Meta Horizon (app-scoped user ID + SKU)
/// - amazon: Verifies via Amazon Appstore RVS (userId + receiptId)
/// - stripe: Verifies a Stripe Checkout Session (Client Protocol 2.0.0)
/// - paddle: Verifies a Paddle transaction (Client Protocol 2.0.0)
/// - microsoft: Verifies a Microsoft Store add-on (Client Protocol 2.0.0)
class RequestVerifyPurchaseWithIapkitProps {
  const RequestVerifyPurchaseWithIapkitProps({
    this.amazon,
    this.apiKey,
    this.apple,
    this.baseUrl,
    this.google,
    this.horizon,
    this.includeClientPayload,
    this.microsoft,
    this.paddle,
    this.stripe,
  });

  /// Amazon Appstore verification parameters.
  final RequestVerifyPurchaseWithIapkitAmazonProps? amazon;
  /// API key used for the Authorization header (Bearer {apiKey}).
  final String? apiKey;
  /// Apple App Store verification parameters.
  final RequestVerifyPurchaseWithIapkitAppleProps? apple;
  /// Available in OpenIAP 2.3.1 / openiap-apple 2.4.0 / openiap-google 2.4.0.
  /// Base URL for the IAPKit server. Defaults to https://kit.openiap.dev.
  /// Set this to a reachable HTTP(S) origin when self-hosting or testing a local IAPKit server.
  /// The apiKey must be issued by the same IAPKit/Convex deployment as this server.
  final String? baseUrl;
  /// Google Play Store verification parameters.
  final RequestVerifyPurchaseWithIapkitGoogleProps? google;
  /// Meta Horizon verification parameters.
  final RequestVerifyPurchaseWithIapkitHorizonProps? horizon;
  /// Available in OpenIAP 2.4.0 / openiap-apple 2.4.1 / openiap-google 2.4.1.
  /// Include the product's public IAPKit client payload in a valid Apple or
  /// Google verification response. Every other store accepts this option for
  /// cross-platform request compatibility but omits the payload. Defaults to
  /// false so existing response shapes and bandwidth remain unchanged.
  final bool? includeClientPayload;
  /// Available in Client Protocol 2.0.0.
  /// Microsoft Store verification parameters.
  final RequestVerifyPurchaseWithIapkitMicrosoftProps? microsoft;
  /// Available in Client Protocol 2.0.0.
  /// Paddle hosted-checkout verification parameters.
  final RequestVerifyPurchaseWithIapkitPaddleProps? paddle;
  /// Available in Client Protocol 2.0.0.
  /// Stripe hosted-checkout verification parameters.
  final RequestVerifyPurchaseWithIapkitStripeProps? stripe;

  factory RequestVerifyPurchaseWithIapkitProps.fromJson(Map<String, dynamic> json) {
    return RequestVerifyPurchaseWithIapkitProps(
      amazon: json['amazon'] != null ? RequestVerifyPurchaseWithIapkitAmazonProps.fromJson(json['amazon'] as Map<String, dynamic>) : null,
      apiKey: json['apiKey'] as String?,
      apple: json['apple'] != null ? RequestVerifyPurchaseWithIapkitAppleProps.fromJson(json['apple'] as Map<String, dynamic>) : null,
      baseUrl: json['baseUrl'] as String?,
      google: json['google'] != null ? RequestVerifyPurchaseWithIapkitGoogleProps.fromJson(json['google'] as Map<String, dynamic>) : null,
      horizon: json['horizon'] != null ? RequestVerifyPurchaseWithIapkitHorizonProps.fromJson(json['horizon'] as Map<String, dynamic>) : null,
      includeClientPayload: json['includeClientPayload'] as bool?,
      microsoft: json['microsoft'] != null ? RequestVerifyPurchaseWithIapkitMicrosoftProps.fromJson(json['microsoft'] as Map<String, dynamic>) : null,
      paddle: json['paddle'] != null ? RequestVerifyPurchaseWithIapkitPaddleProps.fromJson(json['paddle'] as Map<String, dynamic>) : null,
      stripe: json['stripe'] != null ? RequestVerifyPurchaseWithIapkitStripeProps.fromJson(json['stripe'] as Map<String, dynamic>) : null,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'amazon': amazon?.toJson(),
      'apiKey': apiKey,
      'apple': apple?.toJson(),
      'baseUrl': baseUrl,
      'google': google?.toJson(),
      'horizon': horizon?.toJson(),
      'includeClientPayload': includeClientPayload,
      'microsoft': microsoft?.toJson(),
      'paddle': paddle?.toJson(),
      'stripe': stripe?.toJson(),
    };
  }
}

/// Available in Client Protocol 2.0.0.
/// Verifies a hosted-checkout purchase paid through Stripe.
class RequestVerifyPurchaseWithIapkitStripeProps {
  const RequestVerifyPurchaseWithIapkitStripeProps({
    required this.checkoutSessionId,
    this.expectedProductId,
  });

  /// The Stripe Checkout Session id (`cs_…`) the purchase was paid in: `PurchaseWeb.purchaseToken`.
  final String checkoutSessionId;
  /// Optional product id that must match the product the session paid for, as for Amazon: `PurchaseWeb.productId`.
  final String? expectedProductId;

  factory RequestVerifyPurchaseWithIapkitStripeProps.fromJson(Map<String, dynamic> json) {
    return RequestVerifyPurchaseWithIapkitStripeProps(
      checkoutSessionId: json['checkoutSessionId'] as String,
      expectedProductId: json['expectedProductId'] as String?,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'checkoutSessionId': checkoutSessionId,
      'expectedProductId': expectedProductId,
    };
  }
}

/// Product-level subscription replacement parameters (Android)
/// Used with setSubscriptionProductReplacementParams in BillingFlowParams.ProductDetailsParams
/// Available in Google Play Billing Library 8.1.0+
class SubscriptionProductReplacementParamsAndroid {
  const SubscriptionProductReplacementParamsAndroid({
    required this.oldProductId,
    required this.replacementMode,
  });

  /// The old product ID that needs to be replaced
  final String oldProductId;
  /// The replacement mode for this product change
  final SubscriptionReplacementModeAndroid replacementMode;

  factory SubscriptionProductReplacementParamsAndroid.fromJson(Map<String, dynamic> json) {
    return SubscriptionProductReplacementParamsAndroid(
      oldProductId: json['oldProductId'] as String,
      replacementMode: SubscriptionReplacementModeAndroid.fromJsonStrict(json['replacementMode'] as String),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'oldProductId': oldProductId,
      'replacementMode': replacementMode.toJson(),
    };
  }
}

/// Apple app acquisition verification options. Ignored by other stores.
class VerifyAppOwnershipOptionsIOS {
  const VerifyAppOwnershipOptionsIOS({
    this.refresh,
  });

  /// Refresh signed app transaction evidence after a user action; may prompt for authentication. Leave unset for automatic checks. Available in Client Protocol 1.0.3 / openiap-apple 4.0.3.
  final bool? refresh;

  factory VerifyAppOwnershipOptionsIOS.fromJson(Map<String, dynamic> json) {
    return VerifyAppOwnershipOptionsIOS(
      refresh: json['refresh'] as bool?,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'refresh': refresh,
    };
  }
}

class VerifyAppOwnershipProps {
  const VerifyAppOwnershipProps({
    this.apple,
    this.google,
  });

  final VerifyAppOwnershipOptionsIOS? apple;
  final PlayIntegrityParamsAndroid? google;

  factory VerifyAppOwnershipProps.fromJson(Map<String, dynamic> json) {
    return VerifyAppOwnershipProps(
      apple: json['apple'] != null ? VerifyAppOwnershipOptionsIOS.fromJson(json['apple'] as Map<String, dynamic>) : null,
      google: json['google'] != null ? PlayIntegrityParamsAndroid.fromJson(json['google'] as Map<String, dynamic>) : null,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'apple': apple?.toJson(),
      'google': google?.toJson(),
    };
  }
}

/// Apple App Store verification parameters.
/// Used for server-side receipt validation via App Store Server API.
class VerifyPurchaseAppleOptions {
  const VerifyPurchaseAppleOptions({
    required this.sku,
  });

  /// Product SKU to validate
  final String sku;

  factory VerifyPurchaseAppleOptions.fromJson(Map<String, dynamic> json) {
    return VerifyPurchaseAppleOptions(
      sku: json['sku'] as String,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'sku': sku,
    };
  }
}

/// Google Play Store verification parameters.
/// Used for server-side receipt validation via Google Play Developer API.
///
/// ⚠️ SECURITY: Contains sensitive tokens (accessToken, purchaseToken). Do not log or persist this data.
class VerifyPurchaseGoogleOptions {
  const VerifyPurchaseGoogleOptions({
    required this.accessToken,
    this.isSub,
    required this.packageName,
    required this.purchaseToken,
    required this.sku,
  });

  /// Google OAuth2 access token for API authentication.
  /// ⚠️ Sensitive: Do not log this value.
  final String accessToken;
  /// Whether this is a subscription purchase (affects API endpoint used)
  final bool? isSub;
  /// Android package name (e.g., com.example.app)
  final String packageName;
  /// Purchase token from the purchase response.
  /// ⚠️ Sensitive: Do not log this value.
  final String purchaseToken;
  /// Product SKU to validate
  final String sku;

  factory VerifyPurchaseGoogleOptions.fromJson(Map<String, dynamic> json) {
    return VerifyPurchaseGoogleOptions(
      accessToken: json['accessToken'] as String,
      isSub: json['isSub'] as bool?,
      packageName: json['packageName'] as String,
      purchaseToken: json['purchaseToken'] as String,
      sku: json['sku'] as String,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'accessToken': accessToken,
      'isSub': isSub,
      'packageName': packageName,
      'purchaseToken': purchaseToken,
      'sku': sku,
    };
  }
}

/// Meta Horizon (Quest) verification parameters.
/// Used for server-side entitlement verification via Meta's S2S API.
/// POST https://graph.oculus.com/$APP_ID/verify_entitlement
///
/// ⚠️ SECURITY: Contains sensitive token (accessToken). Do not log or persist this data.
class VerifyPurchaseHorizonOptions {
  const VerifyPurchaseHorizonOptions({
    required this.accessToken,
    required this.sku,
    required this.userId,
  });

  /// Access token for Meta API authentication (OC|$APP_ID|$APP_SECRET or User Access Token).
  /// ⚠️ Sensitive: Do not log this value.
  final String accessToken;
  /// The SKU for the add-on item, defined in Meta Developer Dashboard
  final String sku;
  /// The user ID of the user whose purchase you want to verify
  final String userId;

  factory VerifyPurchaseHorizonOptions.fromJson(Map<String, dynamic> json) {
    return VerifyPurchaseHorizonOptions(
      accessToken: json['accessToken'] as String,
      sku: json['sku'] as String,
      userId: json['userId'] as String,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'accessToken': accessToken,
      'sku': sku,
      'userId': userId,
    };
  }
}

/// Platform-specific purchase verification parameters.
///
/// - apple: Verifies via App Store Server API
/// - google: Verifies via Google Play Developer API
/// - horizon: Verifies via Meta's S2S API (verify_entitlement endpoint)
class VerifyPurchaseProps {
  const VerifyPurchaseProps({
    this.apple,
    this.google,
    this.horizon,
  });

  /// Apple App Store verification parameters.
  final VerifyPurchaseAppleOptions? apple;
  /// Google Play Store verification parameters.
  final VerifyPurchaseGoogleOptions? google;
  /// Meta Horizon (Quest) verification parameters.
  final VerifyPurchaseHorizonOptions? horizon;

  factory VerifyPurchaseProps.fromJson(Map<String, dynamic> json) {
    return VerifyPurchaseProps(
      apple: json['apple'] != null ? VerifyPurchaseAppleOptions.fromJson(json['apple'] as Map<String, dynamic>) : null,
      google: json['google'] != null ? VerifyPurchaseGoogleOptions.fromJson(json['google'] as Map<String, dynamic>) : null,
      horizon: json['horizon'] != null ? VerifyPurchaseHorizonOptions.fromJson(json['horizon'] as Map<String, dynamic>) : null,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'apple': apple?.toJson(),
      'google': google?.toJson(),
      'horizon': horizon?.toJson(),
    };
  }
}

class VerifyPurchaseWithProviderProps {
  const VerifyPurchaseWithProviderProps({
    this.iapkit,
    required this.provider,
  });

  final RequestVerifyPurchaseWithIapkitProps? iapkit;
  final PurchaseVerificationProvider provider;

  factory VerifyPurchaseWithProviderProps.fromJson(Map<String, dynamic> json) {
    return VerifyPurchaseWithProviderProps(
      iapkit: json['iapkit'] != null ? RequestVerifyPurchaseWithIapkitProps.fromJson(json['iapkit'] as Map<String, dynamic>) : null,
      provider: PurchaseVerificationProvider.fromJsonStrict(json['provider'] as String),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'iapkit': iapkit?.toJson(),
      'provider': provider.toJson(),
    };
  }
}

/// Win-back offer input for iOS 18+ (StoreKit 2)
/// Win-back offers are used to re-engage churned subscribers.
/// The offer is automatically presented via StoreKit Message when eligible,
/// or can be applied programmatically during purchase.
class WinBackOfferInputIOS {
  const WinBackOfferInputIOS({
    required this.offerId,
  });

  /// The win-back offer ID from App Store Connect
  final String offerId;

  factory WinBackOfferInputIOS.fromJson(Map<String, dynamic> json) {
    return WinBackOfferInputIOS(
      offerId: json['offerId'] as String,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'offerId': offerId,
    };
  }
}

// MARK: - Unions

sealed class Product implements ProductCommon {
  const Product();

  factory Product.fromJson(Map<String, dynamic> json) {
    final typeName = json['__typename'] as String?;
    switch (typeName) {
      case 'ProductAndroid':
        return ProductAndroid.fromJson(json);
      case 'ProductIOS':
        return ProductIOS.fromJson(json);
      case 'ProductWeb':
        return ProductWeb.fromJson(json);
      case 'ProductWindows':
        return ProductWindows.fromJson(json);
    }
    throw ArgumentError('Unknown __typename for Product: $typeName');
  }

  @override
  String get currency;
  @override
  String? get debugDescription;
  @override
  String get description;
  @override
  String? get displayName;
  @override
  String get displayPrice;
  @override
  String get id;
  @override
  IapPlatform get platform;
  @override
  double? get price;
  @override
  String get title;
  @override
  ProductType get type;

  Map<String, dynamic> toJson();
}

sealed class ProductOrSubscription {
  const ProductOrSubscription();

  factory ProductOrSubscription.fromJson(Map<String, dynamic> json) {
    final typeName = json['__typename'] as String?;
    switch (typeName) {
      case 'ProductAndroid':
        return ProductOrSubscriptionProduct(Product.fromJson(json));
      case 'ProductIOS':
        return ProductOrSubscriptionProduct(Product.fromJson(json));
      case 'ProductSubscriptionAndroid':
        return ProductOrSubscriptionProductSubscription(ProductSubscription.fromJson(json));
      case 'ProductSubscriptionIOS':
        return ProductOrSubscriptionProductSubscription(ProductSubscription.fromJson(json));
      case 'ProductSubscriptionWeb':
        return ProductOrSubscriptionProductSubscription(ProductSubscription.fromJson(json));
      case 'ProductSubscriptionWindows':
        return ProductOrSubscriptionProductSubscription(ProductSubscription.fromJson(json));
      case 'ProductWeb':
        return ProductOrSubscriptionProduct(Product.fromJson(json));
      case 'ProductWindows':
        return ProductOrSubscriptionProduct(Product.fromJson(json));
    }
    throw ArgumentError('Unknown __typename for ProductOrSubscription: $typeName');
  }

  Map<String, dynamic> toJson();
}

class ProductOrSubscriptionProduct extends ProductOrSubscription {
  const ProductOrSubscriptionProduct(this.value);
  final Product value;

  @override
  Map<String, dynamic> toJson() => value.toJson();
}

class ProductOrSubscriptionProductSubscription extends ProductOrSubscription {
  const ProductOrSubscriptionProductSubscription(this.value);
  final ProductSubscription value;

  @override
  Map<String, dynamic> toJson() => value.toJson();
}

sealed class ProductSubscription implements ProductCommon {
  const ProductSubscription();

  factory ProductSubscription.fromJson(Map<String, dynamic> json) {
    final typeName = json['__typename'] as String?;
    switch (typeName) {
      case 'ProductSubscriptionAndroid':
        return ProductSubscriptionAndroid.fromJson(json);
      case 'ProductSubscriptionIOS':
        return ProductSubscriptionIOS.fromJson(json);
      case 'ProductSubscriptionWeb':
        return ProductSubscriptionWeb.fromJson(json);
      case 'ProductSubscriptionWindows':
        return ProductSubscriptionWindows.fromJson(json);
    }
    throw ArgumentError('Unknown __typename for ProductSubscription: $typeName');
  }

  @override
  String get currency;
  @override
  String? get debugDescription;
  @override
  String get description;
  @override
  String? get displayName;
  @override
  String get displayPrice;
  @override
  String get id;
  @override
  IapPlatform get platform;
  @override
  double? get price;
  @override
  String get title;
  @override
  ProductType get type;

  Map<String, dynamic> toJson();
}

sealed class Purchase implements PurchaseCommon {
  const Purchase();

  factory Purchase.fromJson(Map<String, dynamic> json) {
    final typeName = json['__typename'] as String?;
    switch (typeName) {
      case 'PurchaseAndroid':
        return PurchaseAndroid.fromJson(json);
      case 'PurchaseIOS':
        return PurchaseIOS.fromJson(json);
      case 'PurchaseWeb':
        return PurchaseWeb.fromJson(json);
      case 'PurchaseWindows':
        return PurchaseWindows.fromJson(json);
    }
    throw ArgumentError('Unknown __typename for Purchase: $typeName');
  }

  /// The current plan identifier. This is:
  /// - On Android: the basePlanId (e.g., "premium", "premium-year")
  /// - On iOS: the productId (e.g., "com.example.premium_monthly", "com.example.premium_yearly")
  /// - On web: the productId; null for a one-time purchase
  /// - On Windows: always null; use productId
  /// This provides a unified way to identify which specific plan/tier the user is subscribed to.
  @override
  String? get currentPlanId;
  @override
  String get id;
  @override
  List<String>? get ids;
  /// Legacy Boolean renewal hint; it cannot represent unknown. Use nullable platform renewal metadata or backend status for renewal decisions.
  @override
  bool get isAutoRenewing;
  @override
  String get productId;
  @override
  PurchaseState get purchaseState;
  /// Unified purchase token: iOS JWS, Android purchaseToken, Stripe Checkout Session id, or Paddle transaction id. Always null for the Microsoft Store.
  @override
  String? get purchaseToken;
  @override
  int get quantity;
  /// Store where purchase was made
  @override
  IapStore get store;
  /// Stable store id: apple, play, horizon, amazon, microsoft, a hosted-checkout provider such as stripe or paddle, or a community provider id.
  @override
  String get storeId;
  /// Unix timestamp in milliseconds since January 1, 1970 UTC.
  @override
  double get transactionDate;

  Map<String, dynamic> toJson();
}

sealed class VerifyPurchaseResult implements VerifyPurchaseResultCommon {
  const VerifyPurchaseResult();

  factory VerifyPurchaseResult.fromJson(Map<String, dynamic> json) {
    final typeName = json['__typename'] as String?;
    switch (typeName) {
      case 'VerifyPurchaseResultAndroid':
        return VerifyPurchaseResultAndroid.fromJson(json);
      case 'VerifyPurchaseResultHorizon':
        return VerifyPurchaseResultHorizon.fromJson(json);
      case 'VerifyPurchaseResultIOS':
        return VerifyPurchaseResultIOS.fromJson(json);
    }
    throw ArgumentError('Unknown __typename for VerifyPurchaseResult: $typeName');
  }

  /// Whether the purchase is valid, without inspecting the concrete result variant.
  @override
  bool get isValid;

  Map<String, dynamic> toJson();
}

// MARK: - Root Operations

/// GraphQL root mutation operations.
abstract class MutationResolver {
  /// Acknowledge a non-consumable purchase. Required within 3 days or Google auto-refunds.
  /// See: https://openiap.dev/docs/apis/android/acknowledge-purchase-android
  Future<bool> acknowledgePurchaseAndroid(String purchaseToken);
  /// Present the refund request sheet (iOS 15+). See also Features → Refund.
  /// See: https://openiap.dev/docs/apis/ios/begin-refund-request-ios
  Future<String?> beginRefundRequestIOS(String sku);
  /// Clear pending transactions in the queue (sandbox helper).
  /// See: https://openiap.dev/docs/apis/ios/clear-transaction-ios
  Future<bool> clearTransactionIOS();
  /// Consume a consumable purchase so it can be re-bought.
  /// See: https://openiap.dev/docs/apis/android/consume-purchase-android
  Future<bool> consumePurchaseAndroid(String purchaseToken);
  /// Create the reporting details and external transaction token required by a billing program.
  /// Introduced in Play Billing 8.2.0. External Offer and External Content Link integrations
  /// must use 8.2.1+ and create fresh details immediately before every redirect session;
  /// do not cache the token for a later redirect. The same token may report multiple purchases
  /// made during one External Offer session.
  /// Replaces the deprecated createExternalOfferReportingDetailsAsync API.
  /// Returns external transaction token needed for reporting external transactions.
  /// developerBillingType is optional. When program is BILLING_CHOICE and developerBillingType is omitted,
  /// native Android defaults it to IN_APP.
  /// For ALTERNATIVE_BILLING_ONLY, call after the information dialog succeeds; developerBillingType is ignored.
  /// The Billing Choice extension is available in OpenIAP 2.1.0 /
  /// openiap-google 2.3.0 (requires Play Billing 9.1.0+).
  /// Throws OpenIapError.NotPrepared if billing client not ready.
  /// See: https://openiap.dev/docs/apis/android/create-billing-program-reporting-details-android
  Future<BillingProgramReportingDetailsAndroid> createBillingProgramReportingDetailsAndroid({
    required BillingProgramAndroid program,
    DeveloperBillingTypeAndroid? developerBillingType,
  });
  /// Open the platform's subscription management UI.
  /// See: https://openiap.dev/docs/apis/deep-link-to-subscriptions
  Future<void> deepLinkToSubscriptions({
    String? packageNameAndroid,
    String? skuAndroid,
  });
  /// Close the store connection and release resources.
  /// See: https://openiap.dev/docs/apis/end-connection
  Future<bool> endConnection();
  /// Complete a transaction after server-side verification. Required on Android within 3 days.
  /// See: https://openiap.dev/docs/apis/finish-transaction
  Future<void> finishTransaction({
    required PurchaseInput purchase,
    bool? isConsumable,
  });
  /// Initialize the store connection. Call before any IAP API.
  /// See: https://openiap.dev/docs/apis/init-connection
  Future<bool> initConnection({
    BillingChoiceScreenTypeAndroid? billingChoiceScreenTypeAndroid,
    BillingProgramAndroid? enableBillingProgramAndroid,
  });
  /// Check whether a billing program (e.g., External Payments) is available for the current user.
  /// Replaces the deprecated isExternalOfferAvailableAsync API.
  /// Introduced in Google Play Billing Library 8.2.0. External Offer and External
  /// Content Link integrations must use 8.2.1+ because 8.2.1 fixes this API.
  /// Returns availability result with isAvailable flag.
  /// For ALTERNATIVE_BILLING_ONLY, connect with that program before checking.
  /// Throws OpenIapError.NotPrepared if billing client not ready.
  /// See: https://openiap.dev/docs/apis/android/is-billing-program-available-android
  Future<BillingProgramAvailabilityResultAndroid> isBillingProgramAvailableAndroid(BillingProgramAndroid program);
  /// Launch an external content/offer link from inside the Billing Programs flow (introduced in
  /// Play Billing 8.2.0; External Offer and External Content Link require 8.2.1+),
  /// including developer-rendered Billing Choice external-link flows.
  /// Billing Choice availability: OpenIAP 2.1.0 / openiap-google 2.3.0
  /// (requires Play Billing 9.1.0+).
  /// Replaces the deprecated showExternalOfferInformationDialog API.
  /// Shows Play Store dialog and optionally launches external URL.
  /// Throws OpenIapError.NotPrepared if billing client not ready.
  /// See: https://openiap.dev/docs/apis/android/launch-external-link-android
  Future<bool> launchExternalLinkAndroid({
    required BillingProgramAndroid billingProgram,
    String? externalTransactionToken,
    required ExternalLinkLaunchModeAndroid launchMode,
    required ExternalLinkTypeAndroid linkType,
    required String linkUri,
  });
  /// Show the store's required disclosure, open the external purchase link only
  /// after the user continues, and return the token to report from your server.
  /// The disclosure cannot be skipped. Unavailable and Cancelled are results, not
  /// errors.
  /// Available in Client Protocol 1.5.0 / openiap-apple 4.2.0 / openiap-google 4.2.0
  /// (requires iOS 17.4+ or Play Billing 8.2.1+).
  /// See: https://openiap.dev/docs/apis/open-external-purchase-link
  Future<ExternalPurchaseLinkResult> openExternalPurchaseLink(ExternalPurchaseLinkRequest request);
  /// Open the platform's offer/promo code redemption flow.
  /// Resolves the redeemed purchase only when the store reports it synchronously;
  /// every other path resolves null, so reconcile through the purchase listeners.
  /// Throws when a redemption flow exists but cannot be opened.
  /// Available in OpenIAP 3.3.0 / openiap-apple 3.3.0 / openiap-google 3.4.0.
  /// See: https://openiap.dev/docs/apis/open-redeem-offer-code
  Future<Purchase?> openRedeemOfferCode();
  /// Present an external purchase link, StoreKit External (iOS 16+).
  /// See: https://openiap.dev/docs/apis/ios/present-external-purchase-link-ios
  /// @deprecated Use openExternalPurchaseLink instead. Scheduled for removal in client protocol 3.0.0.
  @Deprecated('Use openExternalPurchaseLink instead. Scheduled for removal in client protocol 3.0.0.')
  Future<ExternalPurchaseLinkResultIOS> presentExternalPurchaseLinkIOS(String url);
  /// Present the external purchase notice sheet (iOS 17.4+).
  /// Uses ExternalPurchase.presentNoticeSheet() which returns a token when the user continues.
  /// Reference: https://developer.apple.com/documentation/storekit/externalpurchase/presentnoticesheet()
  /// See: https://openiap.dev/docs/apis/ios/present-external-purchase-notice-sheet-ios
  /// @deprecated Use openExternalPurchaseLink instead. Scheduled for removal in client protocol 3.0.0.
  @Deprecated('Use openExternalPurchaseLink instead. Scheduled for removal in client protocol 3.0.0.')
  Future<ExternalPurchaseNoticeResultIOS> presentExternalPurchaseNoticeSheetIOS();
  /// Initiate a purchase or subscription flow; rely on events for final state.
  /// Providers emit one canonical purchase-error event before returning or throwing a request failure.
  /// See: https://openiap.dev/docs/apis/request-purchase
  Future<RequestPurchaseResult?> requestPurchase(RequestPurchaseProps params);
  /// Restore non-consumable and active subscription purchases.
  /// See: https://openiap.dev/docs/apis/restore-purchases
  Future<void> restorePurchases();
  /// Show the Google Play Alternative Billing Only information dialog before each checkout attempt.
  /// Continue only when responseCode is OK (0).
  /// See: https://openiap.dev/docs/features/external-purchase#alternative-billing-only
  /// Available in OpenIAP 1.4.0 / openiap-google 4.1.0.
  Future<BillingResultAndroid> showAlternativeBillingOnlyInformationDialogAndroid() => Future.error(UnsupportedError('showAlternativeBillingOnlyInformationDialogAndroid is not supported by this resolver'));
  /// Show Google's mandatory information dialog before a developer-rendered,
  /// in-app Billing Choice screen.
  /// OpenIAP availability: 2.1.0 / openiap-google 2.3.0 (requires Play Billing 9.1.0+).
  /// Throws OpenIapError.NotPrepared if billing client not ready.
  /// See: https://openiap.dev/docs/apis/android/show-billing-program-information-dialog-android
  Future<BillingResultAndroid> showBillingProgramInformationDialogAndroid({
    required BillingProgramAndroid billingProgram,
    required String externalTransactionToken,
  });
  /// Present the disclosure sheet required before linking out via ExternalPurchaseCustomLink (iOS 18.1+).
  /// Call this after a deliberate customer interaction before linking out to external purchases.
  /// Reference: https://developer.apple.com/documentation/storekit/externalpurchasecustomlink/shownotice(type:)
  /// See: https://openiap.dev/docs/apis/ios/show-external-purchase-custom-link-notice-ios
  /// Parameter noticeType: Notice type determining the style of disclosure
  Future<ExternalPurchaseCustomLinkNoticeResultIOS> showExternalPurchaseCustomLinkNoticeIOS(ExternalPurchaseCustomLinkNoticeTypeIOS noticeType);
  /// Overlay Play billing in-app messages, such as payment issues or subscription price-change confirmations.
  /// OpenIAP availability: 2.1.0 / openiap-google 2.3.0
  /// (upstream API available since Play Billing 4.1.0).
  /// Returns a response code and, when the subscription status changes, the related purchase token.
  /// Throws OpenIapError.NotPrepared if billing client not ready.
  /// See: https://openiap.dev/docs/apis/android/show-in-app-messages-android
  Future<InAppMessageResultAndroid> showInAppMessagesAndroid({
    List<InAppMessageCategoryAndroid>? categories,
  });
  /// Present the manage-subscriptions sheet and return changed purchases (iOS 15+).
  /// See: https://openiap.dev/docs/apis/ios/show-manage-subscriptions-ios
  Future<List<PurchaseIOS>> showManageSubscriptionsIOS();
  /// Force sync transactions with the App Store (iOS 15+).
  /// See: https://openiap.dev/docs/apis/ios/sync-ios
  Future<bool> syncIOS();
  /// Verify a purchase against your own backend. Every VerifyPurchaseResult
  /// variant exposes isValid, so entitlement can be gated without inspecting the
  /// concrete type. Variants add their own metadata on top: IOS carries
  /// receipt/JWS fields, Android carries Play Store receipt fields, and Horizon
  /// carries grantTime.
  /// See: https://openiap.dev/docs/features/validation#verify-purchase
  Future<VerifyPurchaseResult> verifyPurchase({
    VerifyPurchaseAppleOptions? apple,
    VerifyPurchaseGoogleOptions? google,
    VerifyPurchaseHorizonOptions? horizon,
  });
  /// Verify via a managed provider without standing up your own server. The
  /// PurchaseVerificationProvider enum currently exposes only IAPKit; platform
  /// availability may differ by implementation.
  /// See: https://openiap.dev/docs/features/validation#verify-purchase-with-provider
  Future<VerifyPurchaseWithProviderResult> verifyPurchaseWithProvider({
    RequestVerifyPurchaseWithIapkitProps? iapkit,
    required PurchaseVerificationProvider provider,
  });
}

/// GraphQL root query operations.
abstract class QueryResolver {
  /// Whether this device allows purchases (StoreKit AppStore.canMakePayments).
  /// False while Screen Time or MDM blocks purchases; requestPurchase then
  /// rejects with iap-not-available. Reads the current value on every call and
  /// needs no connection, so check it before showing purchase UI.
  /// Available in Client Protocol 1.8.0 / openiap-apple 4.5.0.
  /// Reference: https://developer.apple.com/documentation/storekit/appstore/canmakepayments
  /// See: https://openiap.dev/docs/apis/ios/can-make-payments-ios
  Future<bool> canMakePaymentsIOS() => Future.error(UnsupportedError('canMakePaymentsIOS is not supported by this resolver'));
  /// Check eligibility for the external purchase notice sheet (iOS 17.4+).
  /// Uses ExternalPurchase.canPresent.
  /// See: https://openiap.dev/docs/apis/ios/can-present-external-purchase-notice-ios
  /// @deprecated Use isExternalPurchaseLinkAvailable instead. Scheduled for removal in client protocol 3.0.0.
  @Deprecated('Use isExternalPurchaseLinkAvailable instead. Scheduled for removal in client protocol 3.0.0.')
  Future<bool> canPresentExternalPurchaseNoticeIOS();
  /// Get the user's current entitlement for a product, using StoreKit 2 (iOS 15+).
  /// See: https://openiap.dev/docs/apis/ios/current-entitlement-ios
  Future<PurchaseIOS?> currentEntitlementIOS(String sku);
  /// Fetch products or subscriptions from the store.
  /// See: https://openiap.dev/docs/apis/fetch-products
  Future<FetchProductsResult> fetchProducts({
    required List<String> skus,
    ProductQueryType? type,
  });
  /// Get details of all currently active subscriptions (filters by subscriptionIds when provided).
  /// See: https://openiap.dev/docs/apis/get-active-subscriptions
  Future<List<ActiveSubscription>> getActiveSubscriptions([List<String>? subscriptionIds]);
  /// List every StoreKit transaction (finished + unfinished) for the current user.
  /// Requires the SKIncludeConsumableInAppPurchaseHistory Info.plist key in the host app
  /// for finished consumables to be included (iOS 18+).
  /// Unlike getAvailablePurchases, always returns the iOS-specific PurchaseIOS shape.
  /// See: https://openiap.dev/docs/apis/ios/get-all-transactions-ios
  Future<List<PurchaseIOS>> getAllTransactionsIOS();
  /// Fetch the app transaction (iOS 16+).
  /// See: https://openiap.dev/docs/apis/ios/get-app-transaction-ios
  Future<AppTransaction?> getAppTransactionIOS();
  /// List active purchases for the current user.
  /// See: https://openiap.dev/docs/apis/get-available-purchases
  Future<List<Purchase>> getAvailablePurchases({
    bool? alsoPublishToEventListenerIOS,
    bool? includeSuspendedAndroid,
    bool? onlyIncludeActiveItemsIOS,
  });
  /// Fetch Play Billing assets and loyalty text for developer-rendered Billing Choice screens.
  /// OpenIAP availability: 2.1.0 / openiap-google 2.3.0 (requires Play Billing 9.1.0+).
  /// Throws OpenIapError.NotPrepared if billing client is not ready.
  /// See: https://openiap.dev/docs/apis/android/get-billing-choice-info-android
  Future<BillingChoiceInfoAndroid> getBillingChoiceInfoAndroid({
    required BillingProgramAndroid billingProgram,
    required BillingChoiceImageLayoutAndroid playBillingChoiceImageLayout,
    String? userLocale,
  });
  /// Fetch a token for Apple's External Purchase Server reporting API (iOS 18.1+).
  /// Use this token to report transactions made through ExternalPurchaseCustomLink.
  /// Reference: https://developer.apple.com/documentation/storekit/externalpurchasecustomlink/token(for:)
  /// See: https://openiap.dev/docs/apis/ios/get-external-purchase-custom-link-token-ios
  /// Parameter tokenType: Use acquisition and services for the EU flow, or in-app and link-out for Japan (iOS 26.4+) and Brazil (iOS 26.5+).
  Future<ExternalPurchaseCustomLinkTokenResultIOS> getExternalPurchaseCustomLinkTokenIOS(ExternalPurchaseCustomLinkTokenTypeIOS tokenType);
  /// List unfinished StoreKit transactions in the queue.
  /// See: https://openiap.dev/docs/apis/ios/get-pending-transactions-ios
  Future<List<PurchaseIOS>> getPendingTransactionsIOS();
  /// Read the App Store-promoted product, if any (iOS 15+).
  /// OpenIAP consumes PurchaseIntent.intents on iOS 16.4+ and uses the
  /// StoreKit 1 observer only on iOS 15–16.3. When PurchaseIntent carries an
  /// externally redeemed win-back offer, OpenIAP preserves it for the next
  /// matching requestPurchase unless the caller supplies an explicit win-back or
  /// promotional offer.
  /// See: https://openiap.dev/docs/apis/ios/get-promoted-product-ios
  Future<ProductIOS?> getPromotedProductIOS();
  /// Get base64-encoded receipt data (legacy validation).
  /// See: https://openiap.dev/docs/apis/ios/get-receipt-data-ios
  Future<String?> getReceiptDataIOS();
  /// Return the store-authoritative country code: ISO 3166-1 alpha-3 on Apple
  /// platforms and alpha-2 on Android. The operation fails when the store cannot
  /// provide a value; implementations must not synthesize a locale fallback.
  /// See: https://openiap.dev/docs/apis/get-storefront
  Future<String> getStorefront();
  /// Return the JWS string for a transaction (StoreKit 2).
  /// See: https://openiap.dev/docs/apis/ios/get-transaction-jws-ios
  Future<String?> getTransactionJwsIOS(String sku);
  /// Check whether the user has any active subscription.
  /// See: https://openiap.dev/docs/apis/has-active-subscriptions
  Future<bool> hasActiveSubscriptions([List<String>? subscriptionIds]);
  /// Check eligibility for the custom-link variant of external purchase (iOS 18.1+).
  /// Returns true if the app can use custom external purchase links.
  /// Reference: https://developer.apple.com/documentation/storekit/externalpurchasecustomlink/iseligible
  /// See: https://openiap.dev/docs/apis/ios/is-eligible-for-external-purchase-custom-link-ios
  /// @deprecated Use isExternalPurchaseLinkAvailable instead. Scheduled for removal in client protocol 3.0.0.
  @Deprecated('Use isExternalPurchaseLinkAvailable instead. Scheduled for removal in client protocol 3.0.0.')
  Future<bool> isEligibleForExternalPurchaseCustomLinkIOS();
  /// Check intro-offer eligibility for a subscription group.
  /// See: https://openiap.dev/docs/apis/ios/is-eligible-for-intro-offer-ios
  Future<bool> isEligibleForIntroOfferIOS(String groupID);
  /// Whether this device and storefront may link out to an external purchase
  /// with openExternalPurchaseLink. Returns false instead of throwing when the
  /// store program is not enabled or the user is not eligible.
  /// Available in Client Protocol 1.5.0 / openiap-apple 4.2.0 / openiap-google 4.2.0
  /// (requires iOS 17.4+ or Play Billing 8.2.1+).
  /// See: https://openiap.dev/docs/apis/is-external-purchase-link-available
  Future<bool> isExternalPurchaseLinkAvailable();
  /// Check whether a transaction's JWS verification passed (StoreKit 2).
  /// See: https://openiap.dev/docs/apis/ios/is-transaction-verified-ios
  Future<bool> isTransactionVerifiedIOS(String sku);
  /// Get the latest verified transaction for a product, using StoreKit 2.
  /// See: https://openiap.dev/docs/apis/ios/latest-transaction-ios
  Future<PurchaseIOS?> latestTransactionIOS(String sku);
  /// Get subscription status objects from StoreKit 2 (iOS 15+).
  /// See: https://openiap.dev/docs/apis/ios/subscription-status-ios
  Future<List<SubscriptionStatusIOS>> subscriptionStatusIOS(String sku);
  /// Verify app acquisition independently of in-app purchases.
  /// An integrity token requires backend verification; it is not a license verdict.
  /// Available in Client Protocol 1.0.1 / openiap-apple 4.0.1 / openiap-google 4.0.1.
  /// See: https://openiap.dev/docs/apis/verify-app-ownership
  Future<AppOwnershipVerificationResult> verifyAppOwnership({
    VerifyAppOwnershipOptionsIOS? apple,
    PlayIntegrityParamsAndroid? google,
  }) => Future.error(UnsupportedError('verifyAppOwnership is not supported by this resolver'));
}

/// GraphQL root subscription operations.
abstract class SubscriptionResolver {
  /// Fires when a user selects developer billing in an External Payments or
  /// Billing Choice flow (Android only). The payload can contain an external
  /// transaction token, link URI, original transaction ID, and selected products.
  /// Billing Choice payload fields are available in OpenIAP 2.1.0 /
  /// openiap-google 2.3.0 (requires Play Billing 9.1.0+).
  Future<DeveloperProvidedBillingDetailsAndroid> developerProvidedBillingAndroid();
  /// Fires when the App Store surfaces a promoted product (iOS only).
  /// A win-back offer attached to PurchaseIntent is preserved for the next
  /// matching requestPurchase unless the caller supplies an explicit win-back or
  /// promotional offer.
  Future<String> promotedProductIOS();
  /// Fires when a purchase fails or is cancelled
  Future<PurchaseError> purchaseError();
  /// Fires when a purchase completes successfully or a pending purchase resolves
  /// Options can opt iOS listeners into duplicate StoreKit transaction replays
  /// for diagnostics; default listeners receive one event per transaction ID
  /// during a single connection session.
  Future<Purchase> purchaseUpdated({
    bool? dedupeTransactionIOS,
  });
  /// Fires when a subscription enters a billing-issue state that needs user action
  /// (payment method failed, card expired, etc.). Cross-platform unification:
  ///
  /// - iOS 16.4+ / Mac Catalyst 16.4+ / visionOS 1.0+: delivered via StoreKit 2
  ///   `Message.Reason.billingIssue`.
  /// - Android (Play flavor, Billing 8.1+): emitted when `isSuspended == true` is first detected
  ///   on a previously healthy subscription. Requires Google Play Billing Library 8.1.0 or newer.
  /// - Android (Horizon flavor): NOT emitted. The Horizon Billing Compatibility SDK implements
  ///   the Play Billing 7.0 API surface which does not expose a suspended-subscription signal.
  /// - Android (Amazon flavor): NOT emitted. Amazon Appstore IAP does not expose an
  ///   equivalent subscription billing-issue signal.
  ///
  /// Listeners should not assume the event will fire on every store. Direct users to the
  /// platform subscription management UI (`deepLinkToSubscriptions`) to resolve the issue.
  Future<Purchase> subscriptionBillingIssue();
  /// Fires when a user selects alternative billing in the User Choice Billing dialog (Android only)
  /// Only triggered when the user selects alternative billing instead of Google Play billing
  Future<UserChoiceBillingDetails> userChoiceBillingAndroid();
}

// MARK: - Root Operation Helpers

// MARK: - Mutation Helpers

typedef MutationAcknowledgePurchaseAndroidHandler = Future<bool> Function(String purchaseToken);
typedef MutationBeginRefundRequestIOSHandler = Future<String?> Function(String sku);
typedef MutationClearTransactionIOSHandler = Future<bool> Function();
typedef MutationConsumePurchaseAndroidHandler = Future<bool> Function(String purchaseToken);
typedef MutationCreateBillingProgramReportingDetailsAndroidHandler = Future<BillingProgramReportingDetailsAndroid> Function({
  required BillingProgramAndroid program,
  DeveloperBillingTypeAndroid? developerBillingType,
});
typedef MutationDeepLinkToSubscriptionsHandler = Future<void> Function({
  String? packageNameAndroid,
  String? skuAndroid,
});
typedef MutationEndConnectionHandler = Future<bool> Function();
typedef MutationFinishTransactionHandler = Future<void> Function({
  required PurchaseInput purchase,
  bool? isConsumable,
});
typedef MutationInitConnectionHandler = Future<bool> Function({
  BillingChoiceScreenTypeAndroid? billingChoiceScreenTypeAndroid,
  BillingProgramAndroid? enableBillingProgramAndroid,
});
typedef MutationIsBillingProgramAvailableAndroidHandler = Future<BillingProgramAvailabilityResultAndroid> Function(BillingProgramAndroid program);
typedef MutationLaunchExternalLinkAndroidHandler = Future<bool> Function({
  required BillingProgramAndroid billingProgram,
  String? externalTransactionToken,
  required ExternalLinkLaunchModeAndroid launchMode,
  required ExternalLinkTypeAndroid linkType,
  required String linkUri,
});
typedef MutationOpenExternalPurchaseLinkHandler = Future<ExternalPurchaseLinkResult> Function(ExternalPurchaseLinkRequest request);
typedef MutationOpenRedeemOfferCodeHandler = Future<Purchase?> Function();
typedef MutationPresentExternalPurchaseLinkIOSHandler = Future<ExternalPurchaseLinkResultIOS> Function(String url);
typedef MutationPresentExternalPurchaseNoticeSheetIOSHandler = Future<ExternalPurchaseNoticeResultIOS> Function();
typedef MutationRequestPurchaseHandler = Future<RequestPurchaseResult?> Function(RequestPurchaseProps params);
typedef MutationRestorePurchasesHandler = Future<void> Function();
typedef MutationShowAlternativeBillingOnlyInformationDialogAndroidHandler = Future<BillingResultAndroid> Function();
typedef MutationShowBillingProgramInformationDialogAndroidHandler = Future<BillingResultAndroid> Function({
  required BillingProgramAndroid billingProgram,
  required String externalTransactionToken,
});
typedef MutationShowExternalPurchaseCustomLinkNoticeIOSHandler = Future<ExternalPurchaseCustomLinkNoticeResultIOS> Function(ExternalPurchaseCustomLinkNoticeTypeIOS noticeType);
typedef MutationShowInAppMessagesAndroidHandler = Future<InAppMessageResultAndroid> Function({
  List<InAppMessageCategoryAndroid>? categories,
});
typedef MutationShowManageSubscriptionsIOSHandler = Future<List<PurchaseIOS>> Function();
typedef MutationSyncIOSHandler = Future<bool> Function();
typedef MutationVerifyPurchaseHandler = Future<VerifyPurchaseResult> Function({
  VerifyPurchaseAppleOptions? apple,
  VerifyPurchaseGoogleOptions? google,
  VerifyPurchaseHorizonOptions? horizon,
});
typedef MutationVerifyPurchaseWithProviderHandler = Future<VerifyPurchaseWithProviderResult> Function({
  RequestVerifyPurchaseWithIapkitProps? iapkit,
  required PurchaseVerificationProvider provider,
});

class MutationHandlers {
  const MutationHandlers({
    this.acknowledgePurchaseAndroid,
    this.beginRefundRequestIOS,
    this.clearTransactionIOS,
    this.consumePurchaseAndroid,
    this.createBillingProgramReportingDetailsAndroid,
    this.deepLinkToSubscriptions,
    this.endConnection,
    this.finishTransaction,
    this.initConnection,
    this.isBillingProgramAvailableAndroid,
    this.launchExternalLinkAndroid,
    this.openExternalPurchaseLink,
    this.openRedeemOfferCode,
    this.presentExternalPurchaseLinkIOS,
    this.presentExternalPurchaseNoticeSheetIOS,
    this.requestPurchase,
    this.restorePurchases,
    this.showAlternativeBillingOnlyInformationDialogAndroid,
    this.showBillingProgramInformationDialogAndroid,
    this.showExternalPurchaseCustomLinkNoticeIOS,
    this.showInAppMessagesAndroid,
    this.showManageSubscriptionsIOS,
    this.syncIOS,
    this.verifyPurchase,
    this.verifyPurchaseWithProvider,
  });

  final MutationAcknowledgePurchaseAndroidHandler? acknowledgePurchaseAndroid;
  final MutationBeginRefundRequestIOSHandler? beginRefundRequestIOS;
  final MutationClearTransactionIOSHandler? clearTransactionIOS;
  final MutationConsumePurchaseAndroidHandler? consumePurchaseAndroid;
  final MutationCreateBillingProgramReportingDetailsAndroidHandler? createBillingProgramReportingDetailsAndroid;
  final MutationDeepLinkToSubscriptionsHandler? deepLinkToSubscriptions;
  final MutationEndConnectionHandler? endConnection;
  final MutationFinishTransactionHandler? finishTransaction;
  final MutationInitConnectionHandler? initConnection;
  final MutationIsBillingProgramAvailableAndroidHandler? isBillingProgramAvailableAndroid;
  final MutationLaunchExternalLinkAndroidHandler? launchExternalLinkAndroid;
  final MutationOpenExternalPurchaseLinkHandler? openExternalPurchaseLink;
  final MutationOpenRedeemOfferCodeHandler? openRedeemOfferCode;
  @Deprecated('Use openExternalPurchaseLink instead. Scheduled for removal in client protocol 3.0.0.')
  final MutationPresentExternalPurchaseLinkIOSHandler? presentExternalPurchaseLinkIOS;
  @Deprecated('Use openExternalPurchaseLink instead. Scheduled for removal in client protocol 3.0.0.')
  final MutationPresentExternalPurchaseNoticeSheetIOSHandler? presentExternalPurchaseNoticeSheetIOS;
  final MutationRequestPurchaseHandler? requestPurchase;
  final MutationRestorePurchasesHandler? restorePurchases;
  final MutationShowAlternativeBillingOnlyInformationDialogAndroidHandler? showAlternativeBillingOnlyInformationDialogAndroid;
  final MutationShowBillingProgramInformationDialogAndroidHandler? showBillingProgramInformationDialogAndroid;
  final MutationShowExternalPurchaseCustomLinkNoticeIOSHandler? showExternalPurchaseCustomLinkNoticeIOS;
  final MutationShowInAppMessagesAndroidHandler? showInAppMessagesAndroid;
  final MutationShowManageSubscriptionsIOSHandler? showManageSubscriptionsIOS;
  final MutationSyncIOSHandler? syncIOS;
  final MutationVerifyPurchaseHandler? verifyPurchase;
  final MutationVerifyPurchaseWithProviderHandler? verifyPurchaseWithProvider;
}

// MARK: - Query Helpers

typedef QueryCanMakePaymentsIOSHandler = Future<bool> Function();
typedef QueryCanPresentExternalPurchaseNoticeIOSHandler = Future<bool> Function();
typedef QueryCurrentEntitlementIOSHandler = Future<PurchaseIOS?> Function(String sku);
typedef QueryFetchProductsHandler = Future<FetchProductsResult> Function({
  required List<String> skus,
  ProductQueryType? type,
});
typedef QueryGetActiveSubscriptionsHandler = Future<List<ActiveSubscription>> Function([List<String>? subscriptionIds]);
typedef QueryGetAllTransactionsIOSHandler = Future<List<PurchaseIOS>> Function();
typedef QueryGetAppTransactionIOSHandler = Future<AppTransaction?> Function();
typedef QueryGetAvailablePurchasesHandler = Future<List<Purchase>> Function({
  bool? alsoPublishToEventListenerIOS,
  bool? includeSuspendedAndroid,
  bool? onlyIncludeActiveItemsIOS,
});
typedef QueryGetBillingChoiceInfoAndroidHandler = Future<BillingChoiceInfoAndroid> Function({
  required BillingProgramAndroid billingProgram,
  required BillingChoiceImageLayoutAndroid playBillingChoiceImageLayout,
  String? userLocale,
});
typedef QueryGetExternalPurchaseCustomLinkTokenIOSHandler = Future<ExternalPurchaseCustomLinkTokenResultIOS> Function(ExternalPurchaseCustomLinkTokenTypeIOS tokenType);
typedef QueryGetPendingTransactionsIOSHandler = Future<List<PurchaseIOS>> Function();
typedef QueryGetPromotedProductIOSHandler = Future<ProductIOS?> Function();
typedef QueryGetReceiptDataIOSHandler = Future<String?> Function();
typedef QueryGetStorefrontHandler = Future<String> Function();
typedef QueryGetTransactionJwsIOSHandler = Future<String?> Function(String sku);
typedef QueryHasActiveSubscriptionsHandler = Future<bool> Function([List<String>? subscriptionIds]);
typedef QueryIsEligibleForExternalPurchaseCustomLinkIOSHandler = Future<bool> Function();
typedef QueryIsEligibleForIntroOfferIOSHandler = Future<bool> Function(String groupID);
typedef QueryIsExternalPurchaseLinkAvailableHandler = Future<bool> Function();
typedef QueryIsTransactionVerifiedIOSHandler = Future<bool> Function(String sku);
typedef QueryLatestTransactionIOSHandler = Future<PurchaseIOS?> Function(String sku);
typedef QuerySubscriptionStatusIOSHandler = Future<List<SubscriptionStatusIOS>> Function(String sku);
typedef QueryVerifyAppOwnershipHandler = Future<AppOwnershipVerificationResult> Function({
  VerifyAppOwnershipOptionsIOS? apple,
  PlayIntegrityParamsAndroid? google,
});

class QueryHandlers {
  const QueryHandlers({
    this.canMakePaymentsIOS,
    this.canPresentExternalPurchaseNoticeIOS,
    this.currentEntitlementIOS,
    this.fetchProducts,
    this.getActiveSubscriptions,
    this.getAllTransactionsIOS,
    this.getAppTransactionIOS,
    this.getAvailablePurchases,
    this.getBillingChoiceInfoAndroid,
    this.getExternalPurchaseCustomLinkTokenIOS,
    this.getPendingTransactionsIOS,
    this.getPromotedProductIOS,
    this.getReceiptDataIOS,
    this.getStorefront,
    this.getTransactionJwsIOS,
    this.hasActiveSubscriptions,
    this.isEligibleForExternalPurchaseCustomLinkIOS,
    this.isEligibleForIntroOfferIOS,
    this.isExternalPurchaseLinkAvailable,
    this.isTransactionVerifiedIOS,
    this.latestTransactionIOS,
    this.subscriptionStatusIOS,
    this.verifyAppOwnership,
  });

  final QueryCanMakePaymentsIOSHandler? canMakePaymentsIOS;
  @Deprecated('Use isExternalPurchaseLinkAvailable instead. Scheduled for removal in client protocol 3.0.0.')
  final QueryCanPresentExternalPurchaseNoticeIOSHandler? canPresentExternalPurchaseNoticeIOS;
  final QueryCurrentEntitlementIOSHandler? currentEntitlementIOS;
  final QueryFetchProductsHandler? fetchProducts;
  final QueryGetActiveSubscriptionsHandler? getActiveSubscriptions;
  final QueryGetAllTransactionsIOSHandler? getAllTransactionsIOS;
  final QueryGetAppTransactionIOSHandler? getAppTransactionIOS;
  final QueryGetAvailablePurchasesHandler? getAvailablePurchases;
  final QueryGetBillingChoiceInfoAndroidHandler? getBillingChoiceInfoAndroid;
  final QueryGetExternalPurchaseCustomLinkTokenIOSHandler? getExternalPurchaseCustomLinkTokenIOS;
  final QueryGetPendingTransactionsIOSHandler? getPendingTransactionsIOS;
  final QueryGetPromotedProductIOSHandler? getPromotedProductIOS;
  final QueryGetReceiptDataIOSHandler? getReceiptDataIOS;
  final QueryGetStorefrontHandler? getStorefront;
  final QueryGetTransactionJwsIOSHandler? getTransactionJwsIOS;
  final QueryHasActiveSubscriptionsHandler? hasActiveSubscriptions;
  @Deprecated('Use isExternalPurchaseLinkAvailable instead. Scheduled for removal in client protocol 3.0.0.')
  final QueryIsEligibleForExternalPurchaseCustomLinkIOSHandler? isEligibleForExternalPurchaseCustomLinkIOS;
  final QueryIsEligibleForIntroOfferIOSHandler? isEligibleForIntroOfferIOS;
  final QueryIsExternalPurchaseLinkAvailableHandler? isExternalPurchaseLinkAvailable;
  final QueryIsTransactionVerifiedIOSHandler? isTransactionVerifiedIOS;
  final QueryLatestTransactionIOSHandler? latestTransactionIOS;
  final QuerySubscriptionStatusIOSHandler? subscriptionStatusIOS;
  final QueryVerifyAppOwnershipHandler? verifyAppOwnership;
}

// MARK: - Subscription Helpers

typedef SubscriptionDeveloperProvidedBillingAndroidHandler = Future<DeveloperProvidedBillingDetailsAndroid> Function();
typedef SubscriptionPromotedProductIOSHandler = Future<String> Function();
typedef SubscriptionPurchaseErrorHandler = Future<PurchaseError> Function();
typedef SubscriptionPurchaseUpdatedHandler = Future<Purchase> Function({
  bool? dedupeTransactionIOS,
});
typedef SubscriptionSubscriptionBillingIssueHandler = Future<Purchase> Function();
typedef SubscriptionUserChoiceBillingAndroidHandler = Future<UserChoiceBillingDetails> Function();

class SubscriptionHandlers {
  const SubscriptionHandlers({
    this.developerProvidedBillingAndroid,
    this.promotedProductIOS,
    this.purchaseError,
    this.purchaseUpdated,
    this.subscriptionBillingIssue,
    this.userChoiceBillingAndroid,
  });

  final SubscriptionDeveloperProvidedBillingAndroidHandler? developerProvidedBillingAndroid;
  final SubscriptionPromotedProductIOSHandler? promotedProductIOS;
  final SubscriptionPurchaseErrorHandler? purchaseError;
  final SubscriptionPurchaseUpdatedHandler? purchaseUpdated;
  final SubscriptionSubscriptionBillingIssueHandler? subscriptionBillingIssue;
  final SubscriptionUserChoiceBillingAndroidHandler? userChoiceBillingAndroid;
}
