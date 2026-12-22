#[cfg(windows)]
mod engine;

#[cfg(windows)]
use tauri::webview::PageLoadEvent;

#[cfg(desktop)]
use tauri::Manager;
#[cfg(desktop)]
use tauri_plugin_window_state::StateFlags;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();

    // Opening Tempo twice would let two windows write the same saved reviews,
    // so a second launch brings the first window forward instead.
    #[cfg(desktop)]
    let builder = builder
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        // Tempo draws its own title strip, so a frame saved by an older version must not come back.
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(StateFlags::all() - StateFlags::DECORATIONS)
                .build(),
        );

    // A reloaded page forgets its engines, so stop whatever it left running.
    #[cfg(windows)]
    let builder = builder
        .manage(engine::Engines::default())
        .invoke_handler(tauri::generate_handler![
            engine::engine_start,
            engine::engine_send,
            engine::engine_stop
        ])
        .on_page_load(|webview, load| {
            if load.event() == PageLoadEvent::Started {
                webview.state::<engine::Engines>().stop_all();
            }
        });

    builder
        .run(tauri::generate_context!())
        .expect("Tempo could not start");
}
