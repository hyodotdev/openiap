//! Store bridge: the `openiap-microsoft-store` crate behind Tauri commands; Store calls block, so they run off the UI thread.

use std::sync::atomic::{AtomicBool, Ordering};

use openiap_microsoft_store::store::{tracking_id, MicrosoftStore};
use openiap_microsoft_store::{
    missing_store_ids, parse_store_ids, ErrorCode, PurchaseError, PurchaseStatus,
};
use tauri::WebviewWindow;
use windows::Win32::Foundation::HWND;

use crate::{
    BridgeError, PeriodDto, StoreIdKeysDto, StoreOwnershipDto, StoreProductDto, StorePurchaseDto,
    UnfulfilledDto,
};

impl From<PurchaseError> for BridgeError {
    fn from(error: PurchaseError) -> Self {
        BridgeError {
            code: error.code.as_str().to_owned(),
            message: error.message,
            hresult: error.hresult,
        }
    }
}

/// Demo only: this binds every Store ID key to one user. A real app passes `store_id_keys` its own anonymous id for the signed-in user, different per user.
const PUBLISHER_USER_ID: &str = "openiap-win-example";

/// Add-on Store IDs (not product IDs, `/SKU` suffix dropped) from OPENIAP_MS_STORE_IDS; unset lists every add-on.
fn store_ids() -> Vec<String> {
    parse_store_ids(&std::env::var("OPENIAP_MS_STORE_IDS").unwrap_or_default())
}

/// Parents the Store UI to the shell's own top-level window.
async fn with_store<T: Send + 'static>(
    window: WebviewWindow,
    run: impl FnOnce(&MicrosoftStore) -> Result<T, BridgeError> + Send + 'static,
) -> Result<T, BridgeError> {
    tauri::async_runtime::spawn_blocking(move || {
        let handle = window
            .hwnd()
            .map_err(|error| BridgeError::new("developer-error", error.to_string()))?;
        run(&MicrosoftStore::new(HWND(handle.0))?)
    })
    .await
    .map_err(|error| BridgeError::new("service-error", error.to_string()))?
}

pub async fn products(window: WebviewWindow) -> Result<Vec<StoreProductDto>, BridgeError> {
    with_store(window, |store| {
        let ids = store_ids();
        let products = store.fetch_products(&ids)?;
        // A warning, not an error, so the add-ons the Store did return stay usable.
        let missing = missing_store_ids(&ids, &products);
        if !missing.is_empty() {
            eprintln!(
                "warning: the Store returned no add-on for OPENIAP_MS_STORE_IDS {}",
                missing.join(", ")
            );
        }
        Ok(products
            .into_iter()
            .map(|product| StoreProductDto {
                id: product.id,
                store_id: product.store_id,
                title: product.title,
                description: product.description,
                display_price: product.display_price,
                currency: product.currency,
                kind: product.kind.as_str(),
                consumable_managed_by: product.consumable_managed_by.map(|by| by.as_str()),
                subscription_period: product.subscription_period.map(|period| PeriodDto {
                    unit: period.unit.as_str(),
                    value: period.value,
                }),
            })
            .collect())
    })
    .await
}

static PURCHASING: AtomicBool = AtomicBool::new(false);

/// Clears the in-flight purchase flag however the purchase ends.
struct PurchaseSlot;

impl PurchaseSlot {
    fn take() -> Result<Self, BridgeError> {
        if PURCHASING.swap(true, Ordering::SeqCst) {
            return Err(BridgeError::new(
                ErrorCode::PurchaseInProgress.as_str(),
                "a Store purchase is already open",
            ));
        }
        Ok(PurchaseSlot)
    }
}

impl Drop for PurchaseSlot {
    fn drop(&mut self) {
        PURCHASING.store(false, Ordering::SeqCst);
    }
}

pub async fn purchase(
    window: WebviewWindow,
    store_id: String,
) -> Result<StorePurchaseDto, BridgeError> {
    let _slot = PurchaseSlot::take()?;
    with_store(window, move |store| {
        let result = store.request_purchase(&store_id);
        Ok(StorePurchaseDto {
            status: match result.status {
                PurchaseStatus::Succeeded => "succeeded",
                PurchaseStatus::Cancelled => "cancelled",
                PurchaseStatus::Failed => "failed",
            },
            error: result.error.map(BridgeError::from),
        })
    })
    .await
}

pub async fn fulfill(
    window: WebviewWindow,
    store_id: String,
    quantity: u32,
    tracking: String,
) -> Result<(), BridgeError> {
    let tracking = tracking_id(&tracking)?;
    with_store(window, move |store| {
        Ok(store.fulfill_consumable(&store_id, quantity, tracking)?)
    })
    .await
}

pub async fn unfulfilled(window: WebviewWindow) -> Result<Vec<UnfulfilledDto>, BridgeError> {
    with_store(window, |store| {
        Ok(store
            .unfulfilled_consumables()?
            .into_iter()
            .map(|item| UnfulfilledDto {
                product_id: item.product_id,
                store_id: item.store_id,
                quantity: item.quantity,
            })
            .collect())
    })
    .await
}

pub async fn ownership(window: WebviewWindow) -> Result<Vec<StoreOwnershipDto>, BridgeError> {
    with_store(window, |store| {
        Ok(store
            .store_ownership()?
            .into_iter()
            .map(|owned| StoreOwnershipDto {
                product_id: owned.product_id,
                store_id: owned.store_id,
                is_active: owned.is_active,
                expires_at: owned.expires_at,
            })
            .collect())
    })
    .await
}

pub async fn id_keys(
    window: WebviewWindow,
    collections_ticket: String,
    purchase_ticket: Option<String>,
) -> Result<StoreIdKeysDto, BridgeError> {
    with_store(window, move |store| {
        let keys = store.store_id_keys(
            &collections_ticket,
            purchase_ticket.as_deref(),
            PUBLISHER_USER_ID,
        )?;
        Ok(StoreIdKeysDto {
            collections_key: keys.collections_key,
            purchase_key: keys.purchase_key,
        })
    })
    .await
}

/// The app's own license state: Licensed, Trial, Unlicensed or Unknown.
pub async fn app_license(window: WebviewWindow) -> Result<String, BridgeError> {
    with_store(window, |store| Ok(format!("{:?}", store.app_ownership()?))).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bridge_errors_keep_code_message_and_hresult_apart() {
        let error = BridgeError::from(openiap_microsoft_store::map_hresult(0x8007_2EE7_u32 as i32));
        assert_eq!(
            serde_json::to_value(&error).unwrap(),
            serde_json::json!({
                "code": "network-error",
                "message": "the Store could not be reached",
                "hresult": 0x8007_2EE7_u32 as i32
            })
        );
        let error = BridgeError::from(PurchaseError::developer("quantity must be at least 1"));
        assert_eq!(
            serde_json::to_value(&error).unwrap(),
            serde_json::json!({ "code": "developer-error", "message": "quantity must be at least 1" })
        );
    }

    #[test]
    fn a_second_purchase_is_refused_while_the_first_is_open() {
        let first = PurchaseSlot::take().unwrap();
        assert_eq!(
            PurchaseSlot::take().err().unwrap().code,
            "purchase-in-progress"
        );
        drop(first);
        assert!(PurchaseSlot::take().is_ok());
    }
}
