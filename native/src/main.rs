#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]
mod services;
mod update;
use serde_json::{Value, json};
use std::{path::PathBuf, sync::Mutex};
static BUSY: Mutex<()> = Mutex::new(());
static STATUS: Mutex<Value> = Mutex::new(Value::Null);
static ASSET: Mutex<Value> = Mutex::new(Value::Null);
static FILE: Mutex<Option<PathBuf>> = Mutex::new(None);
fn status() -> Value {
    STATUS.lock().unwrap().clone()
}
fn set(s: Value) -> Value {
    *STATUS.lock().unwrap() = s.clone();
    s
}
fn run(app: tauri::AppHandle, op: String) -> Value {
    if op == "status" {
        return status();
    }
    let Ok(_guard) = BUSY.try_lock() else {
        return status();
    };
    let asset = ASSET.lock().unwrap().clone();
    let result = match op.as_str() {
        "check" if asset.is_null() => {
            set(json!({"phase":"checking"}));
            let cfg: Value =
                serde_json::from_str(include_str!("../../desktop-release.json")).unwrap();
            services::check(
                option_env!("GITHUB_REPOSITORY")
                    .or(cfg["repository"].as_str())
                    .unwrap_or_default(),
            )
            .map(|a| {
                *ASSET.lock().unwrap() = a.clone();
                if a.is_null() {
                    json!({"phase":"current"})
                } else {
                    json!({"phase":"available","version":a["version"]})
                }
            })
        }
        "download" if status()["phase"] == "available" => {
            set(json!({"phase":"downloading","percent":0}));
            services::download(&asset, |n| {
                set(json!({"phase":"downloading","percent":n}));
            })
            .map(|p| {
                *FILE.lock().unwrap() = Some(p);
                json!({"phase":"ready","version":asset["version"]})
            })
        }
        "install" if status()["phase"] == "ready" => {
            set(json!({"phase":"installing"}));
            update::launch(FILE.lock().unwrap().as_ref().unwrap(), &asset)
                .map_err(|e| e.to_string())
                .map(|_| {
                    app.exit(0);
                    json!({"phase":"installing"})
                })
        }
        _ => return status(),
    };
    set(result.unwrap_or_else(|message| {
        *ASSET.lock().unwrap() = Value::Null;
        json!({"phase":"error","message":message})
    }))
}
#[tauri::command]
async fn desktop(
    app: tauri::AppHandle,
    window: tauri::WebviewWindow,
    op: String,
) -> Result<Value, String> {
    let url = window.url().map_err(|e| e.to_string())?;
    if window.label() != "main"
        || !matches!(
            (url.scheme(), url.host_str()),
            ("tauri", Some("localhost")) | ("http" | "https", Some("tauri.localhost"))
        )
    {
        return Err("Denied".into());
    }
    if op == "ready" {
        update::acknowledge();
        return Ok(Value::Null);
    }
    if op == "info" {
        return Ok(
            json!({"version":services::VERSION,"arch":services::platform().1,"platform":if cfg!(windows){"win32"}else if cfg!(target_os="macos"){"darwin"}else{"linux"}}),
        );
    }
    if op.starts_with("test:") && std::env::args().any(|x| x == "--smoke-test") {
        println!("{op}");
        app.exit(if op.starts_with("test:ok ") { 0 } else { 1 });
        return Ok(Value::Null);
    }
    Ok(tauri::async_runtime::spawn_blocking(move || run(app, op))
        .await
        .unwrap())
}
fn main() {
    set(json!({"phase":"idle"}));
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![desktop])
        .setup(|app| {
            let dir = dirs::data_local_dir().unwrap().join("VocaNomiNative");
            std::fs::create_dir_all(&dir)?;
            let lock = std::fs::File::create(dir.join("session.lock"))?;
            lock.try_lock()?;
            tauri::Manager::manage(app, lock);
            let mut b = tauri::WebviewWindowBuilder::new(
                app,
                "main",
                tauri::WebviewUrl::App("index.html".into()),
            )
            .title("VocaNomi")
            .inner_size(1200., 780.)
            .min_inner_size(720., 500.)
            .disable_drag_drop_handler()
            .initialization_script(include_str!("bridge.js"));
            if std::env::args().any(|x| x == "--smoke-test") {
                b = b.initialization_script(include_str!("smoke.js"));
                let h = app.handle().clone();
                std::thread::spawn(move || {
                    std::thread::sleep(std::time::Duration::from_secs(70));
                    h.exit(2);
                });
            }
            b.build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("VocaNomi");
}
