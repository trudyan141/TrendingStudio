use std::path::PathBuf;
use std::process::{Child, Command};
use std::sync::Mutex;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_notification::NotificationExt;

struct BackendProcess(Mutex<Option<Child>>);

fn resolve_studio_root() -> PathBuf {
    if let Ok(env_root) = std::env::var("TRENDING_STUDIO_ROOT") {
        let p = PathBuf::from(env_root);
        if p.join("studio/server.ts").exists() {
            return p;
        }
    }
    if let Ok(cwd) = std::env::current_dir() {
        for candidate in [&cwd, cwd.parent().unwrap_or(&cwd), cwd.parent().and_then(|p| p.parent()).unwrap_or(&cwd)] {
            if candidate.join("studio/server.ts").exists() {
                return candidate.to_path_buf();
            }
        }
    }
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .and_then(|p| p.parent())
        .map(|p| p.to_path_buf())
        .unwrap_or_else(|| PathBuf::from("."))
}

fn backend_already_running() -> bool {
    std::net::TcpStream::connect("127.0.0.1:3333").is_ok()
}

fn spawn_studio_backend() -> Option<Child> {
    if backend_already_running() {
        return None;
    }
    let root = resolve_studio_root();
    #[cfg(target_os = "windows")]
    let child = Command::new("cmd")
        .args(["/C", "npm run studio"])
        .current_dir(&root)
        .spawn()
        .ok();
    #[cfg(not(target_os = "windows"))]
    let child = Command::new("./scripts/env_node.sh")
        .args(["npm", "run", "studio"])
        .current_dir(&root)
        .spawn()
        .ok();
    child
}

#[tauri::command]
fn set_always_on_top(window: tauri::Window, on: bool) -> Result<(), String> {
    window.set_always_on_top(on).map_err(|e| e.to_string())
}

#[tauri::command]
fn open_monitor_window(app: AppHandle) -> Result<(), String> {
    if let Some(existing) = app.get_webview_window("monitor") {
        let _ = existing.show();
        let _ = existing.set_focus();
        return Ok(());
    }
    let parsed: tauri::Url = "http://127.0.0.1:3333/monitor"
        .parse()
        .map_err(|e| format!("{e:?}"))?;
    let url = WebviewUrl::External(parsed);
    WebviewWindowBuilder::new(&app, "monitor", url)
        .title("Agent & Token Live · TrendingStudio")
        .inner_size(1060.0, 740.0)
        .always_on_top(true)
        .build()
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn notify_trend(app: AppHandle, title: String, body: String) -> Result<(), String> {
    app.notification()
        .builder()
        .title(title)
        .body(body)
        .show()
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn reveal_path(path: String) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    let status = Command::new("open").arg(&path).status();
    #[cfg(target_os = "windows")]
    let status = Command::new("explorer").arg(&path).status();
    #[cfg(all(not(target_os = "macos"), not(target_os = "windows")))]
    let status = Command::new("xdg-open").arg(&path).status();
    status.map(|_| ()).map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let child = spawn_studio_backend();

    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .manage(BackendProcess(Mutex::new(child)))
        .invoke_handler(tauri::generate_handler![
            set_always_on_top,
            open_monitor_window,
            notify_trend,
            reveal_path
        ])
        .setup(|app| {
            let show_item = MenuItem::with_id(app, "show", "Mở TrendingStudio", true, None::<&str>)?;
            let monitor_item = MenuItem::with_id(app, "monitor", "Agent & Token Live (Ghim nổi)", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Thoát", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_item, &monitor_item, &quit_item])?;

            let _tray = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("TrendingStudio")
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => {
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.show();
                            let _ = w.set_focus();
                        }
                    }
                    "monitor" => {
                        let _ = open_monitor_window(app.clone());
                    }
                    "quit" => {
                        if let Some(state) = app.try_state::<BackendProcess>() {
                            if let Ok(mut guard) = state.0.lock() {
                                if let Some(mut proc) = guard.take() {
                                    let _ = proc.kill();
                                }
                            }
                        }
                        app.exit(0);
                    }
                    _ => {}
                })
                .build(app)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::Destroyed = event {
                if window.label() == "main" {
                    let app = window.app_handle();
                    if let Some(state) = app.try_state::<BackendProcess>() {
                        if let Ok(mut guard) = state.0.lock() {
                            if let Some(mut proc) = guard.take() {
                                let _ = proc.kill();
                            }
                        }
                    }
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running TrendingStudio Desktop");
}
