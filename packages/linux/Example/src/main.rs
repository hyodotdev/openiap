//! Linux example app: the web sample in a Tauri window, with hosted checkout bridged to the system browser.

use std::time::{Duration, Instant};

use tauri::{Manager, State, WebviewUrl, WebviewWindowBuilder};

use hosted_checkout::{
    external_url, page_url, server_capability, server_url, BridgeError, Launch, DEFAULT_SERVER,
};

mod hosted_checkout;

/// What the bridge grants, to the exact SERVER_URL origin only; capabilities/default.json lists the same for the contract test.
const BRIDGE_PERMISSIONS: &[&str] = &[
    "core:event:default",
    "allow-channel",
    "allow-checkout-return-url",
    "allow-close-checkout-return",
    "allow-open-external",
    "allow-iapkit-config",
];

/// Hosts `open_external` opens over https: Stripe checkout and billing portal, and Paddle's customer portal.
const EXTERNAL_HOSTS: &[&str] = &[
    "checkout.stripe.com",
    "billing.stripe.com",
    "customer-portal.paddle.com",
    "sandbox-customer-portal.paddle.com",
];

/// OpenIAP has no Linux store adapter, so you distribute every build yourself, and it sells through hosted checkout (Stripe or Paddle).
#[tauri::command]
fn channel() -> &'static str {
    "desktop-direct"
}

/// Opens hosted checkout or an account page in the default browser with xdg-open; OPENIAP_OPEN=print logs the URL instead, for automated runs.
#[tauri::command(async)]
fn open_external(url: String, launch: State<'_, Launch>) -> Result<(), BridgeError> {
    let url = external_url(&url, EXTERNAL_HOSTS, &launch.checkout_origins)?;
    if std::env::var("OPENIAP_OPEN").as_deref() == Ok("print") {
        println!("OPEN_URL {url}");
        return Ok(());
    }
    let opener = std::process::Command::new("xdg-open")
        .arg(url.as_str())
        .spawn()?;
    opened(opener, Duration::from_secs(3))
}

/// Fails when the opener exits unsuccessfully within `wait`; one that still runs may have become the browser itself.
fn opened(mut opener: std::process::Child, wait: Duration) -> Result<(), BridgeError> {
    let deadline = Instant::now() + wait;
    while Instant::now() < deadline {
        match opener.try_wait()? {
            Some(status) if status.success() => return Ok(()),
            Some(status) => {
                return Err(BridgeError::new(
                    "service-error",
                    format!("xdg-open could not open the browser ({status})"),
                ))
            }
            None => std::thread::sleep(Duration::from_millis(50)),
        }
    }
    // Reaps the opener once it ends.
    std::thread::spawn(move || opener.wait());
    Ok(())
}

fn main() {
    let server = match std::env::var("SERVER_URL") {
        Ok(value) if !value.trim().is_empty() => value,
        _ => DEFAULT_SERVER.to_owned(),
    };
    let server = server_url(&server).unwrap_or_else(|error| {
        eprintln!("{error}");
        std::process::exit(1)
    });
    tauri::Builder::default()
        .manage(Launch::new(Some(&server)))
        .invoke_handler(tauri::generate_handler![
            channel,
            hosted_checkout::checkout_return_url,
            hosted_checkout::close_checkout_return,
            open_external,
            hosted_checkout::iapkit_config
        ])
        .setup(move |app| {
            app.add_capability(server_capability(&server, BRIDGE_PERMISSIONS))?;
            WebviewWindowBuilder::new(app, "main", WebviewUrl::External(page_url(&server)))
                .title("OpenIAP Linux Example")
                .inner_size(480.0, 820.0)
                // Other pages, checkout included, open in the default browser through open_external.
                .on_navigation(move |url| {
                    // WebKitGTK may load about:blank before the server page.
                    let stays = url.origin() == server.origin() || url.as_str() == "about:blank";
                    if !stays {
                        eprintln!("blocked navigation away from the app page: {url}");
                    }
                    stays
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("the Tauri runtime failed");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn open_external_opens_the_checkout_hosts() {
        for good in [
            "https://checkout.stripe.com/c/pay/cs_test_a1#fid",
            "https://billing.stripe.com/p/session/test_1",
            "https://sandbox-customer-portal.paddle.com/cpl_1",
            "https://customer-portal.paddle.com/cpl_1",
        ] {
            assert!(external_url(good, EXTERNAL_HOSTS, &[]).is_ok(), "{good}");
        }
        let microsoft = "https://account.microsoft.com/services";
        assert!(external_url(microsoft, EXTERNAL_HOSTS, &[]).is_err());
    }

    #[test]
    fn an_opener_that_fails_is_reported() {
        let run = |script: &str| {
            let opener = std::process::Command::new("sh")
                .args(["-c", script])
                .spawn()
                .unwrap();
            opened(opener, Duration::from_millis(500))
        };
        assert!(run("exit 0").is_ok());
        assert_eq!(run("exit 3").unwrap_err().code, "service-error");
        assert!(run("sleep 1").is_ok());
    }

    #[test]
    fn capabilities_list_the_granted_permissions() {
        let listed: serde_json::Value =
            serde_json::from_str(include_str!("../capabilities/default.json")).unwrap();
        assert_eq!(listed["permissions"], serde_json::json!(BRIDGE_PERMISSIONS));
    }
}
