//! Microsoft Store sample: the example apps' flow menu in a real top-level Win32 window (see README).

#[cfg(not(windows))]
fn main() {
    eprintln!("The Microsoft Store sample runs on Windows only.");
}

#[cfg(windows)]
fn main() -> windows::core::Result<()> {
    sample::run()
}

#[cfg(windows)]
mod sample {
    use std::sync::{Mutex, OnceLock};
    use std::thread;

    use openiap_microsoft_store::store::MicrosoftStore;
    use openiap_microsoft_store::PurchaseError;
    use windows::core::{w, Result, HSTRING, PCWSTR};
    use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
    use windows::Win32::Graphics::Gdi::{GetStockObject, DEFAULT_GUI_FONT};
    use windows::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows::Win32::UI::WindowsAndMessaging::*;

    /// Same ids and titles as every example app's home menu; unsupported flows say why.
    const MENU: [(&str, Option<&str>); 7] = [
        ("All Products", None),
        ("Purchase", None),
        (
            "Subscription Flow",
            Some("the Store gives an app no API to change or cancel a plan; buy a subscription add-on through Purchase"),
        ),
        ("Available Purchases", None),
        (
            "Offer Code Redemption",
            Some("the Microsoft Store has no offer-code API here"),
        ),
        (
            "Alternative Billing",
            Some("Store-distributed apps buy through the Store"),
        ),
        ("App Ownership", None),
    ];
    const OUTPUT_ID: i32 = 100;
    const WM_APP_AUTO: u32 = WM_APP + 1;

    static WINDOW: OnceLock<usize> = OnceLock::new();
    static OUTPUT: OnceLock<usize> = OnceLock::new();

    fn store_ids() -> Vec<String> {
        openiap_microsoft_store::parse_store_ids(
            &std::env::var("OPENIAP_MS_STORE_IDS").unwrap_or_default(),
        )
    }

    fn report(line: String) {
        static LOG: Mutex<String> = Mutex::new(String::new());
        println!("{line}");
        let mut log = LOG.lock().expect("log");
        log.push_str(&line);
        log.push_str("\r\n");
        if let Some(&output) = OUTPUT.get() {
            let _ = unsafe { SetWindowTextW(HWND(output as *mut _), &HSTRING::from(log.as_str())) };
        }
    }

    fn describe(error: &PurchaseError) -> String {
        format!("  error {error}")
    }

    /// Runs one menu flow on a worker thread; the Store UI is owned by the top-level window.
    fn run_flow(index: usize) {
        let window = HWND(*WINDOW.get().expect("window") as *mut _);
        let (title, unsupported) = MENU[index];
        report(format!("== {title}"));
        if let Some(reason) = unsupported {
            report(format!(
                "  unsupported by the Microsoft Store adapter: {reason}"
            ));
            return;
        }
        let store = match MicrosoftStore::new(window) {
            Ok(store) => store,
            Err(error) => return report(describe(&error)),
        };
        report(format!(
            "  StoreContext initialized with top-level HWND {:?}; package identity: {}",
            window.0,
            openiap_microsoft_store::store::has_package_identity()
        ));
        match store.current_app() {
            Ok(app) => report(format!("  Store listing {} ({})", app.title, app.store_id)),
            Err(error) => report(format!("  Store listing unavailable: {error}")),
        }
        let ids = store_ids();
        match title {
            "Purchase" if ids.is_empty() => {
                report("  set OPENIAP_MS_STORE_IDS to the Store ID of the add-on to buy".into())
            }
            "All Products" => match store.fetch_products(&ids) {
                Ok(products) => {
                    if products.is_empty() {
                        report("  no add-ons found".into());
                    }
                    products.iter().for_each(|p| {
                        report(format!(
                            "  {} ({}) {} {} {}",
                            p.title,
                            p.id,
                            p.display_price,
                            p.kind.as_str(),
                            p.store_id
                        ))
                    });
                    let missing = openiap_microsoft_store::missing_store_ids(&ids, &products);
                    if !missing.is_empty() {
                        report(format!(
                            "  not returned by the Store: {}",
                            missing.join(", ")
                        ));
                    }
                }
                Err(error) => report(describe(&error)),
            },
            "Purchase" => {
                let result = store.request_purchase(&ids[0]);
                report(format!("  status {:?}", result.status));
                if let Some(error) = result.error {
                    report(describe(&error));
                }
            }
            "Available Purchases" => match store.store_ownership() {
                Ok(owned) => {
                    report("  Store ownership (not an app-account entitlement until a server verifies and links it):".into());
                    if owned.is_empty() {
                        report("  (none)".into());
                    }
                    owned.iter().for_each(|o| {
                        report(format!(
                            "  {} {} active={} expires={:?}",
                            o.product_id, o.store_id, o.is_active, o.expires_at
                        ))
                    });
                    match store.unfulfilled_consumables() {
                        Ok(unfulfilled) => unfulfilled.iter().for_each(|u| {
                            report(format!(
                                "  unfulfilled {} {} x{}",
                                u.product_id, u.store_id, u.quantity
                            ))
                        }),
                        Err(error) => report(describe(&error)),
                    }
                }
                Err(error) => report(describe(&error)),
            },
            "App Ownership" => match store.app_ownership() {
                Ok(ownership) => report(format!("  app license {ownership:?}")),
                Err(error) => report(describe(&error)),
            },
            _ => {}
        }
    }

    extern "system" fn window_proc(
        window: HWND,
        message: u32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        match message {
            WM_COMMAND => {
                let id = (wparam.0 & 0xffff) as usize;
                if id < MENU.len() {
                    thread::spawn(move || run_flow(id));
                }
                LRESULT(0)
            }
            WM_APP_AUTO => {
                thread::spawn(|| {
                    // Purchase opens Store UI, so `--auto` runs it only with `--purchase`.
                    let purchase = std::env::args().any(|arg| arg == "--purchase");
                    for (index, (title, _)) in MENU.iter().enumerate() {
                        if *title != "Purchase" || purchase {
                            run_flow(index);
                        }
                    }
                    let window = HWND(*WINDOW.get().expect("window") as *mut _);
                    unsafe { PostMessageW(Some(window), WM_CLOSE, WPARAM(0), LPARAM(0)) }.ok();
                });
                LRESULT(0)
            }
            WM_DESTROY => {
                unsafe { PostQuitMessage(0) };
                LRESULT(0)
            }
            _ => unsafe { DefWindowProcW(window, message, wparam, lparam) },
        }
    }

    fn child(
        class: PCWSTR,
        text: &str,
        style: WINDOW_STYLE,
        rect: (i32, i32, i32, i32),
        parent: HWND,
        id: i32,
    ) -> Result<HWND> {
        unsafe {
            let handle = CreateWindowExW(
                WINDOW_EX_STYLE::default(),
                class,
                &HSTRING::from(text),
                WS_CHILD | WS_VISIBLE | style,
                rect.0,
                rect.1,
                rect.2,
                rect.3,
                Some(parent),
                Some(HMENU(id as isize as *mut _)),
                None,
                None,
            )?;
            SendMessageW(
                handle,
                WM_SETFONT,
                Some(WPARAM(GetStockObject(DEFAULT_GUI_FONT).0 as usize)),
                Some(LPARAM(1)),
            );
            Ok(handle)
        }
    }

    pub fn run() -> Result<()> {
        let auto = std::env::args().any(|arg| arg == "--auto");
        unsafe {
            let instance = GetModuleHandleW(None)?;
            let class = w!("OpenIapMicrosoftStoreSample");
            RegisterClassW(&WNDCLASSW {
                lpfnWndProc: Some(window_proc),
                hInstance: instance.into(),
                lpszClassName: class,
                hCursor: LoadCursorW(None, IDC_ARROW)?,
                ..Default::default()
            });
            let window = CreateWindowExW(
                WINDOW_EX_STYLE::default(),
                class,
                w!("OpenIAP Microsoft Store sample"),
                WS_OVERLAPPEDWINDOW | WS_VISIBLE,
                CW_USEDEFAULT,
                CW_USEDEFAULT,
                760,
                520,
                None,
                None,
                Some(instance.into()),
                None,
            )?;
            WINDOW.set(window.0 as usize).ok();
            child(
                w!("STATIC"),
                "Choose a flow",
                WINDOW_STYLE::default(),
                (16, 12, 300, 20),
                window,
                -1,
            )?;
            for (index, (title, unsupported)) in MENU.iter().enumerate() {
                let label = if unsupported.is_some() {
                    format!("{title} (unsupported)")
                } else {
                    title.to_string()
                };
                child(
                    w!("BUTTON"),
                    &label,
                    WINDOW_STYLE(BS_PUSHBUTTON as u32),
                    (16, 40 + index as i32 * 38, 230, 32),
                    window,
                    index as i32,
                )?;
            }
            let output = child(
                w!("EDIT"),
                "",
                WS_BORDER
                    | WS_VSCROLL
                    | WINDOW_STYLE((ES_MULTILINE | ES_READONLY | ES_AUTOVSCROLL) as u32),
                (262, 40, 470, 420),
                window,
                OUTPUT_ID,
            )?;
            OUTPUT.set(output.0 as usize).ok();
            if auto {
                PostMessageW(Some(window), WM_APP_AUTO, WPARAM(0), LPARAM(0))?;
            }
            let mut message = MSG::default();
            while GetMessageW(&mut message, None, 0, 0).as_bool() {
                let _ = TranslateMessage(&message);
                DispatchMessageW(&message);
            }
        }
        Ok(())
    }
}
