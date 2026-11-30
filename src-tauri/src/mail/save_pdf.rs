//! Save PDF: a message as a PDF, laid out like its printout (the Outlook memo the Print command
//! makes, src/modules/mail/actions.tsx `printHtml`). The page is written to a temporary file and
//! opened in a hidden window of its own, where WebView2 prints it to the PDF file (A4, no browser
//! header or footer, backgrounds kept). Inline pictures load from the `cmattach` protocol as in
//! the Reading Pane; the page's own Content-Security-Policy keeps scripts out.
//!
//! rpc: `mail.savePdf { html, path }` → the path written.

use std::{
    sync::{
        Arc, Mutex,
        atomic::{AtomicU64, Ordering},
    },
    time::Duration,
};

use serde::Deserialize;

use crate::{ctx::AppCtx, rpc::Registry};

/// The window label's kind (shell.rs: never remembered in the window-state file).
pub const WINDOW_KIND: &str = "pdfprint";
/// How long loading the page and writing the PDF may take.
const TIMEOUT: Duration = Duration::from_secs(60);
/// Time for pictures to finish drawing after the page has loaded.
const SETTLE: Duration = Duration::from_millis(500);

pub fn register(r: &mut Registry) {
    r.add("mail.savePdf", save_pdf);
}

#[derive(Deserialize)]
struct SavePdf {
    /// the whole printout page (its own CSP: no scripts)
    html: String,
    path: String,
}

async fn save_pdf(ctx: Arc<AppCtx>, p: SavePdf) -> anyhow::Result<String> {
    use tauri::{WebviewUrl, WebviewWindowBuilder, webview::PageLoadEvent};
    static NEXT: AtomicU64 = AtomicU64::new(1);
    let app = ctx.app.clone().ok_or_else(|| anyhow::anyhow!("no app"))?;
    let n = NEXT.fetch_add(1, Ordering::Relaxed);
    let label = format!("{WINDOW_KIND}-{n}");

    let dir = ctx.data_dir.join("tmp");
    tokio::fs::create_dir_all(&dir).await?;
    let page = dir.join(format!("print-{}-{n}.html", std::process::id()));
    tokio::fs::write(&page, p.html.as_bytes()).await?;
    let url = url::Url::from_file_path(&page).map_err(|_| anyhow::anyhow!("bad temp path"))?;

    let (tx, rx) = tokio::sync::oneshot::channel::<Result<(), String>>();
    let tx = Arc::new(Mutex::new(Some(tx)));
    let out = p.path.clone();
    let built = WebviewWindowBuilder::new(&app, &label, WebviewUrl::External(url))
        .title("Save PDF")
        .visible(false)
        .focused(false)
        .skip_taskbar(true)
        .inner_size(900.0, 1100.0)
        .on_page_load(move |w, payload| {
            if payload.event() != PageLoadEvent::Finished {
                return;
            }
            let (tx, out) = (tx.clone(), out.clone());
            tauri::async_runtime::spawn(async move {
                tokio::time::sleep(SETTLE).await;
                let tx2 = tx.clone();
                let send = move |r: Result<(), String>| {
                    if let Some(tx) = tx2.lock().ok().and_then(|mut t| t.take()) {
                        let _ = tx.send(r);
                    }
                };
                if tx.lock().map(|t| t.is_none()).unwrap_or(true) {
                    return;
                }
                let send2 = send.clone();
                if let Err(e) = w.with_webview(move |wv| print_to_pdf(wv, &out, send2)) {
                    send(Err(e.to_string()));
                }
            });
        })
        .build();
    let result = match built {
        Ok(window) => {
            let r = tokio::time::timeout(TIMEOUT, rx).await;
            let _ = window.destroy();
            r
        }
        Err(e) => {
            let _ = tokio::fs::remove_file(&page).await;
            return Err(e.into());
        }
    };
    let _ = tokio::fs::remove_file(&page).await;
    match result {
        Ok(Ok(Ok(()))) => Ok(p.path),
        Ok(Ok(Err(e))) => Err(crate::user_err!("io", "Can't save {}: {e}", p.path)),
        _ => Err(crate::user_err!("pdf_timeout", "The PDF took too long to make. Try again.")),
    }
}

/// Print the window's page to `path` (WebView2 PrintToPdf); `done` gets the outcome.
#[cfg(windows)]
fn print_to_pdf(wv: tauri::webview::PlatformWebview, path: &str, done: impl Fn(Result<(), String>) + Clone + 'static) {
    use webview2_com::{
        Microsoft::Web::WebView2::Win32::{ICoreWebView2_7, ICoreWebView2Environment6},
        PrintToPdfCompletedHandler,
    };
    use windows::core::{HSTRING, Interface};

    let run = || -> windows::core::Result<()> {
        unsafe {
            let core = wv.controller().CoreWebView2()?;
            let core7: ICoreWebView2_7 = core.cast()?;
            let env6: ICoreWebView2Environment6 = wv.environment().cast()?;
            let settings = env6.CreatePrintSettings()?;
            // A4 portrait, 0.4" margins, no browser header/footer (the memo has its own)
            settings.SetPageWidth(8.27)?;
            settings.SetPageHeight(11.69)?;
            settings.SetMarginTop(0.4)?;
            settings.SetMarginBottom(0.4)?;
            settings.SetMarginLeft(0.4)?;
            settings.SetMarginRight(0.4)?;
            settings.SetShouldPrintBackgrounds(true)?;
            settings.SetShouldPrintHeaderAndFooter(false)?;
            let d = done.clone();
            let handler = PrintToPdfCompletedHandler::create(Box::new(move |hr, ok| {
                d(match hr {
                    Err(e) => Err(e.message()),
                    Ok(()) if ok => Ok(()),
                    Ok(()) => Err("the file couldn't be written (is it open in another program?)".into()),
                });
                Ok(())
            }));
            core7.PrintToPdf(&HSTRING::from(path), &settings, &handler)
        }
    };
    if let Err(e) = run() {
        done(Err(e.message()));
    }
}

#[cfg(not(windows))]
fn print_to_pdf(_wv: tauri::webview::PlatformWebview, _path: &str, done: impl Fn(Result<(), String>) + Clone + 'static) {
    done(Err("Save PDF works on Windows only".into()));
}
