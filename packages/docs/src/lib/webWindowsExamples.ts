// The Web / Linux (@hyodotdev/openiap-web) and Windows (openiap-win) tabs, shared by the Features and API pages.

export const WEB_CONNECT = `// iap.ts
import { HostedCheckoutClient } from '@hyodotdev/openiap-web';

export const { client, products } = await HostedCheckoutClient.connect({
  serverUrl: 'https://shop.example.com', // your checkout server
  headers: () => ({ authorization: \`Bearer \${getSessionToken()}\` }),
  channel: 'web', // 'desktop-direct' in a Linux or Windows app
  openUrl: (url) => location.assign(url), // a desktop app opens the system browser
});

// Import the calls from this file wherever you need them.
export const {
  fetchProducts,
  requestPurchase,
  waitForAttempt,
  cancelAttempt,
  getAvailablePurchases,
  restorePurchases,
  finishTransaction,
  getActiveSubscriptions,
  hasActiveSubscriptions,
  changeSubscription,
  setAutoRenew,
  deepLinkToSubscriptions,
} = client;

// There is no listener to register: the buyer comes back to your returnUrl.`;

export const WINDOWS_CONNECT = `use openiap_win::store::MicrosoftStore;
use openiap_win::PurchaseError;
use windows::Win32::Foundation::HWND;

/// window is the app's own top-level window; the Store's sheet opens over it.
fn init_connection(window: HWND) -> Result<MicrosoftStore, PurchaseError> {
    let store = MicrosoftStore::new(window)?;
    store.current_app()?; // fails when the app has no Partner Center listing
    Ok(store)
}

// There is no listener to register: request_purchase returns the result.`;

export const WEB_FETCH_PRODUCTS = `import { fetchProducts } from './iap'; // see initConnection

const products = await fetchProducts({
  skus: ['coins_100', 'remove_ads'],
  type: 'in-app',
});
const subscriptions = await fetchProducts({
  skus: ['premium_monthly', 'premium_yearly'],
  type: 'subs',
});

for (const item of [...products, ...subscriptions]) {
  console.log(item.title, item.displayPrice);
}`;

export const WEB_FETCH_ALL = `import { fetchProducts } from './iap'; // see initConnection

// An empty skus list asks for the whole catalog.
const items = await fetchProducts({ skus: [], type: 'all' });

for (const item of items) {
  if (item.type === 'subs') {
    console.log('subscription', item.id, item.displayPrice);
  } else {
    console.log('in-app product', item.id, item.displayPrice);
  }
}`;

export const WINDOWS_FETCH_PRODUCTS = `use openiap_win::store::MicrosoftStore;
use openiap_win::PurchaseError;

fn show_products(store: &MicrosoftStore) -> Result<(), PurchaseError> {
    // The Store takes 12-character Store IDs, not your product ids.
    let store_ids = ["9NBLGGH4R315".to_owned()];
    for product in store.fetch_products(&store_ids)? {
        println!("{}: {}", product.title, product.display_price);
    }
    Ok(())
}`;

export const WINDOWS_FETCH_ALL = `use openiap_win::store::MicrosoftStore;
use openiap_win::{ProductKind, PurchaseError};

fn show_catalog(store: &MicrosoftStore) -> Result<(), PurchaseError> {
    // An empty list asks for every add-on of this app.
    for product in store.fetch_products(&[])? {
        if product.kind == ProductKind::Subscription {
            println!("subscription {} {}", product.id, product.store_id);
        } else {
            println!("in-app product {} {}", product.id, product.store_id);
        }
    }
    Ok(())
}`;

export const WEB_REQUEST_PURCHASE = `import { requestPurchase } from './iap'; // see initConnection

// One-time products and subscriptions are bought with the same call.
const purchaseProduct = async (productId: string) => {
  try {
    // Opens the provider's checkout, which leaves this page.
    await requestPurchase(productId, {
      returnUrl: \`\${location.origin}/shop\`,
      idempotencyKey: crypto.randomUUID(),
    });
  } catch (error) {
    console.error('Purchase request failed:', error);
  }
};

await purchaseProduct('coins_100');`;

export const WINDOWS_REQUEST_PURCHASE = `use openiap_win::store::MicrosoftStore;
use openiap_win::{PurchaseError, PurchaseStatus};

/// Buys any kind of add-on. Returns false when the buyer closed the sheet.
fn purchase_product(store: &MicrosoftStore, store_id: &str) -> Result<bool, PurchaseError> {
    // Blocks until the Store's sheet closes, so run it off the UI thread.
    let result = store.request_purchase(store_id);
    match result.status {
        PurchaseStatus::Succeeded => Ok(true),
        PurchaseStatus::Cancelled => Ok(false),
        PurchaseStatus::Failed => Err(result
            .error
            .unwrap_or_else(|| PurchaseError::developer("no error was given"))),
    }
}`;

export const WEB_FINISH_TRANSACTION = `import type { PurchaseWeb } from '@hyodotdev/openiap-web';
import {
  finishTransaction,
  cancelAttempt,
  waitForAttempt,
  getAvailablePurchases,
} from './iap'; // see initConnection

const handlePurchase = async (purchase: PurchaseWeb) => {
  // Your own call, without an id: your server reads GET /v1/purchases with this
  // buyer's session and grants what it lists, once per purchase id.
  await askServerToGrant();

  // Consumes a consumable and acknowledges anything else.
  await finishTransaction({ purchase });
};

// The page at returnUrl. The result parameter is a hint: the server answers either way.
const params = new URLSearchParams(location.search);
const attemptId = params.get('attempt');

if (attemptId) {
  const attempt =
    params.get('result') === 'cancel'
      ? await cancelAttempt(attemptId)
      : await waitForAttempt(attemptId);

  if (attempt.status === 'succeeded') {
    const purchases = await getAvailablePurchases();
    // A succeeded attempt's id is its purchase's id.
    const purchase = purchases.find((item) => item.id === attempt.id);
    if (purchase) await handlePurchase(purchase);
  }
}`;

export const WINDOWS_FINISH_TRANSACTION = `use openiap_win::store::{tracking_id, MicrosoftStore};
use openiap_win::PurchaseError;

/// Call it after a developer-managed consumable was bought. A durable or a
/// subscription needs no fulfillment.
/// saved_tracking_id is a GUID you stored before the purchase began.
fn finish_consumable(
    store: &MicrosoftStore,
    store_id: &str,
    saved_tracking_id: &str,
) -> Result<(), PurchaseError> {
    // Your own code: add the coins once per tracking id.
    grant_product_to_user(saved_tracking_id);

    // Until this succeeds, the Store does not sell the add-on again.
    store.fulfill_consumable(store_id, 1, tracking_id(saved_tracking_id)?)
}`;

export const WEB_PENDING_PURCHASES = `import { getAvailablePurchases } from './iap'; // see initConnection

// Call on every page load: a closed tab leaves its purchase unfinished.
const checkPendingPurchases = async () => {
  for (const purchase of await getAvailablePurchases()) {
    if (!purchase.isFinishedWeb) await handlePurchase(purchase);
  }
};`;

export const WINDOWS_PENDING_PURCHASES = `use openiap_win::store::MicrosoftStore;
use openiap_win::PurchaseError;

/// Call at every start: finishes consumables an earlier run bought but never reported.
/// The Store lists Store-managed balances too, so name your developer-managed ones.
fn check_pending_purchases(
    store: &MicrosoftStore,
    developer_managed_ids: &[&str],
) -> Result<(), PurchaseError> {
    for item in store.unfulfilled_consumables()? {
        if !developer_managed_ids.contains(&item.product_id.as_str()) {
            continue;
        }
        // The GUID you stored before that purchase began.
        let saved_tracking_id = load_tracking_id(&item.store_id);
        finish_consumable(store, &item.store_id, &saved_tracking_id)?;
    }
    Ok(())
}`;

export const WEB_COMPLETE = `// shop.ts: the page that sells, and the one the buyer comes back to
import { PurchaseError, type PurchaseWeb } from '@hyodotdev/openiap-web';
import {
  finishTransaction,
  cancelAttempt,
  waitForAttempt,
  getAvailablePurchases,
  requestPurchase,
  products,
} from './iap'; // see "Setup Purchase Listeners"

const handlePurchase = async (purchase: PurchaseWeb) => {
  await askServerToGrant(); // your own call; your server reads what to grant itself
  await finishTransaction({ purchase });
};

// 1. Settle the checkout the buyer returns from, if any.
const params = new URLSearchParams(location.search);
const attemptId = params.get('attempt');
if (attemptId) {
  try {
    if (params.get('result') === 'cancel') await cancelAttempt(attemptId);
    else await waitForAttempt(attemptId, { timeoutMs: 30_000 });
  } catch (error) {
    // Step 2 still finds the purchase if it was paid.
    console.error('Checkout not settled:', error);
  }
  history.replaceState(null, '', location.pathname);
}

// 2. Grant and finish what is paid, also after a tab that was closed too early.
for (const purchase of await getAvailablePurchases()) {
  if (!purchase.isFinishedWeb) await handlePurchase(purchase);
}

// 3. Show the products.
for (const product of products) {
  const button = document.createElement('button');
  button.textContent = \`\${product.title} \${product.displayPrice}\`;
  button.onclick = async () => {
    button.disabled = true;
    try {
      await requestPurchase(product.id, {
        returnUrl: \`\${location.origin}\${location.pathname}\`,
        idempotencyKey: crypto.randomUUID(),
      });
    } catch (error) {
      button.disabled = false;
      const code = error instanceof PurchaseError ? error.code : 'unknown';
      console.error('Purchase request failed:', code, error);
    }
  };
  document.body.append(button);
}`;

export const WINDOWS_COMPLETE = `use openiap_win::store::{tracking_id, MicrosoftStore};
use openiap_win::{ConsumableManager, PurchaseError, PurchaseStatus};

/// Buys an add-on and grants it. Returns false when the buyer closed the sheet.
/// store comes from init_connection. Run this on a worker thread: every Store call blocks.
/// saved_tracking_id is a GUID you stored before this purchase began.
fn buy(
    store: &MicrosoftStore,
    store_id: &str,
    saved_tracking_id: &str,
) -> Result<bool, PurchaseError> {
    // Step 1: read the add-on
    let product = store
        .fetch_products(&[store_id.to_owned()])?
        .into_iter()
        .next()
        .ok_or_else(|| PurchaseError::developer("the Store has no such add-on"))?;
    println!("{}: {}", product.title, product.display_price);

    // Step 2: buy it
    let result = store.request_purchase(store_id);
    match result.status {
        PurchaseStatus::Succeeded => {}
        PurchaseStatus::Cancelled => return Ok(false),
        PurchaseStatus::Failed => {
            return Err(result
                .error
                .unwrap_or_else(|| PurchaseError::developer("no error was given")))
        }
    }

    // Step 3: grant it, once per tracking id (your own code)
    grant_product_to_user(saved_tracking_id);

    // Step 4: report a developer-managed consumable as used, so it can be bought again
    if product.consumable_managed_by == Some(ConsumableManager::Developer) {
        store.fulfill_consumable(store_id, 1, tracking_id(saved_tracking_id)?)?;
    }
    Ok(true)
}`;

export const WEB_AVAILABLE_PURCHASES = `import { getAvailablePurchases } from './iap'; // see initConnection

// Owned non-consumables, unfinished consumables, and live subscriptions.
const purchases = await getAvailablePurchases();

for (const purchase of purchases) {
  console.log(purchase.productId, purchase.isFinishedWeb);
}`;

export const WINDOWS_AVAILABLE_PURCHASES = `use openiap_win::store::MicrosoftStore;
use openiap_win::PurchaseError;

fn available_purchases(store: &MicrosoftStore) -> Result<(), PurchaseError> {
    // Durables and subscriptions the Microsoft account has a license for.
    for license in store.store_ownership()? {
        println!("{} active: {}", license.product_id, license.is_active);
    }
    // Consumables that were bought but not fulfilled yet.
    for item in store.unfulfilled_consumables()? {
        println!("{} to fulfill: {}", item.product_id, item.quantity);
    }
    Ok(())
}`;

export const WEB_ACTIVE_SUBSCRIPTIONS = `import {
  hasActiveSubscriptions,
  getActiveSubscriptions,
} from './iap'; // see initConnection

// Check if user has any active subscription
if (await hasActiveSubscriptions()) {
  console.log('User has premium access');
}

// Get all active subscriptions; pass product ids to narrow the list
for (const sub of await getActiveSubscriptions()) {
  console.log('Active subscription:', sub.productId);
  console.log('Paid through:', sub.expirationDateWeb); // Unix milliseconds
  console.log('Renews:', sub.willRenewWeb); // false after a cancel at period end
  console.log('Next plan:', sub.pendingProductIdWeb); // a downgrade waiting for the renewal
}`;

export const WINDOWS_ACTIVE_SUBSCRIPTIONS = `use openiap_win::store::MicrosoftStore;
use openiap_win::{PurchaseError, StoreOwnership};

/// The Store lists durables and subscriptions together, so name your subscriptions.
fn active_subscriptions(
    store: &MicrosoftStore,
    subscription_ids: &[&str],
) -> Result<Vec<StoreOwnership>, PurchaseError> {
    let mut licenses = store.store_ownership()?;
    licenses.retain(|license| {
        license.is_active && subscription_ids.contains(&license.product_id.as_str())
    });
    Ok(licenses)
}

fn show_access(store: &MicrosoftStore) -> Result<(), PurchaseError> {
    let active = active_subscriptions(store, &["premium_monthly", "premium_yearly"])?;
    if !active.is_empty() {
        println!("User has premium access");
    }
    for subscription in active {
        // expires_at is in Unix milliseconds.
        println!(
            "{} expires {:?}",
            subscription.product_id, subscription.expires_at
        );
    }
    Ok(())
}`;

export const WEB_HAS_ACTIVE_SUBSCRIPTIONS = `import { hasActiveSubscriptions } from './iap'; // see initConnection

const isPremium = await hasActiveSubscriptions();
const hasProPlan = await hasActiveSubscriptions(['pro_monthly', 'pro_yearly']);`;

export const WINDOWS_HAS_ACTIVE_SUBSCRIPTIONS = `use openiap_win::store::MicrosoftStore;
use openiap_win::PurchaseError;

/// The Store lists durables and subscriptions together, so name your subscriptions.
fn has_pro_plan(store: &MicrosoftStore) -> Result<bool, PurchaseError> {
    Ok(store.store_ownership()?.iter().any(|license| {
        license.is_active && ["pro_monthly", "pro_yearly"].contains(&license.product_id.as_str())
    }))
}`;

export const WEB_RESTORE_PURCHASES = `import {
  getAvailablePurchases,
  finishTransaction,
} from './iap'; // see initConnection

// The server holds the account's purchases, so signing in restores them.
const handleRestore = async () => {
  const purchases = await getAvailablePurchases();
  // Your own call: your server reads the same list itself and grants from it.
  await askServerToGrant();
  for (const purchase of purchases) {
    if (!purchase.isFinishedWeb) await finishTransaction({ purchase });
  }
};`;

export const WINDOWS_RESTORE_PURCHASES = `use openiap_win::store::MicrosoftStore;
use openiap_win::PurchaseError;

/// The Store has no restore call: the Microsoft account's licenses are read again.
fn restore_purchases(store: &MicrosoftStore) -> Result<(), PurchaseError> {
    for license in store.store_ownership()? {
        if license.is_active {
            // Your own code: unlock the product.
            unlock_product(&license.product_id);
        }
    }
    Ok(())
}`;

export const WEB_MANAGE_SUBSCRIPTIONS = `import { deepLinkToSubscriptions } from './iap'; // see initConnection

// Open the payment provider's management page; a desktop app leaves returnUrl out
const manageSubscriptions = async () => {
  await deepLinkToSubscriptions({ returnUrl: location.href });
};`;

export const WINDOWS_MANAGE_SUBSCRIPTIONS = `use std::process::Command;

/// The crate has no call for this: open the Microsoft account page, where the
/// buyer cancels or renews.
fn manage_subscriptions() -> std::io::Result<()> {
    Command::new("rundll32.exe")
        .args([
            "url.dll,FileProtocolHandler",
            "https://account.microsoft.com/services",
        ])
        .spawn()?;
    Ok(())
}`;

export const WEB_VERIFY = `import { verifyPurchaseWithProvider, type PurchaseWeb } from '@hyodotdev/openiap-web';

const iapkitPayloadFor = (purchase: PurchaseWeb) =>
  purchase.store === 'stripe'
    ? { stripe: { checkoutSessionId: purchase.purchaseToken ?? '' } } // cs_…
    : { paddle: { transactionId: purchase.purchaseToken ?? '' } }; // txn_…

const verifyWithIapkit = async (purchase: PurchaseWeb) => {
  const { iapkit } = await verifyPurchaseWithProvider({
    provider: 'iapkit',
    iapkit: {
      apiKey: 'openiap-kit_pk_<your-publishable-key>',
      ...iapkitPayloadFor(purchase),
    },
  });

  return (
    iapkit?.isValid === true &&
    iapkit.state === 'entitled' &&
    iapkit.store === purchase.store &&
    iapkit.productId === purchase.productId
  );
};`;

export const WINDOWS_VERIFY = `use openiap_win::store::{MicrosoftStore, StoreIdKeys};
use openiap_win::PurchaseError;

/// The Store gives an app no receipt. The app makes Store ID keys instead and
/// sends them to your server, which verifies them with IAPKit.
/// "Microsoft Store purchases" below says where the tickets come from;
/// user_id is your own anonymous id.
fn verification_keys(
    store: &MicrosoftStore,
    collections_ticket: &str,
    purchase_ticket: Option<&str>, // subscriptions only
    user_id: &str,
) -> Result<StoreIdKeys, PurchaseError> {
    store.store_id_keys(collections_ticket, purchase_ticket, user_id)
}

// Next: the same section sends the keys to IAPKit.`;

export const DESKTOP_PAGE = `// shop.ts: the page in the app's window
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { Wake } from '@hyodotdev/openiap-web';
import {
  requestPurchase,
  waitForAttempt,
  cancelAttempt,
  getAvailablePurchases,
} from './iap';

const purchaseProduct = async (productId: string) => {
  const wake = new Wake();
  const left = new AbortController();
  const returnUrl = await invoke<string>('checkout_return_url');
  const unlisten = await listen<[string, string]>('checkout-return', (event) => {
    const [url, result] = event.payload;
    if (url !== returnUrl) return; // the return of an earlier checkout
    if (result === 'cancel') left.abort();
    wake.wake();
  });

  try {
    const attempt = await requestPurchase(productId, {
      returnUrl,
      idempotencyKey: crypto.randomUUID(),
    });
    const waited = await waitForAttempt(attempt.id, {
      wake,
      signal: left.signal,
      timeoutMs: 30 * 60_000,
    }).catch((error: unknown) => {
      if (left.signal.aborted) return attempt;
      throw error;
    });
    // The server closes the checkout the buyer left, unless it was paid after all.
    const settled = left.signal.aborted
      ? await cancelAttempt(attempt.id)
      : waited;

    if (settled.status === 'succeeded') {
      const purchases = await getAvailablePurchases();
      const purchase = purchases.find((item) => item.id === settled.id);
      if (purchase) await handlePurchase(purchase); // grant and finish, as on the web
    }
    return settled.status;
  } finally {
    unlisten();
  }
};`;

export const DESKTOP_BUILD = `// src-tauri/build.rs
fn main() {
    let manifest =
        tauri_build::AppManifest::new().commands(&["open_external", "checkout_return_url"]);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(manifest))
        .expect("tauri build configuration");
}`;

export const DESKTOP_CAPABILITY = `{
  "identifier": "shop",
  "windows": ["main"],
  "local": false,
  "remote": { "urls": ["https://shop.example.com"] },
  "permissions": [
    "core:event:default",
    "allow-open-external",
    "allow-checkout-return-url"
  ]
}`;

export const DESKTOP_SHELL = `// src-tauri/src/main.rs: the app around the page, on Linux and on Windows
use std::io::{BufRead, BufReader, Write};
use std::net::{TcpListener, TcpStream};
use std::process::Command;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Url};

/// Hosts the app may open: your provider's checkout and account pages, and your own server.
const HOSTS: &[&str] = &["checkout.stripe.com", "billing.stripe.com", "shop.example.com"];
const RETURN_PAGE: &str = "<!doctype html><title>Done</title><p>Return to the app.</p>";

/// Opens checkout in the system browser.
#[tauri::command]
fn open_external(url: Url) -> Result<(), String> {
    let known = url.host_str().is_some_and(|host| HOSTS.contains(&host));
    if url.scheme() != "https" || !known {
        return Err(format!("refused to open {url}"));
    }
    #[cfg(target_os = "linux")]
    let opened = Command::new("xdg-open").arg(url.as_str()).spawn();
    #[cfg(target_os = "windows")]
    let opened = Command::new("rundll32.exe")
        .args(["url.dll,FileProtocolHandler", url.as_str()])
        .spawn();
    opened.map(drop).map_err(|error| error.to_string())
}

/// Listens on 127.0.0.1 for the browser's return, then tells the page how checkout ended.
#[tauri::command]
fn checkout_return_url(app: AppHandle) -> Result<String, String> {
    // A random path, so no other page can fake the return.
    let mut token = [0u8; 16];
    getrandom::fill(&mut token).map_err(|error| error.to_string())?;
    let path = format!("/return/{:032x}", u128::from_be_bytes(token));

    let listener = TcpListener::bind("127.0.0.1:0").map_err(|error| error.to_string())?;
    listener.set_nonblocking(true).map_err(|error| error.to_string())?;
    let address = listener.local_addr().map_err(|error| error.to_string())?;
    let return_url = format!("http://{address}{path}");

    let url = return_url.clone();
    std::thread::spawn(move || {
        let deadline = Instant::now() + Duration::from_secs(30 * 60);
        while Instant::now() < deadline {
            let Ok((stream, _)) = listener.accept() else {
                std::thread::sleep(Duration::from_millis(200));
                continue;
            };
            if let Some(result) = answer(stream, &path) {
                let _ = app.emit("checkout-return", (&url, result));
                return;
            }
        }
    });
    Ok(return_url)
}

/// Answers one request: "success" or "cancel" for the return path, None for anything else.
fn answer(mut stream: TcpStream, path: &str) -> Option<&'static str> {
    stream.set_nonblocking(false).ok()?;
    stream.set_read_timeout(Some(Duration::from_secs(5))).ok()?;
    let mut lines = BufReader::new(stream.try_clone().ok()?).lines();
    let request = lines.next()?.ok()?;
    // Read the headers too; closing with unread data would reset the connection.
    while !lines.next()?.ok()?.is_empty() {}

    let target = request.strip_prefix("GET ")?.split(' ').next()?;
    let (target_path, query) = target.split_once('?').unwrap_or((target, ""));
    let (status, body) = if target_path == path {
        ("200 OK", RETURN_PAGE)
    } else {
        ("404 Not Found", "")
    };
    let _ = write!(
        stream,
        "HTTP/1.1 {status}\\r\\nContent-Type: text/html\\r\\nContent-Length: {}\\r\\nConnection: close\\r\\n\\r\\n{body}",
        body.len()
    );
    if target_path != path {
        return None;
    }
    let cancelled = query.split('&').any(|pair| pair == "result=cancel");
    Some(if cancelled { "cancel" } else { "success" })
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![open_external, checkout_return_url])
        .run(tauri::generate_context!())
        .expect("the Tauri runtime failed");
}`;
