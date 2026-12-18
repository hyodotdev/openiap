//! Windows example app: the web sample in a Tauri window, with purchases bridged to native code.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::collections::HashSet;
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::ipc::CapabilityBuilder;
use tauri::{
    AppHandle, Emitter, Manager, State, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
};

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

/// What the commands know about this launch.
struct Launch {
    /// Origins besides `EXTERNAL_HOSTS` that `open_external` opens: SERVER_URL's and PUBLIC_URL's, which serve the Paddle checkout page.
    checkout_origins: Vec<Url>,
    /// Return URLs whose listener still waits; removing one ends it.
    open_returns: OpenReturns,
}

#[derive(Default)]
struct OpenReturns(Mutex<HashSet<String>>);

impl OpenReturns {
    fn open(&self, url: String) {
        self.lock().insert(url);
    }

    fn close(&self, url: &str) {
        self.lock().remove(url);
    }

    fn contains(&self, url: &str) -> bool {
        self.lock().contains(url)
    }

    fn lock(&self) -> std::sync::MutexGuard<'_, HashSet<String>> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

/// The `{ code, message, hresult? }` shape the page turns into a `PurchaseError`; `message` carries neither of the others.
#[derive(Debug, Serialize)]
pub struct BridgeError {
    code: String,
    message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    hresult: Option<i32>,
}

impl BridgeError {
    pub fn new(code: &str, message: impl Into<String>) -> Self {
        Self {
            code: code.to_owned(),
            message: message.into(),
            hresult: None,
        }
    }
}

impl From<std::io::Error> for BridgeError {
    fn from(error: std::io::Error) -> Self {
        Self::new("service-error", error.to_string())
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StoreProductDto {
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
    subscription_period: Option<PeriodDto>,
}

/// A consumable the Store account owns but the app has not fulfilled.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UnfulfilledDto {
    product_id: String,
    store_id: String,
    quantity: u32,
}

/// The Client Protocol `SubscriptionPeriod`.
#[derive(Serialize)]
pub struct PeriodDto {
    unit: &'static str,
    value: u32,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StoreOwnershipDto {
    product_id: String,
    store_id: String,
    is_active: bool,
    expires_at: Option<i64>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StoreIdKeysDto {
    collections_key: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    purchase_key: Option<String>,
}

/// IAPKit settings for purchase verification; the key is a publishable one, safe in an app.
#[derive(Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct IapkitConfigDto {
    api_key: Option<String>,
    base_url: Option<String>,
}

#[derive(Serialize)]
pub struct StorePurchaseDto {
    status: &'static str,
    error: Option<BridgeError>,
}

/// A packaged process (one with package identity) buys through the Microsoft Store; any other build is directly distributed and sells through hosted checkout (Stripe or Paddle).
#[tauri::command]
fn channel() -> &'static str {
    if openiap_microsoft_store::store::has_package_identity() {
        "microsoft-store"
    } else {
        "desktop-direct"
    }
}

const RETURN_WAIT: Duration = Duration::from_secs(30 * 60);
const RETURN_PAGE: &str =
    "<!doctype html><title>Return to the app</title><p>Return to the app. You can close this tab.</p>";

/// The `checkout-return` event: `return_url` tells one checkout's return from an earlier one's.
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct CheckoutReturn {
    return_url: String,
    result: &'static str,
}

/// One-shot loopback for the checkout return, at `/return/<token>`; the hit tells the page how checkout ended so it re-queries the server. Each checkout gets its own token, so no other local page, and no earlier checkout's URL, can fake this return.
#[tauri::command]
fn checkout_return_url(app: AppHandle, launch: State<'_, Launch>) -> Result<String, BridgeError> {
    let path = format!("/return/{}", random_token()?);
    let listener = TcpListener::bind("127.0.0.1:0")?;
    listener.set_nonblocking(true)?;
    let port = listener.local_addr()?.port();
    let url = format!("http://127.0.0.1:{port}{path}");
    let return_url = url.clone();
    launch.open_returns.open(url.clone());
    std::thread::spawn(move || {
        let launch = app.state::<Launch>();
        let result = wait_for_return(&listener, &path, RETURN_WAIT, || {
            launch.open_returns.contains(&return_url)
        });
        launch.open_returns.close(&return_url);
        if let Some(result) = result {
            let _ = app.emit("checkout-return", CheckoutReturn { return_url, result });
        }
    });
    Ok(url)
}

/// How checkout ended, once the browser returns; None after `wait` or once `is_open` says no.
fn wait_for_return(
    listener: &TcpListener,
    path: &str,
    wait: Duration,
    is_open: impl Fn() -> bool,
) -> Option<&'static str> {
    let deadline = Instant::now() + wait;
    while Instant::now() < deadline && is_open() {
        match listener.accept() {
            Ok((stream, _)) => {
                if let Some(result) = answer(stream, path) {
                    return Some(result);
                }
            }
            Err(_) => std::thread::sleep(Duration::from_millis(200)),
        }
    }
    None
}

/// Closes the listener of a checkout that failed, so its port is not held for the rest of `RETURN_WAIT`.
#[tauri::command]
fn close_checkout_return(return_url: String, launch: State<'_, Launch>) {
    launch.open_returns.close(&return_url);
}

/// A whole request head arrives within this time, or the connection is dropped.
const HEAD_WAIT: Duration = Duration::from_secs(5);
const MAX_HEAD: usize = 64 * 1024;

/// The request up to the blank line after its headers; None for an idle, cut off or oversized one.
fn read_head(stream: &mut TcpStream) -> Option<Vec<u8>> {
    let deadline = Instant::now() + HEAD_WAIT;
    let mut head = Vec::new();
    let mut chunk = [0u8; 2048];
    while !head.windows(4).any(|end| end == b"\r\n\r\n") {
        let left = deadline.saturating_duration_since(Instant::now());
        // A zero timeout is refused, so this also ends the wait at the deadline.
        stream.set_read_timeout(Some(left)).ok()?;
        let read = stream.read(&mut chunk).ok()?;
        if read == 0 || head.len() + read > MAX_HEAD {
            return None;
        }
        head.extend_from_slice(&chunk[..read]);
    }
    Some(head)
}

/// Answers one request; the checkout result only for the return path (browsers also ask for /favicon.ico).
fn answer(mut stream: TcpStream, path: &str) -> Option<&'static str> {
    let _ = stream.set_nonblocking(false);
    // A browser's idle preconnect sends nothing; answering it would make the browser's later reuse fail.
    let head = read_head(&mut stream)?;
    let result = checkout_result(&head, path);
    let (status, body) = match result {
        Some(_) => ("200 OK", RETURN_PAGE),
        None => ("404 Not Found", ""),
    };
    let _ = write!(
        stream,
        "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    result
}

/// How checkout ended, from a `GET` of exactly `path`; any other request is None.
fn checkout_result(head: &[u8], path: &str) -> Option<&'static str> {
    let line = head.split(|byte| *byte == b'\r' || *byte == b'\n').next()?;
    let mut parts = std::str::from_utf8(line).ok()?.split(' ');
    let (Some("GET"), Some(target)) = (parts.next(), parts.next()) else {
        return None;
    };
    let (target_path, query) = target.split_once('?').unwrap_or((target, ""));
    if target_path != path {
        return None;
    }
    let cancelled = query.split('&').any(|pair| pair == "result=cancel");
    Some(if cancelled { "cancel" } else { "success" })
}

/// 128 random bits as hex, for one checkout's return path.
fn random_token() -> Result<String, BridgeError> {
    let mut bytes = [0u8; 16];
    getrandom::fill(&mut bytes).map_err(|error| {
        BridgeError::new("service-error", format!("no random source ({error})"))
    })?;
    Ok(bytes.iter().map(|byte| format!("{byte:02x}")).collect())
}

/// Hosts `open_external` opens over https: Stripe checkout and billing portal, Paddle's customer portal, and the Microsoft account and redeem pages.
const EXTERNAL_HOSTS: &[&str] = &[
    "checkout.stripe.com",
    "billing.stripe.com",
    "customer-portal.paddle.com",
    "sandbox-customer-portal.paddle.com",
    "account.microsoft.com",
    "www.microsoft.com",
];

/// The URL to open: https on an `EXTERNAL_HOSTS` host, or a page of a checkout origin; anything else is refused.
fn external_url(value: &str, checkout_origins: &[Url]) -> Result<Url, BridgeError> {
    let refuse = || {
        BridgeError::new(
            "developer-error",
            format!("open_external opens only checkout and account pages, not {value}"),
        )
    };
    let url: Url = value.parse().map_err(|_| refuse())?;
    if !url.username().is_empty() || url.password().is_some() {
        return Err(refuse());
    }
    let known_host = url.scheme() == "https"
        && url.port().is_none()
        && url
            .host_str()
            .is_some_and(|host| EXTERNAL_HOSTS.contains(&host));
    let checkout_page = checkout_origins
        .iter()
        .any(|origin| origin.origin() == url.origin());
    if known_host || checkout_page {
        Ok(url)
    } else {
        Err(refuse())
    }
}

/// Opens hosted checkout or an account page in the system browser; OPENIAP_OPEN=print logs the URL instead, for automated runs.
#[tauri::command]
fn open_external(url: String, launch: State<'_, Launch>) -> Result<(), BridgeError> {
    let url = external_url(&url, &launch.checkout_origins)?;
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

#[tauri::command]
async fn store_products(window: WebviewWindow) -> Result<Vec<StoreProductDto>, BridgeError> {
    store::products(window).await
}

#[tauri::command]
async fn store_purchase(
    window: WebviewWindow,
    store_id: String,
) -> Result<StorePurchaseDto, BridgeError> {
    store::purchase(window, store_id).await
}

/// finishTransaction for a consumable; `tracking_id` is a GUID the page keeps and reuses on retry.
#[tauri::command]
async fn store_fulfill(
    window: WebviewWindow,
    store_id: String,
    quantity: u32,
    tracking_id: String,
) -> Result<(), BridgeError> {
    store::fulfill(window, store_id, quantity, tracking_id).await
}

/// Consumables the Store account owns but the app has not fulfilled, to finish after a crash or on another device.
#[tauri::command]
async fn store_unfulfilled(window: WebviewWindow) -> Result<Vec<UnfulfilledDto>, BridgeError> {
    store::unfulfilled(window).await
}

#[tauri::command]
async fn store_ownership(window: WebviewWindow) -> Result<Vec<StoreOwnershipDto>, BridgeError> {
    store::ownership(window).await
}

#[tauri::command]
async fn store_app_license(window: WebviewWindow) -> Result<String, BridgeError> {
    store::app_license(window).await
}

/// Keys for the signed-in Store account from IAPKit's service tickets, so IAPKit can read its purchases; `purchase_ticket` only for a subscription.
#[tauri::command]
async fn store_id_keys(
    window: WebviewWindow,
    collections_ticket: String,
    purchase_ticket: Option<String>,
) -> Result<StoreIdKeysDto, BridgeError> {
    store::id_keys(window, collections_ticket, purchase_ticket).await
}

/// OPENIAP_IAPKIT_API_KEY and OPENIAP_IAPKIT_BASE_URL (a local IAPKit origin); unset leaves verification off.
#[tauri::command]
fn iapkit_config() -> Result<IapkitConfigDto, BridgeError> {
    iapkit_settings(|name| std::env::var(name).ok())
}

/// Refuses a secret admin key here, so it never reaches the page; the page reports the refusal.
fn iapkit_settings(read: impl Fn(&str) -> Option<String>) -> Result<IapkitConfigDto, BridgeError> {
    let read = |name: &str| {
        read(name)
            .map(|value| value.trim().to_owned())
            .filter(|value| !value.is_empty())
    };
    let api_key = read("OPENIAP_IAPKIT_API_KEY");
    if api_key
        .as_deref()
        .is_some_and(|key| key.starts_with("openiap-kit_sk_"))
    {
        return Err(BridgeError::new(
            "developer-error",
            "OPENIAP_IAPKIT_API_KEY is an openiap-kit_sk_ secret key; use an openiap-kit_pk_ publishable key",
        ));
    }
    Ok(IapkitConfigDto {
        api_key,
        base_url: read("OPENIAP_IAPKIT_BASE_URL"),
    })
}

const DEFAULT_SERVER: &str = "http://localhost:8787";

/// Only a loopback http origin may load in the window.
fn server_url(value: &str) -> Result<Url, String> {
    let refuse = || {
        format!(
            "SERVER_URL must be http://localhost:<port> or http://127.0.0.1:<port>, not {value}"
        )
    };
    let url: Url = value.trim().parse().map_err(|_| refuse())?;
    let loopback = matches!(url.host_str(), Some("localhost" | "127.0.0.1"));
    if url.scheme() != "http" || !loopback || !url.username().is_empty() || url.password().is_some()
    {
        return Err(refuse());
    }
    Ok(url)
}

/// The sample server's PUBLIC_URL when the app gets it too (https, or loopback http), since its Paddle checkout page is served there.
fn public_url() -> Option<Url> {
    let url: Url = std::env::var("PUBLIC_URL").ok()?.trim().parse().ok()?;
    (url.scheme() == "https" && url.username().is_empty() && url.password().is_none()
        || server_url(url.as_str()).is_ok())
    .then_some(url)
}

/// SERVER_URL's origin in both loopback spellings (the server names its Paddle page with `localhost`), plus PUBLIC_URL's.
fn checkout_origins(server: Option<&Url>, public: Option<Url>) -> Vec<Url> {
    let mut origins: Vec<Url> = server.into_iter().cloned().collect();
    if let Some(server) = server {
        let twin = match server.host_str() {
            Some("localhost") => Some("127.0.0.1"),
            Some("127.0.0.1") => Some("localhost"),
            _ => None,
        };
        let mut other = server.clone();
        if let Some(host) = twin {
            if other.set_host(Some(host)).is_ok() {
                origins.push(other);
            }
        }
    }
    origins.extend(public);
    origins
}

/// Grants the bridge to the exact sample server origin, not to any other localhost page.
fn server_capability(server: &Url) -> CapabilityBuilder {
    let capability = CapabilityBuilder::new("sample-server")
        .local(false)
        .remote(server.origin().ascii_serialization())
        .window("main");
    BRIDGE_PERMISSIONS
        .iter()
        .fold(capability, |capability, permission| {
            capability.permission(*permission)
        })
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

fn main() {
    // A packaged build started without SERVER_URL, as a Store-distributed one is, has no sample server: it loads the bundled page and buys through the Store.
    let server = match std::env::var("SERVER_URL") {
        Ok(value) if !value.trim().is_empty() => Some(value),
        _ => (!openiap_microsoft_store::store::has_package_identity())
            .then(|| DEFAULT_SERVER.to_owned()),
    }
    .map(|value| server_url(&value).unwrap_or_else(|error| fatal(&error)));
    let launch = Launch {
        checkout_origins: checkout_origins(server.as_ref(), public_url()),
        open_returns: OpenReturns::default(),
    };
    let result = tauri::Builder::default()
        .manage(launch)
        .invoke_handler(tauri::generate_handler![
            channel,
            checkout_return_url,
            close_checkout_return,
            open_external,
            store_products,
            store_purchase,
            store_fulfill,
            store_unfulfilled,
            store_ownership,
            store_app_license,
            store_id_keys,
            iapkit_config
        ])
        .setup(move |app| {
            if let Some(server) = &server {
                app.add_capability(server_capability(server))?;
            }
            let origin = server.clone();
            let page = match server {
                Some(mut url) => {
                    let account =
                        std::env::var("APP_ACCOUNT").unwrap_or_else(|_| "dev-account".into());
                    url.query_pairs_mut().append_pair("account", &account);
                    WebviewUrl::External(url)
                }
                None => WebviewUrl::App("index.html".into()),
            };
            // A missing WebView2 runtime fails here; without the message a release build would exit silently.
            if let Err(error) = WebviewWindowBuilder::new(app, "main", page)
                .title("OpenIAP Windows Example")
                .inner_size(480.0, 820.0)
                // Other pages, checkout included, open in the system browser through open_external.
                .on_navigation(move |url| {
                    let stays = stays_in_app(url, origin.as_ref());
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
    fn only_loopback_http_servers_load() {
        for good in [
            "http://localhost:8787",
            "http://127.0.0.1:3000/",
            " http://LOCALHOST:8787/path ",
        ] {
            assert!(server_url(good).is_ok(), "{good}");
        }
        for bad in [
            "https://localhost:8787",
            "http://example.com",
            "http://localhost.example.com:8787",
            "http://[::1]:8787",
            "http://user@localhost:8787",
            "file:///C:/index.html",
            "localhost:8787",
            "",
        ] {
            assert!(server_url(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn only_the_tokened_return_path_answers() {
        let path = "/return/00112233445566778899aabbccddeeff";
        let get = |target: &str| {
            checkout_result(
                format!("GET {target} HTTP/1.1\r\nHost: x\r\n\r\n").as_bytes(),
                path,
            )
        };
        assert_eq!(get(path), Some("success"));
        assert_eq!(
            get(&format!("{path}?attempt=a&result=success")),
            Some("success")
        );
        assert_eq!(
            get(&format!("{path}?attempt=a&result=cancel")),
            Some("cancel")
        );
        assert_eq!(
            get(&format!("{path}?attempt=a&xresult=cancel")),
            Some("success")
        );
        for other in [
            "/return",
            "/return/",
            "/return?result=cancel",
            "/return/ffffffffffffffffffffffffffffffff",
            "/return/00112233445566778899aabbccddeeff/x",
            "/favicon.ico",
        ] {
            assert_eq!(get(other), None, "{other}");
        }
        assert_eq!(
            checkout_result(format!("POST {path} HTTP/1.1\r\n").as_bytes(), path),
            None
        );
        assert_eq!(checkout_result(b"", path), None);
    }

    #[test]
    fn return_tokens_are_128_random_bits() {
        let token = random_token().unwrap();
        assert_eq!(token.len(), 32);
        assert!(token.bytes().all(|byte| byte.is_ascii_hexdigit()));
        assert_ne!(token, random_token().unwrap());
    }

    /// What `answer` returns and sends back for a request written in these parts.
    fn answered(parts: &[&str], path: &str) -> (Option<&'static str>, String) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let mut client = TcpStream::connect(listener.local_addr().unwrap()).unwrap();
        let (stream, _) = listener.accept().unwrap();
        std::thread::scope(|scope| {
            let server = scope.spawn(move || answer(stream, path));
            for part in parts {
                client.write_all(part.as_bytes()).unwrap();
                std::thread::sleep(Duration::from_millis(50));
            }
            client.shutdown(std::net::Shutdown::Write).unwrap();
            let mut response = String::new();
            let _ = client.read_to_string(&mut response);
            (server.join().unwrap(), response)
        })
    }

    #[test]
    fn a_request_is_answered_once_its_head_is_complete() {
        let (result, response) = answered(
            &[
                "GET /return/a?res",
                "ult=cancel HTTP/1.1\r\nHost: x\r\n",
                "\r\n",
            ],
            "/return/a",
        );
        assert_eq!(result, Some("cancel"));
        assert!(response.starts_with("HTTP/1.1 200 OK\r\n"), "{response}");
        let (result, response) = answered(&["GET /favicon.ico HTTP/1.1\r\n\r\n"], "/return/a");
        assert_eq!(result, None);
        assert!(response.starts_with("HTTP/1.1 404 "), "{response}");
        // An idle preconnect and a cut-off request get no answer.
        for parts in [&[][..], &["GET /return/a?result=can"]] {
            assert_eq!(answered(parts, "/return/a"), (None, String::new()));
        }
    }

    #[test]
    fn a_closed_checkout_return_stops_waiting() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        listener.set_nonblocking(true).unwrap();
        let returns = OpenReturns::default();
        returns.open("a".into());
        returns.open("b".into());
        // A wait that ignored the close would run out its 10 s instead of hanging the suite.
        let wait = Duration::from_secs(10);
        let started = Instant::now();
        std::thread::scope(|scope| {
            let waiting = scope
                .spawn(|| wait_for_return(&listener, "/return/a", wait, || returns.contains("a")));
            returns.close("a");
            assert_eq!(waiting.join().unwrap(), None);
        });
        assert!(started.elapsed() < wait / 2, "{:?}", started.elapsed());
        assert!(returns.contains("b"));
    }

    #[test]
    fn iapkit_settings_refuse_a_secret_key_without_repeating_it() {
        let with = |key: &'static str| {
            iapkit_settings(move |name| (name == "OPENIAP_IAPKIT_API_KEY").then(|| key.into()))
        };
        let refusal = with(" openiap-kit_sk_hidden ").unwrap_err();
        assert_eq!(refusal.code, "developer-error");
        assert!(!refusal.message.contains("hidden"));
        assert_eq!(
            with(" openiap-kit_pk_test ").unwrap().api_key.as_deref(),
            Some("openiap-kit_pk_test")
        );
        assert_eq!(with(" ").unwrap(), IapkitConfigDto::default());
    }

    #[test]
    fn the_checkout_return_names_its_url() {
        let event = CheckoutReturn {
            return_url: "http://127.0.0.1:5000/return/a".into(),
            result: "cancel",
        };
        assert_eq!(
            serde_json::to_value(event).unwrap(),
            serde_json::json!({
                "returnUrl": "http://127.0.0.1:5000/return/a",
                "result": "cancel"
            })
        );
    }

    #[test]
    fn checkout_origins_cover_both_loopback_spellings_of_the_server() {
        let server: Url = "http://127.0.0.1:8787".parse().unwrap();
        let origins = checkout_origins(Some(&server), None);
        assert!(external_url("http://localhost:8787/paddle/checkout", &origins).is_ok());
        assert!(external_url("http://127.0.0.1:8787/paddle/checkout", &origins).is_ok());
        assert!(external_url("http://localhost:8788/paddle/checkout", &origins).is_err());
        assert!(checkout_origins(None, None).is_empty());
    }

    #[test]
    fn open_external_allows_only_checkout_and_account_pages() {
        let server: Url = "http://localhost:8787".parse().unwrap();
        let origins = [server];
        for good in [
            "https://checkout.stripe.com/c/pay/cs_test_a1#fid",
            "https://billing.stripe.com/p/session/test_1",
            "https://sandbox-customer-portal.paddle.com/cpl_1",
            "https://customer-portal.paddle.com/cpl_1",
            "https://account.microsoft.com/services",
            "https://www.microsoft.com/redeem",
            "http://localhost:8787/paddle/checkout?_ptxn=txn_1&success=x",
        ] {
            assert!(external_url(good, &origins).is_ok(), "{good}");
        }
        for bad in [
            "http://checkout.stripe.com/c/pay/cs_test_a1",
            "https://checkout.stripe.com:8443/c/pay",
            "https://evil.example/checkout.stripe.com",
            "https://checkout.stripe.com.evil.example/",
            "https://user@checkout.stripe.com/",
            "https://microsoft.com/redeem",
            "http://localhost:9999/paddle/checkout",
            "http://127.0.0.1:8787/paddle/checkout",
            "file:///C:/Windows/System32/calc.exe",
            "ms-settings:privacy",
            "not a url",
        ] {
            assert!(external_url(bad, &origins).is_err(), "{bad}");
        }
        assert!(external_url("http://localhost:8787/paddle/checkout", &[]).is_err());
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
    fn the_bridge_is_granted_only_to_the_server_origin() {
        use tauri::ipc::RuntimeCapability;
        use tauri::utils::{acl::capability::CapabilityFile, url::UrlPattern};
        let server: Url = "http://LOCALHOST:8787/path?account=a".parse().unwrap();
        let CapabilityFile::Capability(remote) = server_capability(&server).build() else {
            panic!("one capability");
        };
        assert!(!remote.local);
        assert_eq!(remote.windows, ["main"]);
        assert_eq!(remote.permissions.len(), BRIDGE_PERMISSIONS.len());
        let urls = remote.remote.expect("a remote origin").urls;
        assert_eq!(urls, ["http://localhost:8787"]);
        let pattern: UrlPattern = urls[0].parse().unwrap();
        for url in [
            "http://localhost:8787/",
            "http://localhost:8787/?account=b#/purchase",
        ] {
            assert!(pattern.test(&url.parse().unwrap()), "{url}");
        }
        for url in [
            "http://localhost:8788/",
            "http://localhost/",
            "http://127.0.0.1:8787/",
            "https://localhost:8787/",
            "http://tauri.localhost/",
        ] {
            assert!(!pattern.test(&url.parse().unwrap()), "{url}");
        }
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
