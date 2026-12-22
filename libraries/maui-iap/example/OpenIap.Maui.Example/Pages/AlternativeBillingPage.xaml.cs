using OpenIap;
using OpenIap.Maui;
using OpenIap.Maui.Example.Utils;

namespace OpenIap.Maui.Example.Pages;

// Mirrors libraries/expo-iap/example/app/alternative-billing.tsx — product
// selection plus iOS External Purchase Link, Android Billing Programs, and
// Android User Choice Billing.
public partial class AlternativeBillingPage : ContentPage
{
    private enum AndroidBillingFlow { BillingPrograms, UserChoiceBilling }

    private readonly List<Product> _products = new();
    private Product? _selectedProduct;
    private Purchase? _lastPurchase;
    private BillingProgramAndroid _billingProgram = BillingProgramAndroid.ExternalOffer;
    private AndroidBillingFlow _androidBillingFlow = AndroidBillingFlow.BillingPrograms;
    private bool _isProcessing;
    private bool _isReconnecting;
    private IDisposable? _errorSub;
    private IDisposable? _userChoiceSub;
    private IDisposable? _developerBillingSub;

    public AlternativeBillingPage()
    {
        InitializeComponent();
        ApplyPlatformContent();
    }

    protected override async void OnAppearing()
    {
        base.OnAppearing();
        IapLifecycle.Flow.OutcomePublished += OnOutcome;
        _errorSub ??= OpenIapClient.Instance.PurchaseError.ObserveOnCurrentContext().Subscribe(OnPurchaseError);
        _userChoiceSub ??= OpenIapClient.Instance.UserChoiceBillingAndroid.ObserveOnCurrentContext()
            .Subscribe(details => OnDeveloperBillingChosen(details.Products));
        _developerBillingSub ??= OpenIapClient.Instance.DeveloperProvidedBillingAndroid.ObserveOnCurrentContext()
            .Subscribe(details => OnDeveloperBillingChosen(details.Products.Select(product => product.Id)));
        await ConnectAndFetchAsync();
    }

    protected override void OnDisappearing()
    {
        base.OnDisappearing();
        IapLifecycle.Flow.OutcomePublished -= OnOutcome;
        _errorSub?.Dispose();
        _errorSub = null;
        _userChoiceSub?.Dispose();
        _userChoiceSub = null;
        _developerBillingSub?.Dispose();
        _developerBillingSub = null;
#if ANDROID
        _ = RestoreStandardBillingAsync();
#endif
    }

#if ANDROID
    // An explicit empty config returns the app-wide connection to Standard billing.
    private static async Task RestoreStandardBillingAsync()
    {
        try
        {
            await IapLifecycle.ConnectAsync(new InitConnectionConfig());
        }
        catch (Exception ex)
        {
            Console.WriteLine($"[AlternativeBillingPage] restoring Standard billing failed: {ErrorUtils.ExtractErrorMessage(ex)}");
        }
    }
#endif

    private async Task ConnectAndFetchAsync()
    {
        try
        {
            await IapLifecycle.ConnectAsync(BuildConnectionConfig());
            ConnectionLabel.Text = "✅ Connected";
            ConnectionLabel.TextColor = Color.FromArgb("#4CAF50");
            UpdateModeLabels();
            await LoadProductsAsync();
            ContentScroll.IsVisible = true;
            LoadingView.IsVisible = false;
        }
        catch (Exception ex)
        {
            LoadingView.Message = $"⚠ {ErrorUtils.ExtractErrorMessage(ex)}";
        }
    }

    private InitConnectionConfig? BuildConnectionConfig()
    {
#if ANDROID
        return new InitConnectionConfig { EnableBillingProgramAndroid = _billingProgram };
#else
        return null;
#endif
    }

    private async Task LoadProductsAsync()
    {
        try
        {
            var result = await OpenIapClient.Query.FetchProductsAsync(new ProductRequest
            {
                Skus = Constants.ConsumableProductIds,
                Type = ProductQueryType.InApp,
            });

            _products.Clear();
            if (result is FetchProductsResultProducts products && products.Value is not null)
            {
                _products.AddRange(products.Value);
            }
            RenderProducts();
        }
        catch (Exception ex)
        {
            ProductsContainer.Children.Clear();
            ProductsContainer.Children.Add(new Label
            {
                Text = $"Failed to load products: {ErrorUtils.ExtractErrorMessage(ex)}",
                FontSize = 13,
                TextColor = Color.FromArgb("#DC3545"),
            });
        }
    }

    private void RenderProducts()
    {
        ProductsContainer.Children.Clear();
        if (_products.Count == 0)
        {
            ProductsContainer.Children.Add(new Label
            {
                Text = "Loading products...",
                FontSize = 14,
                TextColor = Color.FromArgb("#777777"),
            });
            return;
        }

        foreach (var product in _products)
        {
            var selected = ReferenceEquals(product, _selectedProduct) || product.Id == _selectedProduct?.Id;
            var card = new Border
            {
                StrokeShape = new Microsoft.Maui.Controls.Shapes.RoundRectangle { CornerRadius = 8 },
                Stroke = selected ? Color.FromArgb("#007AFF") : Color.FromArgb("#E1E7EF"),
                BackgroundColor = selected ? Color.FromArgb("#E7F3FF") : Color.FromArgb("#F8F9FA"),
                Padding = new Thickness(14),
            };

            var stack = new VerticalStackLayout { Spacing = 8 };
            var header = new Grid
            {
                ColumnDefinitions = new ColumnDefinitionCollection { new(GridLength.Star), new(GridLength.Auto) },
                ColumnSpacing = 10,
            };
            header.Children.Add(new Label
            {
                Text = product.Title,
                FontAttributes = FontAttributes.Bold,
                FontSize = 16,
                TextColor = Color.FromArgb("#1A1A1A"),
            });
            var price = new Label
            {
                Text = product.DisplayPrice,
                FontAttributes = FontAttributes.Bold,
                FontSize = 16,
                TextColor = Color.FromArgb("#007AFF"),
            };
            Grid.SetColumn(price, 1);
            header.Children.Add(price);
            stack.Children.Add(header);
            stack.Children.Add(new Label
            {
                Text = product.Description,
                FontSize = 13,
                TextColor = Color.FromArgb("#666666"),
            });
            if (selected)
            {
                stack.Children.Add(new Label
                {
                    Text = "✓ Selected",
                    FontSize = 12,
                    FontAttributes = FontAttributes.Bold,
                    TextColor = Color.FromArgb("#007AFF"),
                });
            }

            card.Content = stack;
            var tap = new TapGestureRecognizer();
            tap.Tapped += (_, _) => SelectProduct(product);
            card.GestureRecognizers.Add(tap);
            ProductsContainer.Children.Add(card);
        }
    }

    private void SelectProduct(Product product)
    {
        _selectedProduct = product;
        SelectedProductDetailsLabel.Text =
            $"ID: {product.Id}\nTitle: {product.Title}\nPrice: {product.DisplayPrice}\nType: {product.Type.ToJson()}";
        SelectedProductPanel.IsVisible = true;
        UpdatePurchaseButton();
        RenderProducts();
    }

    private async void OnSelectFlowClicked(object sender, EventArgs e)
    {
#if ANDROID
        var choice = await DisplayActionSheetAsync(
            "Select Billing Flow",
            "Cancel",
            null,
            "Billing Programs API (8.2.0+)",
            "User Choice Billing (7.0+)");
        if (choice is null or "Cancel") return;

        if (choice.StartsWith("User Choice", StringComparison.Ordinal))
        {
            await ReconnectWithProgramAsync(BillingProgramAndroid.UserChoiceBilling, AndroidBillingFlow.UserChoiceBilling);
        }
        else
        {
            var program = _billingProgram == BillingProgramAndroid.UserChoiceBilling
                ? BillingProgramAndroid.ExternalOffer
                : _billingProgram;
            await ReconnectWithProgramAsync(program, AndroidBillingFlow.BillingPrograms);
        }
#else
        await Task.CompletedTask;
#endif
    }

    private async void OnSelectProgramClicked(object sender, EventArgs e)
    {
#if ANDROID
        var choice = await DisplayActionSheetAsync(
            "Select Billing Program",
            "Cancel",
            null,
            "External Offer",
            "External Payments",
            "External Content Link");
        if (choice is null or "Cancel") return;

        var program = choice switch
        {
            "External Payments" => BillingProgramAndroid.ExternalPayments,
            "External Content Link" => BillingProgramAndroid.ExternalContentLink,
            _ => BillingProgramAndroid.ExternalOffer,
        };
        await ReconnectWithProgramAsync(program, AndroidBillingFlow.BillingPrograms);
#else
        await Task.CompletedTask;
#endif
    }

    private async Task ReconnectWithProgramAsync(BillingProgramAndroid program, AndroidBillingFlow flow)
    {
        try
        {
            _isReconnecting = true;
            ReconnectBanner.IsVisible = true;
            ShowResult("Reconnecting with new billing program...");

            // A changed config reconnects natively; a refusal keeps the live program, so commit only on success.
            await IapLifecycle.ConnectAsync(new InitConnectionConfig { EnableBillingProgramAndroid = program });
            _billingProgram = program;
            _androidBillingFlow = flow;
            ShowResult($"✅ Reconnected with {ProgramName(program)} program");
            UpdateModeLabels();
            await LoadProductsAsync();
        }
        catch (Exception ex)
        {
            ShowResult($"❌ Reconnection failed: {ErrorUtils.ExtractErrorMessage(ex)}");
        }
        finally
        {
            _isReconnecting = false;
            ReconnectBanner.IsVisible = false;
        }
    }

    private async void OnPurchaseSelectedClicked(object sender, EventArgs e)
    {
        if (_selectedProduct is null || _isProcessing) return;
        await HandlePurchaseAsync(_selectedProduct);
    }

    private async Task HandlePurchaseAsync(Product product)
    {
#if IOS || MACCATALYST
        await HandleIOSAlternativeBillingPurchaseAsync(product);
#elif ANDROID
        if (_androidBillingFlow == AndroidBillingFlow.UserChoiceBilling
            || _billingProgram == BillingProgramAndroid.ExternalPayments)
        {
            await HandleAndroidBillingChoiceAsync(product);
        }
        else
        {
            await HandleAndroidBillingProgramsAsync(product);
        }
#else
        ShowResult("Alternative billing is available on iOS/macCatalyst and Android only.");
        await Task.CompletedTask;
#endif
    }

    private async Task HandleIOSAlternativeBillingPurchaseAsync(Product product)
    {
        var externalUrl = ExternalUrlEntry.Text?.Trim();
        if (string.IsNullOrWhiteSpace(externalUrl))
        {
            await DisplayAlertAsync("Error", "Please enter a valid external purchase URL", "OK");
            return;
        }

        SetProcessing(true);
        try
        {
            if (!await OpenIapClient.Query.IsExternalPurchaseLinkAvailableAsync())
            {
                ShowResult("❌ External purchase links are not available");
                return;
            }

            ShowResult("🌐 Opening external purchase link...");
            // Shows the App Store disclosure first, then opens the URL
            var result = await OpenIapClient.Mutation.OpenExternalPurchaseLinkAsync(
                new ExternalPurchaseLinkRequest { Url = externalUrl });
            switch (result.Status)
            {
                case ExternalPurchaseLinkStatus.Opened:
                    ShowResult($"✅ External purchase link opened\n\nProduct: {product.Id}\nURL: {externalUrl}\nReport token: {result.ReportToken ?? "none"}\n\nNote: Complete purchase on your website and report the token from your server.");
                    await DisplayAlertAsync("Redirected", "User was redirected to your external purchase website. Complete the purchase there.", "OK");
                    break;
                case ExternalPurchaseLinkStatus.Cancelled:
                    ShowResult("ℹ️ User dismissed the external purchase notice");
                    break;
                case ExternalPurchaseLinkStatus.Unavailable:
                    ShowResult("❌ External purchase links are not available");
                    break;
            }
        }
        catch (Exception ex)
        {
            ShowResult($"❌ Error: {ErrorUtils.ExtractErrorMessage(ex)}");
            await DisplayAlertAsync("Error", ErrorUtils.ExtractErrorMessage(ex), "OK");
        }
        finally
        {
            SetProcessing(false);
        }
    }

    private async Task HandleAndroidBillingProgramsAsync(Product product)
    {
        SetProcessing(true);
        ShowResult("Checking billing program availability...");

        try
        {
            var availability = await OpenIapClient.Mutation.IsBillingProgramAvailableAndroidAsync(_billingProgram);
            if (!availability.IsAvailable)
            {
                ShowResult($"❌ Billing program not available\n\nProgram: {availability.BillingProgram.ToJson()}");
                await DisplayAlertAsync("Error", $"{ProgramName(_billingProgram)} is not available for this user/device", "OK");
                return;
            }

            // Google wants a fresh token before every redirect.
            ShowResult("Creating reporting token...");
            var details = await OpenIapClient.Mutation.CreateBillingProgramReportingDetailsAndroidAsync(_billingProgram);

            ShowResult("Launching external link...");
            var launched = await OpenIapClient.Mutation.LaunchExternalLinkAndroidAsync(new LaunchExternalLinkParamsAndroid
            {
                BillingProgram = _billingProgram,
                LaunchMode = ExternalLinkLaunchModeAndroid.LaunchInExternalBrowserOrApp,
                LinkType = ExternalLinkTypeAndroid.LinkToDigitalContentOffer,
                LinkUri = $"https://openiap.dev/purchase/{product.Id}",
            });

            if (!launched)
            {
                ShowResult("❌ Failed to launch external link");
                return;
            }

            var tokenStatus = string.IsNullOrEmpty(details.ExternalTransactionToken)
                ? "missing"
                : "present";
            ShowResult($"✅ Billing Programs API flow completed\n\nProduct: {product.Id}\nProgram: {details.BillingProgram.ToJson()}\nToken: {tokenStatus}\n\n⚠️ Important:\n1. Report token to Google Play within 24 hours\n2. Process payment on your external site");
            await DisplayAlertAsync("Demo Complete", "Billing Programs API flow completed.\n\nIn production, report the token to Google Play backend within 24 hours.", "OK");
        }
        catch (Exception ex)
        {
            ShowResult($"❌ Error: {ErrorUtils.ExtractErrorMessage(ex)}");
            await DisplayAlertAsync("Error", ErrorUtils.ExtractErrorMessage(ex), "OK");
        }
        finally
        {
            SetProcessing(false);
        }
    }

    // User Choice Billing and External Payments: Google Play shows the choice during a normal purchase.
    private async Task HandleAndroidBillingChoiceAsync(Product product)
    {
        SetProcessing(true);
        ShowResult("Showing user choice dialog...");

        try
        {
            await OpenIapClient.Mutation.RequestPurchaseAsync(new RequestPurchaseProps
            {
                RequestPurchase = new RequestPurchasePropsByPlatforms
                {
                    Google = new RequestPurchaseAndroidProps
                    {
                        Skus = new[] { product.Id },
                        DeveloperBillingOption = _billingProgram == BillingProgramAndroid.ExternalPayments
                            ? new DeveloperBillingOptionParamsAndroid
                            {
                                BillingProgram = _billingProgram,
                                LaunchMode = DeveloperBillingLaunchModeAndroid.LaunchInExternalBrowserOrApp,
                                LinkUri = $"https://openiap.dev/purchase/{product.Id}",
                            }
                            : null,
                    },
                },
                Type = ProductQueryType.InApp,
            });
        }
        catch (Exception ex)
        {
            var message = ErrorUtils.FormatPurchaseFailure(ex);
            ShowResult(ErrorUtils.IsUserCancelled(ex) ? $"⚠️ {message}" : $"❌ {message}");
            if (!ErrorUtils.IsUserCancelled(ex))
            {
                await DisplayAlertAsync("Error", ErrorUtils.ExtractErrorMessage(ex), "OK");
            }
            SetProcessing(false);
        }
    }

    private void OnDeveloperBillingChosen(IEnumerable<string> productIds)
    {
        SetProcessing(false);
        ShowResult($"✅ User selected your billing\n\nProducts: {string.Join(", ", productIds)}\n\n⚠️ Process the payment, then report the external transaction token within 24 hours");
    }

    private void OnOutcome(object? sender, PurchaseFlowOutcome outcome)
    {
        var purchase = outcome.Purchase;
        _lastPurchase = purchase;
        _isProcessing = false;
        UpdatePurchaseButton();

        ShowResult($"{IapLifecycle.Describe(outcome, "Purchase")}\nProduct: {purchase.ProductId}\nTransaction ID: {purchase.Id}\nDate: {FormatDate(purchase.TransactionDate)}");
        LastPurchasePanel.IsVisible = true;
        LastPurchaseLabel.Text = $"Product: {purchase.ProductId}\nTransaction: {purchase.Id}\nDate: {FormatDate(purchase.TransactionDate)}";
    }

    private void OnPurchaseError(PurchaseError error)
    {
        _isProcessing = false;
        UpdatePurchaseButton();
        if (error.Code == ErrorCode.UserCancelled)
        {
            ShowResult("⚠️ Purchase cancelled by user");
        }
        else
        {
            ShowResult($"❌ Purchase failed: {error.Message}");
            _ = DisplayAlertAsync("Error", error.Message, "OK");
        }
    }

    private void OnDismissResultClicked(object sender, EventArgs e)
    {
        ResultPanel.IsVisible = false;
        ResultLabel.Text = string.Empty;
        _lastPurchase = null;
        LastPurchasePanel.IsVisible = false;
    }

    private void ApplyPlatformContent()
    {
#if IOS || MACCATALYST
        SubtitleLabel.Text = "External purchase links (iOS 17.4+)";
        InfoLabel.Text = "• Enter your external purchase URL\n• Tap Purchase on any product\n• User will be redirected to the external URL\n• Complete purchase on your website\n• No PurchaseUpdated callback\n• Implement deep link to return to app";
        WarningLabel.Text = "⚠️ iOS 17.4+ required\n⚠️ Valid external URL needed\n⚠️ External purchase entitlement must be enabled";
        AndroidFlowSection.IsVisible = false;
        BillingProgramSection.IsVisible = false;
        IosUrlSection.IsVisible = true;
#elif ANDROID
        SubtitleLabel.Text = "Google Play alternative billing";
        IosUrlSection.IsVisible = false;
        AndroidFlowSection.IsVisible = true;
        BillingProgramSection.IsVisible = true;
#else
        SubtitleLabel.Text = "Unsupported platform";
        InfoLabel.Text = "Run this example on iOS/macCatalyst or Android.";
        WarningLabel.Text = string.Empty;
        AndroidFlowSection.IsVisible = false;
        BillingProgramSection.IsVisible = false;
        IosUrlSection.IsVisible = false;
#endif
        UpdateModeLabels();
    }

    private void UpdateModeLabels()
    {
        var currentFlow = _androidBillingFlow;
#if ANDROID
        FlowButton.Text = currentFlow == AndroidBillingFlow.BillingPrograms
            ? "Billing Programs API (8.2.0+)"
            : "User Choice Billing (7.0+)";
        ProgramButton.Text = ProgramName(_billingProgram);
        BillingProgramSection.IsVisible = currentFlow == AndroidBillingFlow.BillingPrograms;
        CurrentProgramLabel.Text = $"Current program: {_billingProgram.ToJson().ToUpperInvariant().Replace("-", "_", StringComparison.Ordinal)}";
        InfoLabel.Text = currentFlow == AndroidBillingFlow.UserChoiceBilling
            ? "• User Choice Billing Mode\n• Users choose between:\n  - Google Play\n  - Your payment system\n• Google shows selection dialog\n• If Google Play: PurchaseUpdated\n• If alternative: UserChoiceBillingAndroid"
            : _billingProgram == BillingProgramAndroid.ExternalPayments
            ? "• External Payments Mode (8.3.0+, Japan only)\n• Google Play shows the payment choice\n• If Google Play: PurchaseUpdated\n• If your payment: DeveloperProvidedBillingAndroid\n• Must report to Google within 24h"
            : "• External Offer / Billing Programs Mode\n• Uses Billing Programs API (8.2.0+)\n• External link flow for purchases\n• No PurchaseUpdated callback\n• Must report to Google within 24h";
        WarningLabel.Text = "⚠️ Requires approval from Google\n⚠️ Must report tokens within 24 hours\n⚠️ Backend integration required";
#else
        CurrentProgramLabel.IsVisible = false;
#endif
        UpdatePurchaseButton();
    }

    private void SetProcessing(bool processing)
    {
        _isProcessing = processing;
        UpdatePurchaseButton();
    }

    private void UpdatePurchaseButton()
    {
        if (_selectedProduct is null) return;
        PurchaseButton.IsEnabled = !_isProcessing && !_isReconnecting;
        PurchaseButton.Opacity = PurchaseButton.IsEnabled ? 1 : 0.5;
        PurchaseButton.Text = _isProcessing
            ? "Processing..."
            : PurchaseButtonText();
    }

    private string PurchaseButtonText()
    {
#if IOS || MACCATALYST
        return "🛒 Buy (External URL)";
#elif ANDROID
        return _androidBillingFlow == AndroidBillingFlow.BillingPrograms
            ? "🛒 Buy (Billing Programs)"
            : "🛒 Buy (User Choice Billing)";
#else
        return "Purchase";
#endif
    }

    private void ShowResult(string text)
    {
        ResultPanel.IsVisible = true;
        ResultLabel.Text = text;
    }

    private static string ProgramName(BillingProgramAndroid program) => program switch
    {
        BillingProgramAndroid.ExternalPayments => "External Payments",
        BillingProgramAndroid.ExternalContentLink => "External Content Link",
        BillingProgramAndroid.UserChoiceBilling => "User Choice Billing",
        BillingProgramAndroid.Unspecified => "Unspecified",
        _ => "External Offer",
    };

    private static string FormatDate(double timestamp)
    {
        try
        {
            return DateTimeOffset.FromUnixTimeMilliseconds((long)timestamp)
                .LocalDateTime.ToString("g");
        }
        catch
        {
            return timestamp.ToString("0");
        }
    }
}
