// Declares the bridge commands so the remote-origin capability can grant them; Tauri denies undeclared ones.
const COMMANDS: &[&str] = &[
    "channel",
    "checkout_return_url",
    "close_checkout_return",
    "open_external",
    "store_products",
    "store_purchase",
    "store_fulfill",
    "store_unfulfilled",
    "store_ownership",
    "store_app_license",
    "store_id_keys",
    "iapkit_config",
];

fn main() {
    // generate_context! embeds dist without tracking it, so a fresh page export must rebuild the app.
    println!("cargo:rerun-if-changed=dist");
    tauri_build::try_build(
        tauri_build::Attributes::new()
            .app_manifest(tauri_build::AppManifest::new().commands(COMMANDS)),
    )
    .expect("tauri build configuration");
}
