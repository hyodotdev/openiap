using OpenIap.Maui.Example.Utils;

namespace OpenIap.Maui.Example.Components;

/// <summary>Calls every store API that needs no purchase, sign-in, or store screen.</summary>
public sealed class StoreApiCheck : VerticalStackLayout
{
    /// <summary>Run returns whether the store's answer makes sense, not only that it answered.</summary>
    private sealed record Check(string Name, Func<Task<bool>> Run);

    private static readonly string CertifiedId = Constants.NonConsumableProductIds[0];

    private static QueryResolver Iap => OpenIapClient.Query;

    private static readonly Check[] SharedChecks =
    [
        new("fetchProducts all", () => LoadsAsync(
            [.. Constants.ProductIds, .. Constants.SubscriptionProductIds], ProductQueryType.All, ProductType.InApp, ProductType.Subs)),
        new("fetchProducts in-app", () => LoadsAsync(Constants.ProductIds, ProductQueryType.InApp, ProductType.InApp)),
        new("fetchProducts subs", () => LoadsAsync(Constants.SubscriptionProductIds, ProductQueryType.Subs, ProductType.Subs)),
        new("getStorefront", async () => (await Iap.GetStorefrontAsync()).Length > 0),
        new("getAvailablePurchases", async () =>
            (await Iap.GetAvailablePurchasesAsync()).All(purchase => purchase.ProductId.Length > 0)),
        new("getActiveSubscriptions", async () =>
            (await Iap.GetActiveSubscriptionsAsync()).All(subscription => subscription.ProductId.Length > 0)),
        new("hasActiveSubscriptions", async () =>
            await Iap.HasActiveSubscriptionsAsync() == (await Iap.GetActiveSubscriptionsAsync()).Count > 0),
        new("isExternalPurchaseLinkAvailable", async () =>
        {
            await Iap.IsExternalPurchaseLinkAvailableAsync();
            return true;
        }),
    ];

    private static readonly Check[] AndroidChecks =
    [
        new("isBillingProgramAvailableAndroid", async () =>
        {
            const BillingProgramAndroid program = BillingProgramAndroid.ExternalOffer;
            var result = await OpenIapClient.Mutation.IsBillingProgramAvailableAndroidAsync(program);
            return result.BillingProgram == program;
        }),
    ];

    private static readonly Check[] IosChecks =
    [
        new("canMakePaymentsIOS", () => Iap.CanMakePaymentsIOSAsync()),
        new("currentEntitlementIOS", async () =>
            (await Iap.CurrentEntitlementIOSAsync(CertifiedId))?.ProductId
            == CertifiedIn((await Iap.GetAvailablePurchasesAsync()).Select(purchase => purchase.ProductId))),
        new("latestTransactionIOS", async () =>
            (await Iap.LatestTransactionIOSAsync(CertifiedId))?.ProductId
            == CertifiedIn((await Iap.GetAllTransactionsIOSAsync()).Select(purchase => purchase.ProductId))),
        new("isTransactionVerifiedIOS", async () =>
            await Iap.IsTransactionVerifiedIOSAsync(CertifiedId)
            == (await Iap.LatestTransactionIOSAsync(CertifiedId) is not null)),
        new("getTransactionJwsIOS", async () =>
            string.IsNullOrEmpty(await Iap.GetTransactionJwsIOSAsync(CertifiedId))
            == (await Iap.LatestTransactionIOSAsync(CertifiedId) is null)),
        new("getAllTransactionsIOS", async () =>
            (await Iap.GetAllTransactionsIOSAsync()).All(purchase => purchase.ProductId.Length > 0)),
        new("getPendingTransactionsIOS", async () =>
            (await Iap.GetPendingTransactionsIOSAsync()).All(purchase => purchase.ProductId.Length > 0)),
        new("subscriptionStatusIOS", async () =>
            (await Iap.SubscriptionStatusIOSAsync(Constants.DefaultSubscriptionProductId))
            .All(status => status.State.Length > 0)),
        new("isEligibleForIntroOfferIOS", async () =>
        {
            var request = new ProductRequest { Skus = Constants.SubscriptionProductIds, Type = ProductQueryType.Subs };
            var result = await Iap.FetchProductsAsync(request) as FetchProductsResultSubscriptions;
            var groupId = (result?.Value ?? []).OfType<ProductSubscriptionIOS>()
                .Select(product => product.SubscriptionGroupIdIOS)
                .FirstOrDefault(id => id is not null);
            if (groupId is null) return false;
            await Iap.IsEligibleForIntroOfferIOSAsync(groupId);
            return true;
        }),
        new("getReceiptDataIOS", async () => await Iap.GetReceiptDataIOSAsync() != ""),
        // Null unless the app was opened from a promoted product.
        new("getPromotedProductIOS", async () => (await Iap.GetPromotedProductIOSAsync())?.Id != ""),
#pragma warning disable CS0618 // Deprecated, and still published until client protocol 2.0.0.
        new("canPresentExternalPurchaseNoticeIOS", async () =>
        {
            await Iap.CanPresentExternalPurchaseNoticeIOSAsync();
            return true;
        }),
        new("isEligibleForExternalPurchaseCustomLinkIOS", async () =>
        {
            await Iap.IsEligibleForExternalPurchaseCustomLinkIOSAsync();
            return true;
        }),
#pragma warning restore CS0618
    ];

    private readonly Button _button = new() { Text = "Check Store APIs" };
    private readonly Label _summary = new() { FontAttributes = FontAttributes.Bold, IsVisible = false };
    private readonly VerticalStackLayout _results = new() { Spacing = 4 };

    public StoreApiCheck()
    {
        Spacing = 8;
        _button.Clicked += async (_, _) => await RunChecksAsync();
        Children.Add(_button);
        Children.Add(_summary);
        Children.Add(_results);
    }

    /// <summary>
    /// Whether the priced items have exactly these types. Google Play answers an
    /// unknown SKU with a placeholder that has no price.
    /// </summary>
    private static async Task<bool> LoadsAsync(
        IReadOnlyList<string> skus, ProductQueryType type, params ProductType[] expected)
    {
        IEnumerable<object> items = await Iap.FetchProductsAsync(new ProductRequest { Skus = skus, Type = type }) switch
        {
            FetchProductsResultAll all => all.Value ?? [],
            FetchProductsResultProducts products => products.Value ?? [],
            FetchProductsResultSubscriptions subscriptions => subscriptions.Value ?? [],
            _ => [],
        };
        return items.OfType<ProductCommon>()
            .Where(item => item.DisplayPrice.Length > 0)
            .Select(item => item.Type)
            .ToHashSet()
            .SetEquals(expected);
    }

    /// <summary>The certified product's id when the purchases list it, else null.</summary>
    private static string? CertifiedIn(IEnumerable<string> productIds) =>
        productIds.Contains(CertifiedId) ? CertifiedId : null;

    private async Task RunChecksAsync()
    {
        _button.IsEnabled = false;
        _button.Text = "Checking...";
        _summary.IsVisible = false;
        _results.Children.Clear();

        var platformChecks = DeviceInfo.Platform == DevicePlatform.Android ? AndroidChecks : IosChecks;
        var (passed, failed) = (0, 0);
        foreach (var check in SharedChecks.Concat(platformChecks))
        {
            string? error = null;
            try
            {
                if (!await check.Run()) error = "unexpected result";
            }
            catch (Exception ex)
            {
                error = ErrorUtils.ExtractErrorMessage(ex);
            }
            if (error is null) passed++; else failed++;
            _results.Children.Add(new Label
            {
                Text = error is null ? $"✅ {check.Name}" : $"❌ {check.Name}: {error}",
                FontSize = 12,
                TextColor = Color.FromArgb("#5F6470"),
            });
        }

        _summary.Text = $"API check: {passed} passed, {failed} failed";
        _summary.IsVisible = true;
        _button.Text = "Check Store APIs";
        _button.IsEnabled = true;
    }
}
