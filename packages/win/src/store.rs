//! `Windows.Services.Store` calls behind one narrow type; everything else is Store-independent.

use windows::core::{Interface, Result as WinResult, RuntimeType, GUID, HSTRING};
use windows::Services::Store::{StoreContext, StoreProduct};
use windows::Win32::Foundation::{CloseHandle, HANDLE, HWND};
use windows::Win32::Security::{GetTokenInformation, TokenElevation, TOKEN_ELEVATION, TOKEN_QUERY};
use windows::Win32::System::Console::GetConsoleWindow;
use windows::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};
use windows::Win32::UI::Shell::IInitializeWithWindow;
use windows::Win32::UI::WindowsAndMessaging::{GetAncestor, IsWindow, GA_ROOT};
use windows_collections::{IIterable, IIterator};

use crate::mapping::{
    expiry_ms, known_hresult, map_balance, map_consumable_manager, map_display_price,
    map_fulfillment, map_hresult, map_kind, map_period, map_purchase, product_store_id,
    require_store_id, require_text, AppListing, ConsumableManager, ErrorCode, Product, ProductKind,
    PurchaseError, PurchaseResult, PurchaseStatus, StoreOwnership, UnfulfilledConsumable,
    E_STORE_NOT_ASSOCIATED,
};

/// App license verdict: the Client Protocol `AppOwnershipStatus` plus Trial; Unknown is never Unlicensed.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AppOwnership {
    Licensed,
    Trial,
    Unlicensed,
    Unknown,
}

impl AppOwnership {
    /// The example bridge's name for it, not a Client Protocol wire value.
    pub fn as_str(self) -> &'static str {
        match self {
            AppOwnership::Licensed => "Licensed",
            AppOwnership::Trial => "Trial",
            AppOwnership::Unlicensed => "Unlicensed",
            AppOwnership::Unknown => "Unknown",
        }
    }
}

/// The signed-in Store account's keys a service passes to the Store's collections and purchase APIs.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct StoreIdKeys {
    pub collections_key: String,
    /// Only subscriptions need it; None when no purchase ticket was given.
    pub purchase_key: Option<String>,
}

/// The app's connection to the Microsoft Store; every call blocks until the Store answers, so call it off the UI thread.
pub struct MicrosoftStore {
    context: StoreContext,
}

impl MicrosoftStore {
    /// Binds the Store UI to the app's real top-level window; a console or child window is refused.
    pub fn new(window: HWND) -> Result<Self, PurchaseError> {
        if is_elevated() {
            return Err(PurchaseError::developer(
                "in-app purchases are not supported in an app running as administrator, or whose elevation cannot be read",
            ));
        }
        let top_level = unsafe {
            IsWindow(Some(window)).as_bool()
                && GetAncestor(window, GA_ROOT) == window
                && GetConsoleWindow() != window
        };
        if !top_level {
            return Err(PurchaseError::developer(
                "StoreContext needs the app's top-level window handle",
            ));
        }
        let context = StoreContext::GetDefault()?;
        let init: IInitializeWithWindow = context.cast()?;
        unsafe { init.Initialize(window) }?;
        Ok(Self { context })
    }

    /// The app's own Store listing; fails with 0x803F6107 when no Partner Center app is associated.
    pub fn current_app(&self) -> Result<AppListing, PurchaseError> {
        let result = self.context.GetStoreProductForCurrentAppAsync()?.join()?;
        check(result.ExtendedError()?.0)?;
        let app = result.Product()?;
        Ok(AppListing {
            title: app.Title()?.to_string(),
            store_id: app.StoreId()?.to_string(),
        })
    }

    /// An unassociated app gets empty catalogs and a clean NotPurchased, so check association first.
    fn require_association(&self) -> Result<(), PurchaseError> {
        match self.current_app() {
            Err(error) if error.hresult == Some(E_STORE_NOT_ASSOCIATED) => Err(error),
            _ => Ok(()),
        }
    }

    /// `store_ids` are Store IDs (e.g. 9NBLGGH4...; a `/SKU` suffix is dropped), not product IDs; none lists every add-on of this app.
    pub fn fetch_products(&self, store_ids: &[String]) -> Result<Vec<Product>, PurchaseError> {
        self.require_association()?;
        // Subscriptions are Durable add-ons whose SKUs are subscriptions.
        let kinds = strings(["Durable", "Consumable", "UnmanagedConsumable"]);
        let query = if store_ids.is_empty() {
            self.context.GetAssociatedStoreProductsAsync(&kinds)?
        } else {
            let ids = strings(store_ids.iter().map(|id| product_store_id(id)));
            self.context.GetStoreProductsAsync(&kinds, &ids)?
        };
        let result = query.join()?;
        check(result.ExtendedError()?.0)?;
        let mut products = Vec::new();
        for pair in drain(result.Products()?.First()?)? {
            products.push(product_of(&pair.Value()?)?);
        }
        Ok(products)
    }

    /// Returns when the sheet closes, with no timeout; Microsoft asks for the UI thread, but with the owner window set in `new` purchases also completed from a worker thread.
    pub fn request_purchase(&self, store_id: &str) -> PurchaseResult {
        let request = || -> Result<PurchaseResult, PurchaseError> {
            let store_id = require_store_id(store_id)?;
            self.require_association()?;
            let result = self
                .context
                .RequestPurchaseAsync(&HSTRING::from(store_id))?
                .join()?;
            Ok(map_purchase(result.Status()?.0, result.ExtendedError()?.0))
        };
        request().unwrap_or_else(|error| PurchaseResult {
            status: PurchaseStatus::Failed,
            error: Some(error),
        })
    }

    /// finishTransaction for a consumable: `quantity` is 1 for a developer-managed one, the units used for a Store-managed one; reuse `tracking_id` on retry so the report counts once.
    pub fn fulfill_consumable(
        &self,
        store_id: &str,
        quantity: u32,
        tracking_id: GUID,
    ) -> Result<(), PurchaseError> {
        let store_id = require_store_id(store_id)?;
        if quantity == 0 {
            return Err(PurchaseError::developer("quantity must be at least 1"));
        }
        self.require_association()?;
        let result = self
            .context
            .ReportConsumableFulfillmentAsync(&HSTRING::from(store_id), quantity, tracking_id)?
            .join()?;
        map_fulfillment(result.Status()?.0, result.ExtendedError()?.0)
    }

    /// Owned, unfulfilled consumables: a developer-managed one counts 1, a Store-managed one its remaining balance.
    pub fn unfulfilled_consumables(&self) -> Result<Vec<UnfulfilledConsumable>, PurchaseError> {
        require_package_identity()?;
        self.require_association()?;
        let result = self
            .context
            .GetUserCollectionAsync(&strings(["Consumable", "UnmanagedConsumable"]))?
            .join()?;
        check(result.ExtendedError()?.0)?;
        let mut unfulfilled = Vec::new();
        for pair in drain(result.Products()?.First()?)? {
            let product = pair.Value()?;
            let store_id = product.StoreId()?;
            let quantity = match map_consumable_manager(&product.ProductKind()?.to_string()) {
                Some(ConsumableManager::Developer) => 1,
                Some(ConsumableManager::Store) => self.balance(&store_id)?,
                None => 0,
            };
            if quantity > 0 {
                unfulfilled.push(UnfulfilledConsumable {
                    product_id: product.InAppOfferToken()?.to_string(),
                    store_id: product_store_id(&store_id.to_string()).to_owned(),
                    quantity,
                });
            }
        }
        Ok(unfulfilled)
    }

    /// What is left of a Store-managed consumable.
    fn balance(&self, store_id: &HSTRING) -> Result<u32, PurchaseError> {
        let result = self
            .context
            .GetConsumableBalanceRemainingAsync(store_id)?
            .join()?;
        map_balance(
            result.Status()?.0,
            result.BalanceRemaining()?,
            result.ExtendedError()?.0,
        )
    }

    /// Durable and subscription add-on licenses of the signed-in Store account; not app-account entitlements.
    pub fn store_ownership(&self) -> Result<Vec<StoreOwnership>, PurchaseError> {
        require_package_identity()?;
        self.require_association()?;
        let license = self.context.GetAppLicenseAsync()?.join()?;
        let mut owned = Vec::new();
        for pair in drain(license.AddOnLicenses()?.First()?)? {
            let add_on = pair.Value()?;
            owned.push(StoreOwnership {
                product_id: add_on.InAppOfferToken()?.to_string(),
                store_id: add_on.SkuStoreId()?.to_string(),
                is_active: add_on.IsActive()?,
                expires_at: expiry_ms(add_on.ExpirationDate()?.UniversalTime),
            });
        }
        Ok(owned)
    }

    /// Store ID keys (30 days) from a verifier's Azure AD tickets; pass the purchase ticket only for a subscription, since the collections key proves any other add-on.
    pub fn store_id_keys(
        &self,
        collections_ticket: &str,
        purchase_ticket: Option<&str>,
        publisher_user_id: &str,
    ) -> Result<StoreIdKeys, PurchaseError> {
        let collections_ticket = require_text("collections_ticket", collections_ticket)?;
        let purchase_ticket = purchase_ticket
            .map(|ticket| require_text("purchase_ticket", ticket))
            .transpose()?;
        let user = HSTRING::from(require_text("publisher_user_id", publisher_user_id)?);
        require_package_identity()?;
        self.require_association()?;
        let collections_key = issued_key(
            self.context
                .GetCustomerCollectionsIdAsync(&HSTRING::from(collections_ticket), &user)?
                .join()?,
        )?;
        let purchase_key = match purchase_ticket {
            Some(ticket) => Some(issued_key(
                self.context
                    .GetCustomerPurchaseIdAsync(&HSTRING::from(ticket), &user)?
                    .join()?,
            )?),
            None => None,
        };
        Ok(StoreIdKeys {
            collections_key,
            purchase_key,
        })
    }

    /// An unpackaged process gets an "active" license back, so it reports Unknown instead.
    pub fn app_ownership(&self) -> Result<AppOwnership, PurchaseError> {
        if !has_package_identity() {
            return Ok(AppOwnership::Unknown);
        }
        let license = self.context.GetAppLicenseAsync()?.join()?;
        Ok(match (license.IsActive()?, license.IsTrial()?) {
            (true, false) => AppOwnership::Licensed,
            (true, true) => AppOwnership::Trial,
            (false, _) => AppOwnership::Unlicensed,
        })
    }
}

/// Every item, or the Store's error: the projection's own `for` loop ends quietly when a step fails.
fn drain<T: RuntimeType + 'static>(items: IIterator<T>) -> WinResult<Vec<T>> {
    let mut all = Vec::new();
    let mut more = items.HasCurrent()?;
    while more {
        all.push(items.Current()?);
        more = items.MoveNext()?;
    }
    Ok(all)
}

/// The Store answers an empty key when no Microsoft account is signed in.
fn issued_key(key: HSTRING) -> Result<String, PurchaseError> {
    if key.is_empty() {
        return Err(PurchaseError {
            code: ErrorCode::ServiceError,
            message: "the Store issued no Store ID key; sign in to the Microsoft Store".into(),
            hresult: None,
        });
    }
    Ok(key.to_string())
}

fn product_of(product: &StoreProduct) -> WinResult<Product> {
    let mut period = None;
    for sku in drain(product.Skus()?.First()?)? {
        if sku.IsSubscription()? {
            let info = sku.SubscriptionInfo()?;
            period = Some(map_period(
                info.BillingPeriod()?,
                info.BillingPeriodUnit()?.0,
            ));
            break;
        }
    }
    let store_kind = product.ProductKind()?.to_string();
    let kind = map_kind(&store_kind, period.is_some());
    let price = product.Price()?;
    let recurring = match kind {
        ProductKind::Subscription => Some(price.FormattedRecurrencePrice()?.to_string()),
        _ => None,
    };
    Ok(Product {
        id: product.InAppOfferToken()?.to_string(),
        store_id: product.StoreId()?.to_string(),
        title: product.Title()?.to_string(),
        description: product.Description()?.to_string(),
        display_price: map_display_price(price.FormattedPrice()?.to_string(), recurring),
        currency: price.CurrencyCode()?.to_string(),
        kind,
        consumable_managed_by: map_consumable_manager(&store_kind),
        subscription_period: period.filter(|_| kind == ProductKind::Subscription),
    })
}

/// A string list as the Store's calls take it.
fn strings<'a>(items: impl IntoIterator<Item = &'a str>) -> IIterable<HSTRING> {
    let items: Vec<HSTRING> = items.into_iter().map(HSTRING::from).collect();
    items.into()
}

/// A caller's tracking id in GUID text form; a malformed or nil one is a developer error.
pub fn tracking_id(text: &str) -> Result<GUID, PurchaseError> {
    GUID::try_from(text.trim())
        .ok()
        .filter(|guid| *guid != GUID::zeroed())
        .ok_or_else(|| {
            PurchaseError::developer(
                "tracking_id must be a GUID like 01234567-89ab-cdef-0123-456789abcdef",
            )
        })
}

fn check(extended_error: i32) -> Result<(), PurchaseError> {
    if extended_error == 0 {
        Ok(())
    } else {
        Err(map_hresult(extended_error))
    }
}

impl From<windows::core::Error> for PurchaseError {
    fn from(error: windows::core::Error) -> Self {
        let hresult = error.code().0;
        // The projection reports a null object as an error with code 0, which is no HRESULT to show.
        if hresult == 0 {
            return PurchaseError {
                code: ErrorCode::ServiceError,
                message: "the Store returned no object".into(),
                hresult: None,
            };
        }
        let mut mapped = map_hresult(hresult);
        let message = error.message();
        if known_hresult(hresult).is_none() && !message.trim().is_empty() {
            mapped.message = message.trim().to_owned();
        }
        mapped
    }
}

fn require_package_identity() -> Result<(), PurchaseError> {
    if has_package_identity() {
        return Ok(());
    }
    Err(PurchaseError::developer(
        "this process has no package identity; Store licenses need a packaged (MSIX) build under the app's Store identity",
    ))
}

/// True when the process is packaged (has MSIX package identity); that alone does not mean the Store distributed it.
pub fn has_package_identity() -> bool {
    let mut length = 0u32;
    let status = unsafe {
        windows::Win32::Storage::Packaging::Appx::GetCurrentPackageFullName(&mut length, None)
    };
    // APPMODEL_ERROR_NO_PACKAGE (15700) means an unpackaged process.
    status.0 != 15700
}

/// True when the process token is elevated (run as administrator) or cannot be read.
pub fn is_elevated() -> bool {
    unsafe {
        let mut token = HANDLE::default();
        if OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token).is_err() {
            return true;
        }
        let mut elevation = TOKEN_ELEVATION::default();
        let mut size = 0;
        let queried = GetTokenInformation(
            token,
            TokenElevation,
            Some(&mut elevation as *mut _ as *mut _),
            std::mem::size_of::<TOKEN_ELEVATION>() as u32,
            &mut size,
        );
        let _ = CloseHandle(token);
        queried.is_err() || elevation.TokenIsElevated != 0
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use windows::core::{implement, Error, HRESULT};
    use windows_collections::IIterator_Impl;

    /// Yields one item, then fails the way a dropped Store connection does.
    #[implement(IIterator<i32>)]
    struct Failing;

    impl IIterator_Impl<i32> for Failing_Impl {
        fn Current(&self) -> WinResult<i32> {
            Ok(1)
        }
        fn HasCurrent(&self) -> WinResult<bool> {
            Ok(true)
        }
        fn MoveNext(&self) -> WinResult<bool> {
            Err(Error::from_hresult(HRESULT(0x8007_2EE7_u32 as i32)))
        }
        fn GetMany(&self, _: &mut [i32]) -> WinResult<u32> {
            Ok(0)
        }
    }

    #[test]
    fn a_failed_enumeration_is_an_error_not_a_shorter_list() {
        for items in [vec![], vec![1], vec![1, 2, 3]] {
            let listed = IIterable::<i32>::from(items.clone()).First().unwrap();
            assert_eq!(drain(listed).unwrap(), items);
        }
        let error = drain(IIterator::<i32>::from(Failing)).unwrap_err();
        assert_eq!(PurchaseError::from(error).code, ErrorCode::NetworkError);
    }

    #[test]
    fn a_null_store_object_is_a_service_error_without_an_hresult() {
        let error = PurchaseError::from(Error::empty());
        assert_eq!(error.code, ErrorCode::ServiceError);
        assert_eq!(error.hresult, None);
        assert_eq!(
            error.to_string(),
            "service-error: the Store returned no object"
        );
    }

    #[test]
    fn windows_own_text_stands_in_only_for_an_unknown_hresult() {
        let error =
            |hresult: u32| PurchaseError::from(Error::from_hresult(HRESULT(hresult as i32)));
        // ERROR_NO_SUCH_USER has a system text, which must not replace the advice to sign in.
        assert!(error(0x8007_0525).message.contains("sign in"));
        assert_ne!(error(0x8007_0005).message, "the Store call failed");
        assert_eq!(error(0x8007_0005).code, ErrorCode::ServiceError);
    }

    #[test]
    fn an_empty_store_id_key_is_a_service_error() {
        assert_eq!(issued_key(HSTRING::from("key")).unwrap(), "key");
        assert_eq!(
            issued_key(HSTRING::new()).unwrap_err().code,
            ErrorCode::ServiceError
        );
    }

    #[test]
    fn tracking_ids_parse_to_the_same_guid() {
        let expected = GUID::from_u128(0x0123_4567_89ab_cdef_0123_4567_89ab_cdef);
        for good in [
            "01234567-89ab-cdef-0123-456789abcdef",
            " 01234567-89AB-CDEF-0123-456789ABCDEF ",
        ] {
            assert_eq!(tracking_id(good).unwrap(), expected, "{good}");
        }
        for bad in [
            "",
            "not-a-guid",
            "0123456789abcdef0123456789abcdef",
            "01234567-89ab-cdef-0123-456789abcde",
            "0123456g-89ab-cdef-0123-456789abcdef",
            "+1234567-89ab-cdef-0123-456789abcdef",
            "00000000-0000-0000-0000-000000000000",
        ] {
            assert_eq!(
                tracking_id(bad).unwrap_err().code,
                ErrorCode::DeveloperError,
                "{bad}"
            );
        }
    }
}
