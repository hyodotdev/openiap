//! Store commands of the bridge: the `openiap-win` crate behind Tauri; Store calls block, so they run off the UI thread.

use std::sync::atomic::{AtomicBool, Ordering};

use openiap_win::store::MicrosoftStore;
use openiap_win::{missing_store_ids, parse_store_ids, ErrorCode, PurchaseError, PurchaseStatus};
use serde::Serialize;
use tauri::WebviewWindow;
use windows::Win32::Foundation::HWND;

use crate::hosted_checkout::BridgeError;

/// Demo only: this binds every Store ID key to one user. A real app passes `store_id_keys` its own anonymous id for the signed-in user, different per user.
const PUBLISHER_USER_ID: &str = "openiap-win-example";

impl From<PurchaseError> for BridgeError {
    fn from(error: PurchaseError) -> Self {
        BridgeError {
            code: error.code.as_str().to_owned(),
            message: error.message,
            hresult: error.hresult,
        }
    }
}

/// Runs a Store call on a worker thread, with the Store UI parented to the app's own window.
async fn with_store<T: Send + 'static>(
    window: WebviewWindow,
    run: impl FnOnce(&MicrosoftStore) -> Result<T, PurchaseError> + Send + 'static,
) -> Result<T, BridgeError> {
    tauri::async_runtime::spawn_blocking(move || {
        let handle = window
            .hwnd()
            .map_err(|error| BridgeError::new("developer-error", error.to_string()))?;
        Ok(run(&MicrosoftStore::new(HWND(handle.0))?)?)
    })
    .await
    .map_err(|error| BridgeError::new("service-error", error.to_string()))?
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StoreProduct {
    id: String,
    store_id: String,
    title: String,
    description: String,
    display_price: String,
    currency: String,
    /// "consumable", "non-consumable" or "subscription".
    #[serde(rename = "type")]
    kind: &'static str,
    /// Consumables only: "store" (Store-managed) or "developer" (UnmanagedConsumable).
    #[serde(skip_serializing_if = "Option::is_none")]
    consumable_managed_by: Option<&'static str>,
    subscription_period: Option<Period>,
}

/// The Client Protocol `SubscriptionPeriod`.
#[derive(Serialize)]
struct Period {
    unit: &'static str,
    value: u32,
}

/// The add-ons named in OPENIAP_MS_STORE_IDS (Store IDs, not product IDs), or every add-on when it is unset.
#[tauri::command]
pub async fn store_products(window: WebviewWindow) -> Result<Vec<StoreProduct>, BridgeError> {
    let ids = parse_store_ids(&std::env::var("OPENIAP_MS_STORE_IDS").unwrap_or_default());
    with_store(window, move |store| {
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
            .map(|product| StoreProduct {
                id: product.id,
                store_id: product.store_id,
                title: product.title,
                description: product.description,
                display_price: product.display_price,
                currency: product.currency,
                kind: product.kind.as_str(),
                consumable_managed_by: product.consumable_managed_by.map(|by| by.as_str()),
                subscription_period: product.subscription_period.map(|period| Period {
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

#[derive(Serialize)]
pub struct StorePurchase {
    status: &'static str,
    error: Option<BridgeError>,
}

#[tauri::command]
pub async fn store_purchase(
    window: WebviewWindow,
    store_id: String,
) -> Result<StorePurchase, BridgeError> {
    let _slot = PurchaseSlot::take()?;
    let result = with_store(window, move |store| Ok(store.request_purchase(&store_id))).await?;
    Ok(StorePurchase {
        status: match result.status {
            PurchaseStatus::Succeeded => "succeeded",
            PurchaseStatus::Cancelled => "cancelled",
            PurchaseStatus::Failed => "failed",
        },
        error: result.error.map(BridgeError::from),
    })
}

/// finishTransaction for a consumable; `tracking_id` is a GUID the page keeps and reuses on retry.
#[tauri::command]
pub async fn store_fulfill(
    window: WebviewWindow,
    store_id: String,
    quantity: u32,
    tracking_id: String,
) -> Result<(), BridgeError> {
    let tracking_id = openiap_win::store::tracking_id(&tracking_id)?;
    with_store(window, move |store| {
        store.fulfill_consumable(&store_id, quantity, tracking_id)
    })
    .await
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UnfulfilledConsumable {
    product_id: String,
    store_id: String,
    quantity: u32,
}

/// Consumables the Store account owns but the app has not fulfilled, to finish after a crash or on another device.
#[tauri::command]
pub async fn store_unfulfilled(
    window: WebviewWindow,
) -> Result<Vec<UnfulfilledConsumable>, BridgeError> {
    let unfulfilled = with_store(window, |store| store.unfulfilled_consumables()).await?;
    Ok(unfulfilled
        .into_iter()
        .map(|item| UnfulfilledConsumable {
            product_id: item.product_id,
            store_id: item.store_id,
            quantity: item.quantity,
        })
        .collect())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StoreLicense {
    product_id: String,
    store_id: String,
    is_active: bool,
    expires_at: Option<i64>,
}

#[tauri::command]
pub async fn store_ownership(window: WebviewWindow) -> Result<Vec<StoreLicense>, BridgeError> {
    let owned = with_store(window, |store| store.store_ownership()).await?;
    Ok(owned
        .into_iter()
        .map(|license| StoreLicense {
            product_id: license.product_id,
            store_id: license.store_id,
            is_active: license.is_active,
            expires_at: license.expires_at,
        })
        .collect())
}

/// The app's own license state: Licensed, Trial, Unlicensed or Unknown.
#[tauri::command]
pub async fn store_app_license(window: WebviewWindow) -> Result<&'static str, BridgeError> {
    let ownership = with_store(window, |store| store.app_ownership()).await?;
    Ok(ownership.as_str())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StoreIdKeys {
    collections_key: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    purchase_key: Option<String>,
}

/// Keys for the signed-in Store account from IAPKit's service tickets, so IAPKit can read its purchases; `purchase_ticket` only for a subscription.
#[tauri::command]
pub async fn store_id_keys(
    window: WebviewWindow,
    collections_ticket: String,
    purchase_ticket: Option<String>,
) -> Result<StoreIdKeys, BridgeError> {
    let keys = with_store(window, move |store| {
        store.store_id_keys(
            &collections_ticket,
            purchase_ticket.as_deref(),
            PUBLISHER_USER_ID,
        )
    })
    .await?;
    Ok(StoreIdKeys {
        collections_key: keys.collections_key,
        purchase_key: keys.purchase_key,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bridge_errors_keep_code_message_and_hresult_apart() {
        let error = BridgeError::from(openiap_win::map_hresult(0x8007_2EE7_u32 as i32));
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
