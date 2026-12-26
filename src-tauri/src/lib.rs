#![cfg_attr(mobile, allow(dead_code, unused_imports, unused_variables))]

use percent_encoding::percent_decode_str;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::webview::{DownloadEvent, NewWindowResponse, PageLoadEvent, WebviewBuilder};
use tauri::{
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, State, Url, Webview, WebviewUrl,
    Window,
};

const MAIN_LABEL: &str = "main";
const ENGINE_EVENT: &str = "ember-engine";

/* ------------------------------------------------------------------ */
/* Payloads                                                            */
/* ------------------------------------------------------------------ */

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct DownloadPayload {
    id: String,
    url: String,
    filename: String,
    path: String,
    state: String,
    success: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    size_bytes: Option<u64>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct EngineEvent {
    #[serde(rename = "type")]
    kind: String,
    tab_id: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    title: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    action: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    query: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    found: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    download: Option<DownloadPayload>,
    #[serde(skip_serializing_if = "Option::is_none")]
    message: Option<String>,
}

impl EngineEvent {
    fn new(kind: &str, tab_id: &str) -> Self {
        Self {
            kind: kind.to_string(),
            tab_id: tab_id.to_string(),
            url: None,
            title: None,
            action: None,
            query: None,
            found: None,
            download: None,
            message: None,
        }
    }

    fn with_url(mut self, url: impl Into<String>) -> Self {
        self.url = Some(url.into());
        self
    }
}

#[derive(Deserialize, Clone, Copy)]
#[serde(rename_all = "camelCase")]
struct Bounds {
    x: f64,
    y: f64,
    width: f64,
    height: f64,
}

impl Bounds {
    fn clean(self) -> Self {
        let clamp = |v: f64, lo: f64, hi: f64, fallback: f64| -> f64 {
            if v.is_finite() {
                v.clamp(lo, hi)
            } else {
                fallback
            }
        };
        Self {
            x: clamp(self.x, -20000.0, 20000.0, 0.0),
            y: clamp(self.y, -20000.0, 20000.0, 0.0),
            width: clamp(self.width, 1.0, 20000.0, 800.0),
            height: clamp(self.height, 1.0, 20000.0, 600.0),
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct RuntimeInfo {
    engine: String,
    version: String,
    platform: String,
    arch: String,
    app_version: String,
    downloads_dir: String,
    webview_multi: bool,
}

struct PendingDownload {
    id: String,
    filename: String,
    path: PathBuf,
}

/* ------------------------------------------------------------------ */
/* State                                                               */
/* ------------------------------------------------------------------ */

struct EngineState {
    tabs: Mutex<HashMap<String, Webview>>,
    visible: Mutex<Option<String>>,
    known_urls: Mutex<HashMap<String, String>>,
    pending_downloads: Mutex<HashMap<String, PendingDownload>>,
    download_seq: Mutex<u64>,
    create_lock: Mutex<()>,
}

impl Default for EngineState {
    fn default() -> Self {
        Self {
            tabs: Mutex::new(HashMap::new()),
            visible: Mutex::new(None),
            known_urls: Mutex::new(HashMap::new()),
            pending_downloads: Mutex::new(HashMap::new()),
            download_seq: Mutex::new(0),
            create_lock: Mutex::new(()),
        }
    }
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

/// 浏览器控制命令只允许主界面 WebView 调用，网页内容的子 WebView 一律拒绝。
fn ensure_main(caller: &Webview) -> Result<(), String> {
    if caller.label() == MAIN_LABEL {
        Ok(())
    } else {
        Err("已拒绝：网页内容无权调用浏览器控制接口".to_string())
    }
}

fn emit_engine(app: &AppHandle, event: EngineEvent) {
    let _ = app.emit_to(MAIN_LABEL, ENGINE_EVENT, event);
}

fn valid_tab_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 64
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

fn parse_navigable(input: &str) -> Result<Url, String> {
    let raw = input.trim();
    if raw.is_empty() {
        return Err("网址为空".to_string());
    }
    let parsed = Url::parse(raw).map_err(|_| "无法解析网址".to_string())?;
    match parsed.scheme() {
        "http" | "https" => Ok(parsed),
        _ => Err("仅支持访问 http 与 https 网址".to_string()),
    }
}

#[cfg(desktop)]
fn parse_action(url: &Url) -> Option<String> {
    if url.scheme() != "ember-action" || url.host_str() != Some("cmd") {
        return None;
    }
    let raw = url.path().trim_start_matches('/');
    let decoded = percent_decode_str(raw).decode_utf8_lossy().to_string();
    if decoded.is_empty() || decoded.len() > 48 {
        return None;
    }
    if !decoded
        .chars()
        .all(|c| c.is_ascii_lowercase() || c == '-' || c.is_ascii_digit())
    {
        return None;
    }
    Some(decoded)
}

/// 仅打开邮件与电话协议，避免把任意 scheme 交给系统。
#[cfg(desktop)]
fn open_external(raw: &str) {
    let parsed = match Url::parse(raw) {
        Ok(u) => u,
        Err(_) => return,
    };
    if !matches!(parsed.scheme(), "mailto" | "tel") {
        return;
    }
    #[cfg(target_os = "windows")]
    {
        let _ = Command::new("cmd").args(["/C", "start", "", raw]).spawn();
    }
    #[cfg(target_os = "macos")]
    {
        let _ = Command::new("open").arg(raw).spawn();
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let _ = Command::new("xdg-open").arg(raw).spawn();
    }
}

fn now_ms() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0)
}

fn sanitize_filename(name: &str) -> String {
    let cleaned: String = name
        .chars()
        .map(|c| {
            if c.is_control() || matches!(c, '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|') {
                '_'
            } else {
                c
            }
        })
        .collect();
    let trimmed = cleaned.trim().trim_matches('.').to_string();
    if trimmed.is_empty() {
        "download.bin".to_string()
    } else if trimmed.chars().count() > 140 {
        trimmed.chars().take(140).collect()
    } else {
        trimmed
    }
}

fn filename_from_url(url: &Url) -> String {
    let last = url
        .path_segments()
        .and_then(|mut segments| segments.next_back())
        .filter(|s| !s.is_empty());
    match last {
        Some(raw) => sanitize_filename(&percent_decode_str(raw).decode_utf8_lossy()),
        None => "download.bin".to_string(),
    }
}

fn unique_path(dir: &Path, filename: &str) -> PathBuf {
    let candidate = dir.join(filename);
    if !candidate.exists() {
        return candidate;
    }
    let path = Path::new(filename);
    let stem = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("download");
    let ext = path.extension().and_then(|s| s.to_str());
    for n in 1..=9999 {
        let name = match ext {
            Some(e) => format!("{stem} ({n}).{e}"),
            None => format!("{stem} ({n})"),
        };
        let candidate = dir.join(name);
        if !candidate.exists() {
            return candidate;
        }
    }
    dir.join(format!("{stem}-{}{}", now_ms(), ext.map(|e| format!(".{e}")).unwrap_or_default()))
}

fn next_download_id(app: &AppHandle) -> String {
    let state = app.state::<EngineState>();
    let mut seq = state.download_seq.lock().unwrap();
    *seq += 1;
    format!("dl-{}-{}", now_ms(), *seq)
}

fn download_base_dir(app: &AppHandle) -> PathBuf {
    app.path()
        .download_dir()
        .or_else(|_| app.path().home_dir().map(|home| home.join("Downloads")))
        .unwrap_or_else(|_| std::env::temp_dir())
        .join("Ember")
}

fn begin_download(app: &AppHandle, url: &Url, destination: &mut PathBuf) -> DownloadPayload {
    let url_string = url.to_string();
    let suggested = destination
        .file_name()
        .and_then(|s| s.to_str())
        .map(sanitize_filename)
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| filename_from_url(url));
    let base_dir = download_base_dir(app);
    let _ = fs::create_dir_all(&base_dir);
    let target = unique_path(&base_dir, &suggested);
    *destination = target.clone();

    let id = next_download_id(app);
    let payload = DownloadPayload {
        id: id.clone(),
        url: url_string.clone(),
        filename: target
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or(&suggested)
            .to_string(),
        path: target.to_string_lossy().into_owned(),
        state: "started".to_string(),
        success: true,
        size_bytes: None,
    };
    let state = app.state::<EngineState>();
    state.pending_downloads.lock().unwrap().insert(
        url_string,
        PendingDownload {
            id,
            filename: payload.filename.clone(),
            path: target,
        },
    );
    payload
}

fn finish_download(
    app: &AppHandle,
    url: &Url,
    path: Option<PathBuf>,
    success: bool,
) -> DownloadPayload {
    let state = app.state::<EngineState>();
    let pending = state.pending_downloads.lock().unwrap().remove(url.as_str());
    let (id, filename, stored_path) = match pending {
        Some(p) => (p.id, p.filename, Some(p.path)),
        None => (
            next_download_id(app),
            filename_from_url(url),
            None,
        ),
    };
    let final_path = path.or(stored_path);
    let display_path = final_path
        .as_ref()
        .map(|p| p.to_string_lossy().into_owned())
        .unwrap_or_default();
    let filename = final_path
        .as_ref()
        .and_then(|p| p.file_name())
        .and_then(|s| s.to_str())
        .map(|s| s.to_string())
        .unwrap_or(filename);
    let size_bytes = final_path
        .as_ref()
        .and_then(|p| fs::metadata(p).ok())
        .map(|m| m.len());
    DownloadPayload {
        id,
        url: url.to_string(),
        filename,
        path: display_path,
        state: "finished".to_string(),
        success,
        size_bytes,
    }
}

/* ------------------------------------------------------------------ */
/* Linux 原生下载接管（webkit2gtk）                                     */
/* ------------------------------------------------------------------ */

/// 在 Linux 上直接接管 WebKitGTK 下载信号，文件统一保存到 ~/Downloads/Ember。
/// wry 0.58 会为每个 WebView 在共享 WebContext 上注册一个默认 download-started
/// 处理器，它的 decide-destination 回调会先返回 TRUE 并抢占目的地（且 file
/// 会被写到进程当前目录）。这里在每次创建标签页时先断开该 WebContext 上已有的
/// download-started 处理器，再注册 Ember 自己的处理器。
#[cfg(target_os = "linux")]
fn connect_native_downloads(webview: &Webview, app: AppHandle) {
    use std::cell::{Cell, RefCell};
    use std::rc::Rc;
    use webkit2gtk::glib::gobject_ffi;
    use webkit2gtk::glib::object::ObjectType;
    use webkit2gtk::{DownloadExt, WebContextExt, WebViewExt};

    let _ = webview.with_webview(move |platform| {
        let wk = platform.inner();
        let Some(context) = wk.context() else {
            return;
        };

        // 移除 wry / 之前注册的 download-started 处理器（共享 WebContext 上只保留 Ember 的）
        unsafe {
            let ctx_type = webkit2gtk::ffi::webkit_web_context_get_type();
            let signal_id = gobject_ffi::g_signal_lookup(
                b"download-started\0".as_ptr() as *const std::os::raw::c_char,
                ctx_type,
            );
            if signal_id != 0 {
                gobject_ffi::g_signal_handlers_disconnect_matched(
                    context.as_ptr() as *mut gobject_ffi::GObject,
                    gobject_ffi::G_SIGNAL_MATCH_ID,
                    signal_id,
                    0,
                    std::ptr::null_mut(),
                    std::ptr::null_mut(),
                    std::ptr::null_mut(),
                );
            }
        }

        context.connect_download_started(move |_ctx, download| {
            let started = Rc::new(Cell::new(false));
            let known_url: Rc<RefCell<Option<Url>>> = Rc::new(RefCell::new(None));

            let app_decide = app.clone();
            let started_decide = started.clone();
            let url_decide = known_url.clone();
            download.connect_decide_destination(move |download, suggested_filename| {
                if started_decide.get() {
                    return true;
                }
                started_decide.set(true);
                let url = download_url(download);
                let suggested = if suggested_filename.trim().is_empty() {
                    filename_from_url(&url)
                } else {
                    suggested_filename.to_string()
                };
                let mut destination = PathBuf::from(suggested);
                let payload = begin_download(&app_decide, &url, &mut destination);
                download.set_destination(&destination.to_string_lossy());
                *url_decide.borrow_mut() = Some(url);
                let mut ev = EngineEvent::new("download", "download");
                ev.download = Some(payload);
                emit_engine(&app_decide, ev);
                true
            });

            let app_done = app.clone();
            let url_done = known_url.clone();
            download.connect_finished(move |download| {
                let url = url_done
                    .borrow()
                    .clone()
                    .unwrap_or_else(|| download_url(download));
                let path = download.destination().map(PathBuf::from);
                let payload = finish_download(&app_done, &url, path, true);
                let mut ev = EngineEvent::new("download", "download");
                ev.download = Some(payload);
                emit_engine(&app_done, ev);
            });

            let app_failed = app.clone();
            let url_failed = known_url;
            download.connect_failed(move |download, _error| {
                let url = url_failed
                    .borrow()
                    .clone()
                    .unwrap_or_else(|| download_url(download));
                let path = download.destination().map(PathBuf::from);
                let payload = finish_download(&app_failed, &url, path, false);
                let mut ev = EngineEvent::new("download", "download");
                ev.download = Some(payload);
                emit_engine(&app_failed, ev);
            });
        });
    });
}

#[cfg(target_os = "linux")]
fn download_url(download: &webkit2gtk::Download) -> Url {
    use webkit2gtk::{DownloadExt, URIRequestExt, URIResponseExt};
    let raw = download
        .request()
        .and_then(|req| req.uri())
        .or_else(|| download.response().and_then(|res| res.uri()))
        .map(|value| value.to_string())
        .unwrap_or_default();
    Url::parse(&raw).unwrap_or_else(|_| Url::parse("http://download.invalid/file").unwrap())
}

/* ------------------------------------------------------------------ */
/* Injected shortcut bridge (runs in top frame of every web tab)       */
/* ------------------------------------------------------------------ */

#[cfg(desktop)]
const SHORTCUT_BRIDGE: &str = r#"
(function () {
  if (window.top !== window) return;
  if (window.__emberBridgeInstalled) return;
  window.__emberBridgeInstalled = true;
  var send = function (cmd) {
    try { window.location.href = 'ember-action://cmd/' + cmd; } catch (e) {}
  };
  window.addEventListener('keydown', function (e) {
    try {
      if (e.isComposing || e.defaultPrevented) return;
      var mod = e.ctrlKey || e.metaKey;
      var key = (e.key || '').toLowerCase();
      var cmd = '';
      if (mod && e.shiftKey && !e.altKey) {
        if (key === 't') cmd = 'reopen-tab';
        else if (key === 'tab') cmd = 'prev-tab';
        else if (key === 'r') cmd = 'hard-reload';
        else if (key === 'b') cmd = 'bookmarks';
      } else if (mod && !e.shiftKey && !e.altKey) {
        switch (key) {
          case 't': cmd = 'new-tab'; break;
          case 'w': cmd = 'close-tab'; break;
          case 'l': cmd = 'focus-omnibox'; break;
          case 'k': cmd = 'command-palette'; break;
          case 'f': cmd = 'find'; break;
          case 'd': cmd = 'bookmark'; break;
          case 'h': cmd = 'history'; break;
          case 'j': cmd = 'downloads'; break;
          case 'r': cmd = 'reload'; break;
          case '[': cmd = 'back'; break;
          case ']': cmd = 'forward'; break;
          case '=': case '+': cmd = 'zoom-in'; break;
          case '-': case '_': cmd = 'zoom-out'; break;
          case '0': cmd = 'zoom-reset'; break;
          case 'tab': cmd = 'next-tab'; break;
          case ',': cmd = 'settings'; break;
        }
      } else if (!mod && e.altKey && !e.shiftKey) {
        if (e.key === 'ArrowLeft') cmd = 'back';
        else if (e.key === 'ArrowRight') cmd = 'forward';
      } else if (!mod && !e.altKey) {
        if (e.key === '?') {
          var t = e.target;
          var tag = t && t.tagName ? t.tagName : '';
          var editable = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || !!(t && t.isContentEditable);
          if (!editable) cmd = 'shortcuts';
        } else if (e.key === 'F5') cmd = 'reload';
      }
      if (cmd) {
        e.preventDefault();
        e.stopPropagation();
        send(cmd);
      }
    } catch (err) {}
  }, true);
})();
"#;

/* ------------------------------------------------------------------ */
/* Engine commands                                                     */
/* ------------------------------------------------------------------ */

#[tauri::command]
#[cfg(desktop)]
async fn browser_create_tab(
    app: AppHandle,
    caller: Webview,
    state: State<'_, EngineState>,
    tab_id: String,
    url: String,
    bounds: Bounds,
) -> Result<(), String> {
    ensure_main(&caller)?;
    if !valid_tab_id(&tab_id) {
        return Err("无效的标签页标识".to_string());
    }
    let parsed = parse_navigable(&url)?;
    let bounds = bounds.clean();
    let window = app
        .get_window(MAIN_LABEL)
        .ok_or_else(|| "主窗口不存在".to_string())?;
    let label = format!("tab-{tab_id}");

    // 串行化 WebView 创建：Windows 上必须避免同步创建死锁，Linux 上用于登记共享下载处理器。
    let _create_guard = state.create_lock.lock().unwrap();

    if let Some(existing) = state.tabs.lock().unwrap().get(&tab_id).cloned() {
        return existing.navigate(parsed).map_err(|e| e.to_string());
    }

    // Linux 上由 connect_native_downloads 直接接管 WebKitGTK 下载信号（见下方说明）；
    // 其它平台沿用 Tauri 的 on_download 回调。
    #[cfg(target_os = "linux")]
    let attach_download = false;
    #[cfg(not(target_os = "linux"))]
    let attach_download = true;

    let app_nav = app.clone();
    let tab_nav = tab_id.clone();
    let app_new = app.clone();
    let tab_new = tab_id.clone();
    let app_block = app.clone();
    let tab_block = tab_id.clone();
    let app_load = app.clone();
    let tab_load = tab_id.clone();
    let app_title = app.clone();
    let tab_title = tab_id.clone();

    let mut builder = WebviewBuilder::new(label.clone(), WebviewUrl::External(parsed.clone()))
        .focused(false)
        .devtools(true)
        .background_color(tauri::webview::Color(9, 9, 11, 255))
        .initialization_script(SHORTCUT_BRIDGE)
        .on_navigation(move |target| match target.scheme() {
            "http" | "https" | "about" | "blob" | "data" => true,
            "ember-action" => {
                if let Some(action) = parse_action(target) {
                    let mut ev = EngineEvent::new("action", &tab_nav);
                    ev.action = Some(action);
                    emit_engine(&app_nav, ev);
                }
                false
            }
            "mailto" | "tel" => {
                open_external(target.as_str());
                false
            }
            other => {
                let mut ev = EngineEvent::new("blocked", &tab_block);
                ev.message = Some(format!("已拦截不支持的协议：{other}"));
                emit_engine(&app_block, ev);
                false
            }
        })
        .on_new_window(move |target, _features| {
            match target.scheme() {
                "http" | "https" => {
                    let ev = EngineEvent::new("new-window", &tab_new).with_url(target.to_string());
                    emit_engine(&app_new, ev);
                }
                "mailto" | "tel" => open_external(target.as_str()),
                _ => {}
            }
            NewWindowResponse::Deny
        })
        .on_page_load(move |_webview, payload| {
            let url = payload.url().to_string();
            let kind = match payload.event() {
                PageLoadEvent::Started => "load-start",
                _ => "load-end",
            };
            {
                let state = app_load.state::<EngineState>();
                state
                    .known_urls
                    .lock()
                    .unwrap()
                    .insert(tab_load.clone(), url.clone());
            }
            emit_engine(&app_load, EngineEvent::new(kind, &tab_load).with_url(url));
        })
        .on_document_title_changed(move |_webview, title| {
            let trimmed = title.trim().to_string();
            if trimmed.is_empty() {
                return;
            }
            let mut ev = EngineEvent::new("title", &tab_title);
            ev.title = Some(trimmed);
            emit_engine(&app_title, ev);
        });

    if attach_download {
        let app_dl = app.clone();
        builder = builder.on_download(move |_webview, event| {
            match event {
                DownloadEvent::Requested { url, destination } => {
                    let payload = begin_download(&app_dl, &url, destination);
                    let mut ev = EngineEvent::new("download", "download");
                    ev.download = Some(payload);
                    emit_engine(&app_dl, ev);
                }
                DownloadEvent::Finished { url, path, success } => {
                    let payload = finish_download(&app_dl, &url, path, success);
                    let mut ev = EngineEvent::new("download", "download");
                    ev.download = Some(payload);
                    emit_engine(&app_dl, ev);
                }
                _ => {}
            }
            true
        });
    }

    let webview = window
        .add_child(
            builder,
            LogicalPosition::new(bounds.x, bounds.y),
            LogicalSize::new(bounds.width, bounds.height),
        )
        .map_err(|e| format!("无法创建网页视图：{e}"))?;
    let _ = webview.hide();

    #[cfg(target_os = "linux")]
    connect_native_downloads(&webview, app.clone());

    state
        .known_urls
        .lock()
        .unwrap()
        .insert(tab_id.clone(), parsed.to_string());
    state.tabs.lock().unwrap().insert(tab_id, webview);
    Ok(())
}

/// 统一管理原生 WebView 的显示/隐藏。tab_id 为 None 时隐藏全部；
/// 传入 bounds 时同步尺寸，focus 为 true 时把键盘焦点交给活动标签页。
#[tauri::command]
#[cfg(desktop)]
fn browser_activate(
    app: AppHandle,
    caller: Webview,
    state: State<'_, EngineState>,
    tab_id: Option<String>,
    bounds: Option<Bounds>,
    focus: bool,
) -> Result<(), String> {
    ensure_main(&caller)?;
    let entries: Vec<(String, Webview)> = state
        .tabs
        .lock()
        .unwrap()
        .iter()
        .map(|(k, v)| (k.clone(), v.clone()))
        .collect();
    let mut shown: Option<String> = None;
    for (id, webview) in &entries {
        if Some(id) == tab_id.as_ref() {
            if let Some(b) = bounds {
                let b = b.clean();
                let _ = webview.set_position(LogicalPosition::new(b.x, b.y));
                let _ = webview.set_size(LogicalSize::new(b.width, b.height));
            }
            let _ = webview.show();
            if focus {
                let _ = webview.set_focus();
            }
            shown = Some(id.clone());
        } else {
            let _ = webview.hide();
        }
    }
    let focus_main = shown.is_none();
    *state.visible.lock().unwrap() = shown;
    if focus_main {
        // 原生子 WebView 全部隐藏时，把键盘焦点交还主界面 WebView，
        // 否则从网页内触发的命令面板 / 查找条 / 地址栏会拿不到输入。
        if let Some(main) = app.get_webview(MAIN_LABEL) {
            let _ = main.set_focus();
        }
    }
    Ok(())
}

/// 在不隐藏原生子 WebView 的前提下（如地址栏聚焦、页内查找条），
/// 显式把系统键盘焦点交给主界面 WebView。
#[tauri::command]
#[cfg(desktop)]
fn browser_focus_main(caller: Webview) -> Result<(), String> {
    ensure_main(&caller)?;
    caller.set_focus().map_err(|e| e.to_string())
}

#[tauri::command]
#[cfg(desktop)]
fn browser_set_bounds(
    caller: Webview,
    state: State<'_, EngineState>,
    tab_id: String,
    bounds: Bounds,
) -> Result<(), String> {
    ensure_main(&caller)?;
    let webview = state
        .tabs
        .lock()
        .unwrap()
        .get(&tab_id)
        .cloned()
        .ok_or_else(|| "标签页尚未创建".to_string())?;
    let b = bounds.clean();
    webview
        .set_position(LogicalPosition::new(b.x, b.y))
        .map_err(|e| e.to_string())?;
    webview
        .set_size(LogicalSize::new(b.width, b.height))
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
#[cfg(desktop)]
fn browser_navigate(
    caller: Webview,
    state: State<'_, EngineState>,
    tab_id: String,
    url: String,
) -> Result<(), String> {
    ensure_main(&caller)?;
    let parsed = parse_navigable(&url)?;
    let webview = state
        .tabs
        .lock()
        .unwrap()
        .get(&tab_id)
        .cloned()
        .ok_or_else(|| "标签页尚未创建".to_string())?;
    webview.navigate(parsed).map_err(|e| e.to_string())
}

#[tauri::command]
#[cfg(desktop)]
fn browser_go_back(
    caller: Webview,
    state: State<'_, EngineState>,
    tab_id: String,
) -> Result<(), String> {
    ensure_main(&caller)?;
    let webview = state
        .tabs
        .lock()
        .unwrap()
        .get(&tab_id)
        .cloned()
        .ok_or_else(|| "标签页尚未创建".to_string())?;
    webview
        .eval("window.history.back()")
        .map_err(|e| e.to_string())
}

#[tauri::command]
#[cfg(desktop)]
fn browser_go_forward(
    caller: Webview,
    state: State<'_, EngineState>,
    tab_id: String,
) -> Result<(), String> {
    ensure_main(&caller)?;
    let webview = state
        .tabs
        .lock()
        .unwrap()
        .get(&tab_id)
        .cloned()
        .ok_or_else(|| "标签页尚未创建".to_string())?;
    webview
        .eval("window.history.forward()")
        .map_err(|e| e.to_string())
}

#[tauri::command]
#[cfg(desktop)]
fn browser_reload(
    caller: Webview,
    state: State<'_, EngineState>,
    tab_id: String,
) -> Result<(), String> {
    ensure_main(&caller)?;
    let webview = state
        .tabs
        .lock()
        .unwrap()
        .get(&tab_id)
        .cloned()
        .ok_or_else(|| "标签页尚未创建".to_string())?;
    webview.reload().map_err(|e| e.to_string())
}

#[tauri::command]
#[cfg(desktop)]
fn browser_stop(
    caller: Webview,
    state: State<'_, EngineState>,
    tab_id: String,
) -> Result<(), String> {
    ensure_main(&caller)?;
    let webview = state
        .tabs
        .lock()
        .unwrap()
        .get(&tab_id)
        .cloned()
        .ok_or_else(|| "标签页尚未创建".to_string())?;
    webview.eval("window.stop()").map_err(|e| e.to_string())
}

#[tauri::command]
#[cfg(desktop)]
fn browser_set_zoom(
    caller: Webview,
    state: State<'_, EngineState>,
    tab_id: String,
    factor: f64,
) -> Result<(), String> {
    ensure_main(&caller)?;
    if !factor.is_finite() || !(0.25..=3.0).contains(&factor) {
        return Err("缩放比例超出范围".to_string());
    }
    let webview = state
        .tabs
        .lock()
        .unwrap()
        .get(&tab_id)
        .cloned()
        .ok_or_else(|| "标签页尚未创建".to_string())?;
    webview.set_zoom(factor).map_err(|e| e.to_string())
}

/// 使用页面内置的 window.find 定位文本；通过 eval 回调把是否命中传回主界面。
#[tauri::command]
#[cfg(desktop)]
fn browser_find(
    caller: Webview,
    state: State<'_, EngineState>,
    tab_id: String,
    query: String,
    forward: bool,
) -> Result<(), String> {
    ensure_main(&caller)?;
    if query.is_empty() {
        return Ok(());
    }
    let webview = state
        .tabs
        .lock()
        .unwrap()
        .get(&tab_id)
        .cloned()
        .ok_or_else(|| "标签页尚未创建".to_string())?;
    let quoted = serde_json::to_string(&query).map_err(|e| e.to_string())?;
    let forward_lit = if forward { "true" } else { "false" };
    let js = format!(
        "(function(){{try{{return !!window.find({quoted}, false, {forward_lit}, true);}}catch(e){{return false;}}}})()"
    );
    let app = caller.app_handle().clone();
    let event_query = query.clone();
    let event_tab = tab_id.clone();
    webview
        .eval_with_callback(js, move |result| {
            let normalized = result.trim().trim_matches('"').to_lowercase();
            let found = normalized == "true";
            let mut ev = EngineEvent::new("find", &event_tab);
            ev.query = Some(event_query.clone());
            ev.found = Some(found);
            emit_engine(&app, ev);
        })
        .map_err(|e| e.to_string())
}

#[tauri::command]
#[cfg(desktop)]
fn browser_close_tab(
    caller: Webview,
    state: State<'_, EngineState>,
    tab_id: String,
) -> Result<(), String> {
    ensure_main(&caller)?;
    let webview = state.tabs.lock().unwrap().remove(&tab_id);
    state.known_urls.lock().unwrap().remove(&tab_id);
    {
        let mut visible = state.visible.lock().unwrap();
        if visible.as_deref() == Some(tab_id.as_str()) {
            *visible = None;
        }
    }
    if let Some(webview) = webview {
        let _ = webview.hide();
        let _ = webview.close();
    }
    Ok(())
}

#[tauri::command]
#[cfg(desktop)]
fn browser_open_devtools(
    caller: Webview,
    state: State<'_, EngineState>,
    tab_id: String,
) -> Result<(), String> {
    ensure_main(&caller)?;
    let webview = state
        .tabs
        .lock()
        .unwrap()
        .get(&tab_id)
        .cloned()
        .ok_or_else(|| "标签页尚未创建".to_string())?;
    webview.open_devtools();
    Ok(())
}

#[tauri::command]
fn browser_runtime_info(app: AppHandle, caller: Webview) -> Result<RuntimeInfo, String> {
    ensure_main(&caller)?;
    let engine = if cfg!(target_os = "android") {
        "Android System WebView"
    } else if cfg!(target_os = "windows") {
        "WebView2"
    } else if cfg!(target_os = "macos") {
        "WKWebView"
    } else if cfg!(target_os = "linux") {
        "WebKitGTK"
    } else {
        "System WebView"
    };
    let downloads_dir = if cfg!(target_os = "android") {
        "系统下载目录/Ember".to_string()
    } else {
        download_base_dir(&app).to_string_lossy().into_owned()
    };
    Ok(RuntimeInfo {
        engine: engine.to_string(),
        version: tauri::webview_version().unwrap_or_else(|_| "未知".to_string()),
        platform: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
        app_version: app.package_info().version.to_string(),
        downloads_dir,
        webview_multi: cfg!(desktop),
    })
}

/* ------------------------------------------------------------------ */
/* Window commands (frameless custom titlebar)                         */
/* ------------------------------------------------------------------ */

#[tauri::command]
#[cfg(desktop)]
fn window_minimize(caller: Webview, window: Window) -> Result<(), String> {
    ensure_main(&caller)?;
    window.minimize().map_err(|e| e.to_string())
}

#[tauri::command]
#[cfg(desktop)]
fn window_toggle_maximize(caller: Webview, window: Window) -> Result<bool, String> {
    ensure_main(&caller)?;
    if window.is_maximized().map_err(|e| e.to_string())? {
        window.unmaximize().map_err(|e| e.to_string())?;
        Ok(false)
    } else {
        window.maximize().map_err(|e| e.to_string())?;
        Ok(true)
    }
}

#[tauri::command]
fn window_is_maximized(caller: Webview, window: Window) -> Result<bool, String> {
    ensure_main(&caller)?;
    window.is_maximized().map_err(|e| e.to_string())
}

#[tauri::command]
fn window_close(caller: Webview, window: Window) -> Result<(), String> {
    ensure_main(&caller)?;
    window.close().map_err(|e| e.to_string())
}

/// 同步系统窗口标题（任务栏 / 窗口切换器显示当前网页标题）。
#[tauri::command]
fn window_set_title(caller: Webview, window: Window, title: String) -> Result<(), String> {
    ensure_main(&caller)?;
    let cleaned: String = title.chars().filter(|c| !c.is_control()).take(160).collect();
    let cleaned = if cleaned.trim().is_empty() {
        "Ember".to_string()
    } else {
        cleaned
    };
    window.set_title(&cleaned).map_err(|e| e.to_string())
}

#[tauri::command]
#[cfg(desktop)]
fn window_start_drag(caller: Webview, window: Window) -> Result<(), String> {
    ensure_main(&caller)?;
    window.start_dragging().map_err(|e| e.to_string())
}

#[tauri::command]
#[cfg(desktop)]
fn window_start_resize(caller: Webview, window: Window, direction: String) -> Result<(), String> {
    ensure_main(&caller)?;
    use tauri_runtime::ResizeDirection as Dir;
    let dir = match direction.as_str() {
        "North" => Dir::North,
        "NorthEast" => Dir::NorthEast,
        "East" => Dir::East,
        "SouthEast" => Dir::SouthEast,
        "South" => Dir::South,
        "SouthWest" => Dir::SouthWest,
        "West" => Dir::West,
        "NorthWest" => Dir::NorthWest,
        _ => return Err("无效的窗口缩放方向".to_string()),
    };
    window.start_resize_dragging(dir).map_err(|e| e.to_string())
}

/* ------------------------------------------------------------------ */
/* Background URL poller (syncs SPA pushState / replaceState URLs)     */
/* ------------------------------------------------------------------ */

#[cfg(desktop)]
fn spawn_url_poller(app: AppHandle) {
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_millis(420));
        let handles: Vec<(String, Webview)> = {
            let state = app.state::<EngineState>();
            let tabs = state.tabs.lock().unwrap();
            tabs.iter().map(|(id, wv)| (id.clone(), wv.clone())).collect()
        };
        for (tab_id, webview) in handles {
            let current = match webview.url() {
                Ok(url) => url.to_string(),
                Err(_) => continue,
            };
            if current.is_empty() || current == "about:blank" {
                continue;
            }
            let changed = {
                let state = app.state::<EngineState>();
                let mut known = state.known_urls.lock().unwrap();
                match known.get(&tab_id) {
                    Some(prev) if prev == &current => false,
                    _ => {
                        known.insert(tab_id.clone(), current.clone());
                        true
                    }
                }
            };
            if changed {
                emit_engine(
                    &app,
                    EngineEvent::new("url-changed", &tab_id).with_url(current),
                );
            }
        }
    });
}

/* ------------------------------------------------------------------ */
/* Android (mobile) bridge stubs                                       */
/* 网页浏览由 Kotlin EmberWebEngine 原生 WebView 承载；这些命令仅用于  */
/* 保持前端调用接口在移动端可解析，正常路径不会触发。                   */
/* ------------------------------------------------------------------ */

#[cfg(mobile)]
#[tauri::command]
fn browser_create_tab() -> Result<(), String> {
    Err("Android 网页视图由原生桥接管理".to_string())
}

#[cfg(mobile)]
#[tauri::command]
fn browser_activate() -> Result<(), String> {
    Ok(())
}

#[cfg(mobile)]
#[tauri::command]
fn browser_focus_main() -> Result<(), String> {
    Ok(())
}

#[cfg(mobile)]
#[tauri::command]
fn browser_set_bounds() -> Result<(), String> {
    Ok(())
}

#[cfg(mobile)]
#[tauri::command]
fn browser_navigate() -> Result<(), String> {
    Err("Android 网页视图由原生桥接管理".to_string())
}

#[cfg(mobile)]
#[tauri::command]
fn browser_go_back() -> Result<(), String> {
    Ok(())
}

#[cfg(mobile)]
#[tauri::command]
fn browser_go_forward() -> Result<(), String> {
    Ok(())
}

#[cfg(mobile)]
#[tauri::command]
fn browser_reload() -> Result<(), String> {
    Ok(())
}

#[cfg(mobile)]
#[tauri::command]
fn browser_stop() -> Result<(), String> {
    Ok(())
}

#[cfg(mobile)]
#[tauri::command]
fn browser_set_zoom() -> Result<(), String> {
    Ok(())
}

#[cfg(mobile)]
#[tauri::command]
fn browser_find() -> Result<(), String> {
    Ok(())
}

#[cfg(mobile)]
#[tauri::command]
fn browser_close_tab() -> Result<(), String> {
    Ok(())
}

#[cfg(mobile)]
#[tauri::command]
fn browser_open_devtools() -> Result<(), String> {
    Ok(())
}

#[cfg(mobile)]
#[tauri::command]
fn window_minimize() -> Result<(), String> {
    Ok(())
}

#[cfg(mobile)]
#[tauri::command]
fn window_toggle_maximize() -> Result<bool, String> {
    Ok(false)
}

#[cfg(mobile)]
#[tauri::command]
fn window_start_drag() -> Result<(), String> {
    Ok(())
}

#[cfg(mobile)]
#[tauri::command]
fn window_start_resize() -> Result<(), String> {
    Ok(())
}

/* ------------------------------------------------------------------ */
/* Entry                                                               */
/* ------------------------------------------------------------------ */

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(EngineState::default())
        .setup(|app| {
            #[cfg(desktop)]
            spawn_url_poller(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            browser_create_tab,
            browser_activate,
            browser_focus_main,
            browser_set_bounds,
            browser_navigate,
            browser_go_back,
            browser_go_forward,
            browser_reload,
            browser_stop,
            browser_set_zoom,
            browser_find,
            browser_close_tab,
            browser_open_devtools,
            browser_runtime_info,
            window_minimize,
            window_toggle_maximize,
            window_is_maximized,
            window_close,
            window_set_title,
            window_start_drag,
            window_start_resize
        ])
        .run(tauri::generate_context!())
        .expect("启动 Ember 失败");
}
