#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod vault;

use clipboard_win::{self as clipboard, Clipboard, Unicode};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::{
    path::PathBuf,
    sync::Mutex,
    time::{Duration, Instant},
};
use tauri::{webview::NewWindowResponse, Manager, State, WebviewWindow, WebviewWindowBuilder};
use vault::Vault;

#[tauri::command]
fn read_vault(store: State<'_, Vault>) -> Result<Option<String>, String> {
    let path = store.0.lock().map_err(|_| "无法打开保险库")?;
    vault::read(&path)
}

#[tauri::command]
fn write_vault(
    store: State<'_, Vault>,
    original: Option<String>,
    next: String,
) -> Result<(), String> {
    let path = store.0.lock().map_err(|_| "无法写入保险库")?;
    vault::write(&path, original.as_deref(), &next)
}

#[tauri::command]
async fn decrypt_legacy(envelope: Value, password: String) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || vault::decrypt(envelope, password))
        .await
        .map_err(|_| "旧版保险库解密失败")?
}

#[tauri::command]
async fn open_backup(window: WebviewWindow) -> Result<Option<String>, String> {
    let path = rfd::AsyncFileDialog::new()
        .set_parent(&window)
        .add_filter("keySaver 加密备份", &["keysaver", "json"])
        .pick_file()
        .await;
    match path {
        None => Ok(None),
        Some(file) => vault::read(file.path())?
            .map(Some)
            .ok_or_else(|| "备份文件不存在".into()),
    }
}

#[tauri::command]
async fn export_backup(
    window: WebviewWindow,
    store: State<'_, Vault>,
    text: String,
    date: String,
) -> Result<bool, String> {
    vault::validate(&text)?;
    if date.len() != 10 || !date.bytes().all(|c| c.is_ascii_digit() || c == b'-') {
        return Err("日期无效".into());
    }
    let file = rfd::AsyncFileDialog::new()
        .set_parent(&window)
        .add_filter("keySaver 加密备份", &["keysaver"])
        .set_file_name(format!("keySaver-backup-{date}.keysaver"))
        .save_file()
        .await;
    let Some(file) = file else { return Ok(false) };
    let path = file.path();
    let vault_path = store.0.lock().map_err(|_| "无法打开保险库")?;
    if let Ok(target) = path.canonicalize() {
        for original in [
            &*vault_path,
            &vault_path.with_extension("json.bak"),
            &vault_path.with_extension("json.legacy.bak"),
        ] {
            if original.canonicalize().is_ok_and(|p| p == target) {
                return Err("请选择其他备份位置".into());
            }
        }
    }
    vault::replace(path, &text)?;
    Ok(true)
}

// Windows may synthesize clipboard formats after a copy. Compare a digest
// under the clipboard lock so later copies from other apps survive cleanup.
struct Copy {
    started: Instant,
    digest: [u8; 32],
}
static COPIED: Mutex<Option<Copy>> = Mutex::new(None);

fn clear_copy(expected: Option<Instant>) {
    let Ok(mut current) = COPIED.lock() else {
        return;
    };
    let Some(copy) = current.as_ref() else { return };
    if expected.is_some_and(|start| start != copy.started) {
        return;
    }
    if let Ok(_handle) = Clipboard::new_attempts(20) {
        let text: Result<String, _> = clipboard::get(Unicode);
        if let Ok(text) = text {
            let text = zeroize::Zeroizing::new(text);
            if <[u8; 32]>::from(Sha256::digest(text.as_bytes())) == copy.digest
                && clipboard::empty().is_err()
            {
                return;
            }
        }
        *current = None;
    }
}

#[tauri::command]
fn copy_secret(secret: String) -> Result<(), String> {
    let secret = zeroize::Zeroizing::new(secret);
    if secret.is_empty() || secret.encode_utf16().count() > 16384 || secret.contains('\0') {
        return Err("密钥内容有误".into());
    }
    let mut current = COPIED.lock().map_err(|_| "剪贴板不可用")?;
    let _handle = Clipboard::new_attempts(10).map_err(|_| "剪贴板被占用")?;
    clipboard::set(Unicode, secret.as_str()).map_err(|_| "无法复制密钥")?;
    let started = Instant::now();
    *current = Some(Copy {
        started,
        digest: Sha256::digest(secret.as_bytes()).into(),
    });
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(30));
        clear_copy(Some(started));
    });
    Ok(())
}

fn main() {
    let root = PathBuf::from(std::env::var_os("APPDATA").expect("APPDATA missing"));
    assert!(root.is_absolute(), "invalid APPDATA");
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .manage(Vault(Mutex::new(root.join("keysaver").join("vault.json"))))
        .setup(|app| {
            WebviewWindowBuilder::from_config(app, &app.config().app.windows[0])?
                .on_navigation(|url| {
                    url.scheme() == "https"
                        && url.host_str() == Some("tauri.localhost")
                        && url.port().is_none()
                })
                .on_new_window(|url, _| {
                    if matches!(url.scheme(), "https" | "http") {
                        let _ = open::that_detached(url.as_str());
                    }
                    NewWindowResponse::Deny
                })
                .build()?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            read_vault,
            write_vault,
            decrypt_legacy,
            copy_secret,
            open_backup,
            export_backup
        ])
        .on_window_event(|_, event| {
            if matches!(event, tauri::WindowEvent::Destroyed) {
                clear_copy(None);
            }
        })
        .run(tauri::generate_context!())
        .expect("failed to run keySaver");
}
