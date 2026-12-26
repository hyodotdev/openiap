//! Windows example app: the web sample in a Tauri window, with purchases bridged to native code.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{Manager, State, Url, WebviewUrl, WebviewWindowBuilder};

use hosted_checkout::{
    external_url, page_url, server_capability, server_url, BridgeError, Launch, DEFAULT_SERVER,
};

// One file for both examples, kept in the Linux one.
#[path = "../../../linux/Example/src/hosted_checkout.rs"]
mod hosted_checkout;
mod store;

/// What the bridge grants: capabilities/default.json lists the same for the bundled page, `server_capability` for the server's origin.
const BRIDGE_PERMISSIONS: &[&str] = &[
    "core:event:default",
    "allow-channel",
    "allow-checkout-return-url",
    "allow-close-checkout-return",
    "allow-open-external",
    "allow-store-products",
    "allow-store-purchase",
    "allow-store-fulfill",
    "allow-store-unfulfilled",
    "allow-store-ownership",
    "allow-store-app-license",
    "allow-store-id-keys",
    "allow-iapkit-config",
];

/// Hosts `open_external` opens over https: Stripe checkout and billing portal, Paddle's customer portal, and the Microsoft account and redeem pages.
const EXTERNAL_HOSTS: &[&str] = &[
    "checkout.stripe.com",
    "billing.stripe.com",
    "customer-portal.paddle.com",
    "sandbox-customer-portal.paddle.com",
    "account.microsoft.com",
    "www.microsoft.com",
];

/// A packaged process (one with package identity) buys through the Microsoft Store; any other build is one you distribute yourself, and sells through hosted checkout (Stripe or Paddle).
#[tauri::command]
fn channel() -> &'static str {
    if openiap_win::store::has_package_identity() {
        "microsoft-store"
    } else {
        "desktop-direct"
    }
}

/// Opens hosted checkout or an account page in the system browser; OPENIAP_OPEN=print logs the URL instead, for automated runs.
#[tauri::command]
fn open_external(url: String, launch: State<'_, Launch>) -> Result<(), BridgeError> {
    let url = external_url(&url, EXTERNAL_HOSTS, &launch.checkout_origins)?;
    if std::env::var("OPENIAP_OPEN").as_deref() == Ok("print") {
        println!("OPEN_URL {url}");
        return Ok(());
    }
    // rundll32 passes the URL through untouched; `cmd /c start` would split it at `&`.
    std::process::Command::new("rundll32.exe")
        .args(["url.dll,FileProtocolHandler", url.as_str()])
        .spawn()?;
    Ok(())
}

/// The window stays on the page it loaded: the sample server's origin, or the bundled page (`http://tauri.localhost` on Windows).
fn stays_in_app(url: &Url, server: Option<&Url>) -> bool {
    match server {
        Some(server) => url.origin() == server.origin(),
        None => {
            url.scheme() == "http"
                && url.host_str() == Some("tauri.localhost")
                && url.port().is_none()
        }
    }
}

/// Reports a startup failure and exits; a release build has no console, so it also shows a message box.
fn fatal(message: &str) -> ! {
    eprintln!("{message}");
    #[cfg(not(debug_assertions))]
    unsafe {
        use windows::core::{w, HSTRING};
        use windows::Win32::UI::WindowsAndMessaging::{MessageBoxW, MB_ICONERROR, MB_OK};
        MessageBoxW(
            None,
            &HSTRING::from(message),
            w!("OpenIAP Windows Example"),
            MB_OK | MB_ICONERROR,
        );
    }
    std::process::exit(1)
}

/// The sample server to load; None is a packaged build without SERVER_URL, as a Store-distributed one is, which loads the bundled page.
fn server_from_env() -> Option<Url> {
    let value = match std::env::var("SERVER_URL") {
        Ok(value) if !value.trim().is_empty() => value,
        _ if openiap_win::store::has_package_identity() => return None,
        _ => DEFAULT_SERVER.to_owned(),
    };
    Some(server_url(&value).unwrap_or_else(|error| fatal(&error)))
}

fn main() {
    let server = server_from_env();
    let result = tauri::Builder::default()
        .manage(Launch::new(server.as_ref()))
        .invoke_handler(tauri::generate_handler![
            channel,
            hosted_checkout::checkout_return_url,
            hosted_checkout::close_checkout_return,
            open_external,
            store::store_products,
            store::store_purchase,
            store::store_fulfill,
            store::store_unfulfilled,
            store::store_ownership,
            store::store_app_license,
            store::store_id_keys,
            hosted_checkout::iapkit_config
        ])
        .setup(move |app| {
            let page = match &server {
                Some(server) => {
                    app.add_capability(server_capability(server, BRIDGE_PERMISSIONS))?;
                    WebviewUrl::External(page_url(server))
                }
                None => WebviewUrl::App("index.html".into()),
            };
            // A missing WebView2 runtime fails here; without the message a release build would exit silently.
            if let Err(error) = WebviewWindowBuilder::new(app, "main", page)
                .title("OpenIAP Windows Example")
                .inner_size(480.0, 820.0)
                // Other pages, checkout included, open in the system browser through open_external.
                .on_navigation(move |url| {
                    let stays = stays_in_app(url, server.as_ref());
                    if !stays {
                        eprintln!("blocked navigation away from the app page: {url}");
                    }
                    stays
                })
                .build()
            {
                fatal(&format!(
                    "The window could not open; install the Microsoft Edge WebView2 Runtime. ({error})"
                ));
            }
            Ok(())
        })
        .run(tauri::generate_context!());
    if let Err(error) = result {
        fatal(&format!("The app could not start. ({error})"));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn open_external_opens_the_checkout_and_account_hosts() {
        for good in [
            "https://checkout.stripe.com/c/pay/cs_test_a1#fid",
            "https://billing.stripe.com/p/session/test_1",
            "https://sandbox-customer-portal.paddle.com/cpl_1",
            "https://customer-portal.paddle.com/cpl_1",
            "https://account.microsoft.com/services",
            "https://www.microsoft.com/redeem",
        ] {
            assert!(external_url(good, EXTERNAL_HOSTS, &[]).is_ok(), "{good}");
        }
        assert!(external_url("https://microsoft.com/redeem", EXTERNAL_HOSTS, &[]).is_err());
    }

    #[test]
    fn the_window_stays_on_its_page() {
        let server: Url = "http://localhost:8787/?account=a".parse().unwrap();
        let on_server = |url: &str| stays_in_app(&url.parse().unwrap(), Some(&server));
        assert!(on_server("http://localhost:8787/?account=b#/purchase"));
        assert!(!on_server("http://localhost:8788/"));
        assert!(!on_server("http://127.0.0.1:8787/"));
        assert!(!on_server("https://checkout.stripe.com/c/pay"));
        let bundled = |url: &str| stays_in_app(&url.parse().unwrap(), None);
        assert!(bundled("http://tauri.localhost/index.html"));
        assert!(!bundled("https://tauri.localhost/"));
        assert!(!bundled("http://localhost:8787/"));
        assert!(!bundled("https://checkout.stripe.com/c/pay"));
    }

    #[test]
    fn the_bundled_page_gets_the_same_permissions() {
        let bundled: serde_json::Value =
            serde_json::from_str(include_str!("../capabilities/default.json")).unwrap();
        assert!(
            bundled.get("remote").is_none(),
            "the static capability is the bundled page's"
        );
        assert_eq!(
            bundled["permissions"],
            serde_json::json!(BRIDGE_PERMISSIONS)
        );
    }
}
