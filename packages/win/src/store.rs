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
    expiry_ms, map_balance, map_consumable_manager, map_fulfillment, map_hresult, map_kind,
    map_period, map_purchase, parse_guid, product_store_id, require_store_id, require_text,
    ConsumableManager, ErrorCode, Product, ProductKind, PurchaseError, PurchaseResult,
    PurchaseStatus, StoreOwnership, UnfulfilledConsumable, E_STORE_NOT_ASSOCIATED,
};

/// App license verdict, named like the Client Protocol `AppOwnershipStatus`; Unknown is never Unlicensed.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AppOwnership {
    Licensed,
    Trial,
    Unlicensed,
    Unknown,
}

pub struct MicrosoftStore {
    context: StoreContext,
}

/// The signed-in Store account's keys a service passes to the Store's collections and purchase APIs.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct StoreIdKeys {
    pub collections_key: String,
    /// Only subscriptions need it; None when no purchase ticket was given.
    pub purchase_key: Option<String>,
}

impl MicrosoftStore {
    /// Binds the Store UI to the app's real top-level window; a console or child window is refused.
    pub fn new(window: HWND) -> Result<Self, PurchaseError> {
        if is_elevated() {
            return Err(developer_error(
                "in-app purchases are not supported in an app running as administrator",
            ));
        }
        let top_level = unsafe {
            IsWindow(Some(window)).as_bool()
                && GetAncestor(window, GA_ROOT) == window
                && GetConsoleWindow() != window
        };
        if !top_level {
            return Err(developer_error(
                "StoreContext needs the app's top-level window handle",
            ));
        }
        let context = StoreContext::GetDefault().map_err(winrt_error)?;
        let init: IInitializeWithWindow = context.cast().map_err(winrt_error)?;
        unsafe { init.Initialize(window) }.map_err(winrt_error)?;
        Ok(Self { context })
    }

    /// The app's own Store listing; fails with 0x803F6107 when no Partner Center app is associated.
    pub fn current_app(&self) -> Result<Product, PurchaseError> {
        let result = self
            .context
            .GetStoreProductForCurrentAppAsync()
            .and_then(|operation| operation.join())
            .map_err(winrt_error)?;
        check(result.ExtendedError().map_err(winrt_error)?.0)?;
        product_of(&result.Product().map_err(winrt_error)?).map_err(winrt_error)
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
        let kinds = product_kinds(&["Durable", "Consumable", "UnmanagedConsumable"]);
        let ids = IIterable::<HSTRING>::from(
            store_ids
                .iter()
                .map(|id| HSTRING::from(product_store_id(id)))
                .collect::<Vec<_>>(),
        );
        let query = if store_ids.is_empty() {
            self.context.GetAssociatedStoreProductsAsync(&kinds)
        } else {
            self.context.GetStoreProductsAsync(&kinds, &ids)
        };
        let result = query
            .and_then(|operation| operation.join())
            .map_err(winrt_error)?;
        check(result.ExtendedError().map_err(winrt_error)?.0)?;
        let mut products = Vec::new();
        let found = result.Products().and_then(|found| drain(found.First()?));
        for pair in found.map_err(winrt_error)? {
            products.push(product_of(&pair.Value().map_err(winrt_error)?).map_err(winrt_error)?);
        }
        Ok(products)
    }

    /// Blocks until the sheet closes, with no timeout, so call it off the UI thread. Microsoft asks for `RequestPurchaseAsync` on the UI thread; with the owner window set in `new`, purchases also completed from a worker thread.
    pub fn request_purchase(&self, store_id: &str) -> PurchaseResult {
        let failed = |error| PurchaseResult {
            status: PurchaseStatus::Failed,
            error: Some(error),
        };
        // A license's SKU form is cut to the product Store ID, as the other calls do.
        let store_id = match require_store_id(store_id) {
            Ok(store_id) => store_id,
            Err(error) => return failed(error),
        };
        if let Err(error) = self.require_association() {
            return failed(error);
        }
        let outcome = self
            .context
            .RequestPurchaseAsync(&HSTRING::from(store_id))
            .and_then(|operation| operation.join())
            .and_then(|result| Ok((result.Status()?.0, result.ExtendedError()?.0)));
        match outcome {
            Ok((status, extended)) => map_purchase(status, extended),
            Err(error) => failed(winrt_error(error)),
        }
    }

    /// finishTransaction for a consumable; the caller reuses `tracking_id` on retry so the report counts once.
    pub fn fulfill_consumable(
        &self,
        store_id: &str,
        quantity: u32,
        tracking_id: GUID,
    ) -> Result<(), PurchaseError> {
        let store_id = require_store_id(store_id)?;
        if quantity == 0 {
            return Err(developer_error("quantity must be at least 1"));
        }
        self.require_association()?;
        let result = self
            .context
            .ReportConsumableFulfillmentAsync(&HSTRING::from(store_id), quantity, tracking_id)
            .and_then(|operation| operation.join())
            .map_err(winrt_error)?;
        map_fulfillment(
            result.Status().map_err(winrt_error)?.0,
            result.ExtendedError().map_err(winrt_error)?.0,
        )
    }

    /// Owned, unfulfilled consumables: a developer-managed one counts 1, a Store-managed one its remaining balance.
    pub fn unfulfilled_consumables(&self) -> Result<Vec<UnfulfilledConsumable>, PurchaseError> {
        if !has_package_identity() {
            return Err(developer_error(UNPACKAGED));
        }
        self.require_association()?;
        let result = self
            .context
            .GetUserCollectionAsync(&product_kinds(&["Consumable", "UnmanagedConsumable"]))
            .and_then(|operation| operation.join())
            .map_err(winrt_error)?;
        check(result.ExtendedError().map_err(winrt_error)?.0)?;
        let mut unfulfilled = Vec::new();
        let owned = result.Products().and_then(|owned| drain(owned.First()?));
        for pair in owned.map_err(winrt_error)? {
            let product = pair.Value().map_err(winrt_error)?;
            let store_id = product.StoreId().map_err(winrt_error)?;
            let kind = product.ProductKind().map_err(winrt_error)?.to_string();
            let quantity = match map_consumable_manager(&kind) {
                Some(ConsumableManager::Developer) => 1,
                Some(ConsumableManager::Store) => {
                    let balance = self
                        .context
                        .GetConsumableBalanceRemainingAsync(&store_id)
                        .and_then(|operation| operation.join())
                        .map_err(winrt_error)?;
                    map_balance(
                        balance.Status().map_err(winrt_error)?.0,
                        balance.BalanceRemaining().map_err(winrt_error)?,
                        balance.ExtendedError().map_err(winrt_error)?.0,
                    )?
                }
                None => 0,
            };
            if quantity > 0 {
                unfulfilled.push(UnfulfilledConsumable {
                    product_id: product.InAppOfferToken().map_err(winrt_error)?.to_string(),
                    store_id: product_store_id(&store_id.to_string()).to_owned(),
                    quantity,
                });
            }
        }
        Ok(unfulfilled)
    }

    /// Durable and subscription add-on licenses of the signed-in Store account; not app-account entitlements.
    pub fn store_ownership(&self) -> Result<Vec<StoreOwnership>, PurchaseError> {
        if !has_package_identity() {
            return Err(developer_error(UNPACKAGED));
        }
        self.require_association()?;
        let license = self
            .context
            .GetAppLicenseAsync()
            .and_then(|operation| operation.join())
            .map_err(winrt_error)?;
        let mut owned = Vec::new();
        let licenses = license
            .AddOnLicenses()
            .and_then(|licenses| drain(licenses.First()?));
        for pair in licenses.map_err(winrt_error)? {
            let add_on = pair.Value().map_err(winrt_error)?;
            owned.push(StoreOwnership {
                product_id: add_on.InAppOfferToken().map_err(winrt_error)?.to_string(),
                store_id: add_on.SkuStoreId().map_err(winrt_error)?.to_string(),
                is_active: add_on.IsActive().map_err(winrt_error)?,
                expires_at: expiry_ms(add_on.ExpirationDate().map_err(winrt_error)?.UniversalTime),
            });
        }
        Ok(owned)
    }

    /// Store ID keys for a verification service such as IAPKit, from the Azure AD tickets it issued; each lasts 30 days.
    /// Pass the purchase ticket only for a subscription: the collections key alone proves any other add-on.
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
        let user = publisher_user(publisher_user_id)?;
        if !has_package_identity() {
            return Err(developer_error(UNPACKAGED));
        }
        self.require_association()?;
        let collections_key = self
            .context
            .GetCustomerCollectionsIdAsync(&HSTRING::from(collections_ticket), &user)
            .and_then(|operation| operation.join())
            .map_err(winrt_error)
            .and_then(issued_key)?;
        let purchase_key = purchase_ticket
            .map(|ticket| {
                self.context
                    .GetCustomerPurchaseIdAsync(&HSTRING::from(ticket), &user)
                    .and_then(|operation| operation.join())
                    .map_err(winrt_error)
                    .and_then(issued_key)
            })
            .transpose()?;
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
        let license = self
            .context
            .GetAppLicenseAsync()
            .and_then(|operation| operation.join())
            .map_err(winrt_error)?;
        Ok(
            match (
                license.IsActive().map_err(winrt_error)?,
                license.IsTrial().map_err(winrt_error)?,
            ) {
                (true, false) => AppOwnership::Licensed,
                (true, true) => AppOwnership::Trial,
                (false, _) => AppOwnership::Unlicensed,
            },
        )
    }
}

const UNPACKAGED: &str =
    "this process has no package identity; Store licenses need a packaged (MSIX) build under the app's Store identity";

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
    let price = product.Price()?;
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
    Ok(Product {
        id: product.InAppOfferToken()?.to_string(),
        store_id: product.StoreId()?.to_string(),
        title: product.Title()?.to_string(),
        description: product.Description()?.to_string(),
        display_price: price.FormattedPrice()?.to_string(),
        currency: price.CurrencyCode()?.to_string(),
        kind,
        consumable_managed_by: map_consumable_manager(&store_kind),
        subscription_period: period.filter(|_| kind == ProductKind::Subscription),
    })
}

fn product_kinds(kinds: &[&str]) -> IIterable<HSTRING> {
    IIterable::from(
        kinds
            .iter()
            .map(|kind| HSTRING::from(*kind))
            .collect::<Vec<_>>(),
    )
}

/// A caller's tracking id in GUID text form; a malformed or nil one is a developer error.
pub fn tracking_id(text: &str) -> Result<GUID, PurchaseError> {
    parse_guid(text).map(GUID::from_u128).ok_or_else(|| {
        developer_error("tracking_id must be a GUID like 01234567-89ab-cdef-0123-456789abcdef")
    })
}

fn check(extended_error: i32) -> Result<(), PurchaseError> {
    if extended_error == 0 {
        Ok(())
    } else {
        Err(map_hresult(extended_error))
    }
}

fn winrt_error(error: windows::core::Error) -> PurchaseError {
    // The projection reports a null object as an error with code 0, which is no HRESULT to show.
    if error.code().0 == 0 {
        return PurchaseError {
            code: ErrorCode::ServiceError,
            message: "the Store returned no object".into(),
            hresult: None,
        };
    }
    let mut mapped = map_hresult(error.code().0);
    let message = error.message();
    if mapped.code == ErrorCode::ServiceError && !message.trim().is_empty() {
        mapped.message = message.trim().to_owned();
    }
    mapped
}

/// The Store answers E_INVALIDARG for an empty publisher user id, so it is refused up front.
fn publisher_user(id: &str) -> Result<HSTRING, PurchaseError> {
    if id.trim().is_empty() {
        return Err(developer_error(
            "publisher_user_id must not be empty; pass the app's own anonymous id for the user",
        ));
    }
    Ok(HSTRING::from(id))
}

fn developer_error(message: &str) -> PurchaseError {
    PurchaseError::developer(message)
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
        assert_eq!(winrt_error(error).code, ErrorCode::NetworkError);
    }

    #[test]
    fn a_null_store_object_is_a_service_error_without_an_hresult() {
        let error = winrt_error(Error::empty());
        assert_eq!(error.code, ErrorCode::ServiceError);
        assert_eq!(error.hresult, None);
        assert_eq!(
            error.to_string(),
            "service-error: the Store returned no object"
        );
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
    fn an_empty_publisher_user_id_is_a_developer_error() {
        for id in ["", "  "] {
            assert_eq!(
                publisher_user(id).unwrap_err().code,
                ErrorCode::DeveloperError
            );
        }
        assert_eq!(publisher_user("user-1").unwrap(), HSTRING::from("user-1"));
    }

    #[test]
    fn tracking_ids_parse_to_the_same_guid() {
        let guid = tracking_id("01234567-89ab-cdef-0123-456789abcdef").unwrap();
        assert_eq!(
            guid,
            GUID::from_u128(0x0123_4567_89ab_cdef_0123_4567_89ab_cdef)
        );
        assert_eq!(guid.data1, 0x0123_4567);
        assert_eq!(
            tracking_id("not-a-guid").unwrap_err().code,
            ErrorCode::DeveloperError
        );
    }
}
