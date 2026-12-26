// ============================================================================
// AUTO-GENERATED TYPES — DO NOT EDIT DIRECTLY
// Refresh this file with the generated-types workflow documented for your checkout.
// ============================================================================

#nullable enable

using System;
using System.Collections.Generic;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading.Tasks;

namespace OpenIap;

public interface IOpenIapEnumJsonConverter<TEnum> where TEnum : struct, Enum
{
    bool TryReadRaw(string value, out TEnum result);
    string WriteRaw(TEnum value);
}

public sealed class StrictEnumJsonConverter<TEnum, TConverter> : JsonConverter<TEnum>
    where TEnum : struct, Enum
    where TConverter : IOpenIapEnumJsonConverter<TEnum>, new()
{
    private static readonly TConverter Converter = new();

    public override TEnum Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        if (reader.TokenType != JsonTokenType.String) throw new JsonException($"Expected a string {typeof(TEnum).Name} input value.");
        var raw = reader.GetString();
        if (raw is not null && Converter.TryReadRaw(raw, out var value)) return value;
        throw new JsonException($"Unknown {typeof(TEnum).Name} input value: {raw}");
    }

    public override void Write(Utf8JsonWriter writer, TEnum value, JsonSerializerOptions options) =>
        writer.WriteStringValue(Converter.WriteRaw(value));
}

public sealed class StrictNullableEnumJsonConverter<TEnum, TConverter> : JsonConverter<TEnum?>
    where TEnum : struct, Enum
    where TConverter : IOpenIapEnumJsonConverter<TEnum>, new()
{
    private static readonly TConverter Converter = new();

    public override TEnum? Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        if (reader.TokenType != JsonTokenType.String) throw new JsonException($"Expected a string {typeof(TEnum).Name} input value.");
        var raw = reader.GetString();
        if (raw is not null && Converter.TryReadRaw(raw, out var value)) return value;
        throw new JsonException($"Unknown {typeof(TEnum).Name} input value: {raw}");
    }

    public override void Write(Utf8JsonWriter writer, TEnum? value, JsonSerializerOptions options)
    {
        if (value is null) writer.WriteNullValue();
        else writer.WriteStringValue(Converter.WriteRaw(value.Value));
    }
}

public sealed class StrictEnumListJsonConverter<TEnum, TConverter> : JsonConverter<IReadOnlyList<TEnum>>
    where TEnum : struct, Enum
    where TConverter : IOpenIapEnumJsonConverter<TEnum>, new()
{
    private static readonly TConverter Converter = new();

    public override IReadOnlyList<TEnum> Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        using var document = JsonDocument.ParseValue(ref reader);
        if (document.RootElement.ValueKind != JsonValueKind.Array) throw new JsonException("Expected an enum input array.");
        var values = new List<TEnum>();
        foreach (var element in document.RootElement.EnumerateArray())
        {
            var raw = element.ValueKind == JsonValueKind.String ? element.GetString() : null;
            if (raw is null || !Converter.TryReadRaw(raw, out var value))
                throw new JsonException($"Unknown {typeof(TEnum).Name} input value: {raw}");
            values.Add(value);
        }
        return values;
    }

    public override void Write(Utf8JsonWriter writer, IReadOnlyList<TEnum> value, JsonSerializerOptions options)
    {
        writer.WriteStartArray();
        foreach (var item in value) writer.WriteStringValue(Converter.WriteRaw(item));
        writer.WriteEndArray();
    }
}

public sealed class StrictNullableEnumListJsonConverter<TEnum, TConverter> : JsonConverter<IReadOnlyList<TEnum?>>
    where TEnum : struct, Enum
    where TConverter : IOpenIapEnumJsonConverter<TEnum>, new()
{
    private static readonly TConverter Converter = new();

    public override IReadOnlyList<TEnum?> Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        using var document = JsonDocument.ParseValue(ref reader);
        if (document.RootElement.ValueKind != JsonValueKind.Array) throw new JsonException("Expected an enum input array.");
        var values = new List<TEnum?>();
        foreach (var element in document.RootElement.EnumerateArray())
        {
            if (element.ValueKind == JsonValueKind.Null)
            {
                values.Add(null);
                continue;
            }
            var raw = element.ValueKind == JsonValueKind.String ? element.GetString() : null;
            if (raw is null || !Converter.TryReadRaw(raw, out var value))
                throw new JsonException($"Unknown {typeof(TEnum).Name} input value: {raw}");
            values.Add(value);
        }
        return values;
    }

    public override void Write(Utf8JsonWriter writer, IReadOnlyList<TEnum?> value, JsonSerializerOptions options)
    {
        writer.WriteStartArray();
        foreach (var item in value)
        {
            if (item is null) writer.WriteNullValue();
            else writer.WriteStringValue(Converter.WriteRaw(item.Value));
        }
        writer.WriteEndArray();
    }
}

public static class StoreIds
{
    public const string Apple = "apple";
    public const string Play = "play";
    public const string Horizon = "horizon";
    public const string Amazon = "amazon";
    public const string Microsoft = "microsoft";
    public const string Stripe = "stripe";
    public const string Paddle = "paddle";
}

internal static class StoreIdentity
{
    internal static string Resolve(IapStore store, string? value)
    {
        var official = store switch
        {
            IapStore.Apple => "apple",
            IapStore.Google => "play",
            IapStore.Horizon => "horizon",
            IapStore.Amazon => "amazon",
            IapStore.Microsoft => "microsoft",
            IapStore.Stripe => "stripe",
            IapStore.Paddle => "paddle",
            _ => null,
        };
        var id = value ?? official;
        if (id is null || (official is not null ? id != official : !System.Text.RegularExpressions.Regex.IsMatch(id, @"\A[a-z][a-z0-9_]*\z") || id is "auto" or "none" or "unknown" or "apple" or "play" or "google" or "horizon" or "amazon" or "microsoft" or "stripe" or "paddle" or "ios" or "android" or "windows" or "web"))
            throw new JsonException("Invalid store identity.");
        return id;
    }
}

// ============================================================================
// Enums
// ============================================================================

/// <summary>App acquisition verdict; unknown means no trustworthy decision is available.</summary>
[JsonConverter(typeof(AppOwnershipStatusJsonConverter))]
public enum AppOwnershipStatus
{
    Licensed,
    Unlicensed,
    Unknown
}

public sealed class AppOwnershipStatusJsonConverter : JsonConverter<AppOwnershipStatus>, IOpenIapEnumJsonConverter<AppOwnershipStatus>
{
    private static readonly Dictionary<string, AppOwnershipStatus> _fromString = new()
    {
        ["licensed"] = AppOwnershipStatus.Licensed,
        ["LICENSED"] = AppOwnershipStatus.Licensed,
        ["Licensed"] = AppOwnershipStatus.Licensed,
        ["unlicensed"] = AppOwnershipStatus.Unlicensed,
        ["UNLICENSED"] = AppOwnershipStatus.Unlicensed,
        ["Unlicensed"] = AppOwnershipStatus.Unlicensed,
        ["unknown"] = AppOwnershipStatus.Unknown,
        ["UNKNOWN"] = AppOwnershipStatus.Unknown,
        ["Unknown"] = AppOwnershipStatus.Unknown,
    };

    private static readonly Dictionary<AppOwnershipStatus, string> _toString = new()
    {
        [AppOwnershipStatus.Licensed] = "licensed",
        [AppOwnershipStatus.Unlicensed] = "unlicensed",
        [AppOwnershipStatus.Unknown] = "unknown",
    };

    public override AppOwnershipStatus Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        return AppOwnershipStatus.Unknown;
    }

    public override void Write(Utf8JsonWriter writer, AppOwnershipStatus value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(AppOwnershipStatus value) => _toString[value];
    internal static AppOwnershipStatus FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : AppOwnershipStatus.Unknown;

    public bool TryReadRaw(string value, out AppOwnershipStatus result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(AppOwnershipStatus value) => _toString[value];
}

public static class AppOwnershipStatusExtensions
{
    public static string ToJson(this AppOwnershipStatus value) => AppOwnershipStatusJsonConverter.ToRawString(value);
    public static AppOwnershipStatus FromJson(string value) => AppOwnershipStatusJsonConverter.FromRawString(value);
}

/// <summary>Why the ownership check is inconclusive.</summary>
[JsonConverter(typeof(AppOwnershipVerificationReasonJsonConverter))]
public enum AppOwnershipVerificationReason
{
    BackendVerificationRequired,
    VerificationFailed,
    NetworkError,
    ServiceError,
    Unsupported
}

public sealed class AppOwnershipVerificationReasonJsonConverter : JsonConverter<AppOwnershipVerificationReason>, IOpenIapEnumJsonConverter<AppOwnershipVerificationReason>
{
    private static readonly Dictionary<string, AppOwnershipVerificationReason> _fromString = new()
    {
        ["backend-verification-required"] = AppOwnershipVerificationReason.BackendVerificationRequired,
        ["BACKEND_VERIFICATION_REQUIRED"] = AppOwnershipVerificationReason.BackendVerificationRequired,
        ["BackendVerificationRequired"] = AppOwnershipVerificationReason.BackendVerificationRequired,
        ["verification-failed"] = AppOwnershipVerificationReason.VerificationFailed,
        ["VERIFICATION_FAILED"] = AppOwnershipVerificationReason.VerificationFailed,
        ["VerificationFailed"] = AppOwnershipVerificationReason.VerificationFailed,
        ["network-error"] = AppOwnershipVerificationReason.NetworkError,
        ["NETWORK_ERROR"] = AppOwnershipVerificationReason.NetworkError,
        ["NetworkError"] = AppOwnershipVerificationReason.NetworkError,
        ["service-error"] = AppOwnershipVerificationReason.ServiceError,
        ["SERVICE_ERROR"] = AppOwnershipVerificationReason.ServiceError,
        ["ServiceError"] = AppOwnershipVerificationReason.ServiceError,
        ["unsupported"] = AppOwnershipVerificationReason.Unsupported,
        ["UNSUPPORTED"] = AppOwnershipVerificationReason.Unsupported,
        ["Unsupported"] = AppOwnershipVerificationReason.Unsupported,
    };

    private static readonly Dictionary<AppOwnershipVerificationReason, string> _toString = new()
    {
        [AppOwnershipVerificationReason.BackendVerificationRequired] = "backend-verification-required",
        [AppOwnershipVerificationReason.VerificationFailed] = "verification-failed",
        [AppOwnershipVerificationReason.NetworkError] = "network-error",
        [AppOwnershipVerificationReason.ServiceError] = "service-error",
        [AppOwnershipVerificationReason.Unsupported] = "unsupported",
    };

    public override AppOwnershipVerificationReason Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        throw new JsonException($"Unknown AppOwnershipVerificationReason value: {raw}");
    }

    public override void Write(Utf8JsonWriter writer, AppOwnershipVerificationReason value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(AppOwnershipVerificationReason value) => _toString[value];
    internal static AppOwnershipVerificationReason FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : throw new ArgumentException($"Unknown AppOwnershipVerificationReason value: {value}");

    public bool TryReadRaw(string value, out AppOwnershipVerificationReason result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(AppOwnershipVerificationReason value) => _toString[value];
}

public static class AppOwnershipVerificationReasonExtensions
{
    public static string ToJson(this AppOwnershipVerificationReason value) => AppOwnershipVerificationReasonJsonConverter.ToRawString(value);
    public static AppOwnershipVerificationReason FromJson(string value) => AppOwnershipVerificationReasonJsonConverter.FromRawString(value);
}

/// <summary>
/// Play Billing choice image layout (Android)
/// Available in OpenIAP 2.1.0 / openiap-google 2.3.0 (requires Play Billing 9.1.0+).
/// </summary>
[JsonConverter(typeof(BillingChoiceImageLayoutAndroidJsonConverter))]
public enum BillingChoiceImageLayoutAndroid
{
    /// <summary>Rectangular image with a 4:1 aspect ratio.</summary>
    RectangularFourByOne,
    /// <summary>Rectangular image with a 3:1 aspect ratio.</summary>
    RectangularThreeByOne,
    /// <summary>Rectangular image with a 2:2 aspect ratio.</summary>
    RectangularTwoByTwo
}

public sealed class BillingChoiceImageLayoutAndroidJsonConverter : JsonConverter<BillingChoiceImageLayoutAndroid>, IOpenIapEnumJsonConverter<BillingChoiceImageLayoutAndroid>
{
    private static readonly Dictionary<string, BillingChoiceImageLayoutAndroid> _fromString = new()
    {
        ["rectangular-four-by-one"] = BillingChoiceImageLayoutAndroid.RectangularFourByOne,
        ["RECTANGULAR_FOUR_BY_ONE"] = BillingChoiceImageLayoutAndroid.RectangularFourByOne,
        ["rectangular-three-by-one"] = BillingChoiceImageLayoutAndroid.RectangularThreeByOne,
        ["RECTANGULAR_THREE_BY_ONE"] = BillingChoiceImageLayoutAndroid.RectangularThreeByOne,
        ["rectangular-two-by-two"] = BillingChoiceImageLayoutAndroid.RectangularTwoByTwo,
        ["RECTANGULAR_TWO_BY_TWO"] = BillingChoiceImageLayoutAndroid.RectangularTwoByTwo,
    };

    private static readonly Dictionary<BillingChoiceImageLayoutAndroid, string> _toString = new()
    {
        [BillingChoiceImageLayoutAndroid.RectangularFourByOne] = "rectangular-four-by-one",
        [BillingChoiceImageLayoutAndroid.RectangularThreeByOne] = "rectangular-three-by-one",
        [BillingChoiceImageLayoutAndroid.RectangularTwoByTwo] = "rectangular-two-by-two",
    };

    public override BillingChoiceImageLayoutAndroid Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        throw new JsonException($"Unknown BillingChoiceImageLayoutAndroid value: {raw}");
    }

    public override void Write(Utf8JsonWriter writer, BillingChoiceImageLayoutAndroid value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(BillingChoiceImageLayoutAndroid value) => _toString[value];
    internal static BillingChoiceImageLayoutAndroid FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : throw new ArgumentException($"Unknown BillingChoiceImageLayoutAndroid value: {value}");

    public bool TryReadRaw(string value, out BillingChoiceImageLayoutAndroid result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(BillingChoiceImageLayoutAndroid value) => _toString[value];
}

public static class BillingChoiceImageLayoutAndroidExtensions
{
    public static string ToJson(this BillingChoiceImageLayoutAndroid value) => BillingChoiceImageLayoutAndroidJsonConverter.ToRawString(value);
    public static BillingChoiceImageLayoutAndroid FromJson(string value) => BillingChoiceImageLayoutAndroidJsonConverter.FromRawString(value);
}

/// <summary>
/// Choice screen renderer for Billing Choice availability (Android)
/// Available in OpenIAP 2.1.0 / openiap-google 2.3.0 (requires Play Billing 9.1.0+).
/// </summary>
[JsonConverter(typeof(BillingChoiceScreenTypeAndroidJsonConverter))]
public enum BillingChoiceScreenTypeAndroid
{
    /// <summary>Unspecified choice screen type.</summary>
    Unspecified,
    /// <summary>Choice screen is rendered by the developer app.</summary>
    DeveloperRendered,
    /// <summary>Choice screen is rendered by Google Play.</summary>
    GoogleRendered
}

public sealed class BillingChoiceScreenTypeAndroidJsonConverter : JsonConverter<BillingChoiceScreenTypeAndroid>, IOpenIapEnumJsonConverter<BillingChoiceScreenTypeAndroid>
{
    private static readonly Dictionary<string, BillingChoiceScreenTypeAndroid> _fromString = new()
    {
        ["unspecified"] = BillingChoiceScreenTypeAndroid.Unspecified,
        ["UNSPECIFIED"] = BillingChoiceScreenTypeAndroid.Unspecified,
        ["developer-rendered"] = BillingChoiceScreenTypeAndroid.DeveloperRendered,
        ["DEVELOPER_RENDERED"] = BillingChoiceScreenTypeAndroid.DeveloperRendered,
        ["google-rendered"] = BillingChoiceScreenTypeAndroid.GoogleRendered,
        ["GOOGLE_RENDERED"] = BillingChoiceScreenTypeAndroid.GoogleRendered,
    };

    private static readonly Dictionary<BillingChoiceScreenTypeAndroid, string> _toString = new()
    {
        [BillingChoiceScreenTypeAndroid.Unspecified] = "unspecified",
        [BillingChoiceScreenTypeAndroid.DeveloperRendered] = "developer-rendered",
        [BillingChoiceScreenTypeAndroid.GoogleRendered] = "google-rendered",
    };

    public override BillingChoiceScreenTypeAndroid Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        throw new JsonException($"Unknown BillingChoiceScreenTypeAndroid value: {raw}");
    }

    public override void Write(Utf8JsonWriter writer, BillingChoiceScreenTypeAndroid value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(BillingChoiceScreenTypeAndroid value) => _toString[value];
    internal static BillingChoiceScreenTypeAndroid FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : throw new ArgumentException($"Unknown BillingChoiceScreenTypeAndroid value: {value}");

    public bool TryReadRaw(string value, out BillingChoiceScreenTypeAndroid result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(BillingChoiceScreenTypeAndroid value) => _toString[value];
}

public static class BillingChoiceScreenTypeAndroidExtensions
{
    public static string ToJson(this BillingChoiceScreenTypeAndroid value) => BillingChoiceScreenTypeAndroidJsonConverter.ToRawString(value);
    public static BillingChoiceScreenTypeAndroid FromJson(string value) => BillingChoiceScreenTypeAndroidJsonConverter.FromRawString(value);
}

/// <summary>
/// Billing program types for Google Play Billing Programs (Android)
/// Available in Google Play Billing Library 8.2.0 (External Offer and External Content Link
/// integrations require 8.2.1+), EXTERNAL_PAYMENTS added in 8.3.0,
/// BILLING_CHOICE added in OpenIAP 2.1.0 / openiap-google 2.3.0
/// (requires Play Billing 9.1.0+).
/// </summary>
[JsonConverter(typeof(BillingProgramAndroidJsonConverter))]
public enum BillingProgramAndroid
{
    /// <summary>
    /// No billing program. In InitConnectionConfig, it selects the standard client,
    /// and programs queued with enableBillingProgramAndroid stay.
    /// </summary>
    Unspecified,
    /// <summary>
    /// User Choice Billing program.
    /// User can select between Google Play Billing or alternative billing.
    /// Available in Google Play Billing Library 6.1.0+
    /// </summary>
    UserChoiceBilling,
    /// <summary>
    /// External Content Links program.
    /// Allows linking to external content outside the app.
    /// Available in Google Play Billing Library 8.2.0+
    /// </summary>
    ExternalContentLink,
    /// <summary>
    /// External Offers program.
    /// Allows offering digital content purchases outside the app.
    /// Available in Google Play Billing Library 8.2.0+
    /// </summary>
    ExternalOffer,
    /// <summary>
    /// External Payments program (Japan only).
    /// Allows presenting a side-by-side choice between Google Play Billing and developer&apos;s external payment option.
    /// Users can choose to complete the purchase on the developer&apos;s website.
    /// Available in Google Play Billing Library 8.3.0+
    /// </summary>
    ExternalPayments,
    /// <summary>
    /// Billing Choice program.
    /// Allows presenting Google Play Billing alongside an alternative in-app billing system or external web link.
    /// Available in OpenIAP 2.1.0 / openiap-google 2.3.0 (requires Play Billing 9.1.0+).
    /// </summary>
    BillingChoice,
    /// <summary>
    /// Google Play Alternative Billing Only. Use a dedicated connection, show the
    /// information dialog, and obtain a reporting token before starting checkout.
    /// Available in OpenIAP 1.4.0 / openiap-google 4.1.0.
    /// </summary>
    AlternativeBillingOnly
}

public sealed class BillingProgramAndroidJsonConverter : JsonConverter<BillingProgramAndroid>, IOpenIapEnumJsonConverter<BillingProgramAndroid>
{
    private static readonly Dictionary<string, BillingProgramAndroid> _fromString = new()
    {
        ["unspecified"] = BillingProgramAndroid.Unspecified,
        ["UNSPECIFIED"] = BillingProgramAndroid.Unspecified,
        ["user-choice-billing"] = BillingProgramAndroid.UserChoiceBilling,
        ["USER_CHOICE_BILLING"] = BillingProgramAndroid.UserChoiceBilling,
        ["external-content-link"] = BillingProgramAndroid.ExternalContentLink,
        ["EXTERNAL_CONTENT_LINK"] = BillingProgramAndroid.ExternalContentLink,
        ["external-offer"] = BillingProgramAndroid.ExternalOffer,
        ["EXTERNAL_OFFER"] = BillingProgramAndroid.ExternalOffer,
        ["external-payments"] = BillingProgramAndroid.ExternalPayments,
        ["EXTERNAL_PAYMENTS"] = BillingProgramAndroid.ExternalPayments,
        ["billing-choice"] = BillingProgramAndroid.BillingChoice,
        ["BILLING_CHOICE"] = BillingProgramAndroid.BillingChoice,
        ["alternative-billing-only"] = BillingProgramAndroid.AlternativeBillingOnly,
        ["ALTERNATIVE_BILLING_ONLY"] = BillingProgramAndroid.AlternativeBillingOnly,
    };

    private static readonly Dictionary<BillingProgramAndroid, string> _toString = new()
    {
        [BillingProgramAndroid.Unspecified] = "unspecified",
        [BillingProgramAndroid.UserChoiceBilling] = "user-choice-billing",
        [BillingProgramAndroid.ExternalContentLink] = "external-content-link",
        [BillingProgramAndroid.ExternalOffer] = "external-offer",
        [BillingProgramAndroid.ExternalPayments] = "external-payments",
        [BillingProgramAndroid.BillingChoice] = "billing-choice",
        [BillingProgramAndroid.AlternativeBillingOnly] = "alternative-billing-only",
    };

    public override BillingProgramAndroid Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        throw new JsonException($"Unknown BillingProgramAndroid value: {raw}");
    }

    public override void Write(Utf8JsonWriter writer, BillingProgramAndroid value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(BillingProgramAndroid value) => _toString[value];
    internal static BillingProgramAndroid FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : throw new ArgumentException($"Unknown BillingProgramAndroid value: {value}");

    public bool TryReadRaw(string value, out BillingProgramAndroid result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(BillingProgramAndroid value) => _toString[value];
}

public static class BillingProgramAndroidExtensions
{
    public static string ToJson(this BillingProgramAndroid value) => BillingProgramAndroidJsonConverter.ToRawString(value);
    public static BillingProgramAndroid FromJson(string value) => BillingProgramAndroidJsonConverter.FromRawString(value);
}

/// <summary>
/// Launch mode for developer billing option (Android)
/// Determines how the external payment URL is launched
/// Available in Google Play Billing Library 8.3.0+
/// </summary>
[JsonConverter(typeof(DeveloperBillingLaunchModeAndroidJsonConverter))]
public enum DeveloperBillingLaunchModeAndroid
{
    /// <summary>Unspecified launch mode. Do not use.</summary>
    Unspecified,
    /// <summary>
    /// Google Play will launch the link in an external browser or eligible app.
    /// Use this when you want Play to handle launching the external payment URL.
    /// </summary>
    LaunchInExternalBrowserOrApp,
    /// <summary>
    /// The caller app will launch the link after Play returns control.
    /// Use this when you want to handle launching the external payment URL yourself.
    /// </summary>
    CallerWillLaunchLink
}

public sealed class DeveloperBillingLaunchModeAndroidJsonConverter : JsonConverter<DeveloperBillingLaunchModeAndroid>, IOpenIapEnumJsonConverter<DeveloperBillingLaunchModeAndroid>
{
    private static readonly Dictionary<string, DeveloperBillingLaunchModeAndroid> _fromString = new()
    {
        ["unspecified"] = DeveloperBillingLaunchModeAndroid.Unspecified,
        ["UNSPECIFIED"] = DeveloperBillingLaunchModeAndroid.Unspecified,
        ["launch-in-external-browser-or-app"] = DeveloperBillingLaunchModeAndroid.LaunchInExternalBrowserOrApp,
        ["LAUNCH_IN_EXTERNAL_BROWSER_OR_APP"] = DeveloperBillingLaunchModeAndroid.LaunchInExternalBrowserOrApp,
        ["caller-will-launch-link"] = DeveloperBillingLaunchModeAndroid.CallerWillLaunchLink,
        ["CALLER_WILL_LAUNCH_LINK"] = DeveloperBillingLaunchModeAndroid.CallerWillLaunchLink,
    };

    private static readonly Dictionary<DeveloperBillingLaunchModeAndroid, string> _toString = new()
    {
        [DeveloperBillingLaunchModeAndroid.Unspecified] = "unspecified",
        [DeveloperBillingLaunchModeAndroid.LaunchInExternalBrowserOrApp] = "launch-in-external-browser-or-app",
        [DeveloperBillingLaunchModeAndroid.CallerWillLaunchLink] = "caller-will-launch-link",
    };

    public override DeveloperBillingLaunchModeAndroid Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        throw new JsonException($"Unknown DeveloperBillingLaunchModeAndroid value: {raw}");
    }

    public override void Write(Utf8JsonWriter writer, DeveloperBillingLaunchModeAndroid value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(DeveloperBillingLaunchModeAndroid value) => _toString[value];
    internal static DeveloperBillingLaunchModeAndroid FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : throw new ArgumentException($"Unknown DeveloperBillingLaunchModeAndroid value: {value}");

    public bool TryReadRaw(string value, out DeveloperBillingLaunchModeAndroid result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(DeveloperBillingLaunchModeAndroid value) => _toString[value];
}

public static class DeveloperBillingLaunchModeAndroidExtensions
{
    public static string ToJson(this DeveloperBillingLaunchModeAndroid value) => DeveloperBillingLaunchModeAndroidJsonConverter.ToRawString(value);
    public static DeveloperBillingLaunchModeAndroid FromJson(string value) => DeveloperBillingLaunchModeAndroidJsonConverter.FromRawString(value);
}

/// <summary>
/// Developer-provided billing destination type for Billing Program reporting details (Android)
/// Available in OpenIAP 2.1.0 / openiap-google 2.3.0 (requires Play Billing 9.1.0+).
/// </summary>
[JsonConverter(typeof(DeveloperBillingTypeAndroidJsonConverter))]
public enum DeveloperBillingTypeAndroid
{
    /// <summary>Unspecified developer billing type. Do not use.</summary>
    DeveloperBillingTypeUnspecified,
    /// <summary>Developer-provided billing via native in-app experience.</summary>
    InApp,
    /// <summary>Developer-provided billing via external link or embedded web browsing.</summary>
    ExternalLink
}

public sealed class DeveloperBillingTypeAndroidJsonConverter : JsonConverter<DeveloperBillingTypeAndroid>, IOpenIapEnumJsonConverter<DeveloperBillingTypeAndroid>
{
    private static readonly Dictionary<string, DeveloperBillingTypeAndroid> _fromString = new()
    {
        ["developer-billing-type-unspecified"] = DeveloperBillingTypeAndroid.DeveloperBillingTypeUnspecified,
        ["DEVELOPER_BILLING_TYPE_UNSPECIFIED"] = DeveloperBillingTypeAndroid.DeveloperBillingTypeUnspecified,
        ["in-app"] = DeveloperBillingTypeAndroid.InApp,
        ["IN_APP"] = DeveloperBillingTypeAndroid.InApp,
        ["external-link"] = DeveloperBillingTypeAndroid.ExternalLink,
        ["EXTERNAL_LINK"] = DeveloperBillingTypeAndroid.ExternalLink,
    };

    private static readonly Dictionary<DeveloperBillingTypeAndroid, string> _toString = new()
    {
        [DeveloperBillingTypeAndroid.DeveloperBillingTypeUnspecified] = "developer-billing-type-unspecified",
        [DeveloperBillingTypeAndroid.InApp] = "in-app",
        [DeveloperBillingTypeAndroid.ExternalLink] = "external-link",
    };

    public override DeveloperBillingTypeAndroid Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        throw new JsonException($"Unknown DeveloperBillingTypeAndroid value: {raw}");
    }

    public override void Write(Utf8JsonWriter writer, DeveloperBillingTypeAndroid value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(DeveloperBillingTypeAndroid value) => _toString[value];
    internal static DeveloperBillingTypeAndroid FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : throw new ArgumentException($"Unknown DeveloperBillingTypeAndroid value: {value}");

    public bool TryReadRaw(string value, out DeveloperBillingTypeAndroid result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(DeveloperBillingTypeAndroid value) => _toString[value];
}

public static class DeveloperBillingTypeAndroidExtensions
{
    public static string ToJson(this DeveloperBillingTypeAndroid value) => DeveloperBillingTypeAndroidJsonConverter.ToRawString(value);
    public static DeveloperBillingTypeAndroid FromJson(string value) => DeveloperBillingTypeAndroidJsonConverter.FromRawString(value);
}

/// <summary>
/// Discount offer type enumeration.
/// Categorizes the type of discount or promotional offer.
/// </summary>
[JsonConverter(typeof(DiscountOfferTypeJsonConverter))]
public enum DiscountOfferType
{
    /// <summary>Introductory offer for new subscribers (first-time purchase discount)</summary>
    Introductory,
    /// <summary>Promotional offer for existing or returning subscribers</summary>
    Promotional,
    /// <summary>One-time product discount (Android only, Google Play Billing 8.0+)</summary>
    OneTime
}

public sealed class DiscountOfferTypeJsonConverter : JsonConverter<DiscountOfferType>, IOpenIapEnumJsonConverter<DiscountOfferType>
{
    private static readonly Dictionary<string, DiscountOfferType> _fromString = new()
    {
        ["introductory"] = DiscountOfferType.Introductory,
        ["INTRODUCTORY"] = DiscountOfferType.Introductory,
        ["Introductory"] = DiscountOfferType.Introductory,
        ["promotional"] = DiscountOfferType.Promotional,
        ["PROMOTIONAL"] = DiscountOfferType.Promotional,
        ["Promotional"] = DiscountOfferType.Promotional,
        ["one-time"] = DiscountOfferType.OneTime,
        ["ONE_TIME"] = DiscountOfferType.OneTime,
        ["OneTime"] = DiscountOfferType.OneTime,
    };

    private static readonly Dictionary<DiscountOfferType, string> _toString = new()
    {
        [DiscountOfferType.Introductory] = "introductory",
        [DiscountOfferType.Promotional] = "promotional",
        [DiscountOfferType.OneTime] = "one-time",
    };

    public override DiscountOfferType Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        throw new JsonException($"Unknown DiscountOfferType value: {raw}");
    }

    public override void Write(Utf8JsonWriter writer, DiscountOfferType value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(DiscountOfferType value) => _toString[value];
    internal static DiscountOfferType FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : throw new ArgumentException($"Unknown DiscountOfferType value: {value}");

    public bool TryReadRaw(string value, out DiscountOfferType result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(DiscountOfferType value) => _toString[value];
}

public static class DiscountOfferTypeExtensions
{
    public static string ToJson(this DiscountOfferType value) => DiscountOfferTypeJsonConverter.ToRawString(value);
    public static DiscountOfferType FromJson(string value) => DiscountOfferTypeJsonConverter.FromRawString(value);
}

[JsonConverter(typeof(ErrorCodeJsonConverter))]
public enum ErrorCode
{
    Unknown,
    UserCancelled,
    UserError,
    ItemUnavailable,
    RemoteError,
    NetworkError,
    ServiceError,
    PurchaseVerificationFailed,
    PurchaseVerificationFinished,
    PurchaseVerificationFinishFailed,
    NotPrepared,
    NotEnded,
    AlreadyOwned,
    DeveloperError,
    BillingResponseJsonParseError,
    DeferredPayment,
    Interrupted,
    IapNotAvailable,
    PurchaseError,
    SyncError,
    TransactionValidationFailed,
    ActivityUnavailable,
    AlreadyPrepared,
    Pending,
    ConnectionClosed,
    InitConnection,
    ServiceDisconnected,
    ServiceTimeout,
    QueryProduct,
    SkuNotFound,
    SkuOfferMismatch,
    ItemNotOwned,
    BillingUnavailable,
    FeatureNotSupported,
    EmptySkuList,
    /// <summary>@deprecated No store reports it. Scheduled for removal in client protocol 3.0.0.</summary>
    DuplicatePurchase,
    /// <summary>
    /// A second purchase request while one is still running. The first purchase
    /// continues; this is not a failure of it.
    /// </summary>
    PurchaseInProgress
}

public sealed class ErrorCodeJsonConverter : JsonConverter<ErrorCode>, IOpenIapEnumJsonConverter<ErrorCode>
{
    private static readonly Dictionary<string, ErrorCode> _fromString = new()
    {
        ["unknown"] = ErrorCode.Unknown,
        ["UNKNOWN"] = ErrorCode.Unknown,
        ["Unknown"] = ErrorCode.Unknown,
        ["user-cancelled"] = ErrorCode.UserCancelled,
        ["USER_CANCELLED"] = ErrorCode.UserCancelled,
        ["UserCancelled"] = ErrorCode.UserCancelled,
        ["user-error"] = ErrorCode.UserError,
        ["USER_ERROR"] = ErrorCode.UserError,
        ["UserError"] = ErrorCode.UserError,
        ["item-unavailable"] = ErrorCode.ItemUnavailable,
        ["ITEM_UNAVAILABLE"] = ErrorCode.ItemUnavailable,
        ["ItemUnavailable"] = ErrorCode.ItemUnavailable,
        ["remote-error"] = ErrorCode.RemoteError,
        ["REMOTE_ERROR"] = ErrorCode.RemoteError,
        ["RemoteError"] = ErrorCode.RemoteError,
        ["network-error"] = ErrorCode.NetworkError,
        ["NETWORK_ERROR"] = ErrorCode.NetworkError,
        ["NetworkError"] = ErrorCode.NetworkError,
        ["service-error"] = ErrorCode.ServiceError,
        ["SERVICE_ERROR"] = ErrorCode.ServiceError,
        ["ServiceError"] = ErrorCode.ServiceError,
        ["purchase-verification-failed"] = ErrorCode.PurchaseVerificationFailed,
        ["PURCHASE_VERIFICATION_FAILED"] = ErrorCode.PurchaseVerificationFailed,
        ["PurchaseVerificationFailed"] = ErrorCode.PurchaseVerificationFailed,
        ["purchase-verification-finished"] = ErrorCode.PurchaseVerificationFinished,
        ["PURCHASE_VERIFICATION_FINISHED"] = ErrorCode.PurchaseVerificationFinished,
        ["PurchaseVerificationFinished"] = ErrorCode.PurchaseVerificationFinished,
        ["purchase-verification-finish-failed"] = ErrorCode.PurchaseVerificationFinishFailed,
        ["PURCHASE_VERIFICATION_FINISH_FAILED"] = ErrorCode.PurchaseVerificationFinishFailed,
        ["PurchaseVerificationFinishFailed"] = ErrorCode.PurchaseVerificationFinishFailed,
        ["not-prepared"] = ErrorCode.NotPrepared,
        ["NOT_PREPARED"] = ErrorCode.NotPrepared,
        ["NotPrepared"] = ErrorCode.NotPrepared,
        ["not-ended"] = ErrorCode.NotEnded,
        ["NOT_ENDED"] = ErrorCode.NotEnded,
        ["NotEnded"] = ErrorCode.NotEnded,
        ["already-owned"] = ErrorCode.AlreadyOwned,
        ["ALREADY_OWNED"] = ErrorCode.AlreadyOwned,
        ["AlreadyOwned"] = ErrorCode.AlreadyOwned,
        ["developer-error"] = ErrorCode.DeveloperError,
        ["DEVELOPER_ERROR"] = ErrorCode.DeveloperError,
        ["DeveloperError"] = ErrorCode.DeveloperError,
        ["billing-response-json-parse-error"] = ErrorCode.BillingResponseJsonParseError,
        ["BILLING_RESPONSE_JSON_PARSE_ERROR"] = ErrorCode.BillingResponseJsonParseError,
        ["BillingResponseJsonParseError"] = ErrorCode.BillingResponseJsonParseError,
        ["deferred-payment"] = ErrorCode.DeferredPayment,
        ["DEFERRED_PAYMENT"] = ErrorCode.DeferredPayment,
        ["DeferredPayment"] = ErrorCode.DeferredPayment,
        ["interrupted"] = ErrorCode.Interrupted,
        ["INTERRUPTED"] = ErrorCode.Interrupted,
        ["Interrupted"] = ErrorCode.Interrupted,
        ["iap-not-available"] = ErrorCode.IapNotAvailable,
        ["IAP_NOT_AVAILABLE"] = ErrorCode.IapNotAvailable,
        ["IapNotAvailable"] = ErrorCode.IapNotAvailable,
        ["purchase-error"] = ErrorCode.PurchaseError,
        ["PURCHASE_ERROR"] = ErrorCode.PurchaseError,
        ["PurchaseError"] = ErrorCode.PurchaseError,
        ["sync-error"] = ErrorCode.SyncError,
        ["SYNC_ERROR"] = ErrorCode.SyncError,
        ["SyncError"] = ErrorCode.SyncError,
        ["transaction-validation-failed"] = ErrorCode.TransactionValidationFailed,
        ["TRANSACTION_VALIDATION_FAILED"] = ErrorCode.TransactionValidationFailed,
        ["TransactionValidationFailed"] = ErrorCode.TransactionValidationFailed,
        ["activity-unavailable"] = ErrorCode.ActivityUnavailable,
        ["ACTIVITY_UNAVAILABLE"] = ErrorCode.ActivityUnavailable,
        ["ActivityUnavailable"] = ErrorCode.ActivityUnavailable,
        ["already-prepared"] = ErrorCode.AlreadyPrepared,
        ["ALREADY_PREPARED"] = ErrorCode.AlreadyPrepared,
        ["AlreadyPrepared"] = ErrorCode.AlreadyPrepared,
        ["pending"] = ErrorCode.Pending,
        ["PENDING"] = ErrorCode.Pending,
        ["Pending"] = ErrorCode.Pending,
        ["connection-closed"] = ErrorCode.ConnectionClosed,
        ["CONNECTION_CLOSED"] = ErrorCode.ConnectionClosed,
        ["ConnectionClosed"] = ErrorCode.ConnectionClosed,
        ["init-connection"] = ErrorCode.InitConnection,
        ["INIT_CONNECTION"] = ErrorCode.InitConnection,
        ["InitConnection"] = ErrorCode.InitConnection,
        ["service-disconnected"] = ErrorCode.ServiceDisconnected,
        ["SERVICE_DISCONNECTED"] = ErrorCode.ServiceDisconnected,
        ["ServiceDisconnected"] = ErrorCode.ServiceDisconnected,
        ["service-timeout"] = ErrorCode.ServiceTimeout,
        ["SERVICE_TIMEOUT"] = ErrorCode.ServiceTimeout,
        ["ServiceTimeout"] = ErrorCode.ServiceTimeout,
        ["query-product"] = ErrorCode.QueryProduct,
        ["QUERY_PRODUCT"] = ErrorCode.QueryProduct,
        ["QueryProduct"] = ErrorCode.QueryProduct,
        ["sku-not-found"] = ErrorCode.SkuNotFound,
        ["SKU_NOT_FOUND"] = ErrorCode.SkuNotFound,
        ["SkuNotFound"] = ErrorCode.SkuNotFound,
        ["sku-offer-mismatch"] = ErrorCode.SkuOfferMismatch,
        ["SKU_OFFER_MISMATCH"] = ErrorCode.SkuOfferMismatch,
        ["SkuOfferMismatch"] = ErrorCode.SkuOfferMismatch,
        ["item-not-owned"] = ErrorCode.ItemNotOwned,
        ["ITEM_NOT_OWNED"] = ErrorCode.ItemNotOwned,
        ["ItemNotOwned"] = ErrorCode.ItemNotOwned,
        ["billing-unavailable"] = ErrorCode.BillingUnavailable,
        ["BILLING_UNAVAILABLE"] = ErrorCode.BillingUnavailable,
        ["BillingUnavailable"] = ErrorCode.BillingUnavailable,
        ["feature-not-supported"] = ErrorCode.FeatureNotSupported,
        ["FEATURE_NOT_SUPPORTED"] = ErrorCode.FeatureNotSupported,
        ["FeatureNotSupported"] = ErrorCode.FeatureNotSupported,
        ["empty-sku-list"] = ErrorCode.EmptySkuList,
        ["EMPTY_SKU_LIST"] = ErrorCode.EmptySkuList,
        ["EmptySkuList"] = ErrorCode.EmptySkuList,
        ["duplicate-purchase"] = ErrorCode.DuplicatePurchase,
        ["DUPLICATE_PURCHASE"] = ErrorCode.DuplicatePurchase,
        ["DuplicatePurchase"] = ErrorCode.DuplicatePurchase,
        ["purchase-in-progress"] = ErrorCode.PurchaseInProgress,
        ["PURCHASE_IN_PROGRESS"] = ErrorCode.PurchaseInProgress,
        ["PurchaseInProgress"] = ErrorCode.PurchaseInProgress,
    };

    private static readonly Dictionary<ErrorCode, string> _toString = new()
    {
        [ErrorCode.Unknown] = "unknown",
        [ErrorCode.UserCancelled] = "user-cancelled",
        [ErrorCode.UserError] = "user-error",
        [ErrorCode.ItemUnavailable] = "item-unavailable",
        [ErrorCode.RemoteError] = "remote-error",
        [ErrorCode.NetworkError] = "network-error",
        [ErrorCode.ServiceError] = "service-error",
        [ErrorCode.PurchaseVerificationFailed] = "purchase-verification-failed",
        [ErrorCode.PurchaseVerificationFinished] = "purchase-verification-finished",
        [ErrorCode.PurchaseVerificationFinishFailed] = "purchase-verification-finish-failed",
        [ErrorCode.NotPrepared] = "not-prepared",
        [ErrorCode.NotEnded] = "not-ended",
        [ErrorCode.AlreadyOwned] = "already-owned",
        [ErrorCode.DeveloperError] = "developer-error",
        [ErrorCode.BillingResponseJsonParseError] = "billing-response-json-parse-error",
        [ErrorCode.DeferredPayment] = "deferred-payment",
        [ErrorCode.Interrupted] = "interrupted",
        [ErrorCode.IapNotAvailable] = "iap-not-available",
        [ErrorCode.PurchaseError] = "purchase-error",
        [ErrorCode.SyncError] = "sync-error",
        [ErrorCode.TransactionValidationFailed] = "transaction-validation-failed",
        [ErrorCode.ActivityUnavailable] = "activity-unavailable",
        [ErrorCode.AlreadyPrepared] = "already-prepared",
        [ErrorCode.Pending] = "pending",
        [ErrorCode.ConnectionClosed] = "connection-closed",
        [ErrorCode.InitConnection] = "init-connection",
        [ErrorCode.ServiceDisconnected] = "service-disconnected",
        [ErrorCode.ServiceTimeout] = "service-timeout",
        [ErrorCode.QueryProduct] = "query-product",
        [ErrorCode.SkuNotFound] = "sku-not-found",
        [ErrorCode.SkuOfferMismatch] = "sku-offer-mismatch",
        [ErrorCode.ItemNotOwned] = "item-not-owned",
        [ErrorCode.BillingUnavailable] = "billing-unavailable",
        [ErrorCode.FeatureNotSupported] = "feature-not-supported",
        [ErrorCode.EmptySkuList] = "empty-sku-list",
        [ErrorCode.DuplicatePurchase] = "duplicate-purchase",
        [ErrorCode.PurchaseInProgress] = "purchase-in-progress",
    };

    public override ErrorCode Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        return ErrorCode.Unknown;
    }

    public override void Write(Utf8JsonWriter writer, ErrorCode value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(ErrorCode value) => _toString[value];
    internal static ErrorCode FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : ErrorCode.Unknown;

    public bool TryReadRaw(string value, out ErrorCode result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(ErrorCode value) => _toString[value];
}

public static class ErrorCodeExtensions
{
    public static string ToJson(this ErrorCode value) => ErrorCodeJsonConverter.ToRawString(value);
    public static ErrorCode FromJson(string value) => ErrorCodeJsonConverter.FromRawString(value);
}

/// <summary>
/// Launch mode for external link flow (Android)
/// Determines how the external URL is launched
/// Introduced in Google Play Billing Library 8.2.0. External Offer and External Content Link
/// integrations require 8.2.1+ and fresh details immediately before every redirect session.
/// </summary>
[JsonConverter(typeof(ExternalLinkLaunchModeAndroidJsonConverter))]
public enum ExternalLinkLaunchModeAndroid
{
    /// <summary>Unspecified launch mode. Do not use.</summary>
    Unspecified,
    /// <summary>Play will launch the URL in an external browser or eligible app</summary>
    LaunchInExternalBrowserOrApp,
    /// <summary>Play will not launch the URL. The app handles launching the URL after Play returns control.</summary>
    CallerWillLaunchLink
}

public sealed class ExternalLinkLaunchModeAndroidJsonConverter : JsonConverter<ExternalLinkLaunchModeAndroid>, IOpenIapEnumJsonConverter<ExternalLinkLaunchModeAndroid>
{
    private static readonly Dictionary<string, ExternalLinkLaunchModeAndroid> _fromString = new()
    {
        ["unspecified"] = ExternalLinkLaunchModeAndroid.Unspecified,
        ["UNSPECIFIED"] = ExternalLinkLaunchModeAndroid.Unspecified,
        ["launch-in-external-browser-or-app"] = ExternalLinkLaunchModeAndroid.LaunchInExternalBrowserOrApp,
        ["LAUNCH_IN_EXTERNAL_BROWSER_OR_APP"] = ExternalLinkLaunchModeAndroid.LaunchInExternalBrowserOrApp,
        ["caller-will-launch-link"] = ExternalLinkLaunchModeAndroid.CallerWillLaunchLink,
        ["CALLER_WILL_LAUNCH_LINK"] = ExternalLinkLaunchModeAndroid.CallerWillLaunchLink,
    };

    private static readonly Dictionary<ExternalLinkLaunchModeAndroid, string> _toString = new()
    {
        [ExternalLinkLaunchModeAndroid.Unspecified] = "unspecified",
        [ExternalLinkLaunchModeAndroid.LaunchInExternalBrowserOrApp] = "launch-in-external-browser-or-app",
        [ExternalLinkLaunchModeAndroid.CallerWillLaunchLink] = "caller-will-launch-link",
    };

    public override ExternalLinkLaunchModeAndroid Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        throw new JsonException($"Unknown ExternalLinkLaunchModeAndroid value: {raw}");
    }

    public override void Write(Utf8JsonWriter writer, ExternalLinkLaunchModeAndroid value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(ExternalLinkLaunchModeAndroid value) => _toString[value];
    internal static ExternalLinkLaunchModeAndroid FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : throw new ArgumentException($"Unknown ExternalLinkLaunchModeAndroid value: {value}");

    public bool TryReadRaw(string value, out ExternalLinkLaunchModeAndroid result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(ExternalLinkLaunchModeAndroid value) => _toString[value];
}

public static class ExternalLinkLaunchModeAndroidExtensions
{
    public static string ToJson(this ExternalLinkLaunchModeAndroid value) => ExternalLinkLaunchModeAndroidJsonConverter.ToRawString(value);
    public static ExternalLinkLaunchModeAndroid FromJson(string value) => ExternalLinkLaunchModeAndroidJsonConverter.FromRawString(value);
}

/// <summary>
/// Link type for external link flow (Android)
/// Specifies the type of external link destination
/// Available in Google Play Billing Library 8.2.0+
/// </summary>
[JsonConverter(typeof(ExternalLinkTypeAndroidJsonConverter))]
public enum ExternalLinkTypeAndroid
{
    /// <summary>Unspecified link type. Do not use.</summary>
    Unspecified,
    /// <summary>The link will direct users to a digital content offer</summary>
    LinkToDigitalContentOffer,
    /// <summary>The link will direct users to download an app</summary>
    LinkToAppDownload
}

public sealed class ExternalLinkTypeAndroidJsonConverter : JsonConverter<ExternalLinkTypeAndroid>, IOpenIapEnumJsonConverter<ExternalLinkTypeAndroid>
{
    private static readonly Dictionary<string, ExternalLinkTypeAndroid> _fromString = new()
    {
        ["unspecified"] = ExternalLinkTypeAndroid.Unspecified,
        ["UNSPECIFIED"] = ExternalLinkTypeAndroid.Unspecified,
        ["link-to-digital-content-offer"] = ExternalLinkTypeAndroid.LinkToDigitalContentOffer,
        ["LINK_TO_DIGITAL_CONTENT_OFFER"] = ExternalLinkTypeAndroid.LinkToDigitalContentOffer,
        ["link-to-app-download"] = ExternalLinkTypeAndroid.LinkToAppDownload,
        ["LINK_TO_APP_DOWNLOAD"] = ExternalLinkTypeAndroid.LinkToAppDownload,
    };

    private static readonly Dictionary<ExternalLinkTypeAndroid, string> _toString = new()
    {
        [ExternalLinkTypeAndroid.Unspecified] = "unspecified",
        [ExternalLinkTypeAndroid.LinkToDigitalContentOffer] = "link-to-digital-content-offer",
        [ExternalLinkTypeAndroid.LinkToAppDownload] = "link-to-app-download",
    };

    public override ExternalLinkTypeAndroid Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        throw new JsonException($"Unknown ExternalLinkTypeAndroid value: {raw}");
    }

    public override void Write(Utf8JsonWriter writer, ExternalLinkTypeAndroid value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(ExternalLinkTypeAndroid value) => _toString[value];
    internal static ExternalLinkTypeAndroid FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : throw new ArgumentException($"Unknown ExternalLinkTypeAndroid value: {value}");

    public bool TryReadRaw(string value, out ExternalLinkTypeAndroid result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(ExternalLinkTypeAndroid value) => _toString[value];
}

public static class ExternalLinkTypeAndroidExtensions
{
    public static string ToJson(this ExternalLinkTypeAndroid value) => ExternalLinkTypeAndroidJsonConverter.ToRawString(value);
    public static ExternalLinkTypeAndroid FromJson(string value) => ExternalLinkTypeAndroidJsonConverter.FromRawString(value);
}

/// <summary>
/// Notice types for ExternalPurchaseCustomLink (iOS 18.1+).
/// Determines the style of disclosure notice to display.
/// Reference: https://developer.apple.com/documentation/storekit/externalpurchasecustomlink/noticetype
/// </summary>
[JsonConverter(typeof(ExternalPurchaseCustomLinkNoticeTypeIOSJsonConverter))]
public enum ExternalPurchaseCustomLinkNoticeTypeIOS
{
    /// <summary>
    /// Notice type indicating external purchases will be displayed in a browser
    /// or destination of the app&apos;s choice.
    /// </summary>
    Browser
}

public sealed class ExternalPurchaseCustomLinkNoticeTypeIOSJsonConverter : JsonConverter<ExternalPurchaseCustomLinkNoticeTypeIOS>, IOpenIapEnumJsonConverter<ExternalPurchaseCustomLinkNoticeTypeIOS>
{
    private static readonly Dictionary<string, ExternalPurchaseCustomLinkNoticeTypeIOS> _fromString = new()
    {
        ["browser"] = ExternalPurchaseCustomLinkNoticeTypeIOS.Browser,
        ["BROWSER"] = ExternalPurchaseCustomLinkNoticeTypeIOS.Browser,
        ["Browser"] = ExternalPurchaseCustomLinkNoticeTypeIOS.Browser,
    };

    private static readonly Dictionary<ExternalPurchaseCustomLinkNoticeTypeIOS, string> _toString = new()
    {
        [ExternalPurchaseCustomLinkNoticeTypeIOS.Browser] = "browser",
    };

    public override ExternalPurchaseCustomLinkNoticeTypeIOS Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        throw new JsonException($"Unknown ExternalPurchaseCustomLinkNoticeTypeIOS value: {raw}");
    }

    public override void Write(Utf8JsonWriter writer, ExternalPurchaseCustomLinkNoticeTypeIOS value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(ExternalPurchaseCustomLinkNoticeTypeIOS value) => _toString[value];
    internal static ExternalPurchaseCustomLinkNoticeTypeIOS FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : throw new ArgumentException($"Unknown ExternalPurchaseCustomLinkNoticeTypeIOS value: {value}");

    public bool TryReadRaw(string value, out ExternalPurchaseCustomLinkNoticeTypeIOS result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(ExternalPurchaseCustomLinkNoticeTypeIOS value) => _toString[value];
}

public static class ExternalPurchaseCustomLinkNoticeTypeIOSExtensions
{
    public static string ToJson(this ExternalPurchaseCustomLinkNoticeTypeIOS value) => ExternalPurchaseCustomLinkNoticeTypeIOSJsonConverter.ToRawString(value);
    public static ExternalPurchaseCustomLinkNoticeTypeIOS FromJson(string value) => ExternalPurchaseCustomLinkNoticeTypeIOSJsonConverter.FromRawString(value);
}

/// <summary>
/// Token types for ExternalPurchaseCustomLink (iOS 18.1+).
/// Used to request different types of external purchase tokens for reporting to Apple.
/// Reference: https://developer.apple.com/documentation/storekit/externalpurchasecustomlink/token(for:)
/// </summary>
[JsonConverter(typeof(ExternalPurchaseCustomLinkTokenTypeIOSJsonConverter))]
public enum ExternalPurchaseCustomLinkTokenTypeIOS
{
    /// <summary>Acquisition reporting token for the EU custom link flow.</summary>
    Acquisition,
    /// <summary>Services reporting token for the EU custom link flow.</summary>
    Services,
    /// <summary>
    /// Token for an in-app payment provider in Japan (iOS 26.4+) and Brazil (iOS 26.5+).
    /// Available in OpenIAP 1.4.0 / openiap-apple 4.1.0.
    /// </summary>
    InApp,
    /// <summary>
    /// Token for a payment on the developer&apos;s website in Japan (iOS 26.4+) and Brazil (iOS 26.5+).
    /// Available in OpenIAP 1.4.0 / openiap-apple 4.1.0.
    /// </summary>
    LinkOut
}

public sealed class ExternalPurchaseCustomLinkTokenTypeIOSJsonConverter : JsonConverter<ExternalPurchaseCustomLinkTokenTypeIOS>, IOpenIapEnumJsonConverter<ExternalPurchaseCustomLinkTokenTypeIOS>
{
    private static readonly Dictionary<string, ExternalPurchaseCustomLinkTokenTypeIOS> _fromString = new()
    {
        ["acquisition"] = ExternalPurchaseCustomLinkTokenTypeIOS.Acquisition,
        ["ACQUISITION"] = ExternalPurchaseCustomLinkTokenTypeIOS.Acquisition,
        ["Acquisition"] = ExternalPurchaseCustomLinkTokenTypeIOS.Acquisition,
        ["services"] = ExternalPurchaseCustomLinkTokenTypeIOS.Services,
        ["SERVICES"] = ExternalPurchaseCustomLinkTokenTypeIOS.Services,
        ["Services"] = ExternalPurchaseCustomLinkTokenTypeIOS.Services,
        ["in-app"] = ExternalPurchaseCustomLinkTokenTypeIOS.InApp,
        ["IN_APP"] = ExternalPurchaseCustomLinkTokenTypeIOS.InApp,
        ["InApp"] = ExternalPurchaseCustomLinkTokenTypeIOS.InApp,
        ["link-out"] = ExternalPurchaseCustomLinkTokenTypeIOS.LinkOut,
        ["LINK_OUT"] = ExternalPurchaseCustomLinkTokenTypeIOS.LinkOut,
        ["LinkOut"] = ExternalPurchaseCustomLinkTokenTypeIOS.LinkOut,
    };

    private static readonly Dictionary<ExternalPurchaseCustomLinkTokenTypeIOS, string> _toString = new()
    {
        [ExternalPurchaseCustomLinkTokenTypeIOS.Acquisition] = "acquisition",
        [ExternalPurchaseCustomLinkTokenTypeIOS.Services] = "services",
        [ExternalPurchaseCustomLinkTokenTypeIOS.InApp] = "in-app",
        [ExternalPurchaseCustomLinkTokenTypeIOS.LinkOut] = "link-out",
    };

    public override ExternalPurchaseCustomLinkTokenTypeIOS Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        throw new JsonException($"Unknown ExternalPurchaseCustomLinkTokenTypeIOS value: {raw}");
    }

    public override void Write(Utf8JsonWriter writer, ExternalPurchaseCustomLinkTokenTypeIOS value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(ExternalPurchaseCustomLinkTokenTypeIOS value) => _toString[value];
    internal static ExternalPurchaseCustomLinkTokenTypeIOS FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : throw new ArgumentException($"Unknown ExternalPurchaseCustomLinkTokenTypeIOS value: {value}");

    public bool TryReadRaw(string value, out ExternalPurchaseCustomLinkTokenTypeIOS result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(ExternalPurchaseCustomLinkTokenTypeIOS value) => _toString[value];
}

public static class ExternalPurchaseCustomLinkTokenTypeIOSExtensions
{
    public static string ToJson(this ExternalPurchaseCustomLinkTokenTypeIOS value) => ExternalPurchaseCustomLinkTokenTypeIOSJsonConverter.ToRawString(value);
    public static ExternalPurchaseCustomLinkTokenTypeIOS FromJson(string value) => ExternalPurchaseCustomLinkTokenTypeIOSJsonConverter.FromRawString(value);
}

/// <summary>
/// Outcome of openExternalPurchaseLink.
/// Available in Client Protocol 1.5.0 / openiap-apple 4.2.0 / openiap-google 4.2.0.
/// </summary>
[JsonConverter(typeof(ExternalPurchaseLinkStatusJsonConverter))]
public enum ExternalPurchaseLinkStatus
{
    /// <summary>The user continued past the store disclosure and the link was opened</summary>
    Opened,
    /// <summary>The user dismissed the store disclosure; nothing was opened</summary>
    Cancelled,
    /// <summary>The store program is not enabled or the user is not eligible; nothing was shown</summary>
    Unavailable
}

public sealed class ExternalPurchaseLinkStatusJsonConverter : JsonConverter<ExternalPurchaseLinkStatus>, IOpenIapEnumJsonConverter<ExternalPurchaseLinkStatus>
{
    private static readonly Dictionary<string, ExternalPurchaseLinkStatus> _fromString = new()
    {
        ["opened"] = ExternalPurchaseLinkStatus.Opened,
        ["OPENED"] = ExternalPurchaseLinkStatus.Opened,
        ["Opened"] = ExternalPurchaseLinkStatus.Opened,
        ["cancelled"] = ExternalPurchaseLinkStatus.Cancelled,
        ["CANCELLED"] = ExternalPurchaseLinkStatus.Cancelled,
        ["Cancelled"] = ExternalPurchaseLinkStatus.Cancelled,
        ["unavailable"] = ExternalPurchaseLinkStatus.Unavailable,
        ["UNAVAILABLE"] = ExternalPurchaseLinkStatus.Unavailable,
        ["Unavailable"] = ExternalPurchaseLinkStatus.Unavailable,
    };

    private static readonly Dictionary<ExternalPurchaseLinkStatus, string> _toString = new()
    {
        [ExternalPurchaseLinkStatus.Opened] = "opened",
        [ExternalPurchaseLinkStatus.Cancelled] = "cancelled",
        [ExternalPurchaseLinkStatus.Unavailable] = "unavailable",
    };

    public override ExternalPurchaseLinkStatus Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        throw new JsonException($"Unknown ExternalPurchaseLinkStatus value: {raw}");
    }

    public override void Write(Utf8JsonWriter writer, ExternalPurchaseLinkStatus value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(ExternalPurchaseLinkStatus value) => _toString[value];
    internal static ExternalPurchaseLinkStatus FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : throw new ArgumentException($"Unknown ExternalPurchaseLinkStatus value: {value}");

    public bool TryReadRaw(string value, out ExternalPurchaseLinkStatus result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(ExternalPurchaseLinkStatus value) => _toString[value];
}

public static class ExternalPurchaseLinkStatusExtensions
{
    public static string ToJson(this ExternalPurchaseLinkStatus value) => ExternalPurchaseLinkStatusJsonConverter.ToRawString(value);
    public static ExternalPurchaseLinkStatus FromJson(string value) => ExternalPurchaseLinkStatusJsonConverter.FromRawString(value);
}

/// <summary>User actions on external purchase notice sheet (iOS 17.4+)</summary>
[JsonConverter(typeof(ExternalPurchaseNoticeActionJsonConverter))]
public enum ExternalPurchaseNoticeAction
{
    /// <summary>User chose to continue to external purchase</summary>
    Continue,
    /// <summary>User dismissed the notice sheet</summary>
    Dismissed
}

public sealed class ExternalPurchaseNoticeActionJsonConverter : JsonConverter<ExternalPurchaseNoticeAction>, IOpenIapEnumJsonConverter<ExternalPurchaseNoticeAction>
{
    private static readonly Dictionary<string, ExternalPurchaseNoticeAction> _fromString = new()
    {
        ["continue"] = ExternalPurchaseNoticeAction.Continue,
        ["CONTINUE"] = ExternalPurchaseNoticeAction.Continue,
        ["Continue"] = ExternalPurchaseNoticeAction.Continue,
        ["dismissed"] = ExternalPurchaseNoticeAction.Dismissed,
        ["DISMISSED"] = ExternalPurchaseNoticeAction.Dismissed,
        ["Dismissed"] = ExternalPurchaseNoticeAction.Dismissed,
    };

    private static readonly Dictionary<ExternalPurchaseNoticeAction, string> _toString = new()
    {
        [ExternalPurchaseNoticeAction.Continue] = "continue",
        [ExternalPurchaseNoticeAction.Dismissed] = "dismissed",
    };

    public override ExternalPurchaseNoticeAction Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        throw new JsonException($"Unknown ExternalPurchaseNoticeAction value: {raw}");
    }

    public override void Write(Utf8JsonWriter writer, ExternalPurchaseNoticeAction value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(ExternalPurchaseNoticeAction value) => _toString[value];
    internal static ExternalPurchaseNoticeAction FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : throw new ArgumentException($"Unknown ExternalPurchaseNoticeAction value: {value}");

    public bool TryReadRaw(string value, out ExternalPurchaseNoticeAction result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(ExternalPurchaseNoticeAction value) => _toString[value];
}

public static class ExternalPurchaseNoticeActionExtensions
{
    public static string ToJson(this ExternalPurchaseNoticeAction value) => ExternalPurchaseNoticeActionJsonConverter.ToRawString(value);
    public static ExternalPurchaseNoticeAction FromJson(string value) => ExternalPurchaseNoticeActionJsonConverter.FromRawString(value);
}

[JsonConverter(typeof(IapEventJsonConverter))]
public enum IapEvent
{
    PurchaseUpdated,
    PurchaseError,
    PromotedProductIOS,
    UserChoiceBillingAndroid,
    /// <summary>
    /// Fired for External Payments (8.3.0+) and Google-rendered Billing Choice
    /// developer billing selections on Android. Billing Choice is available in
    /// OpenIAP 2.1.0 / openiap-google 2.3.0 (requires Play Billing 9.1.0+).
    /// </summary>
    DeveloperProvidedBillingAndroid,
    /// <summary>
    /// Fired when a subscription enters a billing-issue state that requires user attention.
    /// A StoreKit billing-retry subscription may no longer be a current entitlement.
    /// Cross-platform unification of StoreKit 2 Message.billingIssue (iOS 16.4+,
    /// Mac Catalyst 16.4+, visionOS 1.0+) and
    /// Play Billing 8.1+ isSuspended. NOT emitted by Amazon Appstore or the Horizon
    /// flavor, whose Billing Compatibility SDK implements only Play Billing 7.0.
    /// </summary>
    SubscriptionBillingIssue
}

public sealed class IapEventJsonConverter : JsonConverter<IapEvent>, IOpenIapEnumJsonConverter<IapEvent>
{
    private static readonly Dictionary<string, IapEvent> _fromString = new()
    {
        ["purchase-updated"] = IapEvent.PurchaseUpdated,
        ["PURCHASE_UPDATED"] = IapEvent.PurchaseUpdated,
        ["PurchaseUpdated"] = IapEvent.PurchaseUpdated,
        ["purchase-error"] = IapEvent.PurchaseError,
        ["PURCHASE_ERROR"] = IapEvent.PurchaseError,
        ["PurchaseError"] = IapEvent.PurchaseError,
        ["promoted-product-ios"] = IapEvent.PromotedProductIOS,
        ["PROMOTED_PRODUCT_IOS"] = IapEvent.PromotedProductIOS,
        ["PromotedProductIOS"] = IapEvent.PromotedProductIOS,
        ["user-choice-billing-android"] = IapEvent.UserChoiceBillingAndroid,
        ["USER_CHOICE_BILLING_ANDROID"] = IapEvent.UserChoiceBillingAndroid,
        ["UserChoiceBillingAndroid"] = IapEvent.UserChoiceBillingAndroid,
        ["developer-provided-billing-android"] = IapEvent.DeveloperProvidedBillingAndroid,
        ["DEVELOPER_PROVIDED_BILLING_ANDROID"] = IapEvent.DeveloperProvidedBillingAndroid,
        ["DeveloperProvidedBillingAndroid"] = IapEvent.DeveloperProvidedBillingAndroid,
        ["subscription-billing-issue"] = IapEvent.SubscriptionBillingIssue,
        ["SUBSCRIPTION_BILLING_ISSUE"] = IapEvent.SubscriptionBillingIssue,
        ["SubscriptionBillingIssue"] = IapEvent.SubscriptionBillingIssue,
    };

    private static readonly Dictionary<IapEvent, string> _toString = new()
    {
        [IapEvent.PurchaseUpdated] = "purchase-updated",
        [IapEvent.PurchaseError] = "purchase-error",
        [IapEvent.PromotedProductIOS] = "promoted-product-ios",
        [IapEvent.UserChoiceBillingAndroid] = "user-choice-billing-android",
        [IapEvent.DeveloperProvidedBillingAndroid] = "developer-provided-billing-android",
        [IapEvent.SubscriptionBillingIssue] = "subscription-billing-issue",
    };

    public override IapEvent Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        throw new JsonException($"Unknown IapEvent value: {raw}");
    }

    public override void Write(Utf8JsonWriter writer, IapEvent value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(IapEvent value) => _toString[value];
    internal static IapEvent FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : throw new ArgumentException($"Unknown IapEvent value: {value}");

    public bool TryReadRaw(string value, out IapEvent result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(IapEvent value) => _toString[value];
}

public static class IapEventExtensions
{
    public static string ToJson(this IapEvent value) => IapEventJsonConverter.ToRawString(value);
    public static IapEvent FromJson(string value) => IapEventJsonConverter.FromRawString(value);
}

/// <summary>Serialization format of a public IAPKit product client payload.</summary>
[JsonConverter(typeof(IapkitClientPayloadFormatJsonConverter))]
public enum IapkitClientPayloadFormat
{
    Toml,
    Json,
    Text
}

public sealed class IapkitClientPayloadFormatJsonConverter : JsonConverter<IapkitClientPayloadFormat>, IOpenIapEnumJsonConverter<IapkitClientPayloadFormat>
{
    private static readonly Dictionary<string, IapkitClientPayloadFormat> _fromString = new()
    {
        ["toml"] = IapkitClientPayloadFormat.Toml,
        ["TOML"] = IapkitClientPayloadFormat.Toml,
        ["Toml"] = IapkitClientPayloadFormat.Toml,
        ["json"] = IapkitClientPayloadFormat.Json,
        ["JSON"] = IapkitClientPayloadFormat.Json,
        ["Json"] = IapkitClientPayloadFormat.Json,
        ["text"] = IapkitClientPayloadFormat.Text,
        ["TEXT"] = IapkitClientPayloadFormat.Text,
        ["Text"] = IapkitClientPayloadFormat.Text,
    };

    private static readonly Dictionary<IapkitClientPayloadFormat, string> _toString = new()
    {
        [IapkitClientPayloadFormat.Toml] = "toml",
        [IapkitClientPayloadFormat.Json] = "json",
        [IapkitClientPayloadFormat.Text] = "text",
    };

    public override IapkitClientPayloadFormat Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        throw new JsonException($"Unknown IapkitClientPayloadFormat value: {raw}");
    }

    public override void Write(Utf8JsonWriter writer, IapkitClientPayloadFormat value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(IapkitClientPayloadFormat value) => _toString[value];
    internal static IapkitClientPayloadFormat FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : throw new ArgumentException($"Unknown IapkitClientPayloadFormat value: {value}");

    public bool TryReadRaw(string value, out IapkitClientPayloadFormat result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(IapkitClientPayloadFormat value) => _toString[value];
}

public static class IapkitClientPayloadFormatExtensions
{
    public static string ToJson(this IapkitClientPayloadFormat value) => IapkitClientPayloadFormatJsonConverter.ToRawString(value);
    public static IapkitClientPayloadFormat FromJson(string value) => IapkitClientPayloadFormatJsonConverter.FromRawString(value);
}

/// <summary>Unified purchase states from IAPKit verification response.</summary>
[JsonConverter(typeof(IapkitPurchaseStateJsonConverter))]
public enum IapkitPurchaseState
{
    /// <summary>User is entitled to the product (purchase is complete and active).</summary>
    Entitled,
    /// <summary>Receipt is valid but still needs server acknowledgment.</summary>
    PendingAcknowledgment,
    /// <summary>Purchase is in progress or awaiting confirmation.</summary>
    Pending,
    /// <summary>Purchase was cancelled or refunded.</summary>
    Canceled,
    /// <summary>Subscription or entitlement has expired.</summary>
    Expired,
    /// <summary>Consumable purchase is ready to be fulfilled.</summary>
    ReadyToConsume,
    /// <summary>Consumable item has been fulfilled/consumed.</summary>
    Consumed,
    /// <summary>Purchase state could not be determined.</summary>
    Unknown,
    /// <summary>Purchase receipt is not authentic (fraudulent or tampered).</summary>
    Inauthentic
}

public sealed class IapkitPurchaseStateJsonConverter : JsonConverter<IapkitPurchaseState>, IOpenIapEnumJsonConverter<IapkitPurchaseState>
{
    private static readonly Dictionary<string, IapkitPurchaseState> _fromString = new()
    {
        ["entitled"] = IapkitPurchaseState.Entitled,
        ["ENTITLED"] = IapkitPurchaseState.Entitled,
        ["pending-acknowledgment"] = IapkitPurchaseState.PendingAcknowledgment,
        ["PENDING_ACKNOWLEDGMENT"] = IapkitPurchaseState.PendingAcknowledgment,
        ["pending"] = IapkitPurchaseState.Pending,
        ["PENDING"] = IapkitPurchaseState.Pending,
        ["canceled"] = IapkitPurchaseState.Canceled,
        ["CANCELED"] = IapkitPurchaseState.Canceled,
        ["expired"] = IapkitPurchaseState.Expired,
        ["EXPIRED"] = IapkitPurchaseState.Expired,
        ["ready-to-consume"] = IapkitPurchaseState.ReadyToConsume,
        ["READY_TO_CONSUME"] = IapkitPurchaseState.ReadyToConsume,
        ["consumed"] = IapkitPurchaseState.Consumed,
        ["CONSUMED"] = IapkitPurchaseState.Consumed,
        ["unknown"] = IapkitPurchaseState.Unknown,
        ["UNKNOWN"] = IapkitPurchaseState.Unknown,
        ["inauthentic"] = IapkitPurchaseState.Inauthentic,
        ["INAUTHENTIC"] = IapkitPurchaseState.Inauthentic,
    };

    private static readonly Dictionary<IapkitPurchaseState, string> _toString = new()
    {
        [IapkitPurchaseState.Entitled] = "entitled",
        [IapkitPurchaseState.PendingAcknowledgment] = "pending-acknowledgment",
        [IapkitPurchaseState.Pending] = "pending",
        [IapkitPurchaseState.Canceled] = "canceled",
        [IapkitPurchaseState.Expired] = "expired",
        [IapkitPurchaseState.ReadyToConsume] = "ready-to-consume",
        [IapkitPurchaseState.Consumed] = "consumed",
        [IapkitPurchaseState.Unknown] = "unknown",
        [IapkitPurchaseState.Inauthentic] = "inauthentic",
    };

    public override IapkitPurchaseState Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        return IapkitPurchaseState.Unknown;
    }

    public override void Write(Utf8JsonWriter writer, IapkitPurchaseState value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(IapkitPurchaseState value) => _toString[value];
    internal static IapkitPurchaseState FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : IapkitPurchaseState.Unknown;

    public bool TryReadRaw(string value, out IapkitPurchaseState result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(IapkitPurchaseState value) => _toString[value];
}

public static class IapkitPurchaseStateExtensions
{
    public static string ToJson(this IapkitPurchaseState value) => IapkitPurchaseStateJsonConverter.ToRawString(value);
    public static IapkitPurchaseState FromJson(string value) => IapkitPurchaseStateJsonConverter.FromRawString(value);
}

/// <summary>
/// The purchase API family that produced a value, not the device&apos;s operating
/// system. Who charged the buyer is the `store`.
/// IOS covers every Apple platform and Android every Android store. Web is the
/// app&apos;s own hosted checkout with a payment provider such as Stripe or Paddle,
/// used where no app store bills: a browser, Linux, and desktop apps you
/// distribute yourself, Windows included. Windows is the Microsoft Store, for a
/// Windows app the Store distributes.
/// Web and Windows are available in Client Protocol 2.0.0.
/// </summary>
[JsonConverter(typeof(IapPlatformJsonConverter))]
public enum IapPlatform
{
    IOS,
    Android,
    Web,
    Windows
}

public sealed class IapPlatformJsonConverter : JsonConverter<IapPlatform>, IOpenIapEnumJsonConverter<IapPlatform>
{
    private static readonly Dictionary<string, IapPlatform> _fromString = new()
    {
        ["ios"] = IapPlatform.IOS,
        ["IOS"] = IapPlatform.IOS,
        ["android"] = IapPlatform.Android,
        ["ANDROID"] = IapPlatform.Android,
        ["Android"] = IapPlatform.Android,
        ["web"] = IapPlatform.Web,
        ["WEB"] = IapPlatform.Web,
        ["Web"] = IapPlatform.Web,
        ["windows"] = IapPlatform.Windows,
        ["WINDOWS"] = IapPlatform.Windows,
        ["Windows"] = IapPlatform.Windows,
    };

    private static readonly Dictionary<IapPlatform, string> _toString = new()
    {
        [IapPlatform.IOS] = "ios",
        [IapPlatform.Android] = "android",
        [IapPlatform.Web] = "web",
        [IapPlatform.Windows] = "windows",
    };

    public override IapPlatform Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        throw new JsonException($"Unknown IapPlatform value: {raw}");
    }

    public override void Write(Utf8JsonWriter writer, IapPlatform value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(IapPlatform value) => _toString[value];
    internal static IapPlatform FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : throw new ArgumentException($"Unknown IapPlatform value: {value}");

    public bool TryReadRaw(string value, out IapPlatform result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(IapPlatform value) => _toString[value];
}

public static class IapPlatformExtensions
{
    public static string ToJson(this IapPlatform value) => IapPlatformJsonConverter.ToRawString(value);
    public static IapPlatform FromJson(string value) => IapPlatformJsonConverter.FromRawString(value);
}

/// <summary>
/// Store discriminator. A store this repository ships has a case; any other provider is Unknown with its own storeId.
/// Microsoft, Stripe, and Paddle are available in Client Protocol 2.0.0.
/// </summary>
[JsonConverter(typeof(IapStoreJsonConverter))]
public enum IapStore
{
    Unknown,
    Apple,
    Google,
    Horizon,
    Amazon,
    Microsoft,
    Stripe,
    Paddle
}

public sealed class IapStoreJsonConverter : JsonConverter<IapStore>, IOpenIapEnumJsonConverter<IapStore>
{
    private static readonly Dictionary<string, IapStore> _fromString = new()
    {
        ["unknown"] = IapStore.Unknown,
        ["UNKNOWN"] = IapStore.Unknown,
        ["Unknown"] = IapStore.Unknown,
        ["apple"] = IapStore.Apple,
        ["APPLE"] = IapStore.Apple,
        ["Apple"] = IapStore.Apple,
        ["google"] = IapStore.Google,
        ["GOOGLE"] = IapStore.Google,
        ["Google"] = IapStore.Google,
        ["horizon"] = IapStore.Horizon,
        ["HORIZON"] = IapStore.Horizon,
        ["Horizon"] = IapStore.Horizon,
        ["amazon"] = IapStore.Amazon,
        ["AMAZON"] = IapStore.Amazon,
        ["Amazon"] = IapStore.Amazon,
        ["microsoft"] = IapStore.Microsoft,
        ["MICROSOFT"] = IapStore.Microsoft,
        ["Microsoft"] = IapStore.Microsoft,
        ["stripe"] = IapStore.Stripe,
        ["STRIPE"] = IapStore.Stripe,
        ["Stripe"] = IapStore.Stripe,
        ["paddle"] = IapStore.Paddle,
        ["PADDLE"] = IapStore.Paddle,
        ["Paddle"] = IapStore.Paddle,
    };

    private static readonly Dictionary<IapStore, string> _toString = new()
    {
        [IapStore.Unknown] = "unknown",
        [IapStore.Apple] = "apple",
        [IapStore.Google] = "google",
        [IapStore.Horizon] = "horizon",
        [IapStore.Amazon] = "amazon",
        [IapStore.Microsoft] = "microsoft",
        [IapStore.Stripe] = "stripe",
        [IapStore.Paddle] = "paddle",
    };

    public override IapStore Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        return IapStore.Unknown;
    }

    public override void Write(Utf8JsonWriter writer, IapStore value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(IapStore value) => _toString[value];
    internal static IapStore FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : IapStore.Unknown;

    public bool TryReadRaw(string value, out IapStore result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(IapStore value) => _toString[value];
}

public static class IapStoreExtensions
{
    public static string ToJson(this IapStore value) => IapStoreJsonConverter.ToRawString(value);
    public static IapStore FromJson(string value) => IapStoreJsonConverter.FromRawString(value);
}

/// <summary>
/// High-level in-app message category (Android)
/// Available in OpenIAP 2.1.0 / openiap-google 2.3.0
/// (upstream API available since Play Billing 4.1.0).
/// </summary>
[JsonConverter(typeof(InAppMessageCategoryAndroidJsonConverter))]
public enum InAppMessageCategoryAndroid
{
    /// <summary>Unknown in-app message category.</summary>
    UnknownInAppMessageCategoryId,
    /// <summary>Transactional billing messages, such as payment issues or pending price-change confirmations.</summary>
    Transactional
}

public sealed class InAppMessageCategoryAndroidJsonConverter : JsonConverter<InAppMessageCategoryAndroid>, IOpenIapEnumJsonConverter<InAppMessageCategoryAndroid>
{
    private static readonly Dictionary<string, InAppMessageCategoryAndroid> _fromString = new()
    {
        ["unknown-in-app-message-category-id"] = InAppMessageCategoryAndroid.UnknownInAppMessageCategoryId,
        ["UNKNOWN_IN_APP_MESSAGE_CATEGORY_ID"] = InAppMessageCategoryAndroid.UnknownInAppMessageCategoryId,
        ["transactional"] = InAppMessageCategoryAndroid.Transactional,
        ["TRANSACTIONAL"] = InAppMessageCategoryAndroid.Transactional,
    };

    private static readonly Dictionary<InAppMessageCategoryAndroid, string> _toString = new()
    {
        [InAppMessageCategoryAndroid.UnknownInAppMessageCategoryId] = "unknown-in-app-message-category-id",
        [InAppMessageCategoryAndroid.Transactional] = "transactional",
    };

    public override InAppMessageCategoryAndroid Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        return InAppMessageCategoryAndroid.UnknownInAppMessageCategoryId;
    }

    public override void Write(Utf8JsonWriter writer, InAppMessageCategoryAndroid value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(InAppMessageCategoryAndroid value) => _toString[value];
    internal static InAppMessageCategoryAndroid FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : InAppMessageCategoryAndroid.UnknownInAppMessageCategoryId;

    public bool TryReadRaw(string value, out InAppMessageCategoryAndroid result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(InAppMessageCategoryAndroid value) => _toString[value];
}

public static class InAppMessageCategoryAndroidExtensions
{
    public static string ToJson(this InAppMessageCategoryAndroid value) => InAppMessageCategoryAndroidJsonConverter.ToRawString(value);
    public static InAppMessageCategoryAndroid FromJson(string value) => InAppMessageCategoryAndroidJsonConverter.FromRawString(value);
}

/// <summary>
/// Response code from Play billing in-app messages (Android)
/// Available in OpenIAP 2.1.0 / openiap-google 2.3.0
/// (upstream API available since Play Billing 4.1.0).
/// </summary>
[JsonConverter(typeof(InAppMessageResponseCodeAndroidJsonConverter))]
public enum InAppMessageResponseCodeAndroid
{
    /// <summary>Flow finished and no developer action is needed.</summary>
    NoActionNeeded,
    /// <summary>Subscription status changed and the purchase token should be checked.</summary>
    SubscriptionStatusUpdated
}

public sealed class InAppMessageResponseCodeAndroidJsonConverter : JsonConverter<InAppMessageResponseCodeAndroid>, IOpenIapEnumJsonConverter<InAppMessageResponseCodeAndroid>
{
    private static readonly Dictionary<string, InAppMessageResponseCodeAndroid> _fromString = new()
    {
        ["no-action-needed"] = InAppMessageResponseCodeAndroid.NoActionNeeded,
        ["NO_ACTION_NEEDED"] = InAppMessageResponseCodeAndroid.NoActionNeeded,
        ["subscription-status-updated"] = InAppMessageResponseCodeAndroid.SubscriptionStatusUpdated,
        ["SUBSCRIPTION_STATUS_UPDATED"] = InAppMessageResponseCodeAndroid.SubscriptionStatusUpdated,
    };

    private static readonly Dictionary<InAppMessageResponseCodeAndroid, string> _toString = new()
    {
        [InAppMessageResponseCodeAndroid.NoActionNeeded] = "no-action-needed",
        [InAppMessageResponseCodeAndroid.SubscriptionStatusUpdated] = "subscription-status-updated",
    };

    public override InAppMessageResponseCodeAndroid Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        throw new JsonException($"Unknown InAppMessageResponseCodeAndroid value: {raw}");
    }

    public override void Write(Utf8JsonWriter writer, InAppMessageResponseCodeAndroid value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(InAppMessageResponseCodeAndroid value) => _toString[value];
    internal static InAppMessageResponseCodeAndroid FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : throw new ArgumentException($"Unknown InAppMessageResponseCodeAndroid value: {value}");

    public bool TryReadRaw(string value, out InAppMessageResponseCodeAndroid result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(InAppMessageResponseCodeAndroid value) => _toString[value];
}

public static class InAppMessageResponseCodeAndroidExtensions
{
    public static string ToJson(this InAppMessageResponseCodeAndroid value) => InAppMessageResponseCodeAndroidJsonConverter.ToRawString(value);
    public static InAppMessageResponseCodeAndroid FromJson(string value) => InAppMessageResponseCodeAndroidJsonConverter.FromRawString(value);
}

/// <summary>
/// Payment mode for subscription offers.
/// Determines how the user pays during the offer period.
/// </summary>
[JsonConverter(typeof(PaymentModeJsonConverter))]
public enum PaymentMode
{
    /// <summary>Free trial period - no charge during offer</summary>
    FreeTrial,
    /// <summary>Pay each period at reduced price</summary>
    PayAsYouGo,
    /// <summary>Pay full discounted amount upfront</summary>
    PayUpFront,
    /// <summary>Unknown or unspecified payment mode</summary>
    Unknown
}

public sealed class PaymentModeJsonConverter : JsonConverter<PaymentMode>, IOpenIapEnumJsonConverter<PaymentMode>
{
    private static readonly Dictionary<string, PaymentMode> _fromString = new()
    {
        ["free-trial"] = PaymentMode.FreeTrial,
        ["FREE_TRIAL"] = PaymentMode.FreeTrial,
        ["FreeTrial"] = PaymentMode.FreeTrial,
        ["pay-as-you-go"] = PaymentMode.PayAsYouGo,
        ["PAY_AS_YOU_GO"] = PaymentMode.PayAsYouGo,
        ["PayAsYouGo"] = PaymentMode.PayAsYouGo,
        ["pay-up-front"] = PaymentMode.PayUpFront,
        ["PAY_UP_FRONT"] = PaymentMode.PayUpFront,
        ["PayUpFront"] = PaymentMode.PayUpFront,
        ["unknown"] = PaymentMode.Unknown,
        ["UNKNOWN"] = PaymentMode.Unknown,
        ["Unknown"] = PaymentMode.Unknown,
    };

    private static readonly Dictionary<PaymentMode, string> _toString = new()
    {
        [PaymentMode.FreeTrial] = "free-trial",
        [PaymentMode.PayAsYouGo] = "pay-as-you-go",
        [PaymentMode.PayUpFront] = "pay-up-front",
        [PaymentMode.Unknown] = "unknown",
    };

    public override PaymentMode Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        return PaymentMode.Unknown;
    }

    public override void Write(Utf8JsonWriter writer, PaymentMode value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(PaymentMode value) => _toString[value];
    internal static PaymentMode FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : PaymentMode.Unknown;

    public bool TryReadRaw(string value, out PaymentMode result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(PaymentMode value) => _toString[value];
}

public static class PaymentModeExtensions
{
    public static string ToJson(this PaymentMode value) => PaymentModeJsonConverter.ToRawString(value);
    public static PaymentMode FromJson(string value) => PaymentModeJsonConverter.FromRawString(value);
}

[JsonConverter(typeof(PaymentModeIOSJsonConverter))]
public enum PaymentModeIOS
{
    Empty,
    FreeTrial,
    PayAsYouGo,
    PayUpFront
}

public sealed class PaymentModeIOSJsonConverter : JsonConverter<PaymentModeIOS>, IOpenIapEnumJsonConverter<PaymentModeIOS>
{
    private static readonly Dictionary<string, PaymentModeIOS> _fromString = new()
    {
        ["empty"] = PaymentModeIOS.Empty,
        ["EMPTY"] = PaymentModeIOS.Empty,
        ["Empty"] = PaymentModeIOS.Empty,
        ["free-trial"] = PaymentModeIOS.FreeTrial,
        ["FREE_TRIAL"] = PaymentModeIOS.FreeTrial,
        ["FreeTrial"] = PaymentModeIOS.FreeTrial,
        ["pay-as-you-go"] = PaymentModeIOS.PayAsYouGo,
        ["PAY_AS_YOU_GO"] = PaymentModeIOS.PayAsYouGo,
        ["PayAsYouGo"] = PaymentModeIOS.PayAsYouGo,
        ["pay-up-front"] = PaymentModeIOS.PayUpFront,
        ["PAY_UP_FRONT"] = PaymentModeIOS.PayUpFront,
        ["PayUpFront"] = PaymentModeIOS.PayUpFront,
    };

    private static readonly Dictionary<PaymentModeIOS, string> _toString = new()
    {
        [PaymentModeIOS.Empty] = "empty",
        [PaymentModeIOS.FreeTrial] = "free-trial",
        [PaymentModeIOS.PayAsYouGo] = "pay-as-you-go",
        [PaymentModeIOS.PayUpFront] = "pay-up-front",
    };

    public override PaymentModeIOS Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        throw new JsonException($"Unknown PaymentModeIOS value: {raw}");
    }

    public override void Write(Utf8JsonWriter writer, PaymentModeIOS value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(PaymentModeIOS value) => _toString[value];
    internal static PaymentModeIOS FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : throw new ArgumentException($"Unknown PaymentModeIOS value: {value}");

    public bool TryReadRaw(string value, out PaymentModeIOS result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(PaymentModeIOS value) => _toString[value];
}

public static class PaymentModeIOSExtensions
{
    public static string ToJson(this PaymentModeIOS value) => PaymentModeIOSJsonConverter.ToRawString(value);
    public static PaymentModeIOS FromJson(string value) => PaymentModeIOSJsonConverter.FromRawString(value);
}

[JsonConverter(typeof(ProductQueryTypeJsonConverter))]
public enum ProductQueryType
{
    InApp,
    Subs,
    All
}

public sealed class ProductQueryTypeJsonConverter : JsonConverter<ProductQueryType>, IOpenIapEnumJsonConverter<ProductQueryType>
{
    private static readonly Dictionary<string, ProductQueryType> _fromString = new()
    {
        ["in-app"] = ProductQueryType.InApp,
        ["IN_APP"] = ProductQueryType.InApp,
        ["InApp"] = ProductQueryType.InApp,
        ["subs"] = ProductQueryType.Subs,
        ["SUBS"] = ProductQueryType.Subs,
        ["Subs"] = ProductQueryType.Subs,
        ["all"] = ProductQueryType.All,
        ["ALL"] = ProductQueryType.All,
        ["All"] = ProductQueryType.All,
    };

    private static readonly Dictionary<ProductQueryType, string> _toString = new()
    {
        [ProductQueryType.InApp] = "in-app",
        [ProductQueryType.Subs] = "subs",
        [ProductQueryType.All] = "all",
    };

    public override ProductQueryType Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        throw new JsonException($"Unknown ProductQueryType value: {raw}");
    }

    public override void Write(Utf8JsonWriter writer, ProductQueryType value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(ProductQueryType value) => _toString[value];
    internal static ProductQueryType FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : throw new ArgumentException($"Unknown ProductQueryType value: {value}");

    public bool TryReadRaw(string value, out ProductQueryType result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(ProductQueryType value) => _toString[value];
}

public static class ProductQueryTypeExtensions
{
    public static string ToJson(this ProductQueryType value) => ProductQueryTypeJsonConverter.ToRawString(value);
    public static ProductQueryType FromJson(string value) => ProductQueryTypeJsonConverter.FromRawString(value);
}

/// <summary>
/// Status code for individual products returned from queryProductDetailsAsync (Android)
/// Prior to 8.0, products that couldn&apos;t be fetched were simply not returned.
/// With 8.0+, these products are returned with a status code explaining why.
/// Available in Google Play Billing Library 8.0.0+
/// </summary>
[JsonConverter(typeof(ProductStatusAndroidJsonConverter))]
public enum ProductStatusAndroid
{
    /// <summary>Product was successfully fetched</summary>
    Ok,
    /// <summary>Product not found - the SKU doesn&apos;t exist in the Play Console</summary>
    NotFound,
    /// <summary>No offers available for the user - product exists but user is not eligible for any offers</summary>
    NoOffersAvailable,
    /// <summary>Unknown error occurred while fetching the product</summary>
    Unknown
}

public sealed class ProductStatusAndroidJsonConverter : JsonConverter<ProductStatusAndroid>, IOpenIapEnumJsonConverter<ProductStatusAndroid>
{
    private static readonly Dictionary<string, ProductStatusAndroid> _fromString = new()
    {
        ["ok"] = ProductStatusAndroid.Ok,
        ["OK"] = ProductStatusAndroid.Ok,
        ["not-found"] = ProductStatusAndroid.NotFound,
        ["NOT_FOUND"] = ProductStatusAndroid.NotFound,
        ["no-offers-available"] = ProductStatusAndroid.NoOffersAvailable,
        ["NO_OFFERS_AVAILABLE"] = ProductStatusAndroid.NoOffersAvailable,
        ["unknown"] = ProductStatusAndroid.Unknown,
        ["UNKNOWN"] = ProductStatusAndroid.Unknown,
    };

    private static readonly Dictionary<ProductStatusAndroid, string> _toString = new()
    {
        [ProductStatusAndroid.Ok] = "ok",
        [ProductStatusAndroid.NotFound] = "not-found",
        [ProductStatusAndroid.NoOffersAvailable] = "no-offers-available",
        [ProductStatusAndroid.Unknown] = "unknown",
    };

    public override ProductStatusAndroid Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        return ProductStatusAndroid.Unknown;
    }

    public override void Write(Utf8JsonWriter writer, ProductStatusAndroid value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(ProductStatusAndroid value) => _toString[value];
    internal static ProductStatusAndroid FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : ProductStatusAndroid.Unknown;

    public bool TryReadRaw(string value, out ProductStatusAndroid result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(ProductStatusAndroid value) => _toString[value];
}

public static class ProductStatusAndroidExtensions
{
    public static string ToJson(this ProductStatusAndroid value) => ProductStatusAndroidJsonConverter.ToRawString(value);
    public static ProductStatusAndroid FromJson(string value) => ProductStatusAndroidJsonConverter.FromRawString(value);
}

[JsonConverter(typeof(ProductTypeJsonConverter))]
public enum ProductType
{
    InApp,
    Subs
}

public sealed class ProductTypeJsonConverter : JsonConverter<ProductType>, IOpenIapEnumJsonConverter<ProductType>
{
    private static readonly Dictionary<string, ProductType> _fromString = new()
    {
        ["in-app"] = ProductType.InApp,
        ["IN_APP"] = ProductType.InApp,
        ["InApp"] = ProductType.InApp,
        ["subs"] = ProductType.Subs,
        ["SUBS"] = ProductType.Subs,
        ["Subs"] = ProductType.Subs,
    };

    private static readonly Dictionary<ProductType, string> _toString = new()
    {
        [ProductType.InApp] = "in-app",
        [ProductType.Subs] = "subs",
    };

    public override ProductType Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        throw new JsonException($"Unknown ProductType value: {raw}");
    }

    public override void Write(Utf8JsonWriter writer, ProductType value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(ProductType value) => _toString[value];
    internal static ProductType FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : throw new ArgumentException($"Unknown ProductType value: {value}");

    public bool TryReadRaw(string value, out ProductType result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(ProductType value) => _toString[value];
}

public static class ProductTypeExtensions
{
    public static string ToJson(this ProductType value) => ProductTypeJsonConverter.ToRawString(value);
    public static ProductType FromJson(string value) => ProductTypeJsonConverter.FromRawString(value);
}

[JsonConverter(typeof(ProductTypeIOSJsonConverter))]
public enum ProductTypeIOS
{
    Consumable,
    NonConsumable,
    AutoRenewableSubscription,
    NonRenewingSubscription,
    /// <summary>A group of independently purchasable subscriptions sold together (Apple 27+).</summary>
    SubscriptionBundle,
    /// <summary>A group of subscriptions that are available only as one suite (Apple 27+).</summary>
    SubscriptionSuite
}

public sealed class ProductTypeIOSJsonConverter : JsonConverter<ProductTypeIOS>, IOpenIapEnumJsonConverter<ProductTypeIOS>
{
    private static readonly Dictionary<string, ProductTypeIOS> _fromString = new()
    {
        ["consumable"] = ProductTypeIOS.Consumable,
        ["CONSUMABLE"] = ProductTypeIOS.Consumable,
        ["Consumable"] = ProductTypeIOS.Consumable,
        ["non-consumable"] = ProductTypeIOS.NonConsumable,
        ["NON_CONSUMABLE"] = ProductTypeIOS.NonConsumable,
        ["NonConsumable"] = ProductTypeIOS.NonConsumable,
        ["auto-renewable-subscription"] = ProductTypeIOS.AutoRenewableSubscription,
        ["AUTO_RENEWABLE_SUBSCRIPTION"] = ProductTypeIOS.AutoRenewableSubscription,
        ["AutoRenewableSubscription"] = ProductTypeIOS.AutoRenewableSubscription,
        ["non-renewing-subscription"] = ProductTypeIOS.NonRenewingSubscription,
        ["NON_RENEWING_SUBSCRIPTION"] = ProductTypeIOS.NonRenewingSubscription,
        ["NonRenewingSubscription"] = ProductTypeIOS.NonRenewingSubscription,
        ["subscription-bundle"] = ProductTypeIOS.SubscriptionBundle,
        ["SUBSCRIPTION_BUNDLE"] = ProductTypeIOS.SubscriptionBundle,
        ["SubscriptionBundle"] = ProductTypeIOS.SubscriptionBundle,
        ["subscription-suite"] = ProductTypeIOS.SubscriptionSuite,
        ["SUBSCRIPTION_SUITE"] = ProductTypeIOS.SubscriptionSuite,
        ["SubscriptionSuite"] = ProductTypeIOS.SubscriptionSuite,
    };

    private static readonly Dictionary<ProductTypeIOS, string> _toString = new()
    {
        [ProductTypeIOS.Consumable] = "consumable",
        [ProductTypeIOS.NonConsumable] = "non-consumable",
        [ProductTypeIOS.AutoRenewableSubscription] = "auto-renewable-subscription",
        [ProductTypeIOS.NonRenewingSubscription] = "non-renewing-subscription",
        [ProductTypeIOS.SubscriptionBundle] = "subscription-bundle",
        [ProductTypeIOS.SubscriptionSuite] = "subscription-suite",
    };

    public override ProductTypeIOS Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        throw new JsonException($"Unknown ProductTypeIOS value: {raw}");
    }

    public override void Write(Utf8JsonWriter writer, ProductTypeIOS value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(ProductTypeIOS value) => _toString[value];
    internal static ProductTypeIOS FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : throw new ArgumentException($"Unknown ProductTypeIOS value: {value}");

    public bool TryReadRaw(string value, out ProductTypeIOS result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(ProductTypeIOS value) => _toString[value];
}

public static class ProductTypeIOSExtensions
{
    public static string ToJson(this ProductTypeIOS value) => ProductTypeIOSJsonConverter.ToRawString(value);
    public static ProductTypeIOS FromJson(string value) => ProductTypeIOSJsonConverter.FromRawString(value);
}

[JsonConverter(typeof(PurchaseStateJsonConverter))]
public enum PurchaseState
{
    Pending,
    Purchased,
    Unknown
}

public sealed class PurchaseStateJsonConverter : JsonConverter<PurchaseState>, IOpenIapEnumJsonConverter<PurchaseState>
{
    private static readonly Dictionary<string, PurchaseState> _fromString = new()
    {
        ["pending"] = PurchaseState.Pending,
        ["PENDING"] = PurchaseState.Pending,
        ["Pending"] = PurchaseState.Pending,
        ["purchased"] = PurchaseState.Purchased,
        ["PURCHASED"] = PurchaseState.Purchased,
        ["Purchased"] = PurchaseState.Purchased,
        ["unknown"] = PurchaseState.Unknown,
        ["UNKNOWN"] = PurchaseState.Unknown,
        ["Unknown"] = PurchaseState.Unknown,
    };

    private static readonly Dictionary<PurchaseState, string> _toString = new()
    {
        [PurchaseState.Pending] = "pending",
        [PurchaseState.Purchased] = "purchased",
        [PurchaseState.Unknown] = "unknown",
    };

    public override PurchaseState Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        return PurchaseState.Unknown;
    }

    public override void Write(Utf8JsonWriter writer, PurchaseState value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(PurchaseState value) => _toString[value];
    internal static PurchaseState FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : PurchaseState.Unknown;

    public bool TryReadRaw(string value, out PurchaseState result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(PurchaseState value) => _toString[value];
}

public static class PurchaseStateExtensions
{
    public static string ToJson(this PurchaseState value) => PurchaseStateJsonConverter.ToRawString(value);
    public static PurchaseState FromJson(string value) => PurchaseStateJsonConverter.FromRawString(value);
}

[JsonConverter(typeof(PurchaseVerificationProviderJsonConverter))]
public enum PurchaseVerificationProvider
{
    Iapkit
}

public sealed class PurchaseVerificationProviderJsonConverter : JsonConverter<PurchaseVerificationProvider>, IOpenIapEnumJsonConverter<PurchaseVerificationProvider>
{
    private static readonly Dictionary<string, PurchaseVerificationProvider> _fromString = new()
    {
        ["iapkit"] = PurchaseVerificationProvider.Iapkit,
        ["IAPKIT"] = PurchaseVerificationProvider.Iapkit,
        ["Iapkit"] = PurchaseVerificationProvider.Iapkit,
    };

    private static readonly Dictionary<PurchaseVerificationProvider, string> _toString = new()
    {
        [PurchaseVerificationProvider.Iapkit] = "iapkit",
    };

    public override PurchaseVerificationProvider Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        throw new JsonException($"Unknown PurchaseVerificationProvider value: {raw}");
    }

    public override void Write(Utf8JsonWriter writer, PurchaseVerificationProvider value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(PurchaseVerificationProvider value) => _toString[value];
    internal static PurchaseVerificationProvider FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : throw new ArgumentException($"Unknown PurchaseVerificationProvider value: {value}");

    public bool TryReadRaw(string value, out PurchaseVerificationProvider result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(PurchaseVerificationProvider value) => _toString[value];
}

public static class PurchaseVerificationProviderExtensions
{
    public static string ToJson(this PurchaseVerificationProvider value) => PurchaseVerificationProviderJsonConverter.ToRawString(value);
    public static PurchaseVerificationProvider FromJson(string value) => PurchaseVerificationProviderJsonConverter.FromRawString(value);
}

/// <summary>
/// Sub-response codes for more granular purchase error information (Android)
/// Available in Google Play Billing Library 8.0.0+
/// </summary>
[JsonConverter(typeof(SubResponseCodeAndroidJsonConverter))]
public enum SubResponseCodeAndroid
{
    /// <summary>No specific sub-response code applies</summary>
    NoApplicableSubResponseCode,
    /// <summary>User&apos;s payment method has insufficient funds</summary>
    PaymentDeclinedDueToInsufficientFunds,
    /// <summary>User doesn&apos;t meet subscription offer eligibility requirements</summary>
    UserIneligible
}

public sealed class SubResponseCodeAndroidJsonConverter : JsonConverter<SubResponseCodeAndroid>, IOpenIapEnumJsonConverter<SubResponseCodeAndroid>
{
    private static readonly Dictionary<string, SubResponseCodeAndroid> _fromString = new()
    {
        ["no-applicable-sub-response-code"] = SubResponseCodeAndroid.NoApplicableSubResponseCode,
        ["NO_APPLICABLE_SUB_RESPONSE_CODE"] = SubResponseCodeAndroid.NoApplicableSubResponseCode,
        ["payment-declined-due-to-insufficient-funds"] = SubResponseCodeAndroid.PaymentDeclinedDueToInsufficientFunds,
        ["PAYMENT_DECLINED_DUE_TO_INSUFFICIENT_FUNDS"] = SubResponseCodeAndroid.PaymentDeclinedDueToInsufficientFunds,
        ["user-ineligible"] = SubResponseCodeAndroid.UserIneligible,
        ["USER_INELIGIBLE"] = SubResponseCodeAndroid.UserIneligible,
    };

    private static readonly Dictionary<SubResponseCodeAndroid, string> _toString = new()
    {
        [SubResponseCodeAndroid.NoApplicableSubResponseCode] = "no-applicable-sub-response-code",
        [SubResponseCodeAndroid.PaymentDeclinedDueToInsufficientFunds] = "payment-declined-due-to-insufficient-funds",
        [SubResponseCodeAndroid.UserIneligible] = "user-ineligible",
    };

    public override SubResponseCodeAndroid Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        throw new JsonException($"Unknown SubResponseCodeAndroid value: {raw}");
    }

    public override void Write(Utf8JsonWriter writer, SubResponseCodeAndroid value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(SubResponseCodeAndroid value) => _toString[value];
    internal static SubResponseCodeAndroid FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : throw new ArgumentException($"Unknown SubResponseCodeAndroid value: {value}");

    public bool TryReadRaw(string value, out SubResponseCodeAndroid result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(SubResponseCodeAndroid value) => _toString[value];
}

public static class SubResponseCodeAndroidExtensions
{
    public static string ToJson(this SubResponseCodeAndroid value) => SubResponseCodeAndroidJsonConverter.ToRawString(value);
    public static SubResponseCodeAndroid FromJson(string value) => SubResponseCodeAndroidJsonConverter.FromRawString(value);
}

[JsonConverter(typeof(SubscriptionBillingPlanTypeIOSJsonConverter))]
public enum SubscriptionBillingPlanTypeIOS
{
    /// <summary>Unknown or unsupported billing plan type.</summary>
    Unknown,
    /// <summary>Monthly billing with a 12-month commitment.</summary>
    Monthly,
    /// <summary>Up-front billing for the full subscription period.</summary>
    UpFront
}

public sealed class SubscriptionBillingPlanTypeIOSJsonConverter : JsonConverter<SubscriptionBillingPlanTypeIOS>, IOpenIapEnumJsonConverter<SubscriptionBillingPlanTypeIOS>
{
    private static readonly Dictionary<string, SubscriptionBillingPlanTypeIOS> _fromString = new()
    {
        ["unknown"] = SubscriptionBillingPlanTypeIOS.Unknown,
        ["UNKNOWN"] = SubscriptionBillingPlanTypeIOS.Unknown,
        ["Unknown"] = SubscriptionBillingPlanTypeIOS.Unknown,
        ["monthly"] = SubscriptionBillingPlanTypeIOS.Monthly,
        ["MONTHLY"] = SubscriptionBillingPlanTypeIOS.Monthly,
        ["Monthly"] = SubscriptionBillingPlanTypeIOS.Monthly,
        ["up-front"] = SubscriptionBillingPlanTypeIOS.UpFront,
        ["UP_FRONT"] = SubscriptionBillingPlanTypeIOS.UpFront,
        ["UpFront"] = SubscriptionBillingPlanTypeIOS.UpFront,
    };

    private static readonly Dictionary<SubscriptionBillingPlanTypeIOS, string> _toString = new()
    {
        [SubscriptionBillingPlanTypeIOS.Unknown] = "unknown",
        [SubscriptionBillingPlanTypeIOS.Monthly] = "monthly",
        [SubscriptionBillingPlanTypeIOS.UpFront] = "up-front",
    };

    public override SubscriptionBillingPlanTypeIOS Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        return SubscriptionBillingPlanTypeIOS.Unknown;
    }

    public override void Write(Utf8JsonWriter writer, SubscriptionBillingPlanTypeIOS value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(SubscriptionBillingPlanTypeIOS value) => _toString[value];
    internal static SubscriptionBillingPlanTypeIOS FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : SubscriptionBillingPlanTypeIOS.Unknown;

    public bool TryReadRaw(string value, out SubscriptionBillingPlanTypeIOS result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(SubscriptionBillingPlanTypeIOS value) => _toString[value];
}

public static class SubscriptionBillingPlanTypeIOSExtensions
{
    public static string ToJson(this SubscriptionBillingPlanTypeIOS value) => SubscriptionBillingPlanTypeIOSJsonConverter.ToRawString(value);
    public static SubscriptionBillingPlanTypeIOS FromJson(string value) => SubscriptionBillingPlanTypeIOSJsonConverter.FromRawString(value);
}

[JsonConverter(typeof(SubscriptionOfferTypeIOSJsonConverter))]
public enum SubscriptionOfferTypeIOS
{
    Introductory,
    Promotional,
    /// <summary>
    /// Win-back offer type (iOS 18+)
    /// Used to re-engage churned subscribers with a discount or free trial.
    /// </summary>
    WinBack
}

public sealed class SubscriptionOfferTypeIOSJsonConverter : JsonConverter<SubscriptionOfferTypeIOS>, IOpenIapEnumJsonConverter<SubscriptionOfferTypeIOS>
{
    private static readonly Dictionary<string, SubscriptionOfferTypeIOS> _fromString = new()
    {
        ["introductory"] = SubscriptionOfferTypeIOS.Introductory,
        ["INTRODUCTORY"] = SubscriptionOfferTypeIOS.Introductory,
        ["Introductory"] = SubscriptionOfferTypeIOS.Introductory,
        ["promotional"] = SubscriptionOfferTypeIOS.Promotional,
        ["PROMOTIONAL"] = SubscriptionOfferTypeIOS.Promotional,
        ["Promotional"] = SubscriptionOfferTypeIOS.Promotional,
        ["win-back"] = SubscriptionOfferTypeIOS.WinBack,
        ["WIN_BACK"] = SubscriptionOfferTypeIOS.WinBack,
        ["WinBack"] = SubscriptionOfferTypeIOS.WinBack,
    };

    private static readonly Dictionary<SubscriptionOfferTypeIOS, string> _toString = new()
    {
        [SubscriptionOfferTypeIOS.Introductory] = "introductory",
        [SubscriptionOfferTypeIOS.Promotional] = "promotional",
        [SubscriptionOfferTypeIOS.WinBack] = "win-back",
    };

    public override SubscriptionOfferTypeIOS Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        throw new JsonException($"Unknown SubscriptionOfferTypeIOS value: {raw}");
    }

    public override void Write(Utf8JsonWriter writer, SubscriptionOfferTypeIOS value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(SubscriptionOfferTypeIOS value) => _toString[value];
    internal static SubscriptionOfferTypeIOS FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : throw new ArgumentException($"Unknown SubscriptionOfferTypeIOS value: {value}");

    public bool TryReadRaw(string value, out SubscriptionOfferTypeIOS result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(SubscriptionOfferTypeIOS value) => _toString[value];
}

public static class SubscriptionOfferTypeIOSExtensions
{
    public static string ToJson(this SubscriptionOfferTypeIOS value) => SubscriptionOfferTypeIOSJsonConverter.ToRawString(value);
    public static SubscriptionOfferTypeIOS FromJson(string value) => SubscriptionOfferTypeIOSJsonConverter.FromRawString(value);
}

[JsonConverter(typeof(SubscriptionPeriodIOSJsonConverter))]
public enum SubscriptionPeriodIOS
{
    Day,
    Week,
    Month,
    Year,
    Empty
}

public sealed class SubscriptionPeriodIOSJsonConverter : JsonConverter<SubscriptionPeriodIOS>, IOpenIapEnumJsonConverter<SubscriptionPeriodIOS>
{
    private static readonly Dictionary<string, SubscriptionPeriodIOS> _fromString = new()
    {
        ["day"] = SubscriptionPeriodIOS.Day,
        ["DAY"] = SubscriptionPeriodIOS.Day,
        ["Day"] = SubscriptionPeriodIOS.Day,
        ["week"] = SubscriptionPeriodIOS.Week,
        ["WEEK"] = SubscriptionPeriodIOS.Week,
        ["Week"] = SubscriptionPeriodIOS.Week,
        ["month"] = SubscriptionPeriodIOS.Month,
        ["MONTH"] = SubscriptionPeriodIOS.Month,
        ["Month"] = SubscriptionPeriodIOS.Month,
        ["year"] = SubscriptionPeriodIOS.Year,
        ["YEAR"] = SubscriptionPeriodIOS.Year,
        ["Year"] = SubscriptionPeriodIOS.Year,
        ["empty"] = SubscriptionPeriodIOS.Empty,
        ["EMPTY"] = SubscriptionPeriodIOS.Empty,
        ["Empty"] = SubscriptionPeriodIOS.Empty,
    };

    private static readonly Dictionary<SubscriptionPeriodIOS, string> _toString = new()
    {
        [SubscriptionPeriodIOS.Day] = "day",
        [SubscriptionPeriodIOS.Week] = "week",
        [SubscriptionPeriodIOS.Month] = "month",
        [SubscriptionPeriodIOS.Year] = "year",
        [SubscriptionPeriodIOS.Empty] = "empty",
    };

    public override SubscriptionPeriodIOS Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        throw new JsonException($"Unknown SubscriptionPeriodIOS value: {raw}");
    }

    public override void Write(Utf8JsonWriter writer, SubscriptionPeriodIOS value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(SubscriptionPeriodIOS value) => _toString[value];
    internal static SubscriptionPeriodIOS FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : throw new ArgumentException($"Unknown SubscriptionPeriodIOS value: {value}");

    public bool TryReadRaw(string value, out SubscriptionPeriodIOS result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(SubscriptionPeriodIOS value) => _toString[value];
}

public static class SubscriptionPeriodIOSExtensions
{
    public static string ToJson(this SubscriptionPeriodIOS value) => SubscriptionPeriodIOSJsonConverter.ToRawString(value);
    public static SubscriptionPeriodIOS FromJson(string value) => SubscriptionPeriodIOSJsonConverter.FromRawString(value);
}

/// <summary>Subscription period unit for cross-platform use.</summary>
[JsonConverter(typeof(SubscriptionPeriodUnitJsonConverter))]
public enum SubscriptionPeriodUnit
{
    Day,
    Week,
    Month,
    Year,
    Unknown
}

public sealed class SubscriptionPeriodUnitJsonConverter : JsonConverter<SubscriptionPeriodUnit>, IOpenIapEnumJsonConverter<SubscriptionPeriodUnit>
{
    private static readonly Dictionary<string, SubscriptionPeriodUnit> _fromString = new()
    {
        ["day"] = SubscriptionPeriodUnit.Day,
        ["DAY"] = SubscriptionPeriodUnit.Day,
        ["Day"] = SubscriptionPeriodUnit.Day,
        ["week"] = SubscriptionPeriodUnit.Week,
        ["WEEK"] = SubscriptionPeriodUnit.Week,
        ["Week"] = SubscriptionPeriodUnit.Week,
        ["month"] = SubscriptionPeriodUnit.Month,
        ["MONTH"] = SubscriptionPeriodUnit.Month,
        ["Month"] = SubscriptionPeriodUnit.Month,
        ["year"] = SubscriptionPeriodUnit.Year,
        ["YEAR"] = SubscriptionPeriodUnit.Year,
        ["Year"] = SubscriptionPeriodUnit.Year,
        ["unknown"] = SubscriptionPeriodUnit.Unknown,
        ["UNKNOWN"] = SubscriptionPeriodUnit.Unknown,
        ["Unknown"] = SubscriptionPeriodUnit.Unknown,
    };

    private static readonly Dictionary<SubscriptionPeriodUnit, string> _toString = new()
    {
        [SubscriptionPeriodUnit.Day] = "day",
        [SubscriptionPeriodUnit.Week] = "week",
        [SubscriptionPeriodUnit.Month] = "month",
        [SubscriptionPeriodUnit.Year] = "year",
        [SubscriptionPeriodUnit.Unknown] = "unknown",
    };

    public override SubscriptionPeriodUnit Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        return SubscriptionPeriodUnit.Unknown;
    }

    public override void Write(Utf8JsonWriter writer, SubscriptionPeriodUnit value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(SubscriptionPeriodUnit value) => _toString[value];
    internal static SubscriptionPeriodUnit FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : SubscriptionPeriodUnit.Unknown;

    public bool TryReadRaw(string value, out SubscriptionPeriodUnit result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(SubscriptionPeriodUnit value) => _toString[value];
}

public static class SubscriptionPeriodUnitExtensions
{
    public static string ToJson(this SubscriptionPeriodUnit value) => SubscriptionPeriodUnitJsonConverter.ToRawString(value);
    public static SubscriptionPeriodUnit FromJson(string value) => SubscriptionPeriodUnitJsonConverter.FromRawString(value);
}

/// <summary>
/// Replacement mode for subscription changes (Android)
/// These modes determine how the subscription replacement affects billing.
/// Available in Google Play Billing Library 8.1.0+
/// </summary>
[JsonConverter(typeof(SubscriptionReplacementModeAndroidJsonConverter))]
public enum SubscriptionReplacementModeAndroid
{
    /// <summary>Unknown replacement mode. Do not use.</summary>
    UnknownReplacementMode,
    /// <summary>Replacement takes effect immediately, and the new expiration time will be prorated.</summary>
    WithTimeProration,
    /// <summary>Replacement takes effect immediately, and the billing cycle remains the same.</summary>
    ChargeProratedPrice,
    /// <summary>Replacement takes effect immediately, and the user is charged full price immediately.</summary>
    ChargeFullPrice,
    /// <summary>Replacement takes effect immediately, and the new price is charged at the next renewal.</summary>
    WithoutProration,
    /// <summary>Replacement takes effect when the old plan expires, and the new price is charged then.</summary>
    Deferred,
    /// <summary>Keep the existing payment schedule unchanged for the item (8.1.0+)</summary>
    KeepExisting
}

public sealed class SubscriptionReplacementModeAndroidJsonConverter : JsonConverter<SubscriptionReplacementModeAndroid>, IOpenIapEnumJsonConverter<SubscriptionReplacementModeAndroid>
{
    private static readonly Dictionary<string, SubscriptionReplacementModeAndroid> _fromString = new()
    {
        ["unknown-replacement-mode"] = SubscriptionReplacementModeAndroid.UnknownReplacementMode,
        ["UNKNOWN_REPLACEMENT_MODE"] = SubscriptionReplacementModeAndroid.UnknownReplacementMode,
        ["with-time-proration"] = SubscriptionReplacementModeAndroid.WithTimeProration,
        ["WITH_TIME_PRORATION"] = SubscriptionReplacementModeAndroid.WithTimeProration,
        ["charge-prorated-price"] = SubscriptionReplacementModeAndroid.ChargeProratedPrice,
        ["CHARGE_PRORATED_PRICE"] = SubscriptionReplacementModeAndroid.ChargeProratedPrice,
        ["charge-full-price"] = SubscriptionReplacementModeAndroid.ChargeFullPrice,
        ["CHARGE_FULL_PRICE"] = SubscriptionReplacementModeAndroid.ChargeFullPrice,
        ["without-proration"] = SubscriptionReplacementModeAndroid.WithoutProration,
        ["WITHOUT_PRORATION"] = SubscriptionReplacementModeAndroid.WithoutProration,
        ["deferred"] = SubscriptionReplacementModeAndroid.Deferred,
        ["DEFERRED"] = SubscriptionReplacementModeAndroid.Deferred,
        ["keep-existing"] = SubscriptionReplacementModeAndroid.KeepExisting,
        ["KEEP_EXISTING"] = SubscriptionReplacementModeAndroid.KeepExisting,
    };

    private static readonly Dictionary<SubscriptionReplacementModeAndroid, string> _toString = new()
    {
        [SubscriptionReplacementModeAndroid.UnknownReplacementMode] = "unknown-replacement-mode",
        [SubscriptionReplacementModeAndroid.WithTimeProration] = "with-time-proration",
        [SubscriptionReplacementModeAndroid.ChargeProratedPrice] = "charge-prorated-price",
        [SubscriptionReplacementModeAndroid.ChargeFullPrice] = "charge-full-price",
        [SubscriptionReplacementModeAndroid.WithoutProration] = "without-proration",
        [SubscriptionReplacementModeAndroid.Deferred] = "deferred",
        [SubscriptionReplacementModeAndroid.KeepExisting] = "keep-existing",
    };

    public override SubscriptionReplacementModeAndroid Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var raw = reader.GetString();
        if (raw is not null && _fromString.TryGetValue(raw, out var value)) return value;
        return SubscriptionReplacementModeAndroid.UnknownReplacementMode;
    }

    public override void Write(Utf8JsonWriter writer, SubscriptionReplacementModeAndroid value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_toString[value]);
    }

    internal static string ToRawString(SubscriptionReplacementModeAndroid value) => _toString[value];
    internal static SubscriptionReplacementModeAndroid FromRawString(string value) =>
        _fromString.TryGetValue(value, out var v) ? v : SubscriptionReplacementModeAndroid.UnknownReplacementMode;

    public bool TryReadRaw(string value, out SubscriptionReplacementModeAndroid result) =>
        _fromString.TryGetValue(value, out result);

    public string WriteRaw(SubscriptionReplacementModeAndroid value) => _toString[value];
}

public static class SubscriptionReplacementModeAndroidExtensions
{
    public static string ToJson(this SubscriptionReplacementModeAndroid value) => SubscriptionReplacementModeAndroidJsonConverter.ToRawString(value);
    public static SubscriptionReplacementModeAndroid FromJson(string value) => SubscriptionReplacementModeAndroidJsonConverter.FromRawString(value);
}

// ============================================================================
// Interfaces
// ============================================================================

public interface ProductCommon
{
    string Currency { get; }
    string? DebugDescription { get; }
    string Description { get; }
    string? DisplayName { get; }
    string DisplayPrice { get; }
    string Id { get; }
    IapPlatform Platform { get; }
    double? Price { get; }
    string Title { get; }
    ProductType Type { get; }
}

public interface PurchaseCommon
{
    /// <summary>
    /// The current plan identifier. This is:
    /// - On Android: the basePlanId (e.g., &quot;premium&quot;, &quot;premium-year&quot;)
    /// - On iOS: the productId (e.g., &quot;com.example.premium_monthly&quot;, &quot;com.example.premium_yearly&quot;)
    /// - On web: the productId; null for a one-time purchase
    /// - On Windows: always null; use productId
    /// This provides a unified way to identify which specific plan/tier the user is subscribed to.
    /// </summary>
    string? CurrentPlanId { get; }
    string Id { get; }
    IReadOnlyList<string>? Ids { get; }
    /// <summary>Legacy Boolean renewal hint; it cannot represent unknown. Use nullable platform renewal metadata or backend status for renewal decisions.</summary>
    bool IsAutoRenewing { get; }
    string ProductId { get; }
    PurchaseState PurchaseState { get; }
    /// <summary>Unified purchase token: iOS JWS, Android purchaseToken, Stripe Checkout Session id, or Paddle transaction id. Always null for the Microsoft Store.</summary>
    string? PurchaseToken { get; }
    int Quantity { get; }
    /// <summary>Store where purchase was made</summary>
    IapStore Store { get; }
    /// <summary>Stable store id: apple, play, horizon, amazon, microsoft, a hosted-checkout provider such as stripe or paddle, or a community provider id.</summary>
    string StoreId { get; }
    /// <summary>Unix timestamp in milliseconds since January 1, 1970 UTC.</summary>
    double TransactionDate { get; }
}

/// <summary>Validity shared by every store-specific purchase verification result.</summary>
public interface VerifyPurchaseResultCommon
{
    /// <summary>Whether the purchase is valid, without inspecting the concrete result variant.</summary>
    bool IsValid { get; }
}

// ============================================================================
// Unions
// ============================================================================

[JsonPolymorphic(TypeDiscriminatorPropertyName = "__typename")]
[JsonDerivedType(typeof(ProductAndroid), "ProductAndroid")]
[JsonDerivedType(typeof(ProductIOS), "ProductIOS")]
[JsonDerivedType(typeof(ProductWeb), "ProductWeb")]
[JsonDerivedType(typeof(ProductWindows), "ProductWindows")]
public abstract record Product : ProductOrSubscription, ProductCommon
{
    public abstract string Currency { get; init; }
    public abstract string? DebugDescription { get; init; }
    public abstract string Description { get; init; }
    public abstract string? DisplayName { get; init; }
    public abstract string DisplayPrice { get; init; }
    public abstract string Id { get; init; }
    public abstract IapPlatform Platform { get; init; }
    public abstract double? Price { get; init; }
    public abstract string Title { get; init; }
    public abstract ProductType Type { get; init; }
}

[JsonPolymorphic(TypeDiscriminatorPropertyName = "__typename")]
[JsonDerivedType(typeof(ProductAndroid), "ProductAndroid")]
[JsonDerivedType(typeof(ProductIOS), "ProductIOS")]
[JsonDerivedType(typeof(ProductSubscriptionAndroid), "ProductSubscriptionAndroid")]
[JsonDerivedType(typeof(ProductSubscriptionIOS), "ProductSubscriptionIOS")]
[JsonDerivedType(typeof(ProductSubscriptionWeb), "ProductSubscriptionWeb")]
[JsonDerivedType(typeof(ProductSubscriptionWindows), "ProductSubscriptionWindows")]
[JsonDerivedType(typeof(ProductWeb), "ProductWeb")]
[JsonDerivedType(typeof(ProductWindows), "ProductWindows")]
public abstract record ProductOrSubscription;

[JsonPolymorphic(TypeDiscriminatorPropertyName = "__typename")]
[JsonDerivedType(typeof(ProductSubscriptionAndroid), "ProductSubscriptionAndroid")]
[JsonDerivedType(typeof(ProductSubscriptionIOS), "ProductSubscriptionIOS")]
[JsonDerivedType(typeof(ProductSubscriptionWeb), "ProductSubscriptionWeb")]
[JsonDerivedType(typeof(ProductSubscriptionWindows), "ProductSubscriptionWindows")]
public abstract record ProductSubscription : ProductOrSubscription, ProductCommon
{
    public abstract string Currency { get; init; }
    public abstract string? DebugDescription { get; init; }
    public abstract string Description { get; init; }
    public abstract string? DisplayName { get; init; }
    public abstract string DisplayPrice { get; init; }
    public abstract string Id { get; init; }
    public abstract IapPlatform Platform { get; init; }
    public abstract double? Price { get; init; }
    public abstract string Title { get; init; }
    public abstract ProductType Type { get; init; }
}

[JsonPolymorphic(TypeDiscriminatorPropertyName = "__typename")]
[JsonDerivedType(typeof(PurchaseAndroid), "PurchaseAndroid")]
[JsonDerivedType(typeof(PurchaseIOS), "PurchaseIOS")]
[JsonDerivedType(typeof(PurchaseWeb), "PurchaseWeb")]
[JsonDerivedType(typeof(PurchaseWindows), "PurchaseWindows")]
public abstract record Purchase : PurchaseCommon
{
    /// <summary>
    /// The current plan identifier. This is:
    /// - On Android: the basePlanId (e.g., &quot;premium&quot;, &quot;premium-year&quot;)
    /// - On iOS: the productId (e.g., &quot;com.example.premium_monthly&quot;, &quot;com.example.premium_yearly&quot;)
    /// - On web: the productId; null for a one-time purchase
    /// - On Windows: always null; use productId
    /// This provides a unified way to identify which specific plan/tier the user is subscribed to.
    /// </summary>
    public abstract string? CurrentPlanId { get; init; }
    public abstract string Id { get; init; }
    public abstract IReadOnlyList<string>? Ids { get; init; }
    /// <summary>Legacy Boolean renewal hint; it cannot represent unknown. Use nullable platform renewal metadata or backend status for renewal decisions.</summary>
    public abstract bool IsAutoRenewing { get; init; }
    public abstract string ProductId { get; init; }
    public abstract PurchaseState PurchaseState { get; init; }
    /// <summary>Unified purchase token: iOS JWS, Android purchaseToken, Stripe Checkout Session id, or Paddle transaction id. Always null for the Microsoft Store.</summary>
    public abstract string? PurchaseToken { get; init; }
    public abstract int Quantity { get; init; }
    /// <summary>Store where purchase was made</summary>
    public abstract IapStore Store { get; init; }
    /// <summary>Stable store id: apple, play, horizon, amazon, microsoft, a hosted-checkout provider such as stripe or paddle, or a community provider id.</summary>
    public abstract string StoreId { get; init; }
    /// <summary>Unix timestamp in milliseconds since January 1, 1970 UTC.</summary>
    public abstract double TransactionDate { get; init; }
}

[JsonPolymorphic(TypeDiscriminatorPropertyName = "__typename")]
[JsonDerivedType(typeof(VerifyPurchaseResultAndroid), "VerifyPurchaseResultAndroid")]
[JsonDerivedType(typeof(VerifyPurchaseResultHorizon), "VerifyPurchaseResultHorizon")]
[JsonDerivedType(typeof(VerifyPurchaseResultIOS), "VerifyPurchaseResultIOS")]
public abstract record VerifyPurchaseResult : VerifyPurchaseResultCommon
{
    /// <summary>Whether the purchase is valid, without inspecting the concrete result variant.</summary>
    public abstract bool IsValid { get; init; }
}

// ============================================================================
// Objects
// ============================================================================

public sealed record ActiveSubscription
{
    /// <summary>Store-reported automatic-renewal status; null when unavailable. This is not proof of entitlement.</summary>
    [JsonPropertyName("autoRenewingAndroid")]
    public bool? AutoRenewingAndroid { get; init; }
    [JsonPropertyName("basePlanIdAndroid")]
    public string? BasePlanIdAndroid { get; init; }
    /// <summary>
    /// The current plan identifier. This is:
    /// - On Android: the basePlanId (e.g., &quot;premium&quot;, &quot;premium-year&quot;)
    /// - On iOS: the productId (e.g., &quot;com.example.premium_monthly&quot;, &quot;com.example.premium_yearly&quot;)
    /// - On web and Windows: the productId
    /// This provides a unified way to identify which specific plan/tier the user is subscribed to.
    /// </summary>
    [JsonPropertyName("currentPlanId")]
    public string? CurrentPlanId { get; init; }
    [JsonPropertyName("daysUntilExpirationIOS")]
    public double? DaysUntilExpirationIOS { get; init; }
    [JsonPropertyName("environmentIOS")]
    public string? EnvironmentIOS { get; init; }
    /// <summary>
    /// Payment provider environment, such as &quot;sandbox&quot; or &quot;production&quot;. Hosted checkout only.
    /// Available in Client Protocol 2.0.0.
    /// </summary>
    [JsonPropertyName("environmentWeb")]
    public string? EnvironmentWeb { get; init; }
    [JsonPropertyName("expirationDateIOS")]
    public double? ExpirationDateIOS { get; init; }
    /// <summary>
    /// End of the paid period, in Unix milliseconds. Hosted checkout only.
    /// Available in Client Protocol 2.0.0.
    /// </summary>
    [JsonPropertyName("expirationDateWeb")]
    public double? ExpirationDateWeb { get; init; }
    /// <summary>
    /// When the Store license expires, in Unix milliseconds. Microsoft Store only.
    /// Available in Client Protocol 2.0.0.
    /// </summary>
    [JsonPropertyName("expirationDateWindows")]
    public double? ExpirationDateWindows { get; init; }
    [JsonPropertyName("isActive")]
    public required bool IsActive { get; init; }
    /// <summary>
    /// Plan that replaces the current one at the next renewal; null when none is scheduled. Hosted checkout only.
    /// Available in Client Protocol 2.0.0.
    /// </summary>
    [JsonPropertyName("pendingProductIdWeb")]
    public string? PendingProductIdWeb { get; init; }
    [JsonPropertyName("productId")]
    public required string ProductId { get; init; }
    [JsonPropertyName("purchaseToken")]
    public string? PurchaseToken { get; init; }
    /// <summary>Required for subscription upgrade/downgrade on Android</summary>
    [JsonPropertyName("purchaseTokenAndroid")]
    public string? PurchaseTokenAndroid { get; init; }
    /// <summary>
    /// Renewal information from StoreKit 2 (iOS only). Contains details about subscription renewal status,
    /// pending upgrades/downgrades, and auto-renewal preferences.
    /// </summary>
    [JsonPropertyName("renewalInfoIOS")]
    public RenewalInfoIOS? RenewalInfoIOS { get; init; }
    /// <summary>Unix timestamp in milliseconds since January 1, 1970 UTC; 0 on Windows, where the Store reports no purchase time.</summary>
    [JsonPropertyName("transactionDate")]
    public required double TransactionDate { get; init; }
    /// <summary>
    /// The transaction id of the purchase behind the subscription. The Microsoft
    /// Store issues no transaction id, so a Windows subscription carries the id of
    /// its `PurchaseWindows`, the 12-character product Store ID.
    /// </summary>
    [JsonPropertyName("transactionId")]
    public required string TransactionId { get; init; }
    /// <summary>
    /// Whether the subscription renews at expirationDateWeb; false once it is set to cancel. Hosted checkout only.
    /// Available in Client Protocol 2.0.0.
    /// </summary>
    [JsonPropertyName("willRenewWeb")]
    public bool? WillRenewWeb { get; init; }
}

/// <summary>
/// Advanced Commerce metadata from a transaction (iOS 18.4+).
/// Contains item details, tax information, and refund data for purchases
/// made through the Advanced Commerce API using generic SKUs.
/// Only present for transactions that use the Advanced Commerce API.
/// </summary>
public sealed record AdvancedCommerceInfoIOS
{
    /// <summary>Optional description</summary>
    [JsonPropertyName("description")]
    public string? Description { get; init; }
    /// <summary>Optional display name</summary>
    [JsonPropertyName("displayName")]
    public string? DisplayName { get; init; }
    /// <summary>Estimated tax amount (decimal string)</summary>
    [JsonPropertyName("estimatedTax")]
    public string? EstimatedTax { get; init; }
    /// <summary>The items purchased as part of this transaction</summary>
    [JsonPropertyName("items")]
    public required IReadOnlyList<AdvancedCommerceItemIOS> Items { get; init; }
    /// <summary>
    /// Subscription period for this transaction.
    /// Available in OpenIAP 3.1.0 / openiap-apple 3.1.0
    /// (requires iOS 18.4+, macOS 15.4+, tvOS 18.4+, watchOS 11.4+,
    /// or visionOS 2.4+).
    /// </summary>
    [JsonPropertyName("period")]
    [JsonConverter(typeof(SubscriptionPeriodValueIOSNullableJsonConverter))]
    public SubscriptionPeriodValueIOS? Period { get; init; }
    /// <summary>Request reference identifier for tracking</summary>
    [JsonPropertyName("requestReferenceId")]
    public string? RequestReferenceId { get; init; }
    /// <summary>Tax code for the transaction</summary>
    [JsonPropertyName("taxCode")]
    public string? TaxCode { get; init; }
    /// <summary>Price excluding tax (decimal string)</summary>
    [JsonPropertyName("taxExclusivePrice")]
    public string? TaxExclusivePrice { get; init; }
    /// <summary>Tax rate applied (decimal string)</summary>
    [JsonPropertyName("taxRate")]
    public string? TaxRate { get; init; }
}

/// <summary>Details of an Advanced Commerce item (iOS 18.4+).</summary>
public sealed record AdvancedCommerceItemDetailsIOS
{
    /// <summary>JSON representation of the item details</summary>
    [JsonPropertyName("jsonRepresentation")]
    public string? JsonRepresentation { get; init; }
}

/// <summary>
/// An item purchased through the Advanced Commerce API (iOS 18.4+).
/// Represents a developer-defined product within a generic SKU transaction.
/// </summary>
public sealed record AdvancedCommerceItemIOS
{
    /// <summary>The item&apos;s detail information</summary>
    [JsonPropertyName("details")]
    public AdvancedCommerceItemDetailsIOS? Details { get; init; }
    /// <summary>Refunds issued for this item, if any</summary>
    [JsonPropertyName("refunds")]
    public IReadOnlyList<AdvancedCommerceRefundIOS>? Refunds { get; init; }
    /// <summary>Date access to this item was revoked (milliseconds since epoch)</summary>
    [JsonPropertyName("revocationDate")]
    public double? RevocationDate { get; init; }
}

/// <summary>Refund information for an Advanced Commerce item (iOS 18.4+).</summary>
public sealed record AdvancedCommerceRefundIOS
{
    /// <summary>JSON representation of the refund details</summary>
    [JsonPropertyName("jsonRepresentation")]
    public string? JsonRepresentation { get; init; }
}

/// <summary>App acquisition evidence; unknown must never be treated as unlicensed.</summary>
public sealed record AppOwnershipVerificationResult
{
    [JsonPropertyName("appTransactionIOS")]
    public AppTransaction? AppTransactionIOS { get; init; }
    /// <summary>Encrypted Play Integrity evidence; collecting it does not grant a license.</summary>
    [JsonPropertyName("integrityTokenAndroid")]
    public string? IntegrityTokenAndroid { get; init; }
    [JsonPropertyName("reason")]
    public AppOwnershipVerificationReason? Reason { get; init; }
    /// <summary>Signed AppTransaction evidence for Apple backend verification.</summary>
    [JsonPropertyName("signedAppTransactionIOS")]
    public string? SignedAppTransactionIOS { get; init; }
    [JsonPropertyName("status")]
    public required AppOwnershipStatus Status { get; init; }
    [JsonPropertyName("storeId")]
    public required string StoreId { get; init; }
}

public sealed record AppTransaction
{
    [JsonPropertyName("appId")]
    public required double AppId { get; init; }
    [JsonPropertyName("appTransactionId")]
    public string? AppTransactionId { get; init; }
    [JsonPropertyName("appVersion")]
    public required string AppVersion { get; init; }
    [JsonPropertyName("appVersionId")]
    public required double AppVersionId { get; init; }
    [JsonPropertyName("bundleId")]
    public required string BundleId { get; init; }
    [JsonPropertyName("deviceVerification")]
    public required string DeviceVerification { get; init; }
    [JsonPropertyName("deviceVerificationNonce")]
    public required string DeviceVerificationNonce { get; init; }
    [JsonPropertyName("environment")]
    public required string Environment { get; init; }
    [JsonPropertyName("originalAppVersion")]
    public required string OriginalAppVersion { get; init; }
    /// <summary>
    /// Original App Store platform raw value. Xcode 27 adds the back-deployed managed
    /// acquisition-platform value.
    /// </summary>
    [JsonPropertyName("originalPlatform")]
    public string? OriginalPlatform { get; init; }
    [JsonPropertyName("originalPurchaseDate")]
    public required double OriginalPurchaseDate { get; init; }
    [JsonPropertyName("preorderDate")]
    public double? PreorderDate { get; init; }
    /// <summary>
    /// Date the app-acquisition transaction was revoked (epoch milliseconds).
    /// Available through the Xcode 27 SDK and back-deployed to Apple 16+.
    /// </summary>
    [JsonPropertyName("revocationDate")]
    public double? RevocationDate { get; init; }
    [JsonPropertyName("signedDate")]
    public required double SignedDate { get; init; }
    /// <summary>
    /// Store channel of the original app purchase: consumer, education, enterprise,
    /// or another future StoreKit value (Apple 27+).
    /// </summary>
    [JsonPropertyName("storeType")]
    public string? StoreType { get; init; }
}

/// <summary>
/// Display information for developer-rendered Billing Choice screens (Android)
/// Available in OpenIAP 2.1.0 / openiap-google 2.3.0 (requires Play Billing 9.1.0+).
/// </summary>
public sealed record BillingChoiceInfoAndroid
{
    /// <summary>URL for the Play Billing choice image matching the requested layout.</summary>
    [JsonPropertyName("playBillingChoiceImageUrl")]
    public required string PlayBillingChoiceImageUrl { get; init; }
    /// <summary>Play Loyalty information for the user.</summary>
    [JsonPropertyName("playBillingLoyaltyInfo")]
    public string? PlayBillingLoyaltyInfo { get; init; }
}

/// <summary>
/// Result of checking billing program availability (Android)
/// Available in Google Play Billing Library 8.2.0+
/// </summary>
public sealed record BillingProgramAvailabilityResultAndroid
{
    /// <summary>The billing program that was checked</summary>
    [JsonPropertyName("billingProgram")]
    public required BillingProgramAndroid BillingProgram { get; init; }
    /// <summary>
    /// Billing Choice screen renderer. Populated only for available BILLING_CHOICE results.
    /// Available in OpenIAP 2.1.0 / openiap-google 2.3.0.
    /// </summary>
    [JsonPropertyName("choiceScreenType")]
    public BillingChoiceScreenTypeAndroid? ChoiceScreenType { get; init; }
    /// <summary>Whether the billing program is available for the user</summary>
    [JsonPropertyName("isAvailable")]
    public required bool IsAvailable { get; init; }
    /// <summary>
    /// Whether external-link payment is available for Billing Choice.
    /// Populated only for available BILLING_CHOICE results.
    /// Available in OpenIAP 2.1.0 / openiap-google 2.3.0.
    /// </summary>
    [JsonPropertyName("isExternalLinkAvailable")]
    public bool? IsExternalLinkAvailable { get; init; }
}

/// <summary>
/// Reporting details for transactions made outside of Google Play Billing (Android)
/// Contains the external transaction token needed for reporting
/// Available in Google Play Billing Library 8.2.0+
/// </summary>
public sealed record BillingProgramReportingDetailsAndroid
{
    /// <summary>The billing program that the reporting details are associated with</summary>
    [JsonPropertyName("billingProgram")]
    public required BillingProgramAndroid BillingProgram { get; init; }
    /// <summary>
    /// External transaction token used to report transactions made outside of Google Play Billing.
    /// Do not cache it for a later redirect session. For External Offer, the same token may report
    /// multiple purchases made during the session that generated it.
    /// </summary>
    [JsonPropertyName("externalTransactionToken")]
    public required string ExternalTransactionToken { get; init; }
}

/// <summary>
/// Extended billing result with sub-response code (Android)
/// Available in Google Play Billing Library 8.0.0+
/// </summary>
public sealed record BillingResultAndroid
{
    /// <summary>Debug message from the billing library</summary>
    [JsonPropertyName("debugMessage")]
    public string? DebugMessage { get; init; }
    /// <summary>The response code from the billing operation</summary>
    [JsonPropertyName("responseCode")]
    public required int ResponseCode { get; init; }
    /// <summary>
    /// Sub-response code for more granular error information (8.0+).
    /// Provides additional context when responseCode indicates an error.
    /// </summary>
    [JsonPropertyName("subResponseCode")]
    public SubResponseCodeAndroid? SubResponseCode { get; init; }
}

/// <summary>
/// Metadata for one auto-renewable subscription included in an Apple
/// subscription bundle (Apple 27+).
/// </summary>
public sealed record BundledSubscriptionIOS
{
    [JsonPropertyName("description")]
    public required string Description { get; init; }
    [JsonPropertyName("displayName")]
    public required string DisplayName { get; init; }
    [JsonPropertyName("displayPrice")]
    public required string DisplayPrice { get; init; }
    [JsonPropertyName("id")]
    public required string Id { get; init; }
    [JsonPropertyName("isFamilyShareable")]
    public required bool IsFamilyShareable { get; init; }
    [JsonPropertyName("price")]
    public required double Price { get; init; }
    [JsonPropertyName("subscriptionGroupDisplayName")]
    public required string SubscriptionGroupDisplayName { get; init; }
    [JsonPropertyName("subscriptionGroupId")]
    public required string SubscriptionGroupId { get; init; }
    [JsonPropertyName("subscriptionGroupLevel")]
    public required int SubscriptionGroupLevel { get; init; }
}

/// <summary>
/// Details provided when user selects developer billing option (Android)
/// Received via DeveloperProvidedBillingListener callback
/// Available in Google Play Billing Library 8.3.0+
/// </summary>
public sealed record DeveloperProvidedBillingDetailsAndroid
{
    /// <summary>
    /// External transaction token used to report transactions made through developer billing.
    /// Nullable for flows such as external payments where no token is returned.
    /// </summary>
    [JsonPropertyName("externalTransactionToken")]
    public string? ExternalTransactionToken { get; init; }
    /// <summary>
    /// URI to launch for an external-link Billing Choice flow, when provided by
    /// Google Play.
    /// </summary>
    [JsonPropertyName("linkUri")]
    public string? LinkUri { get; init; }
    /// <summary>
    /// Original external transaction ID when replacing a subscription that was
    /// purchased through developer billing.
    /// </summary>
    [JsonPropertyName("originalExternalTransactionId")]
    public string? OriginalExternalTransactionId { get; init; }
    /// <summary>Products selected for the developer billing flow.</summary>
    [JsonPropertyName("products")]
    public required IReadOnlyList<DeveloperProvidedBillingProductAndroid> Products { get; init; }
}

/// <summary>Product selected for developer-provided billing (Android 9.0+).</summary>
public sealed record DeveloperProvidedBillingProductAndroid
{
    /// <summary>Product identifier.</summary>
    [JsonPropertyName("id")]
    public required string Id { get; init; }
    /// <summary>Subscription offer token, when applicable.</summary>
    [JsonPropertyName("offerToken")]
    public string? OfferToken { get; init; }
    /// <summary>Google Play product type (in-app or subscription).</summary>
    [JsonPropertyName("type")]
    public required ProductType Type { get; init; }
}

/// <summary>
/// Discount amount details for one-time purchase offers (Android)
/// Available in Google Play Billing Library 8.0+
/// </summary>
public sealed record DiscountAmountAndroid
{
    /// <summary>Discount amount in micro-units (1,000,000 = 1 unit of currency)</summary>
    [JsonPropertyName("discountAmountMicros")]
    public required string DiscountAmountMicros { get; init; }
    /// <summary>Formatted discount amount with currency sign (e.g., &quot;$4.99&quot;)</summary>
    [JsonPropertyName("formattedDiscountAmount")]
    public required string FormattedDiscountAmount { get; init; }
}

/// <summary>
/// Discount display information for one-time purchase offers (Android)
/// Available in Google Play Billing Library 8.0+
/// </summary>
public sealed record DiscountDisplayInfoAndroid
{
    /// <summary>
    /// Absolute discount amount details
    /// Only returned for fixed amount discounts
    /// </summary>
    [JsonPropertyName("discountAmount")]
    public DiscountAmountAndroid? DiscountAmount { get; init; }
    /// <summary>
    /// Percentage discount (e.g., 33 for 33% off)
    /// Only returned for percentage-based discounts
    /// </summary>
    [JsonPropertyName("percentageDiscount")]
    public int? PercentageDiscount { get; init; }
}

/// <summary>
/// Standardized one-time product discount offer.
/// Provides a platform-neutral OpenIAP shape for Google Play one-time product
/// purchase options and offers.
///
/// Currently populated only on Android (Google Play Billing 8.0+).
/// iOS does not populate this type.
///
/// @see https://openiap.dev/docs/types/discount-offer
/// </summary>
public sealed record DiscountOffer
{
    /// <summary>Currency code (ISO 4217, e.g., &quot;USD&quot;)</summary>
    [JsonPropertyName("currency")]
    public required string Currency { get; init; }
    /// <summary>
    /// [Android] Fixed discount amount in micro-units.
    /// Only present for fixed amount discounts.
    /// </summary>
    [JsonPropertyName("discountAmountMicrosAndroid")]
    public string? DiscountAmountMicrosAndroid { get; init; }
    /// <summary>Formatted display price string (e.g., &quot;$4.99&quot;)</summary>
    [JsonPropertyName("displayPrice")]
    public required string DisplayPrice { get; init; }
    /// <summary>[Android] Formatted discount amount including its currency sign (e.g., &quot;$5.00&quot;).</summary>
    [JsonPropertyName("formattedDiscountAmountAndroid")]
    public string? FormattedDiscountAmountAndroid { get; init; }
    /// <summary>
    /// [Android] Original full price in micro-units before discount.
    /// Divide by 1,000,000 to get the actual price.
    /// Use for displaying strikethrough original price.
    /// </summary>
    [JsonPropertyName("fullPriceMicrosAndroid")]
    public string? FullPriceMicrosAndroid { get; init; }
    /// <summary>
    /// Unique identifier for the offer.
    /// - iOS: Not applicable (one-time discounts not supported)
    /// - Android: offerId from the Google Play one-time purchase option
    /// </summary>
    [JsonPropertyName("id")]
    public string? Id { get; init; }
    /// <summary>
    /// [Android] Limited quantity information.
    /// Contains maximumQuantity and remainingQuantity.
    /// </summary>
    [JsonPropertyName("limitedQuantityInfoAndroid")]
    public LimitedQuantityInfoAndroid? LimitedQuantityInfoAndroid { get; init; }
    /// <summary>[Android] List of tags associated with this offer.</summary>
    [JsonPropertyName("offerTagsAndroid")]
    public IReadOnlyList<string>? OfferTagsAndroid { get; init; }
    /// <summary>
    /// [Android] Offer token required for purchase.
    /// Must be passed to requestPurchase() when purchasing with this offer.
    /// </summary>
    [JsonPropertyName("offerTokenAndroid")]
    public string? OfferTokenAndroid { get; init; }
    /// <summary>
    /// [Android] Percentage discount (e.g., 33 for 33% off).
    /// Only present for percentage-based discounts.
    /// </summary>
    [JsonPropertyName("percentageDiscountAndroid")]
    public int? PercentageDiscountAndroid { get; init; }
    /// <summary>
    /// [Android] Pre-order details if this is a pre-order offer.
    /// Available in Google Play Billing Library 8.1.0+
    /// </summary>
    [JsonPropertyName("preorderDetailsAndroid")]
    public PreorderDetailsAndroid? PreorderDetailsAndroid { get; init; }
    /// <summary>Numeric price value</summary>
    [JsonPropertyName("price")]
    public required double Price { get; init; }
    /// <summary>
    /// [Android] Purchase option ID for this offer.
    /// Used to identify which purchase option the user selected.
    /// Available in Google Play Billing Library 8.0+
    /// </summary>
    [JsonPropertyName("purchaseOptionIdAndroid")]
    public string? PurchaseOptionIdAndroid { get; init; }
    /// <summary>[Android] Rental details if this is a rental offer.</summary>
    [JsonPropertyName("rentalDetailsAndroid")]
    public RentalDetailsAndroid? RentalDetailsAndroid { get; init; }
    /// <summary>
    /// Offer category. DiscountOffer currently represents Android one-time product
    /// offers and is populated as OneTime. Introductory and Promotional are used by
    /// SubscriptionOffer.
    /// </summary>
    [JsonPropertyName("type")]
    public required DiscountOfferType Type { get; init; }
    /// <summary>
    /// [Android] Valid time window for the offer.
    /// Contains startTimeMillis and endTimeMillis.
    /// </summary>
    [JsonPropertyName("validTimeWindowAndroid")]
    public ValidTimeWindowAndroid? ValidTimeWindowAndroid { get; init; }
}

public sealed record EntitlementIOS
{
    [JsonPropertyName("jsonRepresentation")]
    public required string JsonRepresentation { get; init; }
    [JsonPropertyName("sku")]
    public required string Sku { get; init; }
    [JsonPropertyName("transactionId")]
    public required string TransactionId { get; init; }
}

/// <summary>Result of showing ExternalPurchaseCustomLink notice (iOS 18.1+).</summary>
public sealed record ExternalPurchaseCustomLinkNoticeResultIOS
{
    /// <summary>Whether the user chose to continue to external purchase</summary>
    [JsonPropertyName("continued")]
    public required bool Continued { get; init; }
    /// <summary>Optional error message if the presentation failed</summary>
    [JsonPropertyName("error")]
    public string? Error { get; init; }
}

/// <summary>Result of requesting an ExternalPurchaseCustomLink token (iOS 18.1+).</summary>
public sealed record ExternalPurchaseCustomLinkTokenResultIOS
{
    /// <summary>Optional error message if token retrieval failed</summary>
    [JsonPropertyName("error")]
    public string? Error { get; init; }
    /// <summary>
    /// The external purchase token string.
    /// Report this token to Apple&apos;s External Purchase Server API.
    /// </summary>
    [JsonPropertyName("token")]
    public string? Token { get; init; }
}

/// <summary>
/// Result of openExternalPurchaseLink.
/// Available in Client Protocol 1.5.0 / openiap-apple 4.2.0 / openiap-google 4.2.0.
/// </summary>
public sealed record ExternalPurchaseLinkResult
{
    /// <summary>Platform that produced reportToken</summary>
    [JsonPropertyName("platform")]
    public required IapPlatform Platform { get; init; }
    /// <summary>
    /// Token to report from your server: Play&apos;s externalTransactionToken or Apple&apos;s
    /// external purchase token. Present only when status is Opened.
    /// </summary>
    [JsonPropertyName("reportToken")]
    public string? ReportToken { get; init; }
    /// <summary>What happened to the link</summary>
    [JsonPropertyName("status")]
    public required ExternalPurchaseLinkStatus Status { get; init; }
}

/// <summary>Result of presenting an external purchase link</summary>
public sealed record ExternalPurchaseLinkResultIOS
{
    /// <summary>Optional error message if the presentation failed</summary>
    [JsonPropertyName("error")]
    public string? Error { get; init; }
    /// <summary>Whether the user completed the external purchase flow</summary>
    [JsonPropertyName("success")]
    public required bool Success { get; init; }
}

/// <summary>
/// Result of presenting external purchase notice sheet (iOS 17.4+)
/// Returns the token when user continues to external purchase.
/// </summary>
public sealed record ExternalPurchaseNoticeResultIOS
{
    /// <summary>Optional error message if the presentation failed</summary>
    [JsonPropertyName("error")]
    public string? Error { get; init; }
    /// <summary>
    /// External purchase token returned when user continues (iOS 17.4+).
    /// This token should be reported to Apple&apos;s External Purchase Server API.
    /// Only present when result is Continue.
    /// </summary>
    [JsonPropertyName("externalPurchaseToken")]
    public string? ExternalPurchaseToken { get; init; }
    /// <summary>Notice result indicating user action</summary>
    [JsonPropertyName("result")]
    public required ExternalPurchaseNoticeAction Result { get; init; }
}

public abstract record FetchProductsResult;

public sealed record FetchProductsResultAll(IReadOnlyList<ProductOrSubscription>? Value) : FetchProductsResult;

public sealed record FetchProductsResultProducts(IReadOnlyList<Product>? Value) : FetchProductsResult;

public sealed record FetchProductsResultSubscriptions(IReadOnlyList<ProductSubscription>? Value) : FetchProductsResult;

/// <summary>
/// Public app-facing data attached to one store product in IAPKit.
/// Never place credentials, signing keys, or server-authoritative rules here.
/// </summary>
public sealed record IapkitProductClientPayload
{
    [JsonPropertyName("body")]
    public required string Body { get; init; }
    [JsonPropertyName("format")]
    public required IapkitClientPayloadFormat Format { get; init; }
    [JsonPropertyName("updatedAt")]
    public required double UpdatedAt { get; init; }
    [JsonPropertyName("version")]
    public required double Version { get; init; }
}

public sealed class IapkitProductClientPayloadNullableJsonConverter : JsonConverter<IapkitProductClientPayload?>
{
    public override IapkitProductClientPayload? Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        using var document = JsonDocument.ParseValue(ref reader);
        try
        {
            return document.RootElement.Deserialize<IapkitProductClientPayload>(options);
        }
        catch (JsonException)
        {
            return null;
        }
        catch (InvalidOperationException)
        {
            return null;
        }
    }

    public override void Write(Utf8JsonWriter writer, IapkitProductClientPayload? value, JsonSerializerOptions options) =>
        JsonSerializer.Serialize(writer, value, options);
}

/// <summary>
/// Result from showing Play billing in-app messages (Android)
/// Available in OpenIAP 2.1.0 / openiap-google 2.3.0
/// (upstream API available since Play Billing 4.1.0).
/// </summary>
public sealed record InAppMessageResultAndroid
{
    /// <summary>Purchase token returned when a subscription status changed.</summary>
    [JsonPropertyName("purchaseToken")]
    public string? PurchaseToken { get; init; }
    /// <summary>Response code for the in-app messaging flow.</summary>
    [JsonPropertyName("responseCode")]
    public required InAppMessageResponseCodeAndroid ResponseCode { get; init; }
}

/// <summary>
/// Installment plan details for subscription offers (Android)
/// Contains information about the installment plan commitment.
/// Available in Google Play Billing Library 7.0+
/// </summary>
public sealed record InstallmentPlanDetailsAndroid
{
    /// <summary>
    /// Committed payments count after a user signs up for this subscription plan.
    /// For example, for a monthly subscription with commitmentPaymentsCount of 12,
    /// users will be charged monthly for 12 months after signup.
    /// </summary>
    [JsonPropertyName("commitmentPaymentsCount")]
    public required int CommitmentPaymentsCount { get; init; }
    /// <summary>
    /// Subsequent committed payments count after the subscription plan renews.
    /// For example, for a monthly subscription with subsequentCommitmentPaymentsCount of 12,
    /// users will be committed to another 12 monthly payments when the plan renews.
    /// Returns 0 if the installment plan has no subsequent commitment (reverts to normal plan).
    /// </summary>
    [JsonPropertyName("subsequentCommitmentPaymentsCount")]
    public required int SubsequentCommitmentPaymentsCount { get; init; }
}

/// <summary>
/// Limited quantity information for one-time purchase offers (Android)
/// Available in Google Play Billing Library 8.0+
/// </summary>
public sealed record LimitedQuantityInfoAndroid
{
    /// <summary>Maximum quantity a user can purchase</summary>
    [JsonPropertyName("maximumQuantity")]
    public required int MaximumQuantity { get; init; }
    /// <summary>Remaining quantity the user can still purchase</summary>
    [JsonPropertyName("remainingQuantity")]
    public required int RemainingQuantity { get; init; }
}

/// <summary>
/// New products and token of a pending subscription change on Google Play
/// (Billing Library 7.0+) or Amazon.
/// </summary>
public sealed record PendingPurchaseUpdateAndroid
{
    /// <summary>Product IDs of the pending change.</summary>
    [JsonPropertyName("products")]
    public required IReadOnlyList<string> Products { get; init; }
    /// <summary>On Google Play, the token of the pending change; on Amazon, the current receipt ID.</summary>
    [JsonPropertyName("purchaseToken")]
    public required string PurchaseToken { get; init; }
}

/// <summary>
/// Pre-order details for one-time purchase products (Android)
/// Available in Google Play Billing Library 8.1.0+
/// </summary>
public sealed record PreorderDetailsAndroid
{
    /// <summary>
    /// Pre-order presale end time in milliseconds since epoch.
    /// This is when the presale period ends and the product will be released.
    /// </summary>
    [JsonPropertyName("preorderPresaleEndTimeMillis")]
    public required string PreorderPresaleEndTimeMillis { get; init; }
    /// <summary>
    /// Pre-order release time in milliseconds since epoch.
    /// This is when the product will be available to users who pre-ordered.
    /// </summary>
    [JsonPropertyName("preorderReleaseTimeMillis")]
    public required string PreorderReleaseTimeMillis { get; init; }
}

public sealed record PricingPhaseAndroid
{
    [JsonPropertyName("billingCycleCount")]
    public required int BillingCycleCount { get; init; }
    [JsonPropertyName("billingPeriod")]
    public required string BillingPeriod { get; init; }
    [JsonPropertyName("formattedPrice")]
    public required string FormattedPrice { get; init; }
    [JsonPropertyName("priceAmountMicros")]
    public required string PriceAmountMicros { get; init; }
    [JsonPropertyName("priceCurrencyCode")]
    public required string PriceCurrencyCode { get; init; }
    [JsonPropertyName("recurrenceMode")]
    public required int RecurrenceMode { get; init; }
}

public sealed record PricingPhasesAndroid
{
    [JsonPropertyName("pricingPhaseList")]
    public required IReadOnlyList<PricingPhaseAndroid> PricingPhaseList { get; init; }
}

public sealed record ProductAndroid : Product
{
    [JsonPropertyName("currency")]
    public override required string Currency { get; init; }
    [JsonPropertyName("debugDescription")]
    public override string? DebugDescription { get; init; }
    [JsonPropertyName("description")]
    public override required string Description { get; init; }
    /// <summary>
    /// Standardized Android one-time product purchase options and offers.
    /// Native metadata uses Android-suffixed fields.
    /// @see https://openiap.dev/docs/types/discount-offer
    /// </summary>
    [JsonPropertyName("discountOffers")]
    public IReadOnlyList<DiscountOffer>? DiscountOffers { get; init; }
    [JsonPropertyName("displayName")]
    public override string? DisplayName { get; init; }
    [JsonPropertyName("displayPrice")]
    public override required string DisplayPrice { get; init; }
    [JsonPropertyName("id")]
    public override required string Id { get; init; }
    [JsonPropertyName("nameAndroid")]
    public required string NameAndroid { get; init; }
    [JsonPropertyName("platform")]
    public override IapPlatform Platform { get; init; } = global::OpenIap.IapPlatform.Android;
    [JsonPropertyName("price")]
    public override double? Price { get; init; }
    /// <summary>
    /// Product-level status code indicating fetch result (Android 8.0+)
    /// OK = product fetched successfully
    /// NOT_FOUND = SKU doesn&apos;t exist
    /// NO_OFFERS_AVAILABLE = user not eligible for any offers
    /// Available in Google Play Billing Library 8.0.0+
    /// </summary>
    [JsonPropertyName("productStatusAndroid")]
    public ProductStatusAndroid? ProductStatusAndroid { get; init; }
    /// <summary>
    /// Standardized subscription offers.
    /// Cross-platform type with Android-specific fields using suffix.
    /// @see https://openiap.dev/docs/types/subscription-offer
    /// </summary>
    [JsonPropertyName("subscriptionOffers")]
    public IReadOnlyList<SubscriptionOffer>? SubscriptionOffers { get; init; }
    [JsonPropertyName("title")]
    public override required string Title { get; init; }
    [JsonPropertyName("type")]
    public override ProductType Type { get; init; } = global::OpenIap.ProductType.InApp;
}

public sealed record ProductIOS : Product
{
    [JsonPropertyName("currency")]
    public override required string Currency { get; init; }
    [JsonPropertyName("debugDescription")]
    public override string? DebugDescription { get; init; }
    [JsonPropertyName("description")]
    public override required string Description { get; init; }
    [JsonPropertyName("displayName")]
    public override string? DisplayName { get; init; }
    [JsonPropertyName("displayNameIOS")]
    public required string DisplayNameIOS { get; init; }
    [JsonPropertyName("displayPrice")]
    public override required string DisplayPrice { get; init; }
    [JsonPropertyName("id")]
    public override required string Id { get; init; }
    [JsonPropertyName("isFamilyShareableIOS")]
    public required bool IsFamilyShareableIOS { get; init; }
    [JsonPropertyName("jsonRepresentationIOS")]
    public required string JsonRepresentationIOS { get; init; }
    [JsonPropertyName("platform")]
    public override IapPlatform Platform { get; init; } = global::OpenIap.IapPlatform.IOS;
    [JsonPropertyName("price")]
    public override double? Price { get; init; }
    /// <summary>
    /// iOS 26.4+ subscription pricing terms, including billing plan metadata for
    /// monthly subscriptions with a 12-month commitment.
    /// </summary>
    [JsonPropertyName("pricingTermsIOS")]
    public IReadOnlyList<SubscriptionPricingTermsIOS>? PricingTermsIOS { get; init; }
    /// <summary>
    /// Standardized subscription offers.
    /// Cross-platform type with iOS-specific fields using suffix.
    /// Note: iOS does not support one-time product discounts.
    /// @see https://openiap.dev/docs/types/subscription-offer
    /// </summary>
    [JsonPropertyName("subscriptionOffers")]
    public IReadOnlyList<SubscriptionOffer>? SubscriptionOffers { get; init; }
    [JsonPropertyName("title")]
    public override required string Title { get; init; }
    [JsonPropertyName("type")]
    public override ProductType Type { get; init; } = global::OpenIap.ProductType.InApp;
    [JsonPropertyName("typeIOS")]
    public required ProductTypeIOS TypeIOS { get; init; }
}

public sealed record ProductSubscriptionAndroid : ProductSubscription
{
    [JsonPropertyName("currency")]
    public override required string Currency { get; init; }
    [JsonPropertyName("debugDescription")]
    public override string? DebugDescription { get; init; }
    [JsonPropertyName("description")]
    public override required string Description { get; init; }
    [JsonPropertyName("displayName")]
    public override string? DisplayName { get; init; }
    [JsonPropertyName("displayPrice")]
    public override required string DisplayPrice { get; init; }
    [JsonPropertyName("id")]
    public override required string Id { get; init; }
    [JsonPropertyName("nameAndroid")]
    public required string NameAndroid { get; init; }
    [JsonPropertyName("platform")]
    public override IapPlatform Platform { get; init; } = global::OpenIap.IapPlatform.Android;
    [JsonPropertyName("price")]
    public override double? Price { get; init; }
    /// <summary>
    /// Product-level status code indicating fetch result (Android 8.0+)
    /// OK = product fetched successfully
    /// NOT_FOUND = SKU doesn&apos;t exist
    /// NO_OFFERS_AVAILABLE = user not eligible for any offers
    /// Available in Google Play Billing Library 8.0.0+
    /// </summary>
    [JsonPropertyName("productStatusAndroid")]
    public ProductStatusAndroid? ProductStatusAndroid { get; init; }
    /// <summary>
    /// Standardized subscription offers.
    /// Cross-platform type with Android-specific fields using suffix.
    /// @see https://openiap.dev/docs/types/subscription-offer
    /// </summary>
    [JsonPropertyName("subscriptionOffers")]
    public required IReadOnlyList<SubscriptionOffer> SubscriptionOffers { get; init; }
    [JsonPropertyName("title")]
    public override required string Title { get; init; }
    [JsonPropertyName("type")]
    public override ProductType Type { get; init; } = global::OpenIap.ProductType.Subs;
}

public sealed record ProductSubscriptionIOS : ProductSubscription
{
    /// <summary>
    /// Subscriptions included in this Apple subscription bundle. Empty or null for
    /// every other product type (Apple 27+).
    /// </summary>
    [JsonPropertyName("bundledSubscriptionsIOS")]
    public IReadOnlyList<BundledSubscriptionIOS>? BundledSubscriptionsIOS { get; init; }
    [JsonPropertyName("currency")]
    public override required string Currency { get; init; }
    [JsonPropertyName("debugDescription")]
    public override string? DebugDescription { get; init; }
    [JsonPropertyName("description")]
    public override required string Description { get; init; }
    [JsonPropertyName("displayName")]
    public override string? DisplayName { get; init; }
    [JsonPropertyName("displayNameIOS")]
    public required string DisplayNameIOS { get; init; }
    [JsonPropertyName("displayPrice")]
    public override required string DisplayPrice { get; init; }
    [JsonPropertyName("id")]
    public override required string Id { get; init; }
    [JsonPropertyName("introductoryPriceAsAmountIOS")]
    public string? IntroductoryPriceAsAmountIOS { get; init; }
    [JsonPropertyName("introductoryPriceIOS")]
    public string? IntroductoryPriceIOS { get; init; }
    [JsonPropertyName("introductoryPriceNumberOfPeriodsIOS")]
    public string? IntroductoryPriceNumberOfPeriodsIOS { get; init; }
    [JsonPropertyName("introductoryPricePaymentModeIOS")]
    public required PaymentModeIOS IntroductoryPricePaymentModeIOS { get; init; }
    [JsonPropertyName("introductoryPriceSubscriptionPeriodIOS")]
    public SubscriptionPeriodIOS? IntroductoryPriceSubscriptionPeriodIOS { get; init; }
    [JsonPropertyName("isFamilyShareableIOS")]
    public required bool IsFamilyShareableIOS { get; init; }
    [JsonPropertyName("jsonRepresentationIOS")]
    public required string JsonRepresentationIOS { get; init; }
    [JsonPropertyName("platform")]
    public override IapPlatform Platform { get; init; } = global::OpenIap.IapPlatform.IOS;
    [JsonPropertyName("price")]
    public override double? Price { get; init; }
    /// <summary>
    /// iOS 26.4+ subscription pricing terms, including billing plan metadata for
    /// monthly subscriptions with a 12-month commitment.
    /// </summary>
    [JsonPropertyName("pricingTermsIOS")]
    public IReadOnlyList<SubscriptionPricingTermsIOS>? PricingTermsIOS { get; init; }
    /// <summary>App Store subscription group identifier for intro-offer eligibility checks.</summary>
    [JsonPropertyName("subscriptionGroupIdIOS")]
    public string? SubscriptionGroupIdIOS { get; init; }
    /// <summary>
    /// Standardized subscription offers.
    /// Cross-platform type with iOS-specific fields using suffix.
    /// @see https://openiap.dev/docs/types/subscription-offer
    /// </summary>
    [JsonPropertyName("subscriptionOffers")]
    public IReadOnlyList<SubscriptionOffer>? SubscriptionOffers { get; init; }
    [JsonPropertyName("subscriptionPeriodNumberIOS")]
    public string? SubscriptionPeriodNumberIOS { get; init; }
    [JsonPropertyName("subscriptionPeriodUnitIOS")]
    public SubscriptionPeriodIOS? SubscriptionPeriodUnitIOS { get; init; }
    [JsonPropertyName("title")]
    public override required string Title { get; init; }
    [JsonPropertyName("type")]
    public override ProductType Type { get; init; } = global::OpenIap.ProductType.Subs;
    [JsonPropertyName("typeIOS")]
    public required ProductTypeIOS TypeIOS { get; init; }
}

/// <summary>
/// Subscription plan sold through hosted checkout.
/// Available in Client Protocol 2.0.0.
/// </summary>
public sealed record ProductSubscriptionWeb : ProductSubscription
{
    [JsonPropertyName("currency")]
    public override required string Currency { get; init; }
    [JsonPropertyName("debugDescription")]
    public override string? DebugDescription { get; init; }
    [JsonPropertyName("description")]
    public override required string Description { get; init; }
    [JsonPropertyName("displayName")]
    public override string? DisplayName { get; init; }
    [JsonPropertyName("displayPrice")]
    public override required string DisplayPrice { get; init; }
    [JsonPropertyName("id")]
    public override required string Id { get; init; }
    [JsonPropertyName("platform")]
    public override IapPlatform Platform { get; init; } = global::OpenIap.IapPlatform.Web;
    [JsonPropertyName("price")]
    public override double? Price { get; init; }
    /// <summary>Standardized subscription offers, such as a trial; null when the plan has none.</summary>
    [JsonPropertyName("subscriptionOffers")]
    public IReadOnlyList<SubscriptionOffer>? SubscriptionOffers { get; init; }
    /// <summary>Billing period of the plan.</summary>
    [JsonPropertyName("subscriptionPeriodWeb")]
    public required SubscriptionPeriod SubscriptionPeriodWeb { get; init; }
    /// <summary>Orders the plans of one subscription: moving to a higher tier is an upgrade. Null when plans are unordered.</summary>
    [JsonPropertyName("subscriptionTierWeb")]
    public int? SubscriptionTierWeb { get; init; }
    [JsonPropertyName("title")]
    public override required string Title { get; init; }
    [JsonPropertyName("type")]
    public override ProductType Type { get; init; } = global::OpenIap.ProductType.Subs;
}

/// <summary>
/// Subscription add-on sold through the Microsoft Store.
/// Available in Client Protocol 2.0.0.
/// </summary>
public sealed record ProductSubscriptionWindows : ProductSubscription
{
    [JsonPropertyName("currency")]
    public override required string Currency { get; init; }
    [JsonPropertyName("debugDescription")]
    public override string? DebugDescription { get; init; }
    [JsonPropertyName("description")]
    public override required string Description { get; init; }
    [JsonPropertyName("displayName")]
    public override string? DisplayName { get; init; }
    [JsonPropertyName("displayPrice")]
    public override required string DisplayPrice { get; init; }
    /// <summary>The add-on&apos;s product ID in Partner Center.</summary>
    [JsonPropertyName("id")]
    public override required string Id { get; init; }
    [JsonPropertyName("platform")]
    public override IapPlatform Platform { get; init; } = global::OpenIap.IapPlatform.Windows;
    [JsonPropertyName("price")]
    public override double? Price { get; init; }
    /// <summary>Store ID of the add-on, the id the Store&apos;s own APIs take.</summary>
    [JsonPropertyName("storeProductIdWindows")]
    public required string StoreProductIdWindows { get; init; }
    /// <summary>Standardized subscription offers; always null for now, since the adapter does not read trials.</summary>
    [JsonPropertyName("subscriptionOffers")]
    public IReadOnlyList<SubscriptionOffer>? SubscriptionOffers { get; init; }
    /// <summary>Billing period of the subscription. A unit shorter than a day reads as Unknown.</summary>
    [JsonPropertyName("subscriptionPeriodWindows")]
    public required SubscriptionPeriod SubscriptionPeriodWindows { get; init; }
    [JsonPropertyName("title")]
    public override required string Title { get; init; }
    [JsonPropertyName("type")]
    public override ProductType Type { get; init; } = global::OpenIap.ProductType.Subs;
}

/// <summary>
/// One-time product sold through hosted checkout.
/// Available in Client Protocol 2.0.0.
/// </summary>
public sealed record ProductWeb : Product
{
    [JsonPropertyName("currency")]
    public override required string Currency { get; init; }
    [JsonPropertyName("debugDescription")]
    public override string? DebugDescription { get; init; }
    [JsonPropertyName("description")]
    public override required string Description { get; init; }
    [JsonPropertyName("displayName")]
    public override string? DisplayName { get; init; }
    [JsonPropertyName("displayPrice")]
    public override required string DisplayPrice { get; init; }
    [JsonPropertyName("id")]
    public override required string Id { get; init; }
    /// <summary>Whether finishing the purchase consumes it, so the product can be bought again.</summary>
    [JsonPropertyName("isConsumableWeb")]
    public required bool IsConsumableWeb { get; init; }
    [JsonPropertyName("platform")]
    public override IapPlatform Platform { get; init; } = global::OpenIap.IapPlatform.Web;
    [JsonPropertyName("price")]
    public override double? Price { get; init; }
    /// <summary>Standardized subscription offers; null for a one-time product.</summary>
    [JsonPropertyName("subscriptionOffers")]
    public IReadOnlyList<SubscriptionOffer>? SubscriptionOffers { get; init; }
    [JsonPropertyName("title")]
    public override required string Title { get; init; }
    [JsonPropertyName("type")]
    public override ProductType Type { get; init; } = global::OpenIap.ProductType.InApp;
}

/// <summary>
/// One-time add-on sold through the Microsoft Store.
/// Available in Client Protocol 2.0.0.
/// </summary>
public sealed record ProductWindows : Product
{
    [JsonPropertyName("currency")]
    public override required string Currency { get; init; }
    [JsonPropertyName("debugDescription")]
    public override string? DebugDescription { get; init; }
    [JsonPropertyName("description")]
    public override required string Description { get; init; }
    [JsonPropertyName("displayName")]
    public override string? DisplayName { get; init; }
    [JsonPropertyName("displayPrice")]
    public override required string DisplayPrice { get; init; }
    /// <summary>The add-on&apos;s product ID in Partner Center.</summary>
    [JsonPropertyName("id")]
    public override required string Id { get; init; }
    /// <summary>Whether the add-on is a consumable; finishing its purchase reports it fulfilled, so it can be bought again.</summary>
    [JsonPropertyName("isConsumableWindows")]
    public required bool IsConsumableWindows { get; init; }
    [JsonPropertyName("platform")]
    public override IapPlatform Platform { get; init; } = global::OpenIap.IapPlatform.Windows;
    [JsonPropertyName("price")]
    public override double? Price { get; init; }
    /// <summary>Store ID of the add-on, the id the Store&apos;s own APIs take.</summary>
    [JsonPropertyName("storeProductIdWindows")]
    public required string StoreProductIdWindows { get; init; }
    /// <summary>Standardized subscription offers; null for a one-time product.</summary>
    [JsonPropertyName("subscriptionOffers")]
    public IReadOnlyList<SubscriptionOffer>? SubscriptionOffers { get; init; }
    [JsonPropertyName("title")]
    public override required string Title { get; init; }
    [JsonPropertyName("type")]
    public override ProductType Type { get; init; } = global::OpenIap.ProductType.InApp;
}

public sealed record PurchaseAndroid : Purchase, IJsonOnDeserialized
{
    /// <summary>Store-reported automatic-renewal status; null when unavailable. This is not proof of entitlement.</summary>
    [JsonPropertyName("autoRenewingAndroid")]
    public bool? AutoRenewingAndroid { get; init; }
    [JsonPropertyName("currentPlanId")]
    public override string? CurrentPlanId { get; init; }
    [JsonPropertyName("dataAndroid")]
    public string? DataAndroid { get; init; }
    [JsonPropertyName("developerPayloadAndroid")]
    public string? DeveloperPayloadAndroid { get; init; }
    [JsonPropertyName("id")]
    public override required string Id { get; init; }
    [JsonPropertyName("ids")]
    public override IReadOnlyList<string>? Ids { get; init; }
    [JsonPropertyName("isAcknowledgedAndroid")]
    public bool? IsAcknowledgedAndroid { get; init; }
    /// <summary>Legacy Boolean renewal hint. Set false when the store cannot report renewal; keep autoRenewingAndroid null to preserve unknown.</summary>
    [JsonPropertyName("isAutoRenewing")]
    public override required bool IsAutoRenewing { get; init; }
    /// <summary>
    /// Whether the subscription is suspended (Android)
    /// A suspended subscription means the user&apos;s payment method failed and they need to fix it.
    /// Users should be directed to the subscription center to resolve the issue.
    /// Do NOT grant entitlements for suspended subscriptions.
    /// Available in Google Play Billing Library 8.1.0+
    /// </summary>
    [JsonPropertyName("isSuspendedAndroid")]
    public bool? IsSuspendedAndroid { get; init; }
    [JsonPropertyName("obfuscatedAccountIdAndroid")]
    public string? ObfuscatedAccountIdAndroid { get; init; }
    [JsonPropertyName("obfuscatedProfileIdAndroid")]
    public string? ObfuscatedProfileIdAndroid { get; init; }
    [JsonPropertyName("packageNameAndroid")]
    public string? PackageNameAndroid { get; init; }
    /// <summary>
    /// Subscription change that is not in effect yet; null when none is pending.
    /// On Google Play (Billing Library 7.0+), when purchaseState is purchased, the requested
    /// change is still unpaid. On Amazon, it is a term change deferred to the next renewal,
    /// on the current receipt. Keep the current plan&apos;s access only while it stays active.
    /// Start the requested change only when it takes effect: on Google Play when its own token
    /// is reported as purchased, on Amazon at the next renewal.
    /// </summary>
    [JsonPropertyName("pendingPurchaseUpdateAndroid")]
    public PendingPurchaseUpdateAndroid? PendingPurchaseUpdateAndroid { get; init; }
    [JsonPropertyName("productId")]
    public override required string ProductId { get; init; }
    [JsonPropertyName("purchaseState")]
    public override required PurchaseState PurchaseState { get; init; }
    [JsonPropertyName("purchaseToken")]
    public override string? PurchaseToken { get; init; }
    [JsonPropertyName("quantity")]
    public override required int Quantity { get; init; }
    [JsonPropertyName("signatureAndroid")]
    public string? SignatureAndroid { get; init; }
    /// <summary>Store where purchase was made</summary>
    [JsonPropertyName("store")]
    public override required IapStore Store { get; init; }
    /// <summary>Stable store id: apple, play, horizon, amazon, or a community provider id.</summary>
    private string? _storeId;
    [JsonPropertyName("storeId")]
    public override string StoreId { get => StoreIdentity.Resolve(Store, _storeId); init => _storeId = value; }
    /// <summary>Unix timestamp in milliseconds since January 1, 1970 UTC.</summary>
    [JsonPropertyName("transactionDate")]
    public override required double TransactionDate { get; init; }
    [JsonPropertyName("transactionId")]
    public string? TransactionId { get; init; }
    /// <summary>
    /// Amazon Appstore user id (PurchaseResponse.getUserData().getUserId()).
    /// Only populated on the Amazon flavor; required for server-side Amazon RVS
    /// receipt verification (userId + receiptId). Null on Google Play and Horizon.
    /// </summary>
    [JsonPropertyName("userIdAmazon")]
    public string? UserIdAmazon { get; init; }
    /// <summary>
    /// Amazon Appstore marketplace (PurchaseResponse.getUserData().getMarketplace()),
    /// for example &quot;US&quot; or &quot;FR&quot;. Only populated on the Amazon flavor.
    /// </summary>
    [JsonPropertyName("userMarketplaceAmazon")]
    public string? UserMarketplaceAmazon { get; init; }
    void IJsonOnDeserialized.OnDeserialized() => _storeId = StoreIdentity.Resolve(Store, _storeId);
    public bool Equals(PurchaseAndroid? other) => other is not null
        && EqualityComparer<bool?>.Default.Equals(AutoRenewingAndroid, other.AutoRenewingAndroid)
        && EqualityComparer<string?>.Default.Equals(CurrentPlanId, other.CurrentPlanId)
        && EqualityComparer<string?>.Default.Equals(DataAndroid, other.DataAndroid)
        && EqualityComparer<string?>.Default.Equals(DeveloperPayloadAndroid, other.DeveloperPayloadAndroid)
        && EqualityComparer<string>.Default.Equals(Id, other.Id)
        && EqualityComparer<IReadOnlyList<string>?>.Default.Equals(Ids, other.Ids)
        && EqualityComparer<bool?>.Default.Equals(IsAcknowledgedAndroid, other.IsAcknowledgedAndroid)
        && EqualityComparer<bool>.Default.Equals(IsAutoRenewing, other.IsAutoRenewing)
        && EqualityComparer<bool?>.Default.Equals(IsSuspendedAndroid, other.IsSuspendedAndroid)
        && EqualityComparer<string?>.Default.Equals(ObfuscatedAccountIdAndroid, other.ObfuscatedAccountIdAndroid)
        && EqualityComparer<string?>.Default.Equals(ObfuscatedProfileIdAndroid, other.ObfuscatedProfileIdAndroid)
        && EqualityComparer<string?>.Default.Equals(PackageNameAndroid, other.PackageNameAndroid)
        && EqualityComparer<PendingPurchaseUpdateAndroid?>.Default.Equals(PendingPurchaseUpdateAndroid, other.PendingPurchaseUpdateAndroid)
        && EqualityComparer<string>.Default.Equals(ProductId, other.ProductId)
        && EqualityComparer<PurchaseState>.Default.Equals(PurchaseState, other.PurchaseState)
        && EqualityComparer<string?>.Default.Equals(PurchaseToken, other.PurchaseToken)
        && EqualityComparer<int>.Default.Equals(Quantity, other.Quantity)
        && EqualityComparer<string?>.Default.Equals(SignatureAndroid, other.SignatureAndroid)
        && EqualityComparer<IapStore>.Default.Equals(Store, other.Store)
        && EqualityComparer<string>.Default.Equals(StoreId, other.StoreId)
        && EqualityComparer<double>.Default.Equals(TransactionDate, other.TransactionDate)
        && EqualityComparer<string?>.Default.Equals(TransactionId, other.TransactionId)
        && EqualityComparer<string?>.Default.Equals(UserIdAmazon, other.UserIdAmazon)
        && EqualityComparer<string?>.Default.Equals(UserMarketplaceAmazon, other.UserMarketplaceAmazon);
    public override int GetHashCode()
    {
        var hash = new HashCode();
        hash.Add(typeof(PurchaseAndroid));
        hash.Add(AutoRenewingAndroid);
        hash.Add(CurrentPlanId);
        hash.Add(DataAndroid);
        hash.Add(DeveloperPayloadAndroid);
        hash.Add(Id);
        hash.Add(Ids);
        hash.Add(IsAcknowledgedAndroid);
        hash.Add(IsAutoRenewing);
        hash.Add(IsSuspendedAndroid);
        hash.Add(ObfuscatedAccountIdAndroid);
        hash.Add(ObfuscatedProfileIdAndroid);
        hash.Add(PackageNameAndroid);
        hash.Add(PendingPurchaseUpdateAndroid);
        hash.Add(ProductId);
        hash.Add(PurchaseState);
        hash.Add(PurchaseToken);
        hash.Add(Quantity);
        hash.Add(SignatureAndroid);
        hash.Add(Store);
        hash.Add(StoreId);
        hash.Add(TransactionDate);
        hash.Add(TransactionId);
        hash.Add(UserIdAmazon);
        hash.Add(UserMarketplaceAmazon);
        return hash.ToHashCode();
    }
}

public sealed record PurchaseError
{
    [JsonPropertyName("code")]
    public required ErrorCode Code { get; init; }
    [JsonPropertyName("debugMessage")]
    public string? DebugMessage { get; init; }
    [JsonPropertyName("isEmptyProductList")]
    public bool? IsEmptyProductList { get; init; }
    [JsonPropertyName("message")]
    public required string Message { get; init; }
    [JsonPropertyName("productId")]
    public string? ProductId { get; init; }
    [JsonPropertyName("productIds")]
    public IReadOnlyList<string>? ProductIds { get; init; }
    [JsonPropertyName("productType")]
    public string? ProductType { get; init; }
    [JsonPropertyName("responseCode")]
    public int? ResponseCode { get; init; }
    [JsonPropertyName("subResponseCodeAndroid")]
    public SubResponseCodeAndroid? SubResponseCodeAndroid { get; init; }
}

public sealed record PurchaseIOS : Purchase, IJsonOnDeserialized
{
    /// <summary>
    /// Advanced Commerce API metadata (iOS 18.4+).
    /// Present only for transactions that use the Advanced Commerce API.
    /// Contains item details, tax information, and refund data for generic SKU purchases.
    /// </summary>
    [JsonPropertyName("advancedCommerceInfoIOS")]
    public AdvancedCommerceInfoIOS? AdvancedCommerceInfoIOS { get; init; }
    [JsonPropertyName("appAccountToken")]
    public string? AppAccountToken { get; init; }
    [JsonPropertyName("appBundleIdIOS")]
    public string? AppBundleIdIOS { get; init; }
    /// <summary>iOS 26.4+ billing plan selected for this transaction.</summary>
    [JsonPropertyName("billingPlanTypeIOS")]
    public SubscriptionBillingPlanTypeIOS? BillingPlanTypeIOS { get; init; }
    /// <summary>
    /// Original transaction identifier for the subscription bundle that produced
    /// this transaction (Apple 27+ SDK; back-deployed by StoreKit).
    /// </summary>
    [JsonPropertyName("bundleOriginalTransactionIdIOS")]
    public string? BundleOriginalTransactionIdIOS { get; init; }
    /// <summary>Product identifier of the subscription bundle that produced this transaction.</summary>
    [JsonPropertyName("bundleProductIdIOS")]
    public string? BundleProductIdIOS { get; init; }
    /// <summary>Subscription-group identifier of the bundle that produced this transaction.</summary>
    [JsonPropertyName("bundleSubscriptionGroupIdIOS")]
    public string? BundleSubscriptionGroupIdIOS { get; init; }
    /// <summary>Bundle transaction identifier associated with this component transaction.</summary>
    [JsonPropertyName("bundleTransactionIdIOS")]
    public string? BundleTransactionIdIOS { get; init; }
    /// <summary>iOS 26.4+ progress information for monthly subscriptions with a 12-month commitment.</summary>
    [JsonPropertyName("commitmentInfoIOS")]
    public TransactionCommitmentInfoIOS? CommitmentInfoIOS { get; init; }
    [JsonPropertyName("countryCodeIOS")]
    public string? CountryCodeIOS { get; init; }
    [JsonPropertyName("currencyCodeIOS")]
    public string? CurrencyCodeIOS { get; init; }
    [JsonPropertyName("currencySymbolIOS")]
    public string? CurrencySymbolIOS { get; init; }
    [JsonPropertyName("currentPlanId")]
    public override string? CurrentPlanId { get; init; }
    [JsonPropertyName("environmentIOS")]
    public string? EnvironmentIOS { get; init; }
    [JsonPropertyName("expirationDateIOS")]
    public double? ExpirationDateIOS { get; init; }
    [JsonPropertyName("id")]
    public override required string Id { get; init; }
    [JsonPropertyName("ids")]
    public override IReadOnlyList<string>? Ids { get; init; }
    /// <summary>Legacy Boolean renewal hint; use renewalInfoIOS or backend status for reported renewal state.</summary>
    [JsonPropertyName("isAutoRenewing")]
    public override required bool IsAutoRenewing { get; init; }
    [JsonPropertyName("isUpgradedIOS")]
    public bool? IsUpgradedIOS { get; init; }
    [JsonPropertyName("offerIOS")]
    public PurchaseOfferIOS? OfferIOS { get; init; }
    [JsonPropertyName("originalTransactionDateIOS")]
    public double? OriginalTransactionDateIOS { get; init; }
    [JsonPropertyName("originalTransactionIdentifierIOS")]
    public string? OriginalTransactionIdentifierIOS { get; init; }
    /// <summary>purchased, family_shared, or the back-deployed assigned value Xcode 27 adds.</summary>
    [JsonPropertyName("ownershipTypeIOS")]
    public string? OwnershipTypeIOS { get; init; }
    /// <summary>
    /// Original transaction identifier replaced when moving between a standalone
    /// subscription and a subscription bundle.
    /// </summary>
    [JsonPropertyName("previousOriginalTransactionIdIOS")]
    public string? PreviousOriginalTransactionIdIOS { get; init; }
    [JsonPropertyName("productId")]
    public override required string ProductId { get; init; }
    [JsonPropertyName("purchaseState")]
    public override required PurchaseState PurchaseState { get; init; }
    [JsonPropertyName("purchaseToken")]
    public override string? PurchaseToken { get; init; }
    [JsonPropertyName("quantity")]
    public override required int Quantity { get; init; }
    [JsonPropertyName("quantityIOS")]
    public int? QuantityIOS { get; init; }
    [JsonPropertyName("reasonIOS")]
    public string? ReasonIOS { get; init; }
    [JsonPropertyName("reasonStringRepresentationIOS")]
    public string? ReasonStringRepresentationIOS { get; init; }
    [JsonPropertyName("renewalInfoIOS")]
    public RenewalInfoIOS? RenewalInfoIOS { get; init; }
    [JsonPropertyName("revocationDateIOS")]
    public double? RevocationDateIOS { get; init; }
    /// <summary>Normalized StoreKit revocation reason, including upgraded_to_bundle.</summary>
    [JsonPropertyName("revocationReasonIOS")]
    public string? RevocationReasonIOS { get; init; }
    /// <summary>
    /// StoreKit revocation type, including assignment-revocation on Apple 26.4+
    /// when compiled with the Xcode 27 SDK.
    /// </summary>
    [JsonPropertyName("revocationTypeIOS")]
    public string? RevocationTypeIOS { get; init; }
    /// <summary>Store where purchase was made</summary>
    [JsonPropertyName("store")]
    public override required IapStore Store { get; init; }
    [JsonPropertyName("storefrontCountryCodeIOS")]
    public string? StorefrontCountryCodeIOS { get; init; }
    /// <summary>Stable store id: apple, play, horizon, amazon, or a community provider id.</summary>
    private string? _storeId;
    [JsonPropertyName("storeId")]
    public override string StoreId { get => StoreIdentity.Resolve(Store, _storeId); init => _storeId = value; }
    [JsonPropertyName("subscriptionGroupIdIOS")]
    public string? SubscriptionGroupIdIOS { get; init; }
    /// <summary>Unix timestamp in milliseconds since January 1, 1970 UTC.</summary>
    [JsonPropertyName("transactionDate")]
    public override required double TransactionDate { get; init; }
    [JsonPropertyName("transactionId")]
    public required string TransactionId { get; init; }
    /// <summary>PURCHASE, RENEWAL or UPGRADE; for a revoked transaction, the revocation reason.</summary>
    [JsonPropertyName("transactionReasonIOS")]
    public string? TransactionReasonIOS { get; init; }
    [JsonPropertyName("webOrderLineItemIdIOS")]
    public string? WebOrderLineItemIdIOS { get; init; }
    void IJsonOnDeserialized.OnDeserialized() => _storeId = StoreIdentity.Resolve(Store, _storeId);
    public bool Equals(PurchaseIOS? other) => other is not null
        && EqualityComparer<AdvancedCommerceInfoIOS?>.Default.Equals(AdvancedCommerceInfoIOS, other.AdvancedCommerceInfoIOS)
        && EqualityComparer<string?>.Default.Equals(AppAccountToken, other.AppAccountToken)
        && EqualityComparer<string?>.Default.Equals(AppBundleIdIOS, other.AppBundleIdIOS)
        && EqualityComparer<SubscriptionBillingPlanTypeIOS?>.Default.Equals(BillingPlanTypeIOS, other.BillingPlanTypeIOS)
        && EqualityComparer<string?>.Default.Equals(BundleOriginalTransactionIdIOS, other.BundleOriginalTransactionIdIOS)
        && EqualityComparer<string?>.Default.Equals(BundleProductIdIOS, other.BundleProductIdIOS)
        && EqualityComparer<string?>.Default.Equals(BundleSubscriptionGroupIdIOS, other.BundleSubscriptionGroupIdIOS)
        && EqualityComparer<string?>.Default.Equals(BundleTransactionIdIOS, other.BundleTransactionIdIOS)
        && EqualityComparer<TransactionCommitmentInfoIOS?>.Default.Equals(CommitmentInfoIOS, other.CommitmentInfoIOS)
        && EqualityComparer<string?>.Default.Equals(CountryCodeIOS, other.CountryCodeIOS)
        && EqualityComparer<string?>.Default.Equals(CurrencyCodeIOS, other.CurrencyCodeIOS)
        && EqualityComparer<string?>.Default.Equals(CurrencySymbolIOS, other.CurrencySymbolIOS)
        && EqualityComparer<string?>.Default.Equals(CurrentPlanId, other.CurrentPlanId)
        && EqualityComparer<string?>.Default.Equals(EnvironmentIOS, other.EnvironmentIOS)
        && EqualityComparer<double?>.Default.Equals(ExpirationDateIOS, other.ExpirationDateIOS)
        && EqualityComparer<string>.Default.Equals(Id, other.Id)
        && EqualityComparer<IReadOnlyList<string>?>.Default.Equals(Ids, other.Ids)
        && EqualityComparer<bool>.Default.Equals(IsAutoRenewing, other.IsAutoRenewing)
        && EqualityComparer<bool?>.Default.Equals(IsUpgradedIOS, other.IsUpgradedIOS)
        && EqualityComparer<PurchaseOfferIOS?>.Default.Equals(OfferIOS, other.OfferIOS)
        && EqualityComparer<double?>.Default.Equals(OriginalTransactionDateIOS, other.OriginalTransactionDateIOS)
        && EqualityComparer<string?>.Default.Equals(OriginalTransactionIdentifierIOS, other.OriginalTransactionIdentifierIOS)
        && EqualityComparer<string?>.Default.Equals(OwnershipTypeIOS, other.OwnershipTypeIOS)
        && EqualityComparer<string?>.Default.Equals(PreviousOriginalTransactionIdIOS, other.PreviousOriginalTransactionIdIOS)
        && EqualityComparer<string>.Default.Equals(ProductId, other.ProductId)
        && EqualityComparer<PurchaseState>.Default.Equals(PurchaseState, other.PurchaseState)
        && EqualityComparer<string?>.Default.Equals(PurchaseToken, other.PurchaseToken)
        && EqualityComparer<int>.Default.Equals(Quantity, other.Quantity)
        && EqualityComparer<int?>.Default.Equals(QuantityIOS, other.QuantityIOS)
        && EqualityComparer<string?>.Default.Equals(ReasonIOS, other.ReasonIOS)
        && EqualityComparer<string?>.Default.Equals(ReasonStringRepresentationIOS, other.ReasonStringRepresentationIOS)
        && EqualityComparer<RenewalInfoIOS?>.Default.Equals(RenewalInfoIOS, other.RenewalInfoIOS)
        && EqualityComparer<double?>.Default.Equals(RevocationDateIOS, other.RevocationDateIOS)
        && EqualityComparer<string?>.Default.Equals(RevocationReasonIOS, other.RevocationReasonIOS)
        && EqualityComparer<string?>.Default.Equals(RevocationTypeIOS, other.RevocationTypeIOS)
        && EqualityComparer<IapStore>.Default.Equals(Store, other.Store)
        && EqualityComparer<string?>.Default.Equals(StorefrontCountryCodeIOS, other.StorefrontCountryCodeIOS)
        && EqualityComparer<string>.Default.Equals(StoreId, other.StoreId)
        && EqualityComparer<string?>.Default.Equals(SubscriptionGroupIdIOS, other.SubscriptionGroupIdIOS)
        && EqualityComparer<double>.Default.Equals(TransactionDate, other.TransactionDate)
        && EqualityComparer<string>.Default.Equals(TransactionId, other.TransactionId)
        && EqualityComparer<string?>.Default.Equals(TransactionReasonIOS, other.TransactionReasonIOS)
        && EqualityComparer<string?>.Default.Equals(WebOrderLineItemIdIOS, other.WebOrderLineItemIdIOS);
    public override int GetHashCode()
    {
        var hash = new HashCode();
        hash.Add(typeof(PurchaseIOS));
        hash.Add(AdvancedCommerceInfoIOS);
        hash.Add(AppAccountToken);
        hash.Add(AppBundleIdIOS);
        hash.Add(BillingPlanTypeIOS);
        hash.Add(BundleOriginalTransactionIdIOS);
        hash.Add(BundleProductIdIOS);
        hash.Add(BundleSubscriptionGroupIdIOS);
        hash.Add(BundleTransactionIdIOS);
        hash.Add(CommitmentInfoIOS);
        hash.Add(CountryCodeIOS);
        hash.Add(CurrencyCodeIOS);
        hash.Add(CurrencySymbolIOS);
        hash.Add(CurrentPlanId);
        hash.Add(EnvironmentIOS);
        hash.Add(ExpirationDateIOS);
        hash.Add(Id);
        hash.Add(Ids);
        hash.Add(IsAutoRenewing);
        hash.Add(IsUpgradedIOS);
        hash.Add(OfferIOS);
        hash.Add(OriginalTransactionDateIOS);
        hash.Add(OriginalTransactionIdentifierIOS);
        hash.Add(OwnershipTypeIOS);
        hash.Add(PreviousOriginalTransactionIdIOS);
        hash.Add(ProductId);
        hash.Add(PurchaseState);
        hash.Add(PurchaseToken);
        hash.Add(Quantity);
        hash.Add(QuantityIOS);
        hash.Add(ReasonIOS);
        hash.Add(ReasonStringRepresentationIOS);
        hash.Add(RenewalInfoIOS);
        hash.Add(RevocationDateIOS);
        hash.Add(RevocationReasonIOS);
        hash.Add(RevocationTypeIOS);
        hash.Add(Store);
        hash.Add(StorefrontCountryCodeIOS);
        hash.Add(StoreId);
        hash.Add(SubscriptionGroupIdIOS);
        hash.Add(TransactionDate);
        hash.Add(TransactionId);
        hash.Add(TransactionReasonIOS);
        hash.Add(WebOrderLineItemIdIOS);
        return hash.ToHashCode();
    }
}

public sealed record PurchaseOfferIOS
{
    [JsonPropertyName("id")]
    public required string Id { get; init; }
    [JsonPropertyName("paymentMode")]
    public required string PaymentMode { get; init; }
    [JsonPropertyName("type")]
    public required string Type { get; init; }
}

/// <summary>
/// Purchase the hosted-checkout server confirmed with the payment provider.
/// The store is Stripe or Paddle with the matching storeId; another payment provider is Unknown with its own storeId.
/// Available in Client Protocol 2.0.0.
/// </summary>
public sealed record PurchaseWeb : Purchase, IJsonOnDeserialized
{
    [JsonPropertyName("currentPlanId")]
    public override string? CurrentPlanId { get; init; }
    [JsonPropertyName("id")]
    public override required string Id { get; init; }
    [JsonPropertyName("ids")]
    public override IReadOnlyList<string>? Ids { get; init; }
    /// <summary>Legacy Boolean renewal hint; true for a subscription purchase.</summary>
    [JsonPropertyName("isAutoRenewing")]
    public override required bool IsAutoRenewing { get; init; }
    /// <summary>False until finishTransaction; a finished consumable leaves the available purchases.</summary>
    [JsonPropertyName("isFinishedWeb")]
    public required bool IsFinishedWeb { get; init; }
    [JsonPropertyName("productId")]
    public override required string ProductId { get; init; }
    [JsonPropertyName("purchaseState")]
    public override required PurchaseState PurchaseState { get; init; }
    /// <summary>The payment provider&apos;s checkout reference that IAPKit verifies: a Stripe Checkout Session id or a Paddle transaction id.</summary>
    [JsonPropertyName("purchaseToken")]
    public override string? PurchaseToken { get; init; }
    [JsonPropertyName("quantity")]
    public override required int Quantity { get; init; }
    /// <summary>Store where purchase was made</summary>
    [JsonPropertyName("store")]
    public override required IapStore Store { get; init; }
    /// <summary>Stable id of the payment provider behind the checkout, such as stripe or paddle.</summary>
    private string? _storeId;
    [JsonPropertyName("storeId")]
    public override string StoreId { get => StoreIdentity.Resolve(Store, _storeId); init => _storeId = value; }
    /// <summary>Unix timestamp in milliseconds since January 1, 1970 UTC.</summary>
    [JsonPropertyName("transactionDate")]
    public override required double TransactionDate { get; init; }
    /// <summary>Same value as id, so code reading transactionId from any purchase keeps working.</summary>
    [JsonPropertyName("transactionId")]
    public required string TransactionId { get; init; }
    void IJsonOnDeserialized.OnDeserialized() => _storeId = StoreIdentity.Resolve(Store, _storeId);
    public bool Equals(PurchaseWeb? other) => other is not null
        && EqualityComparer<string?>.Default.Equals(CurrentPlanId, other.CurrentPlanId)
        && EqualityComparer<string>.Default.Equals(Id, other.Id)
        && EqualityComparer<IReadOnlyList<string>?>.Default.Equals(Ids, other.Ids)
        && EqualityComparer<bool>.Default.Equals(IsAutoRenewing, other.IsAutoRenewing)
        && EqualityComparer<bool>.Default.Equals(IsFinishedWeb, other.IsFinishedWeb)
        && EqualityComparer<string>.Default.Equals(ProductId, other.ProductId)
        && EqualityComparer<PurchaseState>.Default.Equals(PurchaseState, other.PurchaseState)
        && EqualityComparer<string?>.Default.Equals(PurchaseToken, other.PurchaseToken)
        && EqualityComparer<int>.Default.Equals(Quantity, other.Quantity)
        && EqualityComparer<IapStore>.Default.Equals(Store, other.Store)
        && EqualityComparer<string>.Default.Equals(StoreId, other.StoreId)
        && EqualityComparer<double>.Default.Equals(TransactionDate, other.TransactionDate)
        && EqualityComparer<string>.Default.Equals(TransactionId, other.TransactionId);
    public override int GetHashCode()
    {
        var hash = new HashCode();
        hash.Add(typeof(PurchaseWeb));
        hash.Add(CurrentPlanId);
        hash.Add(Id);
        hash.Add(Ids);
        hash.Add(IsAutoRenewing);
        hash.Add(IsFinishedWeb);
        hash.Add(ProductId);
        hash.Add(PurchaseState);
        hash.Add(PurchaseToken);
        hash.Add(Quantity);
        hash.Add(Store);
        hash.Add(StoreId);
        hash.Add(TransactionDate);
        hash.Add(TransactionId);
        return hash.ToHashCode();
    }
}

/// <summary>
/// Purchase read from the Microsoft Store on the signed-in Microsoft account.
/// The store is always Microsoft and storeId is microsoft.
/// Available in Client Protocol 2.0.0.
/// </summary>
public sealed record PurchaseWindows : Purchase, IJsonOnDeserialized
{
    /// <summary>Always null: a Windows plan is its add-on, so use productId.</summary>
    [JsonPropertyName("currentPlanId")]
    public override string? CurrentPlanId { get; init; }
    /// <summary>When the license expires, in Unix milliseconds; null when it never expires or its expiry is not known yet, as for a subscription just bought.</summary>
    [JsonPropertyName("expirationDateWindows")]
    public double? ExpirationDateWindows { get; init; }
    /// <summary>
    /// Identifies the purchase on this device. The Store&apos;s client API issues no transaction id:
    /// an owned add-on uses its 12-character product Store ID (the license&apos;s SKU suffix dropped), a consumable an id the adapter generates.
    /// </summary>
    [JsonPropertyName("id")]
    public override required string Id { get; init; }
    [JsonPropertyName("ids")]
    public override IReadOnlyList<string>? Ids { get; init; }
    /// <summary>Legacy Boolean renewal hint; true for a subscription purchase.</summary>
    [JsonPropertyName("isAutoRenewing")]
    public override required bool IsAutoRenewing { get; init; }
    /// <summary>False until finishTransaction; true for a license read back from the Store. Finishing a consumable reports it fulfilled.</summary>
    [JsonPropertyName("isFinishedWindows")]
    public required bool IsFinishedWindows { get; init; }
    [JsonPropertyName("productId")]
    public override required string ProductId { get; init; }
    [JsonPropertyName("purchaseState")]
    public override required PurchaseState PurchaseState { get; init; }
    /// <summary>Always null: the Store&apos;s client API returns no receipt.</summary>
    [JsonPropertyName("purchaseToken")]
    public override string? PurchaseToken { get; init; }
    [JsonPropertyName("quantity")]
    public override required int Quantity { get; init; }
    /// <summary>Store where purchase was made</summary>
    [JsonPropertyName("store")]
    public override required IapStore Store { get; init; }
    /// <summary>Always microsoft.</summary>
    private string? _storeId;
    [JsonPropertyName("storeId")]
    public override string StoreId { get => StoreIdentity.Resolve(Store, _storeId); init => _storeId = value; }
    /// <summary>When the app saw the purchase complete, in Unix milliseconds; 0 for a purchase read back from the Store, which reports no purchase time.</summary>
    [JsonPropertyName("transactionDate")]
    public override required double TransactionDate { get; init; }
    /// <summary>Always null: the Store&apos;s client API issues no transaction id.</summary>
    [JsonPropertyName("transactionId")]
    public string? TransactionId { get; init; }
    void IJsonOnDeserialized.OnDeserialized() => _storeId = StoreIdentity.Resolve(Store, _storeId);
    public bool Equals(PurchaseWindows? other) => other is not null
        && EqualityComparer<string?>.Default.Equals(CurrentPlanId, other.CurrentPlanId)
        && EqualityComparer<double?>.Default.Equals(ExpirationDateWindows, other.ExpirationDateWindows)
        && EqualityComparer<string>.Default.Equals(Id, other.Id)
        && EqualityComparer<IReadOnlyList<string>?>.Default.Equals(Ids, other.Ids)
        && EqualityComparer<bool>.Default.Equals(IsAutoRenewing, other.IsAutoRenewing)
        && EqualityComparer<bool>.Default.Equals(IsFinishedWindows, other.IsFinishedWindows)
        && EqualityComparer<string>.Default.Equals(ProductId, other.ProductId)
        && EqualityComparer<PurchaseState>.Default.Equals(PurchaseState, other.PurchaseState)
        && EqualityComparer<string?>.Default.Equals(PurchaseToken, other.PurchaseToken)
        && EqualityComparer<int>.Default.Equals(Quantity, other.Quantity)
        && EqualityComparer<IapStore>.Default.Equals(Store, other.Store)
        && EqualityComparer<string>.Default.Equals(StoreId, other.StoreId)
        && EqualityComparer<double>.Default.Equals(TransactionDate, other.TransactionDate)
        && EqualityComparer<string?>.Default.Equals(TransactionId, other.TransactionId);
    public override int GetHashCode()
    {
        var hash = new HashCode();
        hash.Add(typeof(PurchaseWindows));
        hash.Add(CurrentPlanId);
        hash.Add(ExpirationDateWindows);
        hash.Add(Id);
        hash.Add(Ids);
        hash.Add(IsAutoRenewing);
        hash.Add(IsFinishedWindows);
        hash.Add(ProductId);
        hash.Add(PurchaseState);
        hash.Add(PurchaseToken);
        hash.Add(Quantity);
        hash.Add(Store);
        hash.Add(StoreId);
        hash.Add(TransactionDate);
        hash.Add(TransactionId);
        return hash.ToHashCode();
    }
}

public sealed record RefundResultIOS
{
    [JsonPropertyName("message")]
    public string? Message { get; init; }
    [JsonPropertyName("status")]
    public required string Status { get; init; }
}

public sealed record RenewalCommitmentInfoIOS
{
    [JsonPropertyName("commitmentAutoRenewProductId")]
    public required string CommitmentAutoRenewProductId { get; init; }
    [JsonPropertyName("commitmentAutoRenewStatus")]
    public required bool CommitmentAutoRenewStatus { get; init; }
    [JsonPropertyName("commitmentRenewalBillingPlanType")]
    public required SubscriptionBillingPlanTypeIOS CommitmentRenewalBillingPlanType { get; init; }
    [JsonPropertyName("commitmentRenewalDate")]
    public required double CommitmentRenewalDate { get; init; }
    [JsonPropertyName("commitmentRenewalPrice")]
    public required double CommitmentRenewalPrice { get; init; }
}

/// <summary>
/// Subscription renewal information from Product.SubscriptionInfo.RenewalInfo
/// https://developer.apple.com/documentation/storekit/product/subscriptioninfo/renewalinfo
/// </summary>
public sealed record RenewalInfoIOS
{
    [JsonPropertyName("autoRenewPreference")]
    public string? AutoRenewPreference { get; init; }
    /// <summary>Original transaction identifier for the bundle used by the next renewal.</summary>
    [JsonPropertyName("bundleOriginalTransactionId")]
    public string? BundleOriginalTransactionId { get; init; }
    /// <summary>Product identifier for the bundle used by the next renewal.</summary>
    [JsonPropertyName("bundleProductId")]
    public string? BundleProductId { get; init; }
    /// <summary>Subscription-group identifier for the bundle used by the next renewal.</summary>
    [JsonPropertyName("bundleSubscriptionGroupId")]
    public string? BundleSubscriptionGroupId { get; init; }
    /// <summary>
    /// iOS 26.4+ renewal commitment metadata for monthly subscriptions with a
    /// 12-month commitment.
    /// </summary>
    [JsonPropertyName("commitmentInfo")]
    public RenewalCommitmentInfoIOS? CommitmentInfo { get; init; }
    /// <summary>
    /// StoreKit&apos;s raw integer expiration-reason value represented as a string.
    /// Xcode 27 adds the back-deployed unbundled case. Preserve unknown future values.
    /// </summary>
    [JsonPropertyName("expirationReason")]
    public string? ExpirationReason { get; init; }
    /// <summary>
    /// Grace period expiration date (milliseconds since epoch)
    /// When set, subscription is in grace period (billing issue but still has access)
    /// </summary>
    [JsonPropertyName("gracePeriodExpirationDate")]
    public double? GracePeriodExpirationDate { get; init; }
    /// <summary>
    /// True if subscription failed to renew due to billing issue and is retrying
    /// StoreKit exposes this directly as RenewalInfo.isInBillingRetry.
    /// </summary>
    [JsonPropertyName("isInBillingRetry")]
    public bool? IsInBillingRetry { get; init; }
    [JsonPropertyName("jsonRepresentation")]
    public string? JsonRepresentation { get; init; }
    /// <summary>
    /// Product ID that will be used on next renewal (when user upgrades/downgrades)
    /// If set and different from current productId, subscription will change on expiration
    /// </summary>
    [JsonPropertyName("pendingUpgradeProductId")]
    public string? PendingUpgradeProductId { get; init; }
    /// <summary>
    /// User&apos;s response to subscription price increase
    /// Possible values: &quot;AGREED&quot;, &quot;PENDING&quot;, null (no price increase)
    /// </summary>
    [JsonPropertyName("priceIncreaseStatus")]
    public string? PriceIncreaseStatus { get; init; }
    /// <summary>iOS 26.4+ billing plan that will renew after the current period.</summary>
    [JsonPropertyName("renewalBillingPlanType")]
    public SubscriptionBillingPlanTypeIOS? RenewalBillingPlanType { get; init; }
    /// <summary>
    /// Expected renewal date (milliseconds since epoch)
    /// For active subscriptions, when the next renewal/charge will occur
    /// </summary>
    [JsonPropertyName("renewalDate")]
    public double? RenewalDate { get; init; }
    /// <summary>Offer ID applied to next renewal (promotional offer, subscription offer code, etc.)</summary>
    [JsonPropertyName("renewalOfferId")]
    public string? RenewalOfferId { get; init; }
    /// <summary>
    /// Type of offer applied to next renewal
    /// Possible values: &quot;PROMOTIONAL&quot;, &quot;SUBSCRIPTION_OFFER_CODE&quot;, &quot;WIN_BACK&quot;, etc.
    /// </summary>
    [JsonPropertyName("renewalOfferType")]
    public string? RenewalOfferType { get; init; }
    [JsonPropertyName("willAutoRenew")]
    public required bool WillAutoRenew { get; init; }
    /// <summary>Whether this subscription will leave its bundle and renew standalone.</summary>
    [JsonPropertyName("willUnbundle")]
    public bool? WillUnbundle { get; init; }
}

/// <summary>
/// Rental details for one-time purchase products that can be rented (Android)
/// Available in Google Play Billing Library 8.0+
/// </summary>
public sealed record RentalDetailsAndroid
{
    /// <summary>
    /// Rental expiration period in ISO 8601 format
    /// Time after rental period ends when user can still extend
    /// </summary>
    [JsonPropertyName("rentalExpirationPeriod")]
    public string? RentalExpirationPeriod { get; init; }
    /// <summary>Rental period in ISO 8601 format (e.g., P7D for 7 days)</summary>
    [JsonPropertyName("rentalPeriod")]
    public required string RentalPeriod { get; init; }
}

public abstract record RequestPurchaseResult;

public sealed record RequestPurchaseResultPurchase(Purchase? Value) : RequestPurchaseResult;

public sealed record RequestPurchaseResultPurchases(IReadOnlyList<Purchase>? Value) : RequestPurchaseResult;

public sealed record RequestVerifyPurchaseWithIapkitResult : IJsonOnDeserialized
{
    /// <summary>
    /// Available in OpenIAP 2.4.0 / openiap-apple 2.4.1 / openiap-google 2.4.1.
    /// Public product payload when includeClientPayload was requested, the
    /// Apple or Google receipt is valid, and a payload exists for that product.
    /// </summary>
    [JsonPropertyName("clientPayload")]
    [JsonConverter(typeof(IapkitProductClientPayloadNullableJsonConverter))]
    public IapkitProductClientPayload? ClientPayload { get; init; }
    /// <summary>
    /// Available in OpenIAP 3.2.0 / openiap-apple 3.2.0 / openiap-google 3.3.0.
    /// Purchase environment returned by IAPKit. Apple, Google, Amazon, Stripe, and
    /// Paddle return `Sandbox` or `Production` when it is known; the Microsoft Store
    /// always returns `Production`. Horizon returns `Sandbox` only when this request
    /// set `sandbox`, a label Meta does not confirm. SDKs forward
    /// this string opaquely, including unknown values; apps match a store-verified
    /// environment before fulfillment.
    /// </summary>
    [JsonPropertyName("environment")]
    public string? Environment { get; init; }
    /// <summary>
    /// True when the purchase is valid and actionable.
    /// Only entitled, pending-acknowledgment, or ready-to-consume return true.
    /// Callers must still match productId and use the platform plus app-owned product
    /// type to choose the fulfillment path. A Microsoft Store subscription returns no
    /// productId: grant the product the request&apos;s storeProductId belongs to.
    /// </summary>
    [JsonPropertyName("isValid")]
    public required bool IsValid { get; init; }
    /// <summary>
    /// Available in OpenIAP 2.4.0 / openiap-apple 2.4.1 / openiap-google 2.4.1.
    /// Store-verified product identifier when the provider returns one.
    /// </summary>
    [JsonPropertyName("productId")]
    public string? ProductId { get; init; }
    /// <summary>The current state of the purchase.</summary>
    [JsonPropertyName("state")]
    public required IapkitPurchaseState State { get; init; }
    [JsonPropertyName("store")]
    public required IapStore Store { get; init; }
    /// <summary>Stable store id: apple, play, horizon, amazon, microsoft, stripe, paddle, or a community provider id.</summary>
    private string? _storeId;
    [JsonPropertyName("storeId")]
    public string StoreId { get => StoreIdentity.Resolve(Store, _storeId); init => _storeId = value; }
    void IJsonOnDeserialized.OnDeserialized() => _storeId = StoreIdentity.Resolve(Store, _storeId);
    public bool Equals(RequestVerifyPurchaseWithIapkitResult? other) => other is not null
        && EqualityComparer<IapkitProductClientPayload?>.Default.Equals(ClientPayload, other.ClientPayload)
        && EqualityComparer<string?>.Default.Equals(Environment, other.Environment)
        && EqualityComparer<bool>.Default.Equals(IsValid, other.IsValid)
        && EqualityComparer<string?>.Default.Equals(ProductId, other.ProductId)
        && EqualityComparer<IapkitPurchaseState>.Default.Equals(State, other.State)
        && EqualityComparer<IapStore>.Default.Equals(Store, other.Store)
        && EqualityComparer<string>.Default.Equals(StoreId, other.StoreId);
    public override int GetHashCode()
    {
        var hash = new HashCode();
        hash.Add(typeof(RequestVerifyPurchaseWithIapkitResult));
        hash.Add(ClientPayload);
        hash.Add(Environment);
        hash.Add(IsValid);
        hash.Add(ProductId);
        hash.Add(State);
        hash.Add(Store);
        hash.Add(StoreId);
        return hash.ToHashCode();
    }
}

/// <summary>
/// Store-provider contract shared by the Apple and Android native bindings.
/// coreVersion names the native contract build; clientProtocolVersion names the
/// Client Protocol build. Capabilities use the conformance provider profile ids.
/// </summary>
public sealed record StoreProviderDescriptor
{
    [JsonPropertyName("capabilities")]
    public required IReadOnlyList<string> Capabilities { get; init; }
    [JsonPropertyName("clientProtocolVersion")]
    public required string ClientProtocolVersion { get; init; }
    [JsonPropertyName("coreVersion")]
    public required string CoreVersion { get; init; }
    [JsonPropertyName("platform")]
    public required IapPlatform Platform { get; init; }
    [JsonPropertyName("storeId")]
    public required string StoreId { get; init; }
}

public sealed record SubscriptionCommitmentInfoIOS
{
    [JsonPropertyName("displayPrice")]
    public required string DisplayPrice { get; init; }
    [JsonPropertyName("period")]
    public required SubscriptionPeriodValueIOS Period { get; init; }
    [JsonPropertyName("price")]
    public required double Price { get; init; }
}

/// <summary>
/// Standardized subscription discount/promotional offer.
/// Provides a unified interface for subscription offers across iOS and Android.
///
/// Both platforms support subscription offers with different implementations:
/// - iOS: Introductory offers, promotional offers with server-side signatures
/// - Android: Offer tokens with pricing phases
///
/// @see https://openiap.dev/docs/types/subscription-offer
/// </summary>
public sealed record SubscriptionOffer
{
    /// <summary>
    /// [Android] Base plan identifier.
    /// Identifies which base plan this offer belongs to.
    /// </summary>
    [JsonPropertyName("basePlanIdAndroid")]
    public string? BasePlanIdAndroid { get; init; }
    /// <summary>Currency code (ISO 4217, e.g., &quot;USD&quot;)</summary>
    [JsonPropertyName("currency")]
    public string? Currency { get; init; }
    /// <summary>Formatted display price string (e.g., &quot;$9.99/month&quot;)</summary>
    [JsonPropertyName("displayPrice")]
    public required string DisplayPrice { get; init; }
    /// <summary>
    /// Unique identifier for the offer.
    /// - iOS: Discount identifier from App Store Connect
    /// - Android: offerId from the Google Play subscription offer
    /// </summary>
    [JsonPropertyName("id")]
    public required string Id { get; init; }
    /// <summary>
    /// [Android] Installment plan details for this subscription offer.
    /// Only set for installment subscription plans; null for non-installment plans.
    /// Available in Google Play Billing Library 7.0+
    /// </summary>
    [JsonPropertyName("installmentPlanDetailsAndroid")]
    public InstallmentPlanDetailsAndroid? InstallmentPlanDetailsAndroid { get; init; }
    /// <summary>
    /// [iOS] Key identifier for signature validation.
    /// Used with server-side signature generation for promotional offers.
    /// </summary>
    [JsonPropertyName("keyIdentifierIOS")]
    public string? KeyIdentifierIOS { get; init; }
    /// <summary>[iOS] Localized price string.</summary>
    [JsonPropertyName("localizedPriceIOS")]
    public string? LocalizedPriceIOS { get; init; }
    /// <summary>
    /// [iOS] Cryptographic nonce (UUID) for signature validation.
    /// Must be generated server-side for each purchase attempt.
    /// </summary>
    [JsonPropertyName("nonceIOS")]
    public string? NonceIOS { get; init; }
    /// <summary>[iOS] Number of billing periods for this discount.</summary>
    [JsonPropertyName("numberOfPeriodsIOS")]
    public int? NumberOfPeriodsIOS { get; init; }
    /// <summary>[Android] List of tags associated with this offer.</summary>
    [JsonPropertyName("offerTagsAndroid")]
    public IReadOnlyList<string>? OfferTagsAndroid { get; init; }
    /// <summary>
    /// [Android] Offer token required for purchase.
    /// Must be passed to requestPurchase() when purchasing with this offer.
    /// </summary>
    [JsonPropertyName("offerTokenAndroid")]
    public string? OfferTokenAndroid { get; init; }
    /// <summary>Payment mode during the offer period</summary>
    [JsonPropertyName("paymentMode")]
    public PaymentMode? PaymentMode { get; init; }
    /// <summary>Subscription period for this offer</summary>
    [JsonPropertyName("period")]
    public SubscriptionPeriod? Period { get; init; }
    /// <summary>Number of periods the offer applies</summary>
    [JsonPropertyName("periodCount")]
    public int? PeriodCount { get; init; }
    /// <summary>Numeric price value</summary>
    [JsonPropertyName("price")]
    public required double Price { get; init; }
    /// <summary>
    /// [Android] Pricing phases for this subscription offer.
    /// Contains detailed pricing information for each phase (trial, intro, regular).
    /// </summary>
    [JsonPropertyName("pricingPhasesAndroid")]
    public PricingPhasesAndroid? PricingPhasesAndroid { get; init; }
    /// <summary>
    /// [iOS] Server-generated signature for promotional offer validation.
    /// Required when applying promotional offers on iOS.
    /// </summary>
    [JsonPropertyName("signatureIOS")]
    public string? SignatureIOS { get; init; }
    /// <summary>
    /// [iOS] Timestamp when the signature was generated.
    /// Used for signature validation.
    /// </summary>
    [JsonPropertyName("timestampIOS")]
    public double? TimestampIOS { get; init; }
    /// <summary>Type of subscription offer (Introductory or Promotional)</summary>
    [JsonPropertyName("type")]
    public required DiscountOfferType Type { get; init; }
}

/// <summary>Subscription period value combining unit and count.</summary>
public sealed record SubscriptionPeriod
{
    /// <summary>The period unit (day, week, month, year)</summary>
    [JsonPropertyName("unit")]
    public required SubscriptionPeriodUnit Unit { get; init; }
    /// <summary>The number of units (e.g., 1 for monthly, 3 for quarterly)</summary>
    [JsonPropertyName("value")]
    public required int Value { get; init; }
}

public sealed record SubscriptionPeriodValueIOS
{
    [JsonPropertyName("unit")]
    public required SubscriptionPeriodIOS Unit { get; init; }
    [JsonPropertyName("value")]
    public required int Value { get; init; }
}

public sealed class SubscriptionPeriodValueIOSNullableJsonConverter : JsonConverter<SubscriptionPeriodValueIOS?>
{
    public override SubscriptionPeriodValueIOS? Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        using var document = JsonDocument.ParseValue(ref reader);
        try
        {
            return document.RootElement.Deserialize<SubscriptionPeriodValueIOS>(options);
        }
        catch (JsonException)
        {
            return null;
        }
        catch (InvalidOperationException)
        {
            return null;
        }
    }

    public override void Write(Utf8JsonWriter writer, SubscriptionPeriodValueIOS? value, JsonSerializerOptions options) =>
        JsonSerializer.Serialize(writer, value, options);
}

public sealed record SubscriptionPricingTermsIOS
{
    [JsonPropertyName("billingDisplayPrice")]
    public required string BillingDisplayPrice { get; init; }
    [JsonPropertyName("billingPeriod")]
    public required SubscriptionPeriodValueIOS BillingPeriod { get; init; }
    [JsonPropertyName("billingPlanType")]
    public required SubscriptionBillingPlanTypeIOS BillingPlanType { get; init; }
    [JsonPropertyName("billingPrice")]
    public required double BillingPrice { get; init; }
    [JsonPropertyName("commitmentInfo")]
    public required SubscriptionCommitmentInfoIOS CommitmentInfo { get; init; }
    [JsonPropertyName("subscriptionOffers")]
    public IReadOnlyList<SubscriptionOffer>? SubscriptionOffers { get; init; }
}

public sealed record SubscriptionStatusIOS
{
    [JsonPropertyName("renewalInfo")]
    public RenewalInfoIOS? RenewalInfo { get; init; }
    [JsonPropertyName("state")]
    public required string State { get; init; }
}

public sealed record TransactionCommitmentInfoIOS
{
    [JsonPropertyName("billingPeriodNumber")]
    public required int BillingPeriodNumber { get; init; }
    [JsonPropertyName("commitmentExpiresDate")]
    public required double CommitmentExpiresDate { get; init; }
    [JsonPropertyName("commitmentPrice")]
    public required double CommitmentPrice { get; init; }
    [JsonPropertyName("totalBillingPeriods")]
    public required int TotalBillingPeriods { get; init; }
}

/// <summary>
/// User Choice Billing event details (Android)
/// Fired when a user selects alternative billing in the User Choice Billing dialog
/// </summary>
public sealed record UserChoiceBillingDetails
{
    /// <summary>Token that must be reported to Google Play within 24 hours</summary>
    [JsonPropertyName("externalTransactionToken")]
    public required string ExternalTransactionToken { get; init; }
    /// <summary>
    /// External transaction ID of the originating subscription when the user is
    /// upgrading or downgrading a developer-billed subscription. Available in
    /// OpenIAP 2.3.0 / openiap-google 2.3.1 (requires Play Billing 9.1+).
    /// </summary>
    [JsonPropertyName("originalExternalTransactionId")]
    public string? OriginalExternalTransactionId { get; init; }
    /// <summary>
    /// Structured product details selected in the user-choice flow, including the
    /// product type and offer token. Legacy payloads may omit this field; use
    /// products as the product-ID fallback. Available in OpenIAP 2.3.0 /
    /// openiap-google 2.3.1 (requires Play Billing 9.1+).
    /// </summary>
    [JsonPropertyName("productDetailsAndroid")]
    public IReadOnlyList<DeveloperProvidedBillingProductAndroid>? ProductDetailsAndroid { get; init; }
    /// <summary>List of product IDs selected by the user</summary>
    [JsonPropertyName("products")]
    public required IReadOnlyList<string> Products { get; init; }
}

/// <summary>
/// Valid time window for when an offer is available (Android)
/// Available in Google Play Billing Library 8.0+
/// </summary>
public sealed record ValidTimeWindowAndroid
{
    /// <summary>End time in milliseconds since epoch</summary>
    [JsonPropertyName("endTimeMillis")]
    public required string EndTimeMillis { get; init; }
    /// <summary>Start time in milliseconds since epoch</summary>
    [JsonPropertyName("startTimeMillis")]
    public required string StartTimeMillis { get; init; }
}

public sealed record VerifyPurchaseResultAndroid : VerifyPurchaseResult
{
    [JsonPropertyName("autoRenewing")]
    public required bool AutoRenewing { get; init; }
    [JsonPropertyName("betaProduct")]
    public required bool BetaProduct { get; init; }
    [JsonPropertyName("cancelDate")]
    public double? CancelDate { get; init; }
    [JsonPropertyName("cancelReason")]
    public string? CancelReason { get; init; }
    [JsonPropertyName("deferredDate")]
    public double? DeferredDate { get; init; }
    [JsonPropertyName("deferredSku")]
    public string? DeferredSku { get; init; }
    [JsonPropertyName("freeTrialEndDate")]
    public required double FreeTrialEndDate { get; init; }
    [JsonPropertyName("gracePeriodEndDate")]
    public required double GracePeriodEndDate { get; init; }
    /// <summary>
    /// Whether the purchase is valid. Uniform across every VerifyPurchaseResult
    /// variant so callers can gate entitlement without inspecting the concrete type.
    /// </summary>
    [JsonPropertyName("isValid")]
    public override required bool IsValid { get; init; }
    [JsonPropertyName("parentProductId")]
    public required string ParentProductId { get; init; }
    [JsonPropertyName("productId")]
    public required string ProductId { get; init; }
    [JsonPropertyName("productType")]
    public required string ProductType { get; init; }
    [JsonPropertyName("purchaseDate")]
    public required double PurchaseDate { get; init; }
    [JsonPropertyName("quantity")]
    public required int Quantity { get; init; }
    [JsonPropertyName("receiptId")]
    public required string ReceiptId { get; init; }
    [JsonPropertyName("renewalDate")]
    public required double RenewalDate { get; init; }
    [JsonPropertyName("term")]
    public required string Term { get; init; }
    [JsonPropertyName("termSku")]
    public required string TermSku { get; init; }
    [JsonPropertyName("testTransaction")]
    public required bool TestTransaction { get; init; }
}

/// <summary>
/// Result from Meta Horizon verify_entitlement API.
/// Returns verification status and grant time for the entitlement.
/// </summary>
public sealed record VerifyPurchaseResultHorizon : VerifyPurchaseResult
{
    /// <summary>Unix timestamp (seconds) when the entitlement was granted.</summary>
    [JsonPropertyName("grantTime")]
    public double? GrantTime { get; init; }
    /// <summary>
    /// Whether the purchase is valid. Uniform across every VerifyPurchaseResult
    /// variant so callers can gate entitlement without inspecting the concrete type.
    /// </summary>
    [JsonPropertyName("isValid")]
    public override required bool IsValid { get; init; }
}

public sealed record VerifyPurchaseResultIOS : VerifyPurchaseResult
{
    /// <summary>Whether the receipt is valid</summary>
    [JsonPropertyName("isValid")]
    public override required bool IsValid { get; init; }
    /// <summary>JWS representation</summary>
    [JsonPropertyName("jwsRepresentation")]
    public required string JwsRepresentation { get; init; }
    /// <summary>Latest transaction if available</summary>
    [JsonPropertyName("latestTransaction")]
    public Purchase? LatestTransaction { get; init; }
    /// <summary>Receipt data string</summary>
    [JsonPropertyName("receiptData")]
    public required string ReceiptData { get; init; }
}

public sealed record VerifyPurchaseWithProviderError
{
    [JsonPropertyName("code")]
    public string? Code { get; init; }
    [JsonPropertyName("message")]
    public required string Message { get; init; }
}

public sealed record VerifyPurchaseWithProviderResult
{
    /// <summary>Error details if verification failed</summary>
    [JsonPropertyName("errors")]
    public IReadOnlyList<VerifyPurchaseWithProviderError>? Errors { get; init; }
    /// <summary>IAPKit verification result</summary>
    [JsonPropertyName("iapkit")]
    public RequestVerifyPurchaseWithIapkitResult? Iapkit { get; init; }
    [JsonPropertyName("provider")]
    public required PurchaseVerificationProvider Provider { get; init; }
}

public readonly record struct VoidResult;

// ============================================================================
// Input Objects
// ============================================================================

public sealed record AndroidSubscriptionOfferInput
{
    /// <summary>Product SKU</summary>
    [JsonPropertyName("sku")]
    public required string Sku { get; init; }
    /// <summary>Offer token</summary>
    [JsonPropertyName("offerToken")]
    public required string OfferToken { get; init; }
}

/// <summary>
/// Parameters for showing a billing program information dialog (Android)
/// Available in OpenIAP 2.1.0 / openiap-google 2.3.0 (requires Play Billing 9.1.0+).
/// </summary>
public sealed record BillingProgramInformationDialogParamsAndroid
{
    /// <summary>Billing program. Currently only BILLING_CHOICE is supported.</summary>
    [JsonPropertyName("billingProgram")]
    [JsonConverter(typeof(StrictEnumJsonConverter<BillingProgramAndroid, BillingProgramAndroidJsonConverter>))]
    public BillingProgramAndroid BillingProgram { get; init; } = global::OpenIap.BillingProgramAndroid.BillingChoice;
    /// <summary>External transaction token returned by the Billing Choice reporting-details flow.</summary>
    [JsonPropertyName("externalTransactionToken")]
    public required string ExternalTransactionToken { get; init; }
}

public sealed record DeepLinkOptions
{
    /// <summary>Android SKU to open (required on Android)</summary>
    [JsonPropertyName("skuAndroid")]
    public string? SkuAndroid { get; init; }
    /// <summary>Android package name to target (required on Android)</summary>
    [JsonPropertyName("packageNameAndroid")]
    public string? PackageNameAndroid { get; init; }
}

/// <summary>
/// Parameters for a developer billing option in a purchase flow (Android).
/// Used with BillingFlowParams for external payments (8.3.0+) and Billing Choice
/// (OpenIAP 2.1.0 / openiap-google 2.3.0; requires Play Billing 9.1.0+).
/// Only billingProgram is required; link fields are used when the selected program
/// links outside the app.
/// </summary>
public sealed record DeveloperBillingOptionParamsAndroid
{
    /// <summary>The billing program. Use EXTERNAL_PAYMENTS or BILLING_CHOICE.</summary>
    [JsonPropertyName("billingProgram")]
    [JsonConverter(typeof(StrictEnumJsonConverter<BillingProgramAndroid, BillingProgramAndroidJsonConverter>))]
    public required BillingProgramAndroid BillingProgram { get; init; }
    /// <summary>
    /// The URI where the external payment will be processed.
    /// Required only when the selected billing program links outside the app.
    /// </summary>
    [JsonPropertyName("linkUri")]
    public string? LinkUri { get; init; }
    /// <summary>
    /// The launch mode for the external payment link.
    /// Required only when the selected billing program links outside the app.
    /// </summary>
    [JsonPropertyName("launchMode")]
    [JsonConverter(typeof(StrictNullableEnumJsonConverter<DeveloperBillingLaunchModeAndroid, DeveloperBillingLaunchModeAndroidJsonConverter>))]
    public DeveloperBillingLaunchModeAndroid? LaunchMode { get; init; }
    /// <summary>
    /// A pre-generated external transaction token for a Billing Choice external-link
    /// flow. Omit it when Google Play should provide the token in the callback.
    /// </summary>
    [JsonPropertyName("externalTransactionToken")]
    public string? ExternalTransactionToken { get; init; }
}

public sealed record DiscountOfferInputIOS
{
    /// <summary>Discount identifier</summary>
    [JsonPropertyName("identifier")]
    public required string Identifier { get; init; }
    /// <summary>Key identifier for validation</summary>
    [JsonPropertyName("keyIdentifier")]
    public required string KeyIdentifier { get; init; }
    /// <summary>Cryptographic nonce</summary>
    [JsonPropertyName("nonce")]
    public required string Nonce { get; init; }
    /// <summary>Signature for validation</summary>
    [JsonPropertyName("signature")]
    public required string Signature { get; init; }
    /// <summary>Timestamp of discount offer</summary>
    [JsonPropertyName("timestamp")]
    public required double Timestamp { get; init; }
}

/// <summary>
/// Apple options for openExternalPurchaseLink.
/// Available in Client Protocol 1.5.0 / openiap-apple 4.2.0.
/// </summary>
public sealed record ExternalPurchaseLinkIosProps
{
    /// <summary>
    /// ExternalPurchaseCustomLink token type on iOS 18.1+. Defaults to Acquisition;
    /// use LinkOut in Japan and Brazil. Ignored on iOS 17.4 to 18.0, where the
    /// notice sheet returns the token.
    /// </summary>
    [JsonPropertyName("tokenType")]
    [JsonConverter(typeof(StrictNullableEnumJsonConverter<ExternalPurchaseCustomLinkTokenTypeIOS, ExternalPurchaseCustomLinkTokenTypeIOSJsonConverter>))]
    public ExternalPurchaseCustomLinkTokenTypeIOS? TokenType { get; init; }
}

/// <summary>
/// Request for openExternalPurchaseLink.
/// On Google Play the link opens as LINK_TO_DIGITAL_CONTENT_OFFER. For another
/// link type, such as LINK_TO_APP_DOWNLOAD, call launchExternalLinkAndroid with
/// the external-offer billing program instead.
/// Available in Client Protocol 1.5.0 / openiap-apple 4.2.0 / openiap-google 4.2.0.
/// </summary>
public sealed record ExternalPurchaseLinkRequest
{
    /// <summary>
    /// External purchase URL. On iOS 17.4 to 18.0 it must match the
    /// SKExternalPurchase link in Info.plist.
    /// </summary>
    [JsonPropertyName("url")]
    public required string Url { get; init; }
    /// <summary>Apple-specific options</summary>
    [JsonPropertyName("apple")]
    public ExternalPurchaseLinkIosProps? Apple { get; init; }
}

/// <summary>
/// Parameters for fetching Billing Choice display information (Android)
/// Available in OpenIAP 2.1.0 / openiap-google 2.3.0 (requires Play Billing 9.1.0+).
/// </summary>
public sealed record GetBillingChoiceInfoParamsAndroid
{
    /// <summary>Billing program. Currently only BILLING_CHOICE is supported.</summary>
    [JsonPropertyName("billingProgram")]
    [JsonConverter(typeof(StrictEnumJsonConverter<BillingProgramAndroid, BillingProgramAndroidJsonConverter>))]
    public BillingProgramAndroid BillingProgram { get; init; } = global::OpenIap.BillingProgramAndroid.BillingChoice;
    /// <summary>Desired Play Billing choice image layout.</summary>
    [JsonPropertyName("playBillingChoiceImageLayout")]
    [JsonConverter(typeof(StrictEnumJsonConverter<BillingChoiceImageLayoutAndroid, BillingChoiceImageLayoutAndroidJsonConverter>))]
    public BillingChoiceImageLayoutAndroid PlayBillingChoiceImageLayout { get; init; } = global::OpenIap.BillingChoiceImageLayoutAndroid.RectangularFourByOne;
    /// <summary>BCP 47 locale tag. If omitted, Play Billing uses the user&apos;s default locale.</summary>
    [JsonPropertyName("userLocale")]
    public string? UserLocale { get; init; }
}

/// <summary>
/// Parameters for showing Play billing in-app messages (Android)
/// Available in OpenIAP 2.1.0 / openiap-google 2.3.0
/// (upstream API available since Play Billing 4.1.0).
/// </summary>
public sealed record InAppMessageParamsAndroid
{
    /// <summary>In-app message categories to show. Defaults to transactional messages.</summary>
    [JsonPropertyName("categories")]
    [JsonConverter(typeof(StrictEnumListJsonConverter<InAppMessageCategoryAndroid, InAppMessageCategoryAndroidJsonConverter>))]
    public IReadOnlyList<InAppMessageCategoryAndroid>? Categories { get; init; } = new List<InAppMessageCategoryAndroid> { global::OpenIap.InAppMessageCategoryAndroid.Transactional };
}

/// <summary>Connection initialization configuration</summary>
public sealed record InitConnectionConfig
{
    /// <summary>
    /// Enable a specific billing program for Android (7.0+)
    /// When set, enables the specified billing program for external transactions.
    /// - USER_CHOICE_BILLING: User can select between Google Play or alternative (7.0+)
    /// - EXTERNAL_CONTENT_LINK: Link to external content (introduced in 8.2.0; use 8.2.1+)
    /// - EXTERNAL_OFFER: External offers for digital content (introduced in 8.2.0; use 8.2.1+)
    /// - EXTERNAL_PAYMENTS: Developer provided billing, Japan only (8.3.0+)
    /// - BILLING_CHOICE: Google-rendered or developer-rendered billing choice
    ///   (OpenIAP 2.1.0 / openiap-google 2.3.0; requires Play Billing 9.1.0+)
    /// - ALTERNATIVE_BILLING_ONLY: Exclusive Google Play connection for in-app alternative billing
    /// </summary>
    [JsonPropertyName("enableBillingProgramAndroid")]
    [JsonConverter(typeof(StrictNullableEnumJsonConverter<BillingProgramAndroid, BillingProgramAndroidJsonConverter>))]
    public BillingProgramAndroid? EnableBillingProgramAndroid { get; init; }
    /// <summary>
    /// Billing Choice renderer configured in Play Console. Available in OpenIAP
    /// 2.1.0 / openiap-google 2.3.0 (requires Play Billing 9.1.0+).
    /// GOOGLE_RENDERED registers the developer-provided billing listener so OpenIAP
    /// can emit the selection event. DEVELOPER_RENDERED omits that listener so the
    /// app can render its own choice screen and use the reporting/dialog/link APIs.
    /// Must match choiceScreenType returned by isBillingProgramAvailableAndroid.
    /// Defaults to GOOGLE_RENDERED.
    /// </summary>
    [JsonPropertyName("billingChoiceScreenTypeAndroid")]
    [JsonConverter(typeof(StrictNullableEnumJsonConverter<BillingChoiceScreenTypeAndroid, BillingChoiceScreenTypeAndroidJsonConverter>))]
    public BillingChoiceScreenTypeAndroid? BillingChoiceScreenTypeAndroid { get; init; } = global::OpenIap.BillingChoiceScreenTypeAndroid.GoogleRendered;
}

/// <summary>
/// Parameters for launching an external link (Android)
/// Used with launchExternalLink to initiate external offer, app install, or
/// developer-rendered Billing Choice flows
/// Available in Google Play Billing Library 8.2.0+
/// </summary>
public sealed record LaunchExternalLinkParamsAndroid
{
    /// <summary>The billing program (EXTERNAL_CONTENT_LINK, EXTERNAL_OFFER, or BILLING_CHOICE)</summary>
    [JsonPropertyName("billingProgram")]
    [JsonConverter(typeof(StrictEnumJsonConverter<BillingProgramAndroid, BillingProgramAndroidJsonConverter>))]
    public required BillingProgramAndroid BillingProgram { get; init; }
    /// <summary>The external link launch mode</summary>
    [JsonPropertyName("launchMode")]
    [JsonConverter(typeof(StrictEnumJsonConverter<ExternalLinkLaunchModeAndroid, ExternalLinkLaunchModeAndroidJsonConverter>))]
    public required ExternalLinkLaunchModeAndroid LaunchMode { get; init; }
    /// <summary>The type of the external link</summary>
    [JsonPropertyName("linkType")]
    [JsonConverter(typeof(StrictEnumJsonConverter<ExternalLinkTypeAndroid, ExternalLinkTypeAndroidJsonConverter>))]
    public required ExternalLinkTypeAndroid LinkType { get; init; }
    /// <summary>The URI where the content will be accessed from</summary>
    [JsonPropertyName("linkUri")]
    public required string LinkUri { get; init; }
    /// <summary>
    /// External transaction token for a developer-rendered Billing Choice external-link
    /// flow. Available in OpenIAP 2.1.0 / openiap-google 2.3.0
    /// (requires Play Billing 9.1.0+). Generate it with createBillingProgramReportingDetailsAndroid.
    /// </summary>
    [JsonPropertyName("externalTransactionToken")]
    public string? ExternalTransactionToken { get; init; }
}

/// <summary>Standard Play Integrity request bound to a backend challenge.</summary>
public sealed record PlayIntegrityParamsAndroid
{
    /// <summary>Google Cloud project number as decimal text, not the project ID.</summary>
    [JsonPropertyName("cloudProjectNumber")]
    public required string CloudProjectNumber { get; init; }
    /// <summary>Hash of the server challenge and request data; at most 500 UTF-8 bytes.</summary>
    [JsonPropertyName("requestHash")]
    public required string RequestHash { get; init; }
}

public sealed record ProductRequest
{
    [JsonPropertyName("skus")]
    public required IReadOnlyList<string> Skus { get; init; }
    [JsonPropertyName("type")]
    [JsonConverter(typeof(StrictNullableEnumJsonConverter<ProductQueryType, ProductQueryTypeJsonConverter>))]
    public ProductQueryType? Type { get; init; } = global::OpenIap.ProductQueryType.InApp;
}

/// <summary>
/// JWS promotional offer input for iOS 15+ (StoreKit 2, WWDC 2025).
/// New signature format using compact JWS string for promotional offers.
/// This provides a simpler alternative to the legacy signature-based promotional offers.
/// Back-deployed to iOS 15.
/// </summary>
public sealed record PromotionalOfferJWSInputIOS
{
    /// <summary>The promotional offer identifier from App Store Connect</summary>
    [JsonPropertyName("offerId")]
    public required string OfferId { get; init; }
    /// <summary>
    /// Compact JWS string signed by your server.
    /// The JWS should contain the promotional offer signature data.
    /// Format: header.payload.signature (base64url encoded)
    /// </summary>
    [JsonPropertyName("jws")]
    public required string Jws { get; init; }
}

// PurchaseInput is structurally a Purchase; consumers should pass a
// Purchase instance directly. Kept as a typedef-style alias record.
public sealed record PurchaseInput(Purchase Value);

public sealed record PurchaseOptions
{
    /// <summary>Also emit results through the iOS event listeners</summary>
    [JsonPropertyName("alsoPublishToEventListenerIOS")]
    public bool? AlsoPublishToEventListenerIOS { get; init; }
    /// <summary>Limit to currently active items on iOS</summary>
    [JsonPropertyName("onlyIncludeActiveItemsIOS")]
    public bool? OnlyIncludeActiveItemsIOS { get; init; }
    /// <summary>
    /// Include suspended subscriptions in the result (Android 8.1+).
    /// Suspended subscriptions have isSuspendedAndroid=true and should NOT be granted entitlements.
    /// Users should be directed to the subscription center to resolve payment issues.
    /// Default: false (only active subscriptions are returned)
    /// </summary>
    [JsonPropertyName("includeSuspendedAndroid")]
    public bool? IncludeSuspendedAndroid { get; init; }
}

public sealed record PurchaseUpdatedListenerOptions
{
    /// <summary>
    /// iOS only. Defaults to true. When false, listener callbacks also receive
    /// StoreKit replay events for a transaction ID that was already emitted during
    /// the current connection session. Android ignores this option.
    /// </summary>
    [JsonPropertyName("dedupeTransactionIOS")]
    public bool? DedupeTransactionIOS { get; init; }
}

public sealed record RequestPurchaseAndroidProps
{
    /// <summary>List of product SKUs</summary>
    [JsonPropertyName("skus")]
    public required IReadOnlyList<string> Skus { get; init; }
    /// <summary>Obfuscated account ID</summary>
    [JsonPropertyName("obfuscatedAccountId")]
    public string? ObfuscatedAccountId { get; init; }
    /// <summary>Obfuscated profile ID</summary>
    [JsonPropertyName("obfuscatedProfileId")]
    public string? ObfuscatedProfileId { get; init; }
    /// <summary>
    /// Personalized offer flag.
    /// When true, indicates the price was customized for this user.
    /// </summary>
    [JsonPropertyName("isOfferPersonalized")]
    public bool? IsOfferPersonalized { get; init; }
    /// <summary>
    /// Offer token for one-time purchase discounts (8.0+).
    /// Pass the offerToken from discountOffers
    /// to apply a discount offer to the purchase.
    /// </summary>
    [JsonPropertyName("offerToken")]
    public string? OfferToken { get; init; }
    /// <summary>
    /// Developer billing option parameters for external payments and Billing Choice.
    /// Billing Choice is available in OpenIAP 2.1.0 / openiap-google 2.3.0
    /// (requires Play Billing 9.1.0+).
    /// </summary>
    [JsonPropertyName("developerBillingOption")]
    public DeveloperBillingOptionParamsAndroid? DeveloperBillingOption { get; init; }
}

public sealed record RequestPurchaseIosProps
{
    /// <summary>Product SKU</summary>
    [JsonPropertyName("sku")]
    public required string Sku { get; init; }
    /// <summary>Auto-finish transaction (dangerous)</summary>
    [JsonPropertyName("andDangerouslyFinishTransactionAutomatically")]
    public bool? AndDangerouslyFinishTransactionAutomatically { get; init; }
    /// <summary>App account token for user tracking</summary>
    [JsonPropertyName("appAccountToken")]
    public string? AppAccountToken { get; init; }
    /// <summary>Purchase quantity</summary>
    [JsonPropertyName("quantity")]
    public int? Quantity { get; init; }
    /// <summary>
    /// Promotional offer to apply (subscriptions only, ignored for one-time purchases).
    /// iOS only supports promotional offers for auto-renewable subscriptions.
    /// </summary>
    [JsonPropertyName("withOffer")]
    public DiscountOfferInputIOS? WithOffer { get; init; }
    /// <summary>
    /// Advanced commerce data token (iOS 15+).
    /// Used with StoreKit 2&apos;s Product.PurchaseOption.custom API for passing
    /// campaign tokens, affiliate IDs, or other attribution data.
    /// The data is formatted as JSON: {&quot;signatureInfo&quot;: {&quot;token&quot;: &quot;&lt;value&gt;&quot;}}
    /// </summary>
    [JsonPropertyName("advancedCommerceData")]
    public string? AdvancedCommerceData { get; init; }
}

public sealed record RequestPurchaseProps : IJsonOnDeserialized
{
    /// <summary>Per-platform purchase request props</summary>
    [JsonPropertyName("requestPurchase")]
    public RequestPurchasePropsByPlatforms? RequestPurchase { get; init; }

    /// <summary>Per-platform subscription request props</summary>
    [JsonPropertyName("requestSubscription")]
    public RequestSubscriptionPropsByPlatforms? RequestSubscription { get; init; }

    /// <summary>Explicit purchase type hint (defaults to in-app)</summary>
    [JsonPropertyName("type")]
    [JsonConverter(typeof(StrictEnumJsonConverter<ProductQueryType, ProductQueryTypeJsonConverter>))]
    public required ProductQueryType Type { get; init; }

    public void Validate()
    {
        var hasPurchase = RequestPurchase is not null;
        var hasSubscription = RequestSubscription is not null;
        if (hasPurchase == hasSubscription)
            throw new InvalidOperationException("RequestPurchaseProps requires exactly one of requestPurchase or requestSubscription");
        if (hasPurchase && Type != ProductQueryType.InApp)
            throw new InvalidOperationException("type must be IN_APP when requestPurchase is provided");
        if (hasSubscription && Type != ProductQueryType.Subs)
            throw new InvalidOperationException("type must be SUBS when requestSubscription is provided");
    }

    void IJsonOnDeserialized.OnDeserialized() => Validate();
}

/// <summary>
/// Platform-specific purchase request parameters.
///
/// Note: &quot;Platforms&quot; refers to the SDK/OS level (apple, google), not the store.
/// - apple: Uses the selected Apple-platform provider (App Store by default)
/// - google: Uses the selected Android provider (Play, Horizon, Amazon, or community)
/// </summary>
public sealed record RequestPurchasePropsByPlatforms
{
    /// <summary>Apple-specific purchase parameters</summary>
    [JsonPropertyName("apple")]
    public RequestPurchaseIosProps? Apple { get; init; }
    /// <summary>Google-specific purchase parameters</summary>
    [JsonPropertyName("google")]
    public RequestPurchaseAndroidProps? Google { get; init; }
}

public sealed record RequestSubscriptionAndroidProps
{
    /// <summary>List of subscription SKUs</summary>
    [JsonPropertyName("skus")]
    public required IReadOnlyList<string> Skus { get; init; }
    /// <summary>Obfuscated account ID</summary>
    [JsonPropertyName("obfuscatedAccountId")]
    public string? ObfuscatedAccountId { get; init; }
    /// <summary>Obfuscated profile ID</summary>
    [JsonPropertyName("obfuscatedProfileId")]
    public string? ObfuscatedProfileId { get; init; }
    /// <summary>
    /// Personalized offer flag.
    /// When true, indicates the price was customized for this user.
    /// </summary>
    [JsonPropertyName("isOfferPersonalized")]
    public bool? IsOfferPersonalized { get; init; }
    /// <summary>Purchase token for upgrades/downgrades</summary>
    [JsonPropertyName("purchaseToken")]
    public string? PurchaseToken { get; init; }
    /// <summary>
    /// Original external transaction ID for replacing a subscription that was
    /// purchased through developer billing. Available in OpenIAP 2.1.0 /
    /// openiap-google 2.3.0 (requires Play Billing 9.1.0+).
    /// </summary>
    [JsonPropertyName("originalExternalTransactionId")]
    public string? OriginalExternalTransactionId { get; init; }
    /// <summary>Subscription offers</summary>
    [JsonPropertyName("subscriptionOffers")]
    public IReadOnlyList<AndroidSubscriptionOfferInput>? SubscriptionOffers { get; init; }
    /// <summary>
    /// Product-level replacement parameters (8.1.0+)
    /// Use this instead of replacementMode for item-level replacement
    /// This singular form requires skus to contain exactly one target product.
    /// Multi-item subscription changes need a per-target replacement mapping and
    /// are rejected rather than applying one oldProductId to multiple products.
    /// </summary>
    [JsonPropertyName("subscriptionProductReplacementParams")]
    public SubscriptionProductReplacementParamsAndroid? SubscriptionProductReplacementParams { get; init; }
    /// <summary>
    /// Developer billing option parameters for external payments and Billing Choice.
    /// Billing Choice is available in OpenIAP 2.1.0 / openiap-google 2.3.0
    /// (requires Play Billing 9.1.0+).
    /// </summary>
    [JsonPropertyName("developerBillingOption")]
    public DeveloperBillingOptionParamsAndroid? DeveloperBillingOption { get; init; }
}

public sealed record RequestSubscriptionIosProps
{
    [JsonPropertyName("sku")]
    public required string Sku { get; init; }
    [JsonPropertyName("andDangerouslyFinishTransactionAutomatically")]
    public bool? AndDangerouslyFinishTransactionAutomatically { get; init; }
    [JsonPropertyName("appAccountToken")]
    public string? AppAccountToken { get; init; }
    [JsonPropertyName("quantity")]
    public int? Quantity { get; init; }
    /// <summary>
    /// Promotional offer to apply for subscription purchases.
    /// Requires server-signed offer with nonce, timestamp, keyId, and signature.
    /// </summary>
    [JsonPropertyName("withOffer")]
    public DiscountOfferInputIOS? WithOffer { get; init; }
    /// <summary>
    /// Win-back offer to apply (iOS 18+)
    /// Used to re-engage churned subscribers with a discount or free trial.
    /// The offer is available when the customer is eligible and can be discovered
    /// via StoreKit Message (automatic) or subscription offer APIs.
    /// </summary>
    [JsonPropertyName("winBackOffer")]
    public WinBackOfferInputIOS? WinBackOffer { get; init; }
    /// <summary>
    /// JWS promotional offer (iOS 15+, WWDC 2025).
    /// New signature format using compact JWS string for promotional offers.
    /// Back-deployed to iOS 15.
    /// </summary>
    [JsonPropertyName("promotionalOfferJWS")]
    public PromotionalOfferJWSInputIOS? PromotionalOfferJws { get; init; }
    /// <summary>
    /// Billing plan to use when purchasing an annual subscription that offers
    /// monthly billing with a 12-month commitment (iOS 26.4+).
    /// </summary>
    [JsonPropertyName("billingPlanType")]
    [JsonConverter(typeof(StrictNullableEnumJsonConverter<SubscriptionBillingPlanTypeIOS, SubscriptionBillingPlanTypeIOSJsonConverter>))]
    public SubscriptionBillingPlanTypeIOS? BillingPlanType { get; init; }
    /// <summary>
    /// Compact JWS string for overriding introductory offer eligibility
    /// (iOS 15+, WWDC 2025). When nil, the system determines eligibility.
    /// Generate the JWS on your server and pass it to StoreKit&apos;s
    /// introductoryOfferEligibility(compactJWS:) purchase option.
    /// </summary>
    [JsonPropertyName("compactJWS")]
    public string? CompactJws { get; init; }
    /// <summary>
    /// Advanced commerce data token (iOS 15+).
    /// Used with StoreKit 2&apos;s Product.PurchaseOption.custom API for passing
    /// campaign tokens, affiliate IDs, or other attribution data.
    /// The data is formatted as JSON: {&quot;signatureInfo&quot;: {&quot;token&quot;: &quot;&lt;value&gt;&quot;}}
    /// </summary>
    [JsonPropertyName("advancedCommerceData")]
    public string? AdvancedCommerceData { get; init; }
}

/// <summary>
/// Platform-specific subscription request parameters.
///
/// Note: &quot;Platforms&quot; refers to the SDK/OS level (apple, google), not the store.
/// - apple: Uses the selected Apple-platform provider (App Store by default)
/// - google: Uses the selected Android provider (Play, Horizon, Amazon, or community)
/// </summary>
public sealed record RequestSubscriptionPropsByPlatforms
{
    /// <summary>Apple-specific subscription parameters</summary>
    [JsonPropertyName("apple")]
    public RequestSubscriptionIosProps? Apple { get; init; }
    /// <summary>Google-specific subscription parameters</summary>
    [JsonPropertyName("google")]
    public RequestSubscriptionAndroidProps? Google { get; init; }
}

public sealed record RequestVerifyPurchaseWithIapkitAmazonProps
{
    /// <summary>
    /// Available in OpenIAP 3.2.0 / openiap-apple 3.2.0 / openiap-google 3.3.0.
    /// Optional Amazon product id that must match the product id verified by RVS.
    /// </summary>
    [JsonPropertyName("expectedProductId")]
    public string? ExpectedProductId { get; init; }
    /// <summary>Amazon Appstore user id returned by PurchaseResponse.getUserData().getUserId().</summary>
    [JsonPropertyName("userId")]
    public string? UserId { get; init; }
    /// <summary>Amazon Appstore receipt id returned by PurchaseResponse.getReceipt().getReceiptId().</summary>
    [JsonPropertyName("receiptId")]
    public required string ReceiptId { get; init; }
    /// <summary>Use Amazon RVS Cloud Sandbox for App Tester receipts.</summary>
    [JsonPropertyName("sandbox")]
    public bool? Sandbox { get; init; }
}

public sealed record RequestVerifyPurchaseWithIapkitAppleProps
{
    /// <summary>The JWS token returned with the purchase response.</summary>
    [JsonPropertyName("jws")]
    public required string Jws { get; init; }
}

public sealed record RequestVerifyPurchaseWithIapkitGoogleProps
{
    /// <summary>The token provided to the user&apos;s device when the product or subscription was purchased.</summary>
    [JsonPropertyName("purchaseToken")]
    public required string PurchaseToken { get; init; }
}

public sealed record RequestVerifyPurchaseWithIapkitHorizonProps
{
    /// <summary>Meta Horizon product or subscription SKU.</summary>
    [JsonPropertyName("sku")]
    public required string Sku { get; init; }
    /// <summary>Meta app-scoped user ID. The openiap-google Horizon module resolves the logged-in user when omitted.</summary>
    [JsonPropertyName("userId")]
    public string? UserId { get; init; }
    /// <summary>
    /// Available in Client Protocol 1.6.0 / openiap-apple 4.3.0 / openiap-google 4.3.0.
    /// Marks a purchase verified from a development build: `true` makes IAPKit show
    /// it as Sandbox, and `false` clears that. When omitted, the openiap-google
    /// Horizon module sets it from whether the app is debuggable. It is the app&apos;s
    /// own dashboard label, which Meta does not confirm, and never affects whether
    /// the purchase is valid.
    /// See: https://openiap.dev/docs/types/verify-purchase-with-provider-props#request-verify-purchase-with-iapkit-horizon-props
    /// </summary>
    [JsonPropertyName("sandbox")]
    public bool? Sandbox { get; init; }
}

/// <summary>
/// Available in Client Protocol 2.0.0.
/// Verifies a Microsoft Store add-on through the Microsoft Store collection and purchase services.
/// `purchaseKey` is required for a subscription.
/// The app makes the keys on the device: it gets service tickets from IAPKit&apos;s
/// `POST /v1/microsoft/service-tickets` and turns them into keys with
/// `store_id_keys` in the `openiap-win` crate. IAPKit verifies durables, subscriptions, and
/// developer-managed consumables, which stay `ready-to-consume` until fulfilled;
/// it does not support Store-managed consumables.
/// </summary>
public sealed record RequestVerifyPurchaseWithIapkitMicrosoftProps
{
    /// <summary>The add-on&apos;s product id as set in Partner Center.</summary>
    [JsonPropertyName("productId")]
    public required string ProductId { get; init; }
    /// <summary>The add-on&apos;s 12-character Store ID, which the Store&apos;s collection and subscription services report instead of the product id.</summary>
    [JsonPropertyName("storeProductId")]
    public required string StoreProductId { get; init; }
    /// <summary>Microsoft Store ID key from `StoreContext.GetCustomerCollectionsIdAsync`.</summary>
    [JsonPropertyName("collectionsKey")]
    public required string CollectionsKey { get; init; }
    /// <summary>Microsoft Store ID key from `StoreContext.GetCustomerPurchaseIdAsync`. Required for a subscription.</summary>
    [JsonPropertyName("purchaseKey")]
    public string? PurchaseKey { get; init; }
}

/// <summary>
/// Available in Client Protocol 2.0.0.
/// Verifies a hosted-checkout purchase paid through Paddle.
/// </summary>
public sealed record RequestVerifyPurchaseWithIapkitPaddleProps
{
    /// <summary>The Paddle transaction id (`txn_…`) that paid the purchase: `PurchaseWeb.purchaseToken`.</summary>
    [JsonPropertyName("transactionId")]
    public required string TransactionId { get; init; }
    /// <summary>Optional product id that must match the product the transaction paid for, as for Amazon: `PurchaseWeb.productId`.</summary>
    [JsonPropertyName("expectedProductId")]
    public string? ExpectedProductId { get; init; }
}

/// <summary>
/// Platform-specific verification parameters for IAPKit.
///
/// - apple: Verifies via App Store (JWS token)
/// - google: Verifies via Play Store (purchase token)
/// - horizon: Verifies via Meta Horizon (app-scoped user ID + SKU)
/// - amazon: Verifies via Amazon Appstore RVS (userId + receiptId)
/// - stripe: Verifies a Stripe Checkout Session (Client Protocol 2.0.0)
/// - paddle: Verifies a Paddle transaction (Client Protocol 2.0.0)
/// - microsoft: Verifies a Microsoft Store add-on (Client Protocol 2.0.0)
/// </summary>
public sealed record RequestVerifyPurchaseWithIapkitProps
{
    /// <summary>API key used for the Authorization header (Bearer {apiKey}).</summary>
    [JsonPropertyName("apiKey")]
    public string? ApiKey { get; init; }
    /// <summary>
    /// Available in OpenIAP 2.3.1 / openiap-apple 2.4.0 / openiap-google 2.4.0.
    /// Base URL for the IAPKit server. Defaults to https://kit.openiap.dev.
    /// Set this to a reachable HTTP(S) origin when self-hosting or testing a local IAPKit server.
    /// The apiKey must be issued by the same IAPKit/Convex deployment as this server.
    /// </summary>
    [JsonPropertyName("baseUrl")]
    public string? BaseUrl { get; init; }
    /// <summary>
    /// Available in OpenIAP 2.4.0 / openiap-apple 2.4.1 / openiap-google 2.4.1.
    /// Include the product&apos;s public IAPKit client payload in a valid Apple or
    /// Google verification response. Every other store accepts this option for
    /// cross-platform request compatibility but omits the payload. Defaults to
    /// false so existing response shapes and bandwidth remain unchanged.
    /// </summary>
    [JsonPropertyName("includeClientPayload")]
    public bool? IncludeClientPayload { get; init; }
    /// <summary>Apple App Store verification parameters.</summary>
    [JsonPropertyName("apple")]
    public RequestVerifyPurchaseWithIapkitAppleProps? Apple { get; init; }
    /// <summary>Google Play Store verification parameters.</summary>
    [JsonPropertyName("google")]
    public RequestVerifyPurchaseWithIapkitGoogleProps? Google { get; init; }
    /// <summary>Meta Horizon verification parameters.</summary>
    [JsonPropertyName("horizon")]
    public RequestVerifyPurchaseWithIapkitHorizonProps? Horizon { get; init; }
    /// <summary>Amazon Appstore verification parameters.</summary>
    [JsonPropertyName("amazon")]
    public RequestVerifyPurchaseWithIapkitAmazonProps? Amazon { get; init; }
    /// <summary>
    /// Available in Client Protocol 2.0.0.
    /// Stripe hosted-checkout verification parameters.
    /// </summary>
    [JsonPropertyName("stripe")]
    public RequestVerifyPurchaseWithIapkitStripeProps? Stripe { get; init; }
    /// <summary>
    /// Available in Client Protocol 2.0.0.
    /// Paddle hosted-checkout verification parameters.
    /// </summary>
    [JsonPropertyName("paddle")]
    public RequestVerifyPurchaseWithIapkitPaddleProps? Paddle { get; init; }
    /// <summary>
    /// Available in Client Protocol 2.0.0.
    /// Microsoft Store verification parameters.
    /// </summary>
    [JsonPropertyName("microsoft")]
    public RequestVerifyPurchaseWithIapkitMicrosoftProps? Microsoft { get; init; }
}

/// <summary>
/// Available in Client Protocol 2.0.0.
/// Verifies a hosted-checkout purchase paid through Stripe.
/// </summary>
public sealed record RequestVerifyPurchaseWithIapkitStripeProps
{
    /// <summary>The Stripe Checkout Session id (`cs_…`) the purchase was paid in: `PurchaseWeb.purchaseToken`.</summary>
    [JsonPropertyName("checkoutSessionId")]
    public required string CheckoutSessionId { get; init; }
    /// <summary>Optional product id that must match the product the session paid for, as for Amazon: `PurchaseWeb.productId`.</summary>
    [JsonPropertyName("expectedProductId")]
    public string? ExpectedProductId { get; init; }
}

/// <summary>
/// Product-level subscription replacement parameters (Android)
/// Used with setSubscriptionProductReplacementParams in BillingFlowParams.ProductDetailsParams
/// Available in Google Play Billing Library 8.1.0+
/// </summary>
public sealed record SubscriptionProductReplacementParamsAndroid
{
    /// <summary>The old product ID that needs to be replaced</summary>
    [JsonPropertyName("oldProductId")]
    public required string OldProductId { get; init; }
    /// <summary>The replacement mode for this product change</summary>
    [JsonPropertyName("replacementMode")]
    [JsonConverter(typeof(StrictEnumJsonConverter<SubscriptionReplacementModeAndroid, SubscriptionReplacementModeAndroidJsonConverter>))]
    public required SubscriptionReplacementModeAndroid ReplacementMode { get; init; }
}

/// <summary>Apple app acquisition verification options. Ignored by other stores.</summary>
public sealed record VerifyAppOwnershipOptionsIOS
{
    /// <summary>Refresh signed app transaction evidence after a user action; may prompt for authentication. Leave unset for automatic checks. Available in Client Protocol 1.0.3 / openiap-apple 4.0.3.</summary>
    [JsonPropertyName("refresh")]
    public bool? Refresh { get; init; }
}

public sealed record VerifyAppOwnershipProps
{
    [JsonPropertyName("google")]
    public PlayIntegrityParamsAndroid? Google { get; init; }
    [JsonPropertyName("apple")]
    public VerifyAppOwnershipOptionsIOS? Apple { get; init; }
}

/// <summary>
/// Apple App Store verification parameters.
/// Used for server-side receipt validation via App Store Server API.
/// </summary>
public sealed record VerifyPurchaseAppleOptions
{
    /// <summary>Product SKU to validate</summary>
    [JsonPropertyName("sku")]
    public required string Sku { get; init; }
}

/// <summary>
/// Google Play Store verification parameters.
/// Used for server-side receipt validation via Google Play Developer API.
///
/// ⚠️ SECURITY: Contains sensitive tokens (accessToken, purchaseToken). Do not log or persist this data.
/// </summary>
public sealed record VerifyPurchaseGoogleOptions
{
    /// <summary>Product SKU to validate</summary>
    [JsonPropertyName("sku")]
    public required string Sku { get; init; }
    /// <summary>Android package name (e.g., com.example.app)</summary>
    [JsonPropertyName("packageName")]
    public required string PackageName { get; init; }
    /// <summary>
    /// Purchase token from the purchase response.
    /// ⚠️ Sensitive: Do not log this value.
    /// </summary>
    [JsonPropertyName("purchaseToken")]
    public required string PurchaseToken { get; init; }
    /// <summary>
    /// Google OAuth2 access token for API authentication.
    /// ⚠️ Sensitive: Do not log this value.
    /// </summary>
    [JsonPropertyName("accessToken")]
    public required string AccessToken { get; init; }
    /// <summary>Whether this is a subscription purchase (affects API endpoint used)</summary>
    [JsonPropertyName("isSub")]
    public bool? IsSub { get; init; }
}

/// <summary>
/// Meta Horizon (Quest) verification parameters.
/// Used for server-side entitlement verification via Meta&apos;s S2S API.
/// POST https://graph.oculus.com/$APP_ID/verify_entitlement
///
/// ⚠️ SECURITY: Contains sensitive token (accessToken). Do not log or persist this data.
/// </summary>
public sealed record VerifyPurchaseHorizonOptions
{
    /// <summary>The SKU for the add-on item, defined in Meta Developer Dashboard</summary>
    [JsonPropertyName("sku")]
    public required string Sku { get; init; }
    /// <summary>The user ID of the user whose purchase you want to verify</summary>
    [JsonPropertyName("userId")]
    public required string UserId { get; init; }
    /// <summary>
    /// Access token for Meta API authentication (OC|$APP_ID|$APP_SECRET or User Access Token).
    /// ⚠️ Sensitive: Do not log this value.
    /// </summary>
    [JsonPropertyName("accessToken")]
    public required string AccessToken { get; init; }
}

/// <summary>
/// Platform-specific purchase verification parameters.
///
/// - apple: Verifies via App Store Server API
/// - google: Verifies via Google Play Developer API
/// - horizon: Verifies via Meta&apos;s S2S API (verify_entitlement endpoint)
/// </summary>
public sealed record VerifyPurchaseProps
{
    /// <summary>Apple App Store verification parameters.</summary>
    [JsonPropertyName("apple")]
    public VerifyPurchaseAppleOptions? Apple { get; init; }
    /// <summary>Google Play Store verification parameters.</summary>
    [JsonPropertyName("google")]
    public VerifyPurchaseGoogleOptions? Google { get; init; }
    /// <summary>Meta Horizon (Quest) verification parameters.</summary>
    [JsonPropertyName("horizon")]
    public VerifyPurchaseHorizonOptions? Horizon { get; init; }
}

public sealed record VerifyPurchaseWithProviderProps
{
    [JsonPropertyName("provider")]
    [JsonConverter(typeof(StrictEnumJsonConverter<PurchaseVerificationProvider, PurchaseVerificationProviderJsonConverter>))]
    public required PurchaseVerificationProvider Provider { get; init; }
    [JsonPropertyName("iapkit")]
    public RequestVerifyPurchaseWithIapkitProps? Iapkit { get; init; }
}

/// <summary>
/// Win-back offer input for iOS 18+ (StoreKit 2)
/// Win-back offers are used to re-engage churned subscribers.
/// The offer is automatically presented via StoreKit Message when eligible,
/// or can be applied programmatically during purchase.
/// </summary>
public sealed record WinBackOfferInputIOS
{
    /// <summary>The win-back offer ID from App Store Connect</summary>
    [JsonPropertyName("offerId")]
    public required string OfferId { get; init; }
}

// ============================================================================
// Root Operations
// ============================================================================

/// <summary>GraphQL root mutation operations.</summary>
public interface MutationResolver
{
    /// <summary>
    /// Acknowledge a non-consumable purchase. Required within 3 days or Google auto-refunds.
    /// See: https://openiap.dev/docs/apis/android/acknowledge-purchase-android
    /// </summary>
    Task<bool> AcknowledgePurchaseAndroidAsync(string purchaseToken);

    /// <summary>
    /// Present the refund request sheet (iOS 15+). See also Features → Refund.
    /// See: https://openiap.dev/docs/apis/ios/begin-refund-request-ios
    /// </summary>
    Task<string?> BeginRefundRequestIOSAsync(string sku);

    /// <summary>
    /// Clear pending transactions in the queue (sandbox helper).
    /// See: https://openiap.dev/docs/apis/ios/clear-transaction-ios
    /// </summary>
    Task<bool> ClearTransactionIOSAsync();

    /// <summary>
    /// Consume a consumable purchase so it can be re-bought.
    /// See: https://openiap.dev/docs/apis/android/consume-purchase-android
    /// </summary>
    Task<bool> ConsumePurchaseAndroidAsync(string purchaseToken);

    /// <summary>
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
    /// </summary>
    Task<BillingProgramReportingDetailsAndroid> CreateBillingProgramReportingDetailsAndroidAsync(BillingProgramAndroid program, DeveloperBillingTypeAndroid? developerBillingType = null);

    /// <summary>
    /// Open the platform&apos;s subscription management UI.
    /// See: https://openiap.dev/docs/apis/deep-link-to-subscriptions
    /// </summary>
    Task<string> DeepLinkToSubscriptionsAsync(DeepLinkOptions? options = null);

    /// <summary>
    /// Close the store connection and release resources.
    /// See: https://openiap.dev/docs/apis/end-connection
    /// </summary>
    Task<bool> EndConnectionAsync();

    /// <summary>
    /// Complete a transaction after server-side verification. Required on Android within 3 days.
    /// See: https://openiap.dev/docs/apis/finish-transaction
    /// </summary>
    Task<string> FinishTransactionAsync(PurchaseInput purchase, bool? isConsumable = null);

    /// <summary>
    /// Initialize the store connection. Call before any IAP API.
    /// See: https://openiap.dev/docs/apis/init-connection
    /// </summary>
    Task<bool> InitConnectionAsync(InitConnectionConfig? config = null);

    /// <summary>
    /// Check whether a billing program (e.g., External Payments) is available for the current user.
    /// Replaces the deprecated isExternalOfferAvailableAsync API.
    /// Introduced in Google Play Billing Library 8.2.0. External Offer and External
    /// Content Link integrations must use 8.2.1+ because 8.2.1 fixes this API.
    /// Returns availability result with isAvailable flag.
    /// For ALTERNATIVE_BILLING_ONLY, connect with that program before checking.
    /// Throws OpenIapError.NotPrepared if billing client not ready.
    /// See: https://openiap.dev/docs/apis/android/is-billing-program-available-android
    /// </summary>
    Task<BillingProgramAvailabilityResultAndroid> IsBillingProgramAvailableAndroidAsync(BillingProgramAndroid program);

    /// <summary>
    /// Launch an external content/offer link from inside the Billing Programs flow (introduced in
    /// Play Billing 8.2.0; External Offer and External Content Link require 8.2.1+),
    /// including developer-rendered Billing Choice external-link flows.
    /// Billing Choice availability: OpenIAP 2.1.0 / openiap-google 2.3.0
    /// (requires Play Billing 9.1.0+).
    /// Replaces the deprecated showExternalOfferInformationDialog API.
    /// Shows Play Store dialog and optionally launches external URL.
    /// Throws OpenIapError.NotPrepared if billing client not ready.
    /// See: https://openiap.dev/docs/apis/android/launch-external-link-android
    /// </summary>
    Task<bool> LaunchExternalLinkAndroidAsync(LaunchExternalLinkParamsAndroid @params);

    /// <summary>
    /// Show the store&apos;s required disclosure, open the external purchase link only
    /// after the user continues, and return the token to report from your server.
    /// The disclosure cannot be skipped. Unavailable and Cancelled are results, not
    /// errors.
    /// Available in Client Protocol 1.5.0 / openiap-apple 4.2.0 / openiap-google 4.2.0
    /// (requires iOS 17.4+ or Play Billing 8.2.1+).
    /// See: https://openiap.dev/docs/apis/open-external-purchase-link
    /// </summary>
    Task<ExternalPurchaseLinkResult> OpenExternalPurchaseLinkAsync(ExternalPurchaseLinkRequest request);

    /// <summary>
    /// Open the platform&apos;s offer/promo code redemption flow.
    /// Resolves the redeemed purchase only when the store reports it synchronously;
    /// every other path resolves null, so reconcile through the purchase listeners.
    /// Throws when a redemption flow exists but cannot be opened.
    /// Available in OpenIAP 3.3.0 / openiap-apple 3.3.0 / openiap-google 3.4.0.
    /// See: https://openiap.dev/docs/apis/open-redeem-offer-code
    /// </summary>
    Task<Purchase?> OpenRedeemOfferCodeAsync();

    /// <summary>
    /// Present an external purchase link, StoreKit External (iOS 16+).
    /// See: https://openiap.dev/docs/apis/ios/present-external-purchase-link-ios
    /// @deprecated Use openExternalPurchaseLink instead. Scheduled for removal in client protocol 3.0.0.
    /// </summary>
    [Obsolete("Use openExternalPurchaseLink instead. Scheduled for removal in client protocol 3.0.0.")]
    Task<ExternalPurchaseLinkResultIOS> PresentExternalPurchaseLinkIOSAsync(string url);

    /// <summary>
    /// Present the external purchase notice sheet (iOS 17.4+).
    /// Uses ExternalPurchase.presentNoticeSheet() which returns a token when the user continues.
    /// Reference: https://developer.apple.com/documentation/storekit/externalpurchase/presentnoticesheet()
    /// See: https://openiap.dev/docs/apis/ios/present-external-purchase-notice-sheet-ios
    /// @deprecated Use openExternalPurchaseLink instead. Scheduled for removal in client protocol 3.0.0.
    /// </summary>
    [Obsolete("Use openExternalPurchaseLink instead. Scheduled for removal in client protocol 3.0.0.")]
    Task<ExternalPurchaseNoticeResultIOS> PresentExternalPurchaseNoticeSheetIOSAsync();

    /// <summary>
    /// Initiate a purchase or subscription flow; rely on events for final state.
    /// Providers emit one canonical purchase-error event before returning or throwing a request failure.
    /// See: https://openiap.dev/docs/apis/request-purchase
    /// </summary>
    Task<RequestPurchaseResult?> RequestPurchaseAsync(RequestPurchaseProps @params);

    /// <summary>
    /// Restore non-consumable and active subscription purchases.
    /// See: https://openiap.dev/docs/apis/restore-purchases
    /// </summary>
    Task<string> RestorePurchasesAsync();

    /// <summary>
    /// Show the Google Play Alternative Billing Only information dialog before each checkout attempt.
    /// Continue only when responseCode is OK (0).
    /// See: https://openiap.dev/docs/features/external-purchase#alternative-billing-only
    /// Available in OpenIAP 1.4.0 / openiap-google 4.1.0.
    /// </summary>
    Task<BillingResultAndroid> ShowAlternativeBillingOnlyInformationDialogAndroidAsync() => Task.FromException<BillingResultAndroid>(new NotSupportedException("showAlternativeBillingOnlyInformationDialogAndroid is not supported by this resolver"));

    /// <summary>
    /// Show Google&apos;s mandatory information dialog before a developer-rendered,
    /// in-app Billing Choice screen.
    /// OpenIAP availability: 2.1.0 / openiap-google 2.3.0 (requires Play Billing 9.1.0+).
    /// Throws OpenIapError.NotPrepared if billing client not ready.
    /// See: https://openiap.dev/docs/apis/android/show-billing-program-information-dialog-android
    /// </summary>
    Task<BillingResultAndroid> ShowBillingProgramInformationDialogAndroidAsync(BillingProgramInformationDialogParamsAndroid @params);

    /// <summary>
    /// Present the disclosure sheet required before linking out via ExternalPurchaseCustomLink (iOS 18.1+).
    /// Call this after a deliberate customer interaction before linking out to external purchases.
    /// Reference: https://developer.apple.com/documentation/storekit/externalpurchasecustomlink/shownotice(type:)
    /// See: https://openiap.dev/docs/apis/ios/show-external-purchase-custom-link-notice-ios
    /// Parameter noticeType: Notice type determining the style of disclosure
    /// </summary>
    Task<ExternalPurchaseCustomLinkNoticeResultIOS> ShowExternalPurchaseCustomLinkNoticeIOSAsync(ExternalPurchaseCustomLinkNoticeTypeIOS noticeType);

    /// <summary>
    /// Overlay Play billing in-app messages, such as payment issues or subscription price-change confirmations.
    /// OpenIAP availability: 2.1.0 / openiap-google 2.3.0
    /// (upstream API available since Play Billing 4.1.0).
    /// Returns a response code and, when the subscription status changes, the related purchase token.
    /// Throws OpenIapError.NotPrepared if billing client not ready.
    /// See: https://openiap.dev/docs/apis/android/show-in-app-messages-android
    /// </summary>
    Task<InAppMessageResultAndroid> ShowInAppMessagesAndroidAsync(InAppMessageParamsAndroid? @params = null);

    /// <summary>
    /// Present the manage-subscriptions sheet and return changed purchases (iOS 15+).
    /// See: https://openiap.dev/docs/apis/ios/show-manage-subscriptions-ios
    /// </summary>
    Task<IReadOnlyList<PurchaseIOS>> ShowManageSubscriptionsIOSAsync();

    /// <summary>
    /// Force sync transactions with the App Store (iOS 15+).
    /// See: https://openiap.dev/docs/apis/ios/sync-ios
    /// </summary>
    Task<bool> SyncIOSAsync();

    /// <summary>
    /// Verify a purchase against your own backend. Every VerifyPurchaseResult
    /// variant exposes isValid, so entitlement can be gated without inspecting the
    /// concrete type. Variants add their own metadata on top: IOS carries
    /// receipt/JWS fields, Android carries Play Store receipt fields, and Horizon
    /// carries grantTime.
    /// See: https://openiap.dev/docs/features/validation#verify-purchase
    /// </summary>
    Task<VerifyPurchaseResult> VerifyPurchaseAsync(VerifyPurchaseProps options);

    /// <summary>
    /// Verify via a managed provider without standing up your own server. The
    /// PurchaseVerificationProvider enum currently exposes only IAPKit; platform
    /// availability may differ by implementation.
    /// See: https://openiap.dev/docs/features/validation#verify-purchase-with-provider
    /// </summary>
    Task<VerifyPurchaseWithProviderResult> VerifyPurchaseWithProviderAsync(VerifyPurchaseWithProviderProps options);
}

/// <summary>GraphQL root query operations.</summary>
public interface QueryResolver
{
    /// <summary>
    /// Whether this device allows purchases (StoreKit AppStore.canMakePayments).
    /// False while Screen Time or MDM blocks purchases; requestPurchase then
    /// rejects with iap-not-available. Reads the current value on every call and
    /// needs no connection, so check it before showing purchase UI.
    /// Available in Client Protocol 1.8.0 / openiap-apple 4.5.0.
    /// Reference: https://developer.apple.com/documentation/storekit/appstore/canmakepayments
    /// See: https://openiap.dev/docs/apis/ios/can-make-payments-ios
    /// </summary>
    Task<bool> CanMakePaymentsIOSAsync() => Task.FromException<bool>(new NotSupportedException("canMakePaymentsIOS is not supported by this resolver"));

    /// <summary>
    /// Check eligibility for the external purchase notice sheet (iOS 17.4+).
    /// Uses ExternalPurchase.canPresent.
    /// See: https://openiap.dev/docs/apis/ios/can-present-external-purchase-notice-ios
    /// @deprecated Use isExternalPurchaseLinkAvailable instead. Scheduled for removal in client protocol 3.0.0.
    /// </summary>
    [Obsolete("Use isExternalPurchaseLinkAvailable instead. Scheduled for removal in client protocol 3.0.0.")]
    Task<bool> CanPresentExternalPurchaseNoticeIOSAsync();

    /// <summary>
    /// Get the user&apos;s current entitlement for a product, using StoreKit 2 (iOS 15+).
    /// See: https://openiap.dev/docs/apis/ios/current-entitlement-ios
    /// </summary>
    Task<PurchaseIOS?> CurrentEntitlementIOSAsync(string sku);

    /// <summary>
    /// Fetch products or subscriptions from the store.
    /// See: https://openiap.dev/docs/apis/fetch-products
    /// </summary>
    Task<FetchProductsResult> FetchProductsAsync(ProductRequest @params);

    /// <summary>
    /// Get details of all currently active subscriptions (filters by subscriptionIds when provided).
    /// See: https://openiap.dev/docs/apis/get-active-subscriptions
    /// </summary>
    Task<IReadOnlyList<ActiveSubscription>> GetActiveSubscriptionsAsync(IReadOnlyList<string>? subscriptionIds = null);

    /// <summary>
    /// List every StoreKit transaction (finished + unfinished) for the current user.
    /// Requires the SKIncludeConsumableInAppPurchaseHistory Info.plist key in the host app
    /// for finished consumables to be included (iOS 18+).
    /// Unlike getAvailablePurchases, always returns the iOS-specific PurchaseIOS shape.
    /// See: https://openiap.dev/docs/apis/ios/get-all-transactions-ios
    /// </summary>
    Task<IReadOnlyList<PurchaseIOS>> GetAllTransactionsIOSAsync();

    /// <summary>
    /// Fetch the app transaction (iOS 16+).
    /// See: https://openiap.dev/docs/apis/ios/get-app-transaction-ios
    /// </summary>
    Task<AppTransaction?> GetAppTransactionIOSAsync();

    /// <summary>
    /// List active purchases for the current user.
    /// See: https://openiap.dev/docs/apis/get-available-purchases
    /// </summary>
    Task<IReadOnlyList<Purchase>> GetAvailablePurchasesAsync(PurchaseOptions? options = null);

    /// <summary>
    /// Fetch Play Billing assets and loyalty text for developer-rendered Billing Choice screens.
    /// OpenIAP availability: 2.1.0 / openiap-google 2.3.0 (requires Play Billing 9.1.0+).
    /// Throws OpenIapError.NotPrepared if billing client is not ready.
    /// See: https://openiap.dev/docs/apis/android/get-billing-choice-info-android
    /// </summary>
    Task<BillingChoiceInfoAndroid> GetBillingChoiceInfoAndroidAsync(GetBillingChoiceInfoParamsAndroid @params);

    /// <summary>
    /// Fetch a token for Apple&apos;s External Purchase Server reporting API (iOS 18.1+).
    /// Use this token to report transactions made through ExternalPurchaseCustomLink.
    /// Reference: https://developer.apple.com/documentation/storekit/externalpurchasecustomlink/token(for:)
    /// See: https://openiap.dev/docs/apis/ios/get-external-purchase-custom-link-token-ios
    /// Parameter tokenType: Use acquisition and services for the EU flow, or in-app and link-out for Japan (iOS 26.4+) and Brazil (iOS 26.5+).
    /// </summary>
    Task<ExternalPurchaseCustomLinkTokenResultIOS> GetExternalPurchaseCustomLinkTokenIOSAsync(ExternalPurchaseCustomLinkTokenTypeIOS tokenType);

    /// <summary>
    /// List unfinished StoreKit transactions in the queue.
    /// See: https://openiap.dev/docs/apis/ios/get-pending-transactions-ios
    /// </summary>
    Task<IReadOnlyList<PurchaseIOS>> GetPendingTransactionsIOSAsync();

    /// <summary>
    /// Read the App Store-promoted product, if any (iOS 15+).
    /// OpenIAP consumes PurchaseIntent.intents on iOS 16.4+ and uses the
    /// StoreKit 1 observer only on iOS 15–16.3. When PurchaseIntent carries an
    /// externally redeemed win-back offer, OpenIAP preserves it for the next
    /// matching requestPurchase unless the caller supplies an explicit win-back or
    /// promotional offer.
    /// See: https://openiap.dev/docs/apis/ios/get-promoted-product-ios
    /// </summary>
    Task<ProductIOS?> GetPromotedProductIOSAsync();

    /// <summary>
    /// Get base64-encoded receipt data (legacy validation).
    /// See: https://openiap.dev/docs/apis/ios/get-receipt-data-ios
    /// </summary>
    Task<string?> GetReceiptDataIOSAsync();

    /// <summary>
    /// Return the store-authoritative country code: ISO 3166-1 alpha-3 on Apple
    /// platforms and alpha-2 on Android. The operation fails when the store cannot
    /// provide a value; implementations must not synthesize a locale fallback.
    /// See: https://openiap.dev/docs/apis/get-storefront
    /// </summary>
    Task<string> GetStorefrontAsync();

    /// <summary>
    /// Return the JWS string for a transaction (StoreKit 2).
    /// See: https://openiap.dev/docs/apis/ios/get-transaction-jws-ios
    /// </summary>
    Task<string?> GetTransactionJwsIOSAsync(string sku);

    /// <summary>
    /// Check whether the user has any active subscription.
    /// See: https://openiap.dev/docs/apis/has-active-subscriptions
    /// </summary>
    Task<bool> HasActiveSubscriptionsAsync(IReadOnlyList<string>? subscriptionIds = null);

    /// <summary>
    /// Check eligibility for the custom-link variant of external purchase (iOS 18.1+).
    /// Returns true if the app can use custom external purchase links.
    /// Reference: https://developer.apple.com/documentation/storekit/externalpurchasecustomlink/iseligible
    /// See: https://openiap.dev/docs/apis/ios/is-eligible-for-external-purchase-custom-link-ios
    /// @deprecated Use isExternalPurchaseLinkAvailable instead. Scheduled for removal in client protocol 3.0.0.
    /// </summary>
    [Obsolete("Use isExternalPurchaseLinkAvailable instead. Scheduled for removal in client protocol 3.0.0.")]
    Task<bool> IsEligibleForExternalPurchaseCustomLinkIOSAsync();

    /// <summary>
    /// Check intro-offer eligibility for a subscription group.
    /// See: https://openiap.dev/docs/apis/ios/is-eligible-for-intro-offer-ios
    /// </summary>
    Task<bool> IsEligibleForIntroOfferIOSAsync(string groupId);

    /// <summary>
    /// Whether this device and storefront may link out to an external purchase
    /// with openExternalPurchaseLink. Returns false instead of throwing when the
    /// store program is not enabled or the user is not eligible.
    /// Available in Client Protocol 1.5.0 / openiap-apple 4.2.0 / openiap-google 4.2.0
    /// (requires iOS 17.4+ or Play Billing 8.2.1+).
    /// See: https://openiap.dev/docs/apis/is-external-purchase-link-available
    /// </summary>
    Task<bool> IsExternalPurchaseLinkAvailableAsync();

    /// <summary>
    /// Check whether a transaction&apos;s JWS verification passed (StoreKit 2).
    /// See: https://openiap.dev/docs/apis/ios/is-transaction-verified-ios
    /// </summary>
    Task<bool> IsTransactionVerifiedIOSAsync(string sku);

    /// <summary>
    /// Get the latest verified transaction for a product, using StoreKit 2.
    /// See: https://openiap.dev/docs/apis/ios/latest-transaction-ios
    /// </summary>
    Task<PurchaseIOS?> LatestTransactionIOSAsync(string sku);

    /// <summary>
    /// Get subscription status objects from StoreKit 2 (iOS 15+).
    /// See: https://openiap.dev/docs/apis/ios/subscription-status-ios
    /// </summary>
    Task<IReadOnlyList<SubscriptionStatusIOS>> SubscriptionStatusIOSAsync(string sku);

    /// <summary>
    /// Verify app acquisition independently of in-app purchases.
    /// An integrity token requires backend verification; it is not a license verdict.
    /// Available in Client Protocol 1.0.1 / openiap-apple 4.0.1 / openiap-google 4.0.1.
    /// See: https://openiap.dev/docs/apis/verify-app-ownership
    /// </summary>
    Task<AppOwnershipVerificationResult> VerifyAppOwnershipAsync(VerifyAppOwnershipProps? options = null) => Task.FromException<AppOwnershipVerificationResult>(new NotSupportedException("verifyAppOwnership is not supported by this resolver"));
}

/// <summary>GraphQL root subscription operations.</summary>
public interface SubscriptionResolver
{
    /// <summary>
    /// Fires when a user selects developer billing in an External Payments or
    /// Billing Choice flow (Android only). The payload can contain an external
    /// transaction token, link URI, original transaction ID, and selected products.
    /// Billing Choice payload fields are available in OpenIAP 2.1.0 /
    /// openiap-google 2.3.0 (requires Play Billing 9.1.0+).
    /// </summary>
    Task<DeveloperProvidedBillingDetailsAndroid> DeveloperProvidedBillingAndroidAsync();

    /// <summary>
    /// Fires when the App Store surfaces a promoted product (iOS only).
    /// A win-back offer attached to PurchaseIntent is preserved for the next
    /// matching requestPurchase unless the caller supplies an explicit win-back or
    /// promotional offer.
    /// </summary>
    Task<string> PromotedProductIOSAsync();

    /// <summary>Fires when a purchase fails or is cancelled</summary>
    Task<PurchaseError> PurchaseErrorAsync();

    /// <summary>
    /// Fires when a purchase completes successfully or a pending purchase resolves
    /// Options can opt iOS listeners into duplicate StoreKit transaction replays
    /// for diagnostics; default listeners receive one event per transaction ID
    /// during a single connection session.
    /// </summary>
    Task<Purchase> PurchaseUpdatedAsync(PurchaseUpdatedListenerOptions? options = null);

    /// <summary>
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
    /// </summary>
    Task<Purchase> SubscriptionBillingIssueAsync();

    /// <summary>
    /// Fires when a user selects alternative billing in the User Choice Billing dialog (Android only)
    /// Only triggered when the user selects alternative billing instead of Google Play billing
    /// </summary>
    Task<UserChoiceBillingDetails> UserChoiceBillingAndroidAsync();
}
