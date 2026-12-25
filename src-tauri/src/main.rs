// Prevents an extra console window on Windows in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

// Desktop shell only: the game itself is the web frontend in ../dist (or the Vite
// dev server in development). No native commands, plugins, or filesystem access
// are exposed to the frontend.
fn main() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running Ethics of War I");
}
