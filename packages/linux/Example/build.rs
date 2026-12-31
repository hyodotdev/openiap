// Declares the bridge commands so the remote-origin capability can grant them; Tauri denies undeclared ones.
const COMMANDS: &[&str] = &[
    "channel",
    "checkout_return_url",
    "close_checkout_return",
    "open_external",
    "iapkit_config",
];

fn main() {
    tauri_build::try_build(
        tauri_build::Attributes::new()
            .app_manifest(tauri_build::AppManifest::new().commands(COMMANDS)),
    )
    .expect("tauri build configuration");
}
