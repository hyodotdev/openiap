// Hand-written Xamarin.iOS / .NET-for-iOS API definition for the
// OpenIAP.xcframework Objective-C surface declared in
// `packages/apple/Sources/OpenIapModule+ObjC.swift`.
//
// The binding ships in the NuGet package, so a stub stays until a major
// release even after `OpenIap.Maui/Platforms/iOS/OpenIapIOS.cs` stops calling it.

#nullable enable

using System;
using Foundation;
using ObjCRuntime;

namespace OpenIap.Maui.Bindings.iOS;

[BaseType(typeof(NSObject), Name = "OpenIapModule")]
[DisableDefaultCtor]
interface OpenIapModule
{
    [Static]
    [Export("sharedInstance")]
    OpenIapModule SharedInstance();

    // -- Connection ---------------------------------------------------------

    [Export("initConnectionWithCompletion:")]
    [Async]
    void InitConnection(Action<bool, NSError?> completion);

    [Export("endConnectionWithCompletion:")]
    [Async]
    void EndConnection(Action<bool, NSError?> completion);

    // -- Products / Promoted ------------------------------------------------

    [Export("fetchProductsWithSkus:type:completion:")]
    [Async]
    void FetchProducts(string[] skus, [NullAllowed] string type, Action<NSArray?, NSError?> completion);

    [Export("getPromotedProductIOSWithCompletion:")]
    [Async]
    void GetPromotedProductIOS(Action<NSObject?, NSError?> completion);

    // -- Purchase ----------------------------------------------------------

    [Obsolete("Unused by OpenIap.Maui; it will be removed in the next major release.")]
    [Export("requestPurchaseWithSku:quantity:type:completion:")]
    [Async]
    void RequestPurchase(string sku, nint quantity, [NullAllowed] string type, Action<NSObject?, NSError?> completion);

    [Export("requestPurchaseWithPayload:completion:")]
    [Async]
    void RequestPurchaseWithPayload(NSDictionary payload, Action<NSObject?, NSError?> completion);

    [Obsolete("Unused by OpenIap.Maui; it will be removed in the next major release.")]
    [Export("requestSubscriptionWithSku:offer:compactJWS:promotionalOfferJWS:winBackOfferId:billingPlanType:completion:")]
    [Async]
    void RequestSubscriptionExtended(
        string sku,
        [NullAllowed] NSDictionary offer,
        [NullAllowed] string compactJWS,
        [NullAllowed] NSDictionary promotionalOfferJWS,
        [NullAllowed] string winBackOfferId,
        [NullAllowed] string billingPlanType,
        Action<NSObject?, NSError?> completion);

    [Export("restorePurchasesWithCompletion:")]
    [Async]
    void RestorePurchases(Action<NSError?> completion);

    [Obsolete("Unused by OpenIap.Maui; it will be removed in the next major release.")]
    [Export("getAvailablePurchasesWithCompletion:")]
    [Async]
    void GetAvailablePurchases(Action<NSArray?, NSError?> completion);

    [Export("getAvailablePurchasesWithOptions:completion:")]
    [Async]
    void GetAvailablePurchasesWithOptions([NullAllowed] NSDictionary options, Action<NSArray?, NSError?> completion);

    [Export("getAllTransactionsIOSWithCompletion:")]
    [Async]
    void GetAllTransactionsIOS(Action<NSArray?, NSError?> completion);

    [Export("syncIOSWithCompletion:")]
    [Async]
    void SyncIOS(Action<bool, NSError?> completion);

    [Export("deepLinkToSubscriptionsWithCompletion:")]
    [Async]
    void DeepLinkToSubscriptions(Action<NSError?> completion);

    [Obsolete("Unused by OpenIap.Maui; it will be removed in the next major release.")]
    [Export("finishTransactionWithPurchaseId:productId:isConsumable:completion:")]
    [Async]
    void FinishTransaction(string purchaseId, string productId, bool isConsumable, Action<NSError?> completion);

    [Export("finishTransactionWithPurchaseJSON:isConsumable:completion:")]
    [Async]
    void FinishTransactionWithPurchaseJSON(string purchaseJSON, bool isConsumable, Action<NSError?> completion);

    [Export("getPendingTransactionsIOSWithCompletion:")]
    [Async]
    void GetPendingTransactionsIOS(Action<NSArray?, NSError?> completion);

    [Export("clearTransactionIOSWithCompletion:")]
    [Async]
    void ClearTransactionIOS(Action<bool, NSError?> completion);

    [Export("getReceiptDataIOSWithCompletion:")]
    [Async]
    void GetReceiptDataIOS(Action<string?, NSError?> completion);

    // -- Verification ------------------------------------------------------

    [Export("verifyAppOwnershipWithOptions:completion:")]
    [Async]
    void VerifyAppOwnership([NullAllowed] NSDictionary options, Action<NSObject?, NSError?> completion);

    [Export("verifyPurchaseWithSku:completion:")]
    [Async]
    void VerifyPurchase(string sku, Action<NSDictionary?, NSError?> completion);

    [Obsolete("Unused by OpenIap.Maui; it will be removed in the next major release.")]
    [Export("verifyPurchaseWithProviderObjCWithProvider:apiKey:jws:completion:")]
    [Async]
    void VerifyPurchaseWithProvider(
        string provider,
        [NullAllowed] string apiKey,
        [NullAllowed] string jws,
        Action<NSDictionary?, NSError?> completion);

    [Export("verifyPurchaseWithProviderObjCWithPayload:completion:")]
    [Async]
    void VerifyPurchaseWithProviderPayload(
        NSDictionary payload,
        Action<NSDictionary?, NSError?> completion);

    // -- Storefront / Subscriptions ----------------------------------------

    [Export("getStorefrontWithCompletion:")]
    [Async]
    void GetStorefront(Action<string?, NSError?> completion);

    [Obsolete("Unused by OpenIap.Maui; it will be removed in the next major release.")]
    [Export("getActiveSubscriptionsWithCompletion:")]
    [Async]
    void GetActiveSubscriptions(Action<NSArray?, NSError?> completion);

    [Export("getActiveSubscriptionsWithSubscriptionIds:completion:")]
    [Async]
    void GetActiveSubscriptions([NullAllowed] string[] subscriptionIds, Action<NSArray?, NSError?> completion);

    [Obsolete("Unused by OpenIap.Maui; it will be removed in the next major release.")]
    [Export("hasActiveSubscriptionsWithCompletion:")]
    [Async]
    void HasActiveSubscriptions(Action<bool, NSError?> completion);

    [Export("hasActiveSubscriptionsWithSubscriptionIds:completion:")]
    [Async]
    void HasActiveSubscriptions([NullAllowed] string[] subscriptionIds, Action<bool, NSError?> completion);

    [Export("subscriptionStatusIOSWithSku:completion:")]
    [Async]
    void SubscriptionStatusIOS(string sku, Action<NSArray?, NSError?> completion);

    [Export("currentEntitlementIOSWithSku:completion:")]
    [Async]
    void CurrentEntitlementIOS(string sku, Action<NSObject?, NSError?> completion);

    [Export("latestTransactionIOSWithSku:completion:")]
    [Async]
    void LatestTransactionIOS(string sku, Action<NSObject?, NSError?> completion);

    [Export("beginRefundRequestIOSWithSku:completion:")]
    [Async]
    void BeginRefundRequestIOS(string sku, Action<string?, NSError?> completion);

    [Export("isEligibleForIntroOfferIOSWithGroupID:completion:")]
    [Async]
    void IsEligibleForIntroOfferIOS(string groupId, Action<bool, NSError?> completion);

    [Export("canMakePaymentsIOSWithCompletion:")]
    [Async]
    void CanMakePaymentsIOS(Action<bool, NSError?> completion);

    [Export("isTransactionVerifiedIOSWithSku:completion:")]
    [Async]
    void IsTransactionVerifiedIOS(string sku, Action<bool, NSError?> completion);

    [Export("getTransactionJwsIOSWithSku:completion:")]
    [Async]
    void GetTransactionJwsIOS(string sku, Action<string?, NSError?> completion);

    [Export("getAppTransactionIOSWithCompletion:")]
    [Async]
    [Introduced(PlatformName.iOS, 16, 0)]
    [Introduced(PlatformName.MacCatalyst, 16, 0)]
    void GetAppTransactionIOS(Action<NSObject?, NSError?> completion);

    [Export("openRedeemOfferCodeWithCompletion:")]
    [Async]
    void OpenRedeemOfferCode(Action<NSObject?, NSError?> completion);

    [Export("showManageSubscriptionsIOSWithCompletion:")]
    [Async]
    void ShowManageSubscriptionsIOS(Action<NSArray?, NSError?> completion);

    [Export("presentExternalPurchaseLinkIOSWithUrl:completion:")]
    [Async]
    [Introduced(PlatformName.iOS, 16, 0)]
    [Introduced(PlatformName.MacCatalyst, 16, 0)]
    void PresentExternalPurchaseLinkIOS(string url, Action<NSObject?, NSError?> completion);

    [Export("presentExternalPurchaseNoticeSheetIOSWithCompletion:")]
    [Async]
    [Introduced(PlatformName.iOS, 17, 4)]
    [Introduced(PlatformName.MacCatalyst, 17, 4)]
    void PresentExternalPurchaseNoticeSheetIOS(Action<NSObject?, NSError?> completion);

    [Export("canPresentExternalPurchaseNoticeIOSWithCompletion:")]
    [Async]
    [Introduced(PlatformName.iOS, 17, 4)]
    [Introduced(PlatformName.MacCatalyst, 17, 4)]
    void CanPresentExternalPurchaseNoticeIOS(Action<bool, NSError?> completion);

    [Export("isEligibleForExternalPurchaseCustomLinkIOSWithCompletion:")]
    [Async]
    [Introduced(PlatformName.iOS, 18, 1)]
    [Introduced(PlatformName.MacCatalyst, 18, 1)]
    void IsEligibleForExternalPurchaseCustomLinkIOS(Action<bool, NSError?> completion);

    [Export("getExternalPurchaseCustomLinkTokenIOSWithTokenType:completion:")]
    [Async]
    [Introduced(PlatformName.iOS, 18, 1)]
    [Introduced(PlatformName.MacCatalyst, 18, 1)]
    void GetExternalPurchaseCustomLinkTokenIOS(string tokenType, Action<NSObject?, NSError?> completion);

    [Export("showExternalPurchaseCustomLinkNoticeIOSWithNoticeType:completion:")]
    [Async]
    [Introduced(PlatformName.iOS, 18, 1)]
    [Introduced(PlatformName.MacCatalyst, 18, 1)]
    void ShowExternalPurchaseCustomLinkNoticeIOS(string noticeType, Action<NSObject?, NSError?> completion);

    [Export("isExternalPurchaseLinkAvailableWithCompletion:")]
    [Async]
    void IsExternalPurchaseLinkAvailable(Action<bool, NSError?> completion);

    [Export("openExternalPurchaseLinkWithRequest:completion:")]
    [Async]
    void OpenExternalPurchaseLink(NSDictionary request, Action<NSObject?, NSError?> completion);

    // -- Listeners ---------------------------------------------------------

    [Export("addPurchaseUpdatedListener:")]
    NSObject AddPurchaseUpdatedListener(Action<NSDictionary> callback);

    [Export("addPurchaseUpdatedListener:dedupeTransactionIOS:")]
    NSObject AddPurchaseUpdatedListener(
        Action<NSDictionary> callback,
        bool dedupeTransactionIOS);

    [Export("addPurchaseErrorListener:")]
    NSObject AddPurchaseErrorListener(Action<NSDictionary> callback);

    [Export("addPromotedProductListener:")]
    NSObject AddPromotedProductListener(Action<NSString?> callback);

    [Export("addSubscriptionBillingIssueListener:")]
    NSObject AddSubscriptionBillingIssueListener(Action<NSDictionary> callback);

    [Export("removeListener:")]
    void RemoveListener(NSObject subscription);

    [Obsolete("Unused by OpenIap.Maui; it will be removed in the next major release.")]
    [Export("removeAllListenersObjC")]
    void RemoveAllListeners();
}
