//! .eml message files opened in ClassicMail: Explorer double-click / Open With (the installer
//! registers the file type), File › Open › Message File…, and .eml attachments opened from a
//! message. Shown read-only in the message window (like an archived item, `?eml=<id>`); Reply /
//! Forward open a normal compose window.
//!
//! * A file handed to us on the command line (this start, or a second start the single-instance
//!   plugin forwards) is queued and the main window is told (`eml.pending`); it takes the queue
//!   (`eml.take`) and opens a window per file — also at its own start, for files queued before it
//!   was listening.
//! * Files are known by a per-run id; the window reads the file again when it needs it.

use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::{Arc, OnceLock},
};

use mail_parser::{MessageParser, MimeHeaders};
use parking_lot::Mutex;
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::{
    archive::api::{Addr, ArchiveMessageView, AttachmentDto, prepare_read_only_compose},
    ctx::AppCtx,
    db::util::get_setting,
    mail::{attach_policy, body::ext_for, compose, mime, render},
    rpc::{NoParams, Registry},
};

/// Larger files are not e-mail messages anyone means to read here.
const MAX_FILE: u64 = 256 * 1024 * 1024;

pub fn register(r: &mut Registry) {
    r.add("eml.take", take);
    r.add("eml.open", open);
    r.add("eml.getMessage", get_message);
    r.add("eml.getHeaders", get_headers);
    r.add("eml.openAttachment", open_attachment);
    r.add("eml.saveAttachment", save_attachment);
    r.add("eml.saveAllAttachments", save_all_attachments);
    r.add("eml.prepareCompose", prepare_compose);
}

#[derive(Default)]
struct Files {
    next: i64,
    paths: HashMap<i64, PathBuf>,
    pending: Vec<i64>,
}

fn files() -> &'static Mutex<Files> {
    static F: OnceLock<Mutex<Files>> = OnceLock::new();
    F.get_or_init(Default::default)
}

/// The id of `path` (the same id when it is opened again).
fn id_for(path: PathBuf) -> i64 {
    let mut f = files().lock();
    if let Some((id, _)) = f.paths.iter().find(|(_, p)| **p == path) {
        return *id;
    }
    f.next += 1;
    let id = f.next;
    f.paths.insert(id, path);
    id
}

fn path_of(id: i64) -> anyhow::Result<PathBuf> {
    files().lock().paths.get(&id).cloned().ok_or_else(|| crate::user_err!("not_found", "This message file is no longer open."))
}

pub fn is_eml(path: &Path) -> bool {
    path.extension().is_some_and(|e| e.eq_ignore_ascii_case("eml"))
}

/// The .eml files among command-line arguments (the program itself first, as in `std::env::args`).
pub fn eml_args(args: impl IntoIterator<Item = String>, cwd: Option<&Path>) -> Vec<PathBuf> {
    args.into_iter()
        .skip(1)
        .filter(|a| !a.starts_with("--"))
        .map(|a| {
            let p = PathBuf::from(a.trim_matches('"'));
            match cwd {
                Some(d) if p.is_relative() => d.join(p),
                _ => p,
            }
        })
        .filter(|p| is_eml(p) && p.is_file())
        .collect()
}

/// Queue files for the main window to open (it is told now, and takes the queue when it starts).
pub fn open_later(ctx: &AppCtx, paths: Vec<PathBuf>) {
    if paths.is_empty() {
        return;
    }
    let ids: Vec<i64> = paths.into_iter().map(id_for).collect();
    {
        let mut f = files().lock();
        for id in ids {
            if !f.pending.contains(&id) {
                f.pending.push(id);
            }
        }
    }
    ctx.events.emit("eml.pending", Value::Null);
}

/// From anywhere holding the app (the single-instance plugin, an attachment being opened).
/// False when the app isn't ready to take them.
pub fn open_in_app(app: &tauri::AppHandle, paths: Vec<PathBuf>) -> bool {
    use tauri::Manager;
    let Some(state) = app.try_state::<crate::AppState>() else { return false };
    open_later(&state.ctx, paths);
    true
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Opened {
    id: i64,
    name: String,
}

fn opened(id: i64, path: &Path) -> Opened {
    Opened { id, name: path.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default() }
}

async fn take(_ctx: Arc<AppCtx>, _p: NoParams) -> anyhow::Result<Vec<Opened>> {
    let mut f = files().lock();
    let ids = std::mem::take(&mut f.pending);
    Ok(ids.into_iter().filter_map(|id| f.paths.get(&id).map(|p| opened(id, p))).collect())
}

#[derive(Deserialize)]
struct OpenParams {
    paths: Vec<String>,
}

/// File › Open › Message File…: the ids to open windows for.
async fn open(_ctx: Arc<AppCtx>, p: OpenParams) -> anyhow::Result<Vec<Opened>> {
    let mut out = Vec::new();
    for s in p.paths {
        let path = PathBuf::from(&s);
        if !path.is_file() {
            return Err(crate::user_err!("not_found", "Can't find {s}."));
        }
        out.push(opened(id_for(path.clone()), &path));
    }
    Ok(out)
}

// ---- reading ------------------------------------------------------------------------------------

async fn read_file(id: i64) -> anyhow::Result<(PathBuf, Vec<u8>)> {
    let path = path_of(id)?;
    tokio::task::spawn_blocking(move || {
        let shown = path.display().to_string();
        let len = std::fs::metadata(&path).map_err(|e| crate::user_err!("io", "Can't open {shown}: {e}"))?.len();
        if len > MAX_FILE {
            return Err(crate::user_err!("too_big", "{shown} is too large to open as a message."));
        }
        let bytes = std::fs::read(&path).map_err(|e| crate::user_err!("io", "Can't open {shown}: {e}"))?;
        Ok((path, bytes))
    })
    .await?
}

fn parse(bytes: &[u8]) -> anyhow::Result<mail_parser::Message<'_>> {
    MessageParser::default()
        .parse(bytes)
        .ok_or_else(|| crate::user_err!("parse", "This file is not an e-mail message ClassicMail can read."))
}

struct Att {
    index: usize,
    name: String,
    mime: String,
    content_id: Option<String>,
    size: i64,
}

fn mime_of(p: &mail_parser::MessagePart) -> String {
    if p.is_message() {
        return "message/rfc822".into();
    }
    match p.content_type() {
        Some(ct) => match ct.subtype() {
            Some(sub) => format!("{}/{}", ct.ctype(), sub).to_ascii_lowercase(),
            None => ct.ctype().to_ascii_lowercase(),
        },
        None => "application/octet-stream".into(),
    }
}

/// The attachments, with Outlook-style names for nameless ones (like mail/body.rs).
fn attachments(m: &mail_parser::Message) -> Vec<Att> {
    let mut n = 0;
    m.attachments()
        .enumerate()
        .map(|(index, a)| {
            let mime = mime_of(a);
            let mut name = attach_policy::display_name(a.attachment_name().unwrap_or(""));
            if a.is_message() && !name.to_ascii_lowercase().ends_with(".eml") {
                let subject = a.message().and_then(|m| m.subject()).map(attach_policy::safe_file_name).unwrap_or_default();
                name = if name.is_empty() { if subject.is_empty() { "Attached Message".into() } else { subject } } else { name };
                name.push_str(".eml");
            }
            if name.is_empty() {
                n += 1;
                name = if mime.starts_with("image/") {
                    format!("image{n:03}.{}", ext_for(&mime))
                } else {
                    format!("ATT{n:05}.{}", ext_for(&mime))
                };
            }
            let content_id =
                a.content_id().map(|s| s.trim().trim_start_matches('<').trim_end_matches('>').to_string()).filter(|s| !s.is_empty());
            Att { index, name, mime, content_id, size: a.len() as i64 }
        })
        .collect()
}

fn image_mime(a: &Att) -> Option<String> {
    let m = if a.mime.starts_with("image/") { a.mime.clone() } else { mime_guess::from_path(&a.name).first()?.essence_str().to_string() };
    let ok = m.starts_with("image/")
        && m != "image/svg+xml"
        && m.len() < 60
        && m.chars().all(|c| c.is_ascii_alphanumeric() || "/+.-".contains(c));
    ok.then_some(m)
}

fn cid_used(lower_html: &str, cid: &str) -> bool {
    lower_html.contains(&format!("cid:{}", cid.to_ascii_lowercase()))
}

/// The view, the original HTML body and its inline pictures (lower-cased cid → data: URL).
fn build(id: i64, path: &Path, bytes: &[u8], allow: bool) -> anyhow::Result<(ArchiveMessageView, Option<String>, HashMap<String, String>)> {
    use base64::Engine;
    let m = parse(bytes)?;
    let html_parts: Vec<String> = m
        .html_body
        .iter()
        .filter_map(|i| m.part(*i))
        .filter(|p| p.is_text_html())
        .filter_map(|p| p.text_contents().map(str::to_string))
        .collect();
    let html = (!html_parts.is_empty()).then(|| html_parts.join("<hr>"));
    let text_parts: Vec<String> = m
        .text_body
        .iter()
        .filter_map(|i| m.part(*i))
        .filter(|p| p.is_text() && !p.is_text_html())
        .filter_map(|p| p.text_contents().map(str::to_string))
        .collect();
    let text = if !text_parts.is_empty() { text_parts.join("\n\n") } else { html.as_deref().map(mime::html_to_text).unwrap_or_default() };
    let lower = html.as_deref().unwrap_or_default().to_ascii_lowercase();
    let atts = attachments(&m);
    let mut cids = HashMap::new();
    let mut budget: usize = 12 * 1024 * 1024;
    for a in &atts {
        let Some(cid) = a.content_id.as_deref().filter(|c| cid_used(&lower, c)) else { continue };
        let (Some(part), Some(mime)) = (m.attachment(a.index as u32), image_mime(a)) else { continue };
        let data = part.contents();
        if data.len() > budget {
            continue;
        }
        budget -= data.len();
        cids.insert(cid.to_ascii_lowercase(), format!("data:{mime};base64,{}", base64::engine::general_purpose::STANDARD.encode(data)));
    }
    let (body_html, plain, blocked, has_remote) = match &html {
        Some(src) => {
            let r = render::render_html(src, &cids, allow);
            (r.html, false, r.blocked, r.has_remote)
        }
        None => (mime::text_to_html(&text), true, false, false),
    };
    let addrs = |a: Option<&mail_parser::Address>| -> Vec<Addr> {
        a.map(|a| {
            a.iter()
                .map(|x| Addr { name: mime::strip_bidi_overrides(x.name().unwrap_or("")), email: x.address().unwrap_or("").to_string() })
                .filter(|x| !x.name.is_empty() || !x.email.is_empty())
                .collect()
        })
        .unwrap_or_default()
    };
    let from = addrs(m.from()).into_iter().next().unwrap_or(Addr { name: String::new(), email: String::new() });
    let sent = m.date().map(|d| d.to_timestamp() * 1000);
    let modified = std::fs::metadata(path)
        .and_then(|md| md.modified())
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0);
    let header = |n: &'static str| m.header_raw(n).map(str::trim);
    let attachments = atts
        .iter()
        .map(|a| AttachmentDto {
            index: a.index,
            filename: a.name.clone(),
            mime_type: a.mime.clone(),
            size: a.size,
            is_inline: a.content_id.as_deref().is_some_and(|c| cid_used(&lower, c)),
            content_id: a.content_id.clone(),
        })
        .collect();
    let view = ArchiveMessageView {
        id,
        archive_id: 0,
        archive_name: path.file_name().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default(),
        folder_id: 0,
        folder_name: path.parent().map(|p| p.display().to_string()).unwrap_or_default(),
        message_class: "IPM.Note".into(),
        subject: mime::strip_bidi_overrides(m.subject().unwrap_or("")),
        from_name: from.name,
        from_email: from.email,
        to: addrs(m.to()),
        cc: addrs(m.cc()),
        bcc: addrs(m.bcc()),
        sent_at: sent,
        received_at: sent.unwrap_or(modified),
        importance: mime::importance(header("Importance"), header("X-Priority"), header("Priority")),
        flag_status: None,
        is_read: true,
        last_verb: None,
        size: bytes.len() as i64,
        html: body_html,
        is_plain: plain,
        text,
        remote_blocked: blocked,
        has_remote,
        attachments,
        body_source: if html.is_some() { "html".into() } else { "text".into() },
        message_id_header: m.message_id().map(|s| format!("<{s}>")),
    };
    Ok((view, html, cids))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct GetParams {
    id: i64,
    #[serde(default)]
    allow_remote: bool,
}

async fn get_message(ctx: Arc<AppCtx>, p: GetParams) -> anyhow::Result<ArchiveMessageView> {
    let block = ctx.db.read(|c| get_setting::<bool>(c, "mail.blockRemoteImages")).await?.unwrap_or(true);
    let (path, bytes) = read_file(p.id).await?;
    let allow = p.allow_remote || !block;
    tokio::task::spawn_blocking(move || build(p.id, &path, &bytes, allow).map(|v| v.0)).await?
}

#[derive(Deserialize)]
struct IdParam {
    id: i64,
}

async fn get_headers(_ctx: Arc<AppCtx>, p: IdParam) -> anyhow::Result<String> {
    let (_, bytes) = read_file(p.id).await?;
    let m = parse(&bytes)?;
    let end = (m.root_part().offset_body as usize).min(bytes.len());
    Ok(String::from_utf8_lossy(&bytes[..end]).trim_end().to_string())
}

// ---- attachments --------------------------------------------------------------------------------

/// (file name, mime type, bytes) of attachment `index`.
async fn attachment(id: i64, index: usize) -> anyhow::Result<(String, String, Vec<u8>)> {
    let (_, bytes) = read_file(id).await?;
    let m = parse(&bytes)?;
    let a = attachments(&m)
        .into_iter()
        .find(|a| a.index == index)
        .ok_or_else(|| crate::user_err!("not_found", "The attachment could not be found."))?;
    let data = m.attachment(index as u32).map(|p| p.contents().to_vec()).unwrap_or_default();
    Ok((a.name, a.mime, data))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct OpenAttParams {
    id: i64,
    index: usize,
    #[serde(default)]
    confirmed: bool,
    #[serde(default)]
    choose: bool,
}

async fn open_attachment(ctx: Arc<AppCtx>, p: OpenAttParams) -> anyhow::Result<String> {
    let (name, _, bytes) = attachment(p.id, p.index).await?;
    attach_policy::check_open(&name, p.confirmed)?;
    let dir = std::env::temp_dir().join("ClassicMail").join(format!("eml-{}-{}-{}", std::process::id(), p.id, p.index));
    std::fs::create_dir_all(&dir)?;
    let path = dir.join(attach_policy::safe_file_name(&name));
    attach_policy::write_marked(&path, &bytes)?;
    let s = path.to_string_lossy().into_owned();
    attach_policy::launch(ctx.app.as_ref(), &s, &name, p.choose)?;
    Ok(s)
}

#[derive(Deserialize)]
struct SaveParams {
    id: i64,
    index: usize,
    path: String,
}

async fn save_attachment(_ctx: Arc<AppCtx>, p: SaveParams) -> anyhow::Result<String> {
    let (_, _, bytes) = attachment(p.id, p.index).await?;
    attach_policy::write_marked(Path::new(&p.path), &bytes).map_err(|e| crate::user_err!("io", "Can't save {}: {e}", p.path))?;
    Ok(p.path)
}

#[derive(Deserialize)]
struct SaveAllParams {
    id: i64,
    dir: String,
}

async fn save_all_attachments(_ctx: Arc<AppCtx>, p: SaveAllParams) -> anyhow::Result<Vec<String>> {
    let (path, bytes) = read_file(p.id).await?;
    let dir = PathBuf::from(&p.dir);
    tokio::task::spawn_blocking(move || {
        let (view, _, _) = build(p.id, &path, &bytes, false)?;
        let m = parse(&bytes)?;
        let mut out = Vec::new();
        for a in view.attachments.iter().filter(|a| !a.is_inline) {
            let Some(part) = m.attachment(a.index as u32) else { continue };
            let safe = attach_policy::safe_file_name(&a.filename);
            let mut target = dir.join(&safe);
            let mut n = 1;
            while target.exists() {
                let stem = Path::new(&safe).file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default();
                let ext = Path::new(&safe).extension().map(|s| format!(".{}", s.to_string_lossy())).unwrap_or_default();
                target = dir.join(format!("{stem} ({n}){ext}"));
                n += 1;
            }
            attach_policy::write_marked(&target, part.contents())
                .map_err(|e| crate::user_err!("io", "Can't save {}: {e}", target.display()))?;
            out.push(target.display().to_string());
        }
        Ok(out)
    })
    .await?
}

// ---- reply / forward ----------------------------------------------------------------------------

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct PrepareParams {
    id: i64,
    mode: compose::model::Mode,
    account_id: Option<i64>,
}

async fn prepare_compose(ctx: Arc<AppCtx>, p: PrepareParams) -> anyhow::Result<compose::prepare::Prepared> {
    let (path, bytes) = read_file(p.id).await?;
    let bytes = Arc::new(bytes);
    let (view, html, cids) = {
        let b = bytes.clone();
        tokio::task::spawn_blocking(move || build(p.id, &path, &b, false)).await??
    };
    let wanted: Vec<(usize, String, String)> =
        view.attachments.iter().filter(|a| !a.is_inline).map(|a| (a.index, a.filename.clone(), a.mime_type.clone())).collect();
    let files = move || {
        let Ok(m) = parse(&bytes) else { return Vec::new() };
        wanted
            .into_iter()
            .filter_map(|(index, name, mime)| m.attachment(index as u32).map(|part| (name, mime, part.contents().to_vec())))
            .collect()
    };
    prepare_read_only_compose(&ctx, p.mode, p.account_id, &view, html, &cids, files).await
}

#[cfg(test)]
mod tests {
    use super::*;

    const EML: &[u8] = b"From: Dana Levi <dana@example.com>\r\n\
To: Kenny <k@example.com>, b@example.com\r\n\
Subject: =?UTF-8?B?16nXnNeV150=?= report\r\n\
Date: Tue, 1 Dec 2026 10:00:00 +0200\r\n\
Message-ID: <abc@example.com>\r\n\
Importance: high\r\n\
MIME-Version: 1.0\r\n\
Content-Type: multipart/mixed; boundary=\"b1\"\r\n\
\r\n\
--b1\r\n\
Content-Type: multipart/related; boundary=\"b2\"\r\n\
\r\n\
--b2\r\n\
Content-Type: text/html; charset=utf-8\r\n\
\r\n\
<p>Hello <img src=\"cid:pic1\"></p>\r\n\
--b2\r\n\
Content-Type: image/png\r\n\
Content-ID: <pic1>\r\n\
Content-Transfer-Encoding: base64\r\n\
\r\n\
iVBORw0KGgo=\r\n\
--b2--\r\n\
--b1\r\n\
Content-Type: application/pdf; name=\"q3.pdf\"\r\n\
Content-Disposition: attachment; filename=\"q3.pdf\"\r\n\
Content-Transfer-Encoding: base64\r\n\
\r\n\
JVBERi0=\r\n\
--b1\r\n\
Content-Type: message/rfc822\r\n\
\r\n\
From: x@example.com\r\n\
Subject: Inner\r\n\
\r\n\
inner body\r\n\
--b1--\r\n";

    #[test]
    fn reads_an_eml_file() {
        let (v, html, cids) = build(7, Path::new("C:/x/msg.eml"), EML, false).unwrap();
        assert_eq!(v.subject, "שלום report");
        assert_eq!((v.from_name.as_str(), v.from_email.as_str()), ("Dana Levi", "dana@example.com"));
        assert_eq!(v.to.len(), 2);
        assert_eq!(v.importance, 2);
        assert_eq!(v.sent_at, Some(1_796_112_000_000));
        assert_eq!(v.message_id_header.as_deref(), Some("<abc@example.com>"));
        assert!(!v.is_plain && html.unwrap().contains("cid:pic1"));
        assert!(v.html.contains("data:image/png;base64,"), "inline picture shown: {}", v.html);
        assert!(cids.contains_key("pic1"));
        let names: Vec<(&str, bool)> = v.attachments.iter().map(|a| (a.filename.as_str(), a.is_inline)).collect();
        assert_eq!(names, vec![("image001.png", true), ("q3.pdf", false), ("Inner.eml", false)]);
        assert_eq!(v.attachments[2].mime_type, "message/rfc822");
        assert_eq!(v.archive_name, "msg.eml");
    }

    #[test]
    fn plain_text_message() {
        let eml = b"From: a@example.com\r\nSubject: hi\r\n\r\nline one\r\nline two\r\n";
        let (v, html, _) = build(1, Path::new("a.eml"), eml, false).unwrap();
        assert!(v.is_plain && html.is_none());
        assert!(v.text.contains("line two"));
        assert!(v.attachments.is_empty());
    }

    #[test]
    fn eml_args_take_only_existing_eml_files() {
        let dir = std::env::temp_dir().join(format!("cm-eml-args-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let f = dir.join("A Message.EML");
        std::fs::write(&f, EML).unwrap();
        let args = ["classicmail.exe", "--minimized", f.to_str().unwrap(), "C:/nope/missing.eml", "notes.txt"].map(String::from);
        assert_eq!(eml_args(args, None), vec![f.clone()]);
        let rel = ["classicmail.exe".to_string(), "A Message.EML".to_string()];
        assert_eq!(eml_args(rel, Some(&dir)), vec![dir.join("A Message.EML")]);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
