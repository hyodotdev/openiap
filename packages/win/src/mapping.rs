//! Store-independent mapping, so it is unit-tested without a Store license or Windows.

use std::fmt;

/// The Microsoft Store's `storeId` in the Client Protocol store registry; an add-on's own Store ID is `store_id` below.
pub const STORE_ID: &str = "microsoft";

/// The package is not associated with a Partner Center app (`StoreContext` ExtendedError).
pub const E_STORE_NOT_ASSOCIATED: i32 = 0x803F_6107_u32 as i32;

/// Subset of the Client Protocol `ErrorCode`, matching the TypeScript `PurchaseErrorCode`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ErrorCode {
    UserCancelled,
    AlreadyOwned,
    ItemUnavailable,
    ItemNotOwned,
    PurchaseInProgress,
    NetworkError,
    ServiceError,
    DeveloperError,
    FeatureNotSupported,
}

impl ErrorCode {
    /// The Client Protocol's wire value.
    pub fn as_str(self) -> &'static str {
        match self {
            ErrorCode::UserCancelled => "user-cancelled",
            ErrorCode::AlreadyOwned => "already-owned",
            ErrorCode::ItemUnavailable => "item-unavailable",
            ErrorCode::ItemNotOwned => "item-not-owned",
            ErrorCode::PurchaseInProgress => "purchase-in-progress",
            ErrorCode::NetworkError => "network-error",
            ErrorCode::ServiceError => "service-error",
            ErrorCode::DeveloperError => "developer-error",
            ErrorCode::FeatureNotSupported => "feature-not-supported",
        }
    }
}

/// `message` is plain text without the code or HRESULT; `Display` adds both for logs.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PurchaseError {
    pub code: ErrorCode,
    pub message: String,
    /// The Store's ExtendedError or WinRT HRESULT, when one exists.
    pub hresult: Option<i32>,
}

impl PurchaseError {
    pub fn developer(message: impl Into<String>) -> Self {
        Self {
            code: ErrorCode::DeveloperError,
            message: message.into(),
            hresult: None,
        }
    }
}

impl fmt::Display for PurchaseError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}: {}", self.code.as_str(), self.message)?;
        if let Some(hresult) = self.hresult {
            write!(f, " (0x{:08X})", hresult as u32)?;
        }
        Ok(())
    }
}

/// Terminal values of the TypeScript `PurchaseAttemptStatus`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PurchaseStatus {
    Succeeded,
    Cancelled,
    Failed,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PurchaseResult {
    pub status: PurchaseStatus,
    pub error: Option<PurchaseError>,
}

/// The shared product kinds, matching the TypeScript `ProductKind` in `core/example-flows.ts`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ProductKind {
    Consumable,
    NonConsumable,
    Subscription,
}

impl ProductKind {
    pub fn as_str(self) -> &'static str {
        match self {
            ProductKind::Consumable => "consumable",
            ProductKind::NonConsumable => "non-consumable",
            ProductKind::Subscription => "subscription",
        }
    }
}

/// An add-on; `id` is its product ID (`InAppOfferToken`), `store_id` the Store ID used for calls.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Product {
    pub id: String,
    pub store_id: String,
    pub title: String,
    pub description: String,
    pub display_price: String,
    pub currency: String,
    pub kind: ProductKind,
    /// Consumables only.
    pub consumable_managed_by: Option<ConsumableManager>,
    /// Subscriptions only.
    pub subscription_period: Option<BillingPeriod>,
}

/// Who tracks a consumable's balance: the Store (`Consumable`) or the developer (`UnmanagedConsumable`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ConsumableManager {
    Store,
    Developer,
}

impl ConsumableManager {
    pub fn as_str(self) -> &'static str {
        match self {
            ConsumableManager::Store => "store",
            ConsumableManager::Developer => "developer",
        }
    }
}

/// Maps `StoreProduct.ProductKind` to the consumable's manager; None for non-consumables.
pub fn map_consumable_manager(product_kind: &str) -> Option<ConsumableManager> {
    match product_kind {
        "Consumable" => Some(ConsumableManager::Store),
        "UnmanagedConsumable" => Some(ConsumableManager::Developer),
        _ => None,
    }
}

/// A consumable the signed-in Store account owns but the app has not fulfilled yet.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct UnfulfilledConsumable {
    /// `InAppOfferToken`.
    pub product_id: String,
    /// The 12-character product Store ID.
    pub store_id: String,
    pub quantity: u32,
}

/// Drops a `/SKU` suffix: `9NBLGGH4R315/0010` becomes `9NBLGGH4R315`.
pub fn product_store_id(id: &str) -> &str {
    id.trim().split('/').next().unwrap_or_default().trim()
}

/// The product Store ID a purchase or fulfillment call takes: a blank one, or a bare `/SKU`, is a developer error.
pub fn require_store_id(id: &str) -> Result<&str, PurchaseError> {
    let id = product_store_id(require_text("store_id", id)?);
    if id.is_empty() {
        return Err(PurchaseError::developer(
            "store_id must be a product Store ID like 9NBLGGH4R315",
        ));
    }
    Ok(id)
}

/// Comma-separated Store IDs (e.g. `OPENIAP_MS_STORE_IDS`), SKU suffixes dropped, blanks and duplicates removed.
pub fn parse_store_ids(list: &str) -> Vec<String> {
    let mut ids: Vec<String> = Vec::new();
    for id in list.split(',').map(product_store_id) {
        if !id.is_empty() && !ids.iter().any(|known| known.eq_ignore_ascii_case(id)) {
            ids.push(id.to_owned());
        }
    }
    ids
}

/// Requested Store IDs the Store returned no product for (unpublished, another app's, or mistyped).
pub fn missing_store_ids(requested: &[String], products: &[Product]) -> Vec<String> {
    requested
        .iter()
        .filter(|id| {
            !products
                .iter()
                .any(|product| product.store_id.eq_ignore_ascii_case(id))
        })
        .cloned()
        .collect()
}

/// A GUID in `xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx` form (braces allowed) as its 128-bit value; nil is refused.
pub fn parse_guid(text: &str) -> Option<u128> {
    let text = text.trim();
    let text = text
        .strip_prefix('{')
        .and_then(|inner| inner.strip_suffix('}'))
        .unwrap_or(text);
    let groups: Vec<&str> = text.split('-').collect();
    let lengths = [8, 4, 4, 4, 12];
    if groups.len() != lengths.len()
        || groups
            .iter()
            .zip(lengths)
            .any(|(group, length)| group.len() != length)
    {
        return None;
    }
    let hex = groups.concat();
    if !hex.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return None;
    }
    u128::from_str_radix(&hex, 16)
        .ok()
        .filter(|value| *value != 0)
}

/// Refuses a blank argument the Store would otherwise answer with E_INVALIDARG or an empty result.
pub fn require_text<'a>(name: &str, value: &'a str) -> Result<&'a str, PurchaseError> {
    if value.trim().is_empty() {
        Err(PurchaseError::developer(format!(
            "{name} must not be empty"
        )))
    } else {
        Ok(value)
    }
}

/// The Client Protocol `SubscriptionPeriodUnit`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PeriodUnit {
    Day,
    Week,
    Month,
    Year,
    Unknown,
}

impl PeriodUnit {
    /// The Client Protocol's wire value.
    pub fn as_str(self) -> &'static str {
        match self {
            PeriodUnit::Day => "day",
            PeriodUnit::Week => "week",
            PeriodUnit::Month => "month",
            PeriodUnit::Year => "year",
            PeriodUnit::Unknown => "unknown",
        }
    }
}

/// The Client Protocol `SubscriptionPeriod`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct BillingPeriod {
    pub unit: PeriodUnit,
    pub value: u32,
}

/// Store license of the signed-in Microsoft account; not an app-account entitlement until a server verifies and links it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct StoreOwnership {
    pub product_id: String,
    pub store_id: String,
    pub is_active: bool,
    /// Unix epoch ms; None for a license that never expires (durables).
    pub expires_at: Option<i64>,
}

/// Maps `StoreProduct.ProductKind` plus whether any SKU is a subscription.
pub fn map_kind(product_kind: &str, is_subscription: bool) -> ProductKind {
    match product_kind {
        "Consumable" | "UnmanagedConsumable" => ProductKind::Consumable,
        _ if is_subscription => ProductKind::Subscription,
        _ => ProductKind::NonConsumable,
    }
}

/// `Windows.Services.Store.StoreDurationUnit` values.
pub mod store_duration_unit {
    pub const MINUTE: i32 = 0;
    pub const HOUR: i32 = 1;
    pub const DAY: i32 = 2;
    pub const WEEK: i32 = 3;
    pub const MONTH: i32 = 4;
    pub const YEAR: i32 = 5;
}

/// A subscription SKU's billing period; the protocol has no unit shorter than a day.
pub fn map_period(count: u32, unit: i32) -> BillingPeriod {
    use store_duration_unit::*;
    let unit = match unit {
        DAY => PeriodUnit::Day,
        WEEK => PeriodUnit::Week,
        MONTH => PeriodUnit::Month,
        YEAR => PeriodUnit::Year,
        _ => PeriodUnit::Unknown,
    };
    BillingPeriod { unit, value: count }
}

/// 100 ns ticks between 1601-01-01 (Windows `DateTime`) and 1970-01-01.
const UNIX_EPOCH_TICKS: i64 = 116_444_736_000_000_000;
/// 9000-01-01. Licenses that never expire report a date near the year 10000; anything from here on counts as none.
const NEVER_TICKS: i64 = 2_218_453_920_000_000_000 + UNIX_EPOCH_TICKS;

/// `DateTime.UniversalTime` to Unix epoch ms; None for "never expires".
pub fn expiry_ms(universal_time: i64) -> Option<i64> {
    (universal_time < NEVER_TICKS).then(|| universal_time.saturating_sub(UNIX_EPOCH_TICKS) / 10_000)
}

/// `Windows.Services.Store.StoreConsumableStatus` values (the API spells the second one InsufficentQuantity).
pub mod store_consumable_status {
    pub const SUCCEEDED: i32 = 0;
    pub const INSUFFICIENT_QUANTITY: i32 = 1;
    pub const NETWORK_ERROR: i32 = 2;
    pub const SERVER_ERROR: i32 = 3;
}

/// Maps a `StoreConsumableResult` from `ReportConsumableFulfillmentAsync` (finishTransaction for a consumable).
pub fn map_fulfillment(status: i32, extended_error: i32) -> Result<(), PurchaseError> {
    use store_consumable_status::*;
    if extended_error == E_STORE_NOT_ASSOCIATED {
        return Err(map_hresult(extended_error));
    }
    let hresult = (extended_error != 0).then_some(extended_error);
    let error = |code: ErrorCode, message: &str| PurchaseError {
        code,
        message: message.to_owned(),
        hresult,
    };
    match status {
        SUCCEEDED => Ok(()),
        INSUFFICIENT_QUANTITY => Err(error(
            ErrorCode::ItemNotOwned,
            "the Store has no unfulfilled quantity of this consumable",
        )),
        NETWORK_ERROR => Err(error(
            ErrorCode::NetworkError,
            "the Store could not be reached",
        )),
        SERVER_ERROR => Err(error(
            ErrorCode::ServiceError,
            "the Store server returned an error",
        )),
        other => Err(error(
            ErrorCode::ServiceError,
            &format!("unknown StoreConsumableStatus {other}"),
        )),
    }
}

/// Maps a `StoreConsumableResult` from `GetConsumableBalanceRemainingAsync` to the unfulfilled quantity.
pub fn map_balance(status: i32, balance: u32, extended_error: i32) -> Result<u32, PurchaseError> {
    match status {
        store_consumable_status::SUCCEEDED if extended_error == 0 => Ok(balance),
        store_consumable_status::INSUFFICIENT_QUANTITY => Ok(0),
        _ => map_fulfillment(status, extended_error).map(|()| balance),
    }
}

/// `Windows.Services.Store.StorePurchaseStatus` values, mirrored so tests need no WinRT.
pub mod store_purchase_status {
    pub const SUCCEEDED: i32 = 0;
    pub const ALREADY_PURCHASED: i32 = 1;
    pub const NOT_PURCHASED: i32 = 2;
    pub const NETWORK_ERROR: i32 = 3;
    pub const SERVER_ERROR: i32 = 4;
}

/// Maps a `StorePurchaseResult` (status + ExtendedError) to the shared purchase result.
pub fn map_purchase(status: i32, extended_error: i32) -> PurchaseResult {
    use store_purchase_status::*;
    let failed = |error: PurchaseError| PurchaseResult {
        status: PurchaseStatus::Failed,
        error: Some(error),
    };
    if extended_error == E_STORE_NOT_ASSOCIATED {
        return failed(map_hresult(extended_error));
    }
    let hresult = (extended_error != 0).then_some(extended_error);
    let error = |code: ErrorCode, message: &str| PurchaseError {
        code,
        message: message.to_owned(),
        hresult,
    };
    match status {
        SUCCEEDED => PurchaseResult {
            status: PurchaseStatus::Succeeded,
            error: None,
        },
        ALREADY_PURCHASED => failed(error(
            ErrorCode::AlreadyOwned,
            "the Store account already owns this add-on",
        )),
        // NotPurchased also covers dialog failures; only a clean result is a user cancel.
        NOT_PURCHASED if hresult.is_none() => PurchaseResult {
            status: PurchaseStatus::Cancelled,
            error: Some(error(
                ErrorCode::UserCancelled,
                "the purchase was not completed",
            )),
        },
        NOT_PURCHASED => failed(map_hresult(extended_error)),
        NETWORK_ERROR => failed(error(
            ErrorCode::NetworkError,
            "the Store could not be reached",
        )),
        SERVER_ERROR => failed(error(
            ErrorCode::ServiceError,
            "the Store server returned an error",
        )),
        other => failed(error(
            ErrorCode::ServiceError,
            &format!("unknown StorePurchaseStatus {other}"),
        )),
    }
}

/// ERROR_NETWORK_UNREACHABLE as an HRESULT.
const E_NETWORK_UNREACHABLE: i32 = 0x8007_04CF_u32 as i32;

/// WinINet and WinHTTP errors (12000-12999 as HRESULTs, 0x80072Exx-0x80072Fxx) and an unreachable network.
pub fn is_network_hresult(hresult: i32) -> bool {
    hresult == E_NETWORK_UNREACHABLE || (0x8007_2E00..=0x8007_2FFF).contains(&(hresult as u32))
}

/// Maps a WinRT failure or Store ExtendedError HRESULT to a shared error.
pub fn map_hresult(hresult: i32) -> PurchaseError {
    let (code, message) = match hresult {
        E_STORE_NOT_ASSOCIATED => (
            ErrorCode::DeveloperError,
            "this package is not associated with a Partner Center app: check that its identity values match the reserved app; a purchase also needs the Store build installed once, which gives the account its license",
        ),
        _ if is_network_hresult(hresult) => (ErrorCode::NetworkError, "the Store could not be reached"),
        _ => (ErrorCode::ServiceError, "the Store call failed"),
    };
    PurchaseError {
        code,
        message: message.to_owned(),
        hresult: Some(hresult),
    }
}

#[cfg(test)]
mod tests {
    use super::store_purchase_status::*;
    use super::*;

    #[test]
    fn succeeded_is_a_purchase() {
        assert_eq!(
            map_purchase(SUCCEEDED, 0),
            PurchaseResult {
                status: PurchaseStatus::Succeeded,
                error: None
            }
        );
    }

    #[test]
    fn already_purchased_is_already_owned() {
        let result = map_purchase(ALREADY_PURCHASED, 0);
        assert_eq!(result.status, PurchaseStatus::Failed);
        assert_eq!(result.error.unwrap().code, ErrorCode::AlreadyOwned);
    }

    #[test]
    fn clean_not_purchased_is_a_user_cancel() {
        let result = map_purchase(NOT_PURCHASED, 0);
        assert_eq!(result.status, PurchaseStatus::Cancelled);
        assert_eq!(result.error.unwrap().code, ErrorCode::UserCancelled);
    }

    #[test]
    fn not_purchased_with_an_extended_error_is_a_failure() {
        let result = map_purchase(NOT_PURCHASED, 0x8000_4005_u32 as i32);
        assert_eq!(result.status, PurchaseStatus::Failed);
        let error = result.error.unwrap();
        assert_eq!(error.code, ErrorCode::ServiceError);
        assert_eq!(error.hresult, Some(0x8000_4005_u32 as i32));
    }

    #[test]
    fn network_and_server_errors_keep_their_meaning() {
        assert_eq!(
            map_purchase(NETWORK_ERROR, 0).error.unwrap().code,
            ErrorCode::NetworkError
        );
        assert_eq!(
            map_purchase(SERVER_ERROR, 0).error.unwrap().code,
            ErrorCode::ServiceError
        );
    }

    #[test]
    fn unassociated_app_is_a_developer_error_whatever_the_status() {
        for status in [SUCCEEDED, NOT_PURCHASED, SERVER_ERROR] {
            let result = map_purchase(status, E_STORE_NOT_ASSOCIATED);
            assert_eq!(result.status, PurchaseStatus::Failed);
            let error = result.error.unwrap();
            assert_eq!(error.code, ErrorCode::DeveloperError);
            assert_eq!(error.hresult, Some(E_STORE_NOT_ASSOCIATED));
            assert!(error.to_string().contains("0x803F6107"));
        }
    }

    #[test]
    fn other_hresults_are_service_errors_that_keep_the_code() {
        let error = map_hresult(0x8007_0005_u32 as i32);
        assert_eq!(error.code, ErrorCode::ServiceError);
        assert_eq!(error.hresult, Some(0x8007_0005_u32 as i32));
        assert!(error.to_string().contains("0x80070005"));
    }

    #[test]
    fn network_hresults_are_network_errors() {
        for hresult in [
            0x8007_2EE7_u32,
            0x8007_2EFD,
            0x8007_2EE2,
            0x8007_04CF,
            0x8007_2E00,
            0x8007_2FFF,
        ] {
            let error = map_hresult(hresult as i32);
            assert_eq!(error.code, ErrorCode::NetworkError, "0x{hresult:08X}");
            assert_eq!(error.hresult, Some(hresult as i32));
        }
        for hresult in [0x8007_2DFF_u32, 0x8007_3000, 0x8007_0005] {
            assert_eq!(map_hresult(hresult as i32).code, ErrorCode::ServiceError);
        }
    }

    #[test]
    fn messages_carry_neither_the_code_nor_the_hresult() {
        let error = map_hresult(E_STORE_NOT_ASSOCIATED);
        assert!(!error.message.contains("developer-error"));
        assert!(!error.message.contains("0x"));
        assert_eq!(
            error.to_string(),
            format!("developer-error: {} (0x803F6107)", error.message)
        );
        assert_eq!(
            ErrorCode::PurchaseInProgress.as_str(),
            "purchase-in-progress"
        );
    }

    #[test]
    fn consumables_name_their_manager() {
        assert_eq!(
            map_consumable_manager("Consumable"),
            Some(ConsumableManager::Store)
        );
        assert_eq!(
            map_consumable_manager("UnmanagedConsumable"),
            Some(ConsumableManager::Developer)
        );
        assert_eq!(map_consumable_manager("Durable"), None);
        assert_eq!(ConsumableManager::Developer.as_str(), "developer");
    }

    #[test]
    fn store_ids_drop_sku_suffixes_blanks_and_duplicates() {
        assert_eq!(product_store_id(" 9NBLGGH4R315/0010 "), "9NBLGGH4R315");
        assert_eq!(product_store_id("9NBLGGH4R315"), "9NBLGGH4R315");
        assert_eq!(
            parse_store_ids("9NBLGGH4R315/0010, ,9NBLGGH4R315,9P1234567890/0011,"),
            vec!["9NBLGGH4R315".to_owned(), "9P1234567890".to_owned()]
        );
        assert!(parse_store_ids("").is_empty());
    }

    #[test]
    fn a_purchase_needs_a_product_store_id() {
        assert_eq!(require_store_id(" 9NBLGGH4R315/0010 "), Ok("9NBLGGH4R315"));
        assert_eq!(require_store_id("9NBLGGH4R315"), Ok("9NBLGGH4R315"));
        for bad in ["", "  ", "/0010", " / "] {
            assert_eq!(
                require_store_id(bad).unwrap_err().code,
                ErrorCode::DeveloperError,
                "{bad:?}"
            );
        }
    }

    #[test]
    fn the_unassociated_message_names_both_things_to_check() {
        let message = map_hresult(E_STORE_NOT_ASSOCIATED).message;
        assert!(message.contains("identity values"), "{message}");
        assert!(message.contains("installed once"), "{message}");
    }

    #[test]
    fn missing_store_ids_are_the_ones_the_store_did_not_return() {
        let product = |store_id: &str| Product {
            id: "coins".into(),
            store_id: store_id.into(),
            title: String::new(),
            description: String::new(),
            display_price: String::new(),
            currency: String::new(),
            kind: ProductKind::Consumable,
            consumable_managed_by: Some(ConsumableManager::Developer),
            subscription_period: None,
        };
        let requested = vec!["9NBLGGH4R315".to_owned(), "9P1234567890".to_owned()];
        assert_eq!(
            missing_store_ids(&requested, &[product("9nblggh4r315")]),
            vec!["9P1234567890".to_owned()]
        );
    }

    #[test]
    fn guids_parse_in_text_form_only() {
        let value = 0x0123_4567_89AB_CDEF_0123_4567_89AB_CDEF_u128;
        assert_eq!(
            parse_guid("01234567-89ab-cdef-0123-456789ABCDEF"),
            Some(value)
        );
        assert_eq!(
            parse_guid("{01234567-89AB-CDEF-0123-456789ABCDEF}"),
            Some(value)
        );
        for bad in [
            "",
            "0123456789abcdef0123456789abcdef",
            "01234567-89ab-cdef-0123-456789abcde",
            "0123456g-89ab-cdef-0123-456789abcdef",
            "+1234567-89ab-cdef-0123-456789abcdef",
            "00000000-0000-0000-0000-000000000000",
        ] {
            assert_eq!(parse_guid(bad), None, "{bad}");
        }
    }

    #[test]
    fn blank_text_is_a_developer_error() {
        assert_eq!(
            require_text("collections_ticket", " ").unwrap_err().code,
            ErrorCode::DeveloperError
        );
        assert_eq!(require_text("collections_ticket", "t"), Ok("t"));
    }

    #[test]
    fn balances_map_to_unfulfilled_quantities() {
        use super::store_consumable_status::*;
        assert_eq!(map_balance(SUCCEEDED, 3, 0), Ok(3));
        assert_eq!(map_balance(INSUFFICIENT_QUANTITY, 0, 0), Ok(0));
        assert_eq!(
            map_balance(NETWORK_ERROR, 0, 0).unwrap_err().code,
            ErrorCode::NetworkError
        );
        assert_eq!(
            map_balance(SUCCEEDED, 0, E_STORE_NOT_ASSOCIATED)
                .unwrap_err()
                .code,
            ErrorCode::DeveloperError
        );
    }

    #[test]
    fn product_kinds_follow_the_store_kind_and_subscription_skus() {
        assert_eq!(map_kind("Consumable", false), ProductKind::Consumable);
        assert_eq!(
            map_kind("UnmanagedConsumable", false),
            ProductKind::Consumable
        );
        assert_eq!(map_kind("Durable", false), ProductKind::NonConsumable);
        assert_eq!(map_kind("Durable", true), ProductKind::Subscription);
        assert_eq!(ProductKind::Subscription.as_str(), "subscription");
    }

    #[test]
    fn billing_periods_use_the_protocol_units() {
        use super::store_duration_unit::*;
        let period = |unit, value| BillingPeriod { unit, value };
        assert_eq!(map_period(1, MONTH), period(PeriodUnit::Month, 1));
        assert_eq!(map_period(1, YEAR), period(PeriodUnit::Year, 1));
        assert_eq!(map_period(3, MONTH), period(PeriodUnit::Month, 3));
        assert_eq!(map_period(1, WEEK), period(PeriodUnit::Week, 1));
        assert_eq!(map_period(7, DAY), period(PeriodUnit::Day, 7));
        assert_eq!(map_period(30, MINUTE), period(PeriodUnit::Unknown, 30));
        assert_eq!(map_period(2, 99), period(PeriodUnit::Unknown, 2));
        assert_eq!(PeriodUnit::Month.as_str(), "month");
    }

    #[test]
    fn expiry_converts_windows_ticks_and_drops_never() {
        // 2026-01-01T00:00:00Z
        let unix_ms = 1_767_225_600_000_i64;
        assert_eq!(
            expiry_ms(unix_ms * 10_000 + UNIX_EPOCH_TICKS),
            Some(unix_ms)
        );
        assert_eq!(expiry_ms(UNIX_EPOCH_TICKS), Some(0));
        // 9999-12-31, what a durable license reports.
        assert_eq!(expiry_ms(2_650_467_743_999_999_999), None);
        // 9000-01-01T00:00:00Z and the tick before it.
        let cutoff = 221_845_392_000_000 * 10_000 + UNIX_EPOCH_TICKS;
        assert_eq!(expiry_ms(cutoff), None);
        assert_eq!(expiry_ms(cutoff - 1), Some(221_845_391_999_999));
        // A date no license has still must not overflow.
        assert!(expiry_ms(i64::MIN).is_some_and(|ms| ms < 0));
    }

    #[test]
    fn fulfillment_statuses_map_to_shared_errors() {
        use super::store_consumable_status::*;
        assert_eq!(map_fulfillment(SUCCEEDED, 0), Ok(()));
        assert_eq!(
            map_fulfillment(INSUFFICIENT_QUANTITY, 0).unwrap_err().code,
            ErrorCode::ItemNotOwned
        );
        assert_eq!(
            map_fulfillment(NETWORK_ERROR, 0).unwrap_err().code,
            ErrorCode::NetworkError
        );
        assert_eq!(
            map_fulfillment(SERVER_ERROR, 0).unwrap_err().code,
            ErrorCode::ServiceError
        );
        assert_eq!(
            map_fulfillment(SUCCEEDED, E_STORE_NOT_ASSOCIATED)
                .unwrap_err()
                .code,
            ErrorCode::DeveloperError
        );
    }

    #[test]
    fn unknown_status_is_a_service_error() {
        assert_eq!(
            map_purchase(42, 0).error.unwrap().code,
            ErrorCode::ServiceError
        );
    }
}
