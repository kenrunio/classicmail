//! "Resend Invitation" (the meeting's Responses window): a meeting request e-mail (iMIP, RFC 6047)
//! to just the attendees chosen. Google can only re-send to every guest; this sends the same
//! meeting — same UID, the current SEQUENCE, read fresh from Google — from the organiser's mailbox.
//! The attendee answers from their mail program as usual, and Google applies the reply.
//!
//! rpc: `calendar.resendInvite { id, emails }` → `{ sent, error }`: the addresses it went to, and
//! why it stopped if a send failed (the ones before it did go).
//!
//! The same way, people added to a sent meeting get its invitation, and people taken off it a
//! cancellation (METHOD:CANCEL), without Google mailing everyone else an update (sync.rs ops).

use std::sync::Arc;

use chrono::{DateTime, Datelike, Duration, NaiveDate, Offset, TimeZone, Utc};
use chrono_tz::{OffsetComponents, OffsetName, Tz};
use mail_builder::{
    MessageBuilder,
    headers::{content_type::ContentType, message_id::MessageId},
    mime::MimePart,
};
use rusqlite::OptionalExtension;
use serde::{Deserialize, Serialize};

use super::sync::Person;
use crate::{
    ctx::AppCtx,
    google::calendar::{self as gcal, Event, EventDateTime},
    mail::mime::escape_html,
};

/// RFC 5545 TEXT escaping.
fn esc(s: &str) -> String {
    s.replace('\\', "\\\\").replace(';', "\\;").replace(',', "\\,").replace("\r\n", "\n").replace('\n', "\\n")
}

/// A parameter value (CN=…): quoted when it holds `,` `;` or `:` (RFC 5545 has no backslash
/// escapes there, and a quoted value can't hold `"`).
fn param(s: &str) -> String {
    let s = s.replace('"', "'");
    if s.contains([',', ';', ':']) { format!("\"{s}\"") } else { s }
}

/// Lines longer than 75 octets continue on the next line after a space.
fn fold(line: &str) -> String {
    let mut out = String::new();
    let mut n = 0;
    for ch in line.chars() {
        if n + ch.len_utf8() > 75 {
            out.push_str("\r\n ");
            n = 1;
        }
        out.push(ch);
        n += ch.len_utf8();
    }
    out
}

fn utc(t: DateTime<Utc>) -> String {
    t.format("%Y%m%dT%H%M%SZ").to_string()
}

fn instant(d: &EventDateTime) -> Option<DateTime<Utc>> {
    DateTime::parse_from_rfc3339(d.date_time.as_deref()?).ok().map(|t| t.with_timezone(&Utc))
}

fn offset(secs: i32) -> String {
    let (sign, a) = if secs < 0 { ('-', -secs) } else { ('+', secs) };
    format!("{sign}{:02}{:02}", a / 3600, (a % 3600) / 60)
}

/// The zone's rules for `years` years from `from_year` (a recurring meeting's times are local):
/// each change of offset as a STANDARD / DAYLIGHT onset, the later ones as RDATEs.
pub fn vtimezone(tz: Tz, from_year: i32, years: i32) -> String {
    let off = |t: DateTime<Utc>| tz.offset_from_utc_datetime(&t.naive_utc());
    let start = Utc.from_utc_datetime(&NaiveDate::from_ymd_opt(from_year, 1, 1).unwrap().and_hms_opt(0, 0, 0).unwrap());
    let end = Utc.from_utc_datetime(&NaiveDate::from_ymd_opt(from_year + years, 1, 1).unwrap().and_hms_opt(0, 0, 0).unwrap());
    // (local time it starts, offset before, offset after, name, daylight?)
    let mut onsets: Vec<(String, i32, i32, String, bool)> = vec![];
    let mut t = start;
    while t < end {
        let next = t + Duration::days(1);
        let (a, b) = (off(t), off(next));
        if a.fix() != b.fix() {
            // the minute it changes (in whole minutes since the epoch)
            let at = |m: i64| Utc.timestamp_opt(m * 60, 0).unwrap();
            let (mut lo, mut hi) = (t.timestamp() / 60, next.timestamp() / 60);
            while hi - lo > 1 {
                let mid = (lo + hi) / 2;
                if off(at(mid)).fix() == a.fix() { lo = mid } else { hi = mid }
            }
            let hi = at(hi);
            let from = a.fix().local_minus_utc();
            let local = (hi + Duration::seconds(from as i64)).format("%Y%m%dT%H%M%S").to_string();
            onsets.push((local, from, b.fix().local_minus_utc(), b.abbreviation().unwrap_or("").to_string(), !b.dst_offset().is_zero()));
        }
        t = next;
    }
    let mut out = format!("BEGIN:VTIMEZONE\r\nTZID:{}\r\n", tz.name());
    if onsets.is_empty() {
        let o = off(start);
        let s = offset(o.fix().local_minus_utc());
        out.push_str(&format!(
            "BEGIN:STANDARD\r\nDTSTART:19700101T000000\r\nTZOFFSETFROM:{s}\r\nTZOFFSETTO:{s}\r\nTZNAME:{}\r\nEND:STANDARD\r\n",
            o.abbreviation().unwrap_or("")
        ));
    }
    for daylight in [true, false] {
        let mine: Vec<_> = onsets.iter().filter(|o| o.4 == daylight).collect();
        let Some(first) = mine.first() else { continue };
        let kind = if daylight { "DAYLIGHT" } else { "STANDARD" };
        out.push_str(&format!(
            "BEGIN:{kind}\r\nDTSTART:{}\r\nTZOFFSETFROM:{}\r\nTZOFFSETTO:{}\r\nTZNAME:{}\r\n",
            first.0,
            offset(first.1),
            offset(first.2),
            first.3
        ));
        if mine.len() > 1 {
            out.push_str(&fold(&format!("RDATE:{}", mine[1..].iter().map(|o| o.0.as_str()).collect::<Vec<_>>().join(","))));
            out.push_str("\r\n");
        }
        out.push_str(&format!("END:{kind}\r\n"));
    }
    out.push_str("END:VTIMEZONE\r\n");
    out
}

/// The meeting's text: its notes (HTML ones as text) and its video-call details.
fn description(ev: &Event) -> String {
    let notes = ev.description.clone().unwrap_or_default();
    let notes = if notes.contains('<') { super::conference::notes_text(&notes) } else { notes };
    // one video link: no Google Meet beside a Zoom / Teams link in the location or notes
    let call = super::conference::shown_conference(
        ev.extra.get("conferenceData"),
        ev.hangout_link.as_deref(),
        ev.location.as_deref().unwrap_or(""),
        ev.description.as_deref().unwrap_or(""),
    );
    [notes.trim(), call.trim()].iter().filter(|s| !s.is_empty()).copied().collect::<Vec<_>>().join("\n\n")
}

/// The meeting's notes as HTML when they are formatted (bold, links, lists — what Google Calendar
/// shows), with its video-call details after them; None for plain-text notes.
fn description_html(ev: &Event) -> Option<String> {
    let notes = ev.description.as_deref().unwrap_or("");
    if !notes.contains('<') {
        return None;
    }
    let clean = ammonia::Builder::default()
        .tags(["b", "i", "u", "strong", "em", "a", "ul", "ol", "li", "br", "p", "div"].into_iter().collect())
        .generic_attributes(std::collections::HashSet::new())
        .tag_attributes(std::iter::once(("a", std::iter::once("href").collect())).collect())
        .url_schemes(["http", "https", "mailto"].into_iter().collect())
        .link_rel(None)
        .clean(notes)
        .to_string();
    let call = super::conference::shown_conference(
        ev.extra.get("conferenceData"),
        ev.hangout_link.as_deref(),
        ev.location.as_deref().unwrap_or(""),
        notes,
    );
    let call = call.trim();
    Some(if call.is_empty() { clean } else { format!("{clean}<br><br>{}", escape_html(call).replace('\n', "<br>")) })
}

/// The notes for an invitation e-mail's HTML part.
fn notes_block(ev: &Event, notes: &str) -> String {
    if notes.is_empty() {
        return String::new();
    }
    match description_html(ev) {
        Some(h) => format!("<div>{h}</div><br>"),
        None => format!("<p>{}</p>", escape_html(notes).replace('\n', "<br>")),
    }
}

/// The VCALENDAR (METHOD:REQUEST) for a Google event.
pub fn request_ics(ev: &Event, organizer: (&str, &str), now: DateTime<Utc>) -> anyhow::Result<String> {
    meeting_ics(ev, organizer, now, None)
}

/// The VCALENDAR (METHOD:CANCEL) telling these people they're no longer on the meeting (one
/// occurrence of a series when `ev` is that occurrence: its RECURRENCE-ID).
pub fn cancel_ics(ev: &Event, organizer: (&str, &str), now: DateTime<Utc>, people: &[Person]) -> anyhow::Result<String> {
    meeting_ics(ev, organizer, now, Some(people))
}

fn meeting_ics(ev: &Event, organizer: (&str, &str), now: DateTime<Utc>, cancel: Option<&[Person]>) -> anyhow::Result<String> {
    let uid = ev.ical_uid.clone().filter(|u| !u.is_empty()).ok_or_else(|| anyhow::anyhow!("the meeting has no iCalUID"))?;
    let (start, end) = (ev.start.as_ref(), ev.end.as_ref());
    let mut lines = vec![
        "BEGIN:VCALENDAR".to_string(),
        "PRODID:-//Duvz Software//ClassicMail//EN".into(),
        "VERSION:2.0".into(),
        "CALSCALE:GREGORIAN".into(),
        format!("METHOD:{}", if cancel.is_some() { "CANCEL" } else { "REQUEST" }),
    ];
    let recurring = ev.recurrence.as_ref().is_some_and(|r| !r.is_empty());
    let zone: Option<Tz> = start.and_then(|s| s.time_zone.as_deref()).and_then(|z| z.parse().ok()).filter(|_| recurring);
    let when = |d: Option<&EventDateTime>, name: &str| -> anyhow::Result<String> {
        let d = d.ok_or_else(|| anyhow::anyhow!("the meeting has no {name}"))?;
        if let Some(day) = &d.date {
            return Ok(format!("{name};VALUE=DATE:{}", day.replace('-', "")));
        }
        let t = instant(d).ok_or_else(|| anyhow::anyhow!("the meeting's {name} can't be read"))?;
        Ok(match zone {
            // a series keeps its local time over clock changes
            Some(z) => format!("{name};TZID={}:{}", z.name(), t.with_timezone(&z).format("%Y%m%dT%H%M%S")),
            None => format!("{name}:{}", utc(t)),
        })
    };
    if let (Some(z), Some(t)) = (zone, start.and_then(instant)) {
        // from the series' first year to ten years from now (a long-running series' rules must
        // still cover today)
        let from = t.with_timezone(&z).year();
        lines.push(vtimezone(z, from, (now.year() + 10 - from).max(12)).trim_end().to_string());
    }
    lines.push("BEGIN:VEVENT".into());
    lines.push(when(start, "DTSTART")?);
    lines.push(when(end, "DTEND")?);
    lines.extend(ev.recurrence.clone().unwrap_or_default());
    // one occurrence of a series (Google's instance): which one
    if ev.recurring_event_id.is_some()
        && let Some(o) = ev.original_start_time.as_ref()
    {
        lines.push(when(Some(o), "RECURRENCE-ID")?);
    }
    lines.push(format!("DTSTAMP:{}", utc(now)));
    lines.push(format!("ORGANIZER;CN={}:mailto:{}", param(organizer.1), organizer.0));
    lines.push(format!("UID:{uid}"));
    match cancel {
        Some(people) => {
            for p in people {
                let role = if p.optional == Some(true) { "OPT-PARTICIPANT" } else { "REQ-PARTICIPANT" };
                let cn = p.name.as_deref().filter(|n| !n.is_empty()).unwrap_or(&p.email);
                lines.push(format!("ATTENDEE;CUTYPE=INDIVIDUAL;ROLE={role};PARTSTAT=NEEDS-ACTION;CN={}:mailto:{}", param(cn), p.email));
            }
        }
        None => {
            for a in ev.attendees.iter().flatten().filter(|a| a.resource != Some(true)) {
                let role = if a.optional == Some(true) { "OPT-PARTICIPANT" } else { "REQ-PARTICIPANT" };
                let part = match a.response_status.as_str() {
                    "accepted" => "ACCEPTED",
                    "declined" => "DECLINED",
                    "tentative" => "TENTATIVE",
                    _ => "NEEDS-ACTION",
                };
                let cn = a.display_name.as_deref().filter(|n| !n.is_empty()).unwrap_or(&a.email);
                lines.push(format!("ATTENDEE;CUTYPE=INDIVIDUAL;ROLE={role};PARTSTAT={part};RSVP=TRUE;CN={}:mailto:{}", param(cn), a.email));
            }
        }
    }
    lines.push(format!("SEQUENCE:{}", ev.sequence.unwrap_or(0)));
    lines.push(format!("SUMMARY:{}", esc(ev.summary.as_deref().unwrap_or(""))));
    if let Some(l) = ev.location.as_deref().filter(|l| !l.is_empty()) {
        lines.push(format!("LOCATION:{}", esc(l)));
    }
    let d = description(ev);
    if !d.is_empty() && cancel.is_none() {
        lines.push(format!("DESCRIPTION:{}", esc(&d)));
        // formatted notes for the calendars that show them (Outlook)
        if let Some(h) = description_html(ev) {
            lines.push(format!("X-ALT-DESC;FMTTYPE=text/html:{}", esc(&format!("<html><body>{h}</body></html>"))));
        }
    }
    let status = if cancel.is_some() { "STATUS:CANCELLED" } else { "STATUS:CONFIRMED" };
    lines.extend([status.into(), "TRANSP:OPAQUE".into(), "END:VEVENT".into(), "END:VCALENDAR".into()]);
    Ok(lines.iter().map(|l| if l.starts_with("BEGIN:VTIMEZONE") { l.clone() } else { fold(l) }).collect::<Vec<_>>().join("\r\n") + "\r\n")
}

/// When the meeting is, for a person to read ("Tuesday, 24 November 2026 17:00 - 17:30
/// (Asia/Jerusalem)", or how a series recurs: see `invite_message`).
fn when_text(ev: &Event, tz: Tz, series: Option<&str>) -> String {
    let recurring = ev.recurrence.as_ref().is_some_and(|r| !r.is_empty());
    match (
        series.map(str::trim).filter(|t| recurring && !t.is_empty()),
        ev.start.as_ref().and_then(instant),
        ev.end.as_ref().and_then(instant),
    ) {
        (Some(t), _, _) => format!("{} ({})", t.trim_end_matches('.'), tz.name()),
        (None, Some(s), Some(e)) => {
            let (s, e) = (s.with_timezone(&tz), e.with_timezone(&tz));
            format!("{} - {} ({})", s.format("%A, %-d %B %Y %H:%M"), e.format("%H:%M"), tz.name())
        }
        _ => ev.start.as_ref().and_then(|s| s.date.clone()).unwrap_or_default(),
    }
}

/// The e-mail around a calendar request: the text / HTML summary, the request itself (the
/// text/calendar part mail programs show as an invitation) and the same as an .ics attachment.
fn calendar_message(
    organizer: (&str, &str),
    to: &[(String, String)],
    cc: &[(String, String)],
    subject: String,
    text: String,
    html: String,
    ics: String,
    method: &str,
) -> anyhow::Result<Vec<u8>> {
    let file = if method == "CANCEL" { "cancel.ics" } else { "invite.ics" };
    let calendar = || ContentType::new("text/calendar").attribute("method", method).attribute("charset", "utf-8");
    let body = MimePart::new(
        "multipart/mixed",
        vec![
            MimePart::new(
                "multipart/alternative",
                vec![
                    MimePart::new("text/plain", text.replace('\n', "\r\n")),
                    MimePart::new("text/html", html),
                    MimePart::new(calendar(), ics.clone()),
                ],
            ),
            MimePart::new(ContentType::new("application/ics").attribute("name", file), ics).attachment(file),
        ],
    );
    // (address, name) → mail-builder's (name, address)
    let list = |v: &[(String, String)]| v.iter().map(|(e, n)| (n.clone(), e.clone())).collect::<Vec<(String, String)>>();
    let mut msg = MessageBuilder::new().from((organizer.1.to_string(), organizer.0.to_string())).to(list(to));
    if !cc.is_empty() {
        msg = msg.cc(list(cc));
    }
    let msg = msg.subject(subject).message_id(MessageId::new(crate::mail::compose::mime::new_message_id(organizer.0))).body(body);
    Ok(msg.write_to_vec()?)
}

/// The cancellation e-mail to someone taken off the meeting.
pub fn cancel_message(ev: &Event, organizer: (&str, &str), to: &Person, tz: Tz, now: DateTime<Utc>) -> anyhow::Result<Vec<u8>> {
    let ics = cancel_ics(ev, organizer, now, std::slice::from_ref(to))?;
    let summary = ev.summary.clone().unwrap_or_default();
    let when = when_text(ev, tz, None);
    let place = ev.location.clone().unwrap_or_default();
    let mut text = format!("{} has removed you from the following meeting.\n\n{summary}\nWhen: {when}\n", organizer.1);
    if !place.is_empty() {
        text.push_str(&format!("Where: {place}\n"));
    }
    let html = format!(
        "<div style=\"font-family:Calibri,sans-serif;font-size:11pt\"><p>{} has removed you from the following meeting.</p><p><b>{}</b><br>When: {}{}</p></div>",
        escape_html(organizer.1),
        escape_html(&summary),
        escape_html(&when),
        if place.is_empty() { String::new() } else { format!("<br>Where: {}", escape_html(&place)) },
    );
    let name = to.name.clone().unwrap_or_default();
    calendar_message(organizer, &[(to.email.clone(), name)], &[], format!("Canceled: {summary} @ {when}"), text, html, ics, "CANCEL")
}

/// The invitation e-mail to one attendee: a short text / HTML summary, and the request itself
/// (the text/calendar part mail programs show as an invitation, and invite.ics). `series`: how a
/// recurring meeting recurs, as the appointment window says it ("Occurs every Tuesday effective
/// 5/3/2024 from 17:00 to 17:30."), used for When instead of the series' first date.
pub fn invite_message(
    ev: &Event,
    organizer: (&str, &str),
    to: (&str, &str),
    tz: Tz,
    now: DateTime<Utc>,
    series: Option<&str>,
) -> anyhow::Result<Vec<u8>> {
    let ics = request_ics(ev, organizer, now)?;
    let summary = ev.summary.clone().unwrap_or_default();
    let when = when_text(ev, tz, series);
    let place = ev.location.clone().unwrap_or_default();
    let notes = description(ev);
    let mut text = format!("{} has invited you to the following meeting.\n\n{summary}\nWhen: {when}\n", organizer.1);
    if !place.is_empty() {
        text.push_str(&format!("Where: {place}\n"));
    }
    if !notes.is_empty() {
        text.push_str(&format!("\n{notes}\n"));
    }
    text.push_str("\nPlease respond to this invitation in your calendar.\n");
    let html = format!(
        "<div style=\"font-family:Calibri,sans-serif;font-size:11pt\"><p>{} has invited you to the following meeting.</p><p><b>{}</b><br>When: {}{}</p>{}<p>Please respond to this invitation in your calendar.</p></div>",
        escape_html(organizer.1),
        escape_html(&summary),
        escape_html(&when),
        if place.is_empty() { String::new() } else { format!("<br>Where: {}", escape_html(&place)) },
        notes_block(ev, &notes),
    );
    // "Invitation: Weekly call @ every Tuesday effective 5/3/2024 from 17:00 to 17:30 (Asia/Jerusalem)"
    let subject = format!("Invitation: {summary} @ {}", when.strip_prefix("Occurs ").unwrap_or(&when));
    calendar_message(organizer, &[(to.0.to_string(), to.1.to_string())], &[], subject, text, html, ics, "REQUEST")
}

/// What a meeting e-mail to every guest says (Outlook's meeting request, update, cancellation).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Notice {
    Invitation,
    Update,
    Cancel,
}

/// The guests a notice goes to: required ones on To, optional ones on Cc (not me, not rooms).
fn notice_recipients(ev: &Event, organizer: &str) -> (Vec<(String, String)>, Vec<(String, String)>) {
    let (mut to, mut cc) = (vec![], vec![]);
    for a in ev.attendees.iter().flatten() {
        if a.resource == Some(true) || a.organizer == Some(true) || a.is_self == Some(true) || a.email.eq_ignore_ascii_case(organizer) {
            continue;
        }
        let who = (a.email.clone(), a.display_name.clone().unwrap_or_default());
        if a.optional == Some(true) { cc.push(who) } else { to.push(who) }
    }
    (to, cc)
}

/// One e-mail about the meeting to all its guests, from the organizer's mailbox (so it is in Sent
/// Items, as in Outlook). None when the meeting has no guests.
pub fn notice_message(
    ev: &Event,
    organizer: (&str, &str),
    notice: Notice,
    tz: Tz,
    now: DateTime<Utc>,
    series: Option<&str>,
) -> anyhow::Result<Option<Vec<u8>>> {
    let (to, cc) = notice_recipients(ev, organizer.0);
    if to.is_empty() && cc.is_empty() {
        return Ok(None);
    }
    let summary = ev.summary.clone().unwrap_or_default();
    let when = when_text(ev, tz, series);
    let place = ev.location.clone().unwrap_or_default();
    let (verb, prefix, method, ics) = match notice {
        Notice::Invitation => ("has invited you to", "Invitation", "REQUEST", request_ics(ev, organizer, now)?),
        Notice::Update => ("has updated", "Updated invitation", "REQUEST", request_ics(ev, organizer, now)?),
        Notice::Cancel => {
            let people: Vec<Person> = to
                .iter()
                .map(|(e, n)| Person { email: e.clone(), name: Some(n.clone()), optional: None })
                .chain(cc.iter().map(|(e, n)| Person { email: e.clone(), name: Some(n.clone()), optional: Some(true) }))
                .collect();
            ("has canceled", "Canceled", "CANCEL", cancel_ics(ev, organizer, now, &people)?)
        }
    };
    let notes = if notice == Notice::Cancel { String::new() } else { description(ev) };
    let mut text = format!("{} {verb} the following meeting.\n\n{summary}\nWhen: {when}\n", organizer.1);
    if !place.is_empty() {
        text.push_str(&format!("Where: {place}\n"));
    }
    if !notes.is_empty() {
        text.push_str(&format!("\n{notes}\n"));
    }
    if notice != Notice::Cancel {
        text.push_str("\nPlease respond to this invitation in your calendar.\n");
    }
    let html = format!(
        "<div style=\"font-family:Calibri,sans-serif;font-size:11pt\"><p>{} {verb} the following meeting.</p><p><b>{}</b><br>When: {}{}</p>{}{}</div>",
        escape_html(organizer.1),
        escape_html(&summary),
        escape_html(&when),
        if place.is_empty() { String::new() } else { format!("<br>Where: {}", escape_html(&place)) },
        notes_block(ev, &notes),
        if notice == Notice::Cancel { "" } else { "<p>Please respond to this invitation in your calendar.</p>" },
    );
    let subject = format!("{prefix}: {summary} @ {}", when.strip_prefix("Occurs ").unwrap_or(&when));
    Ok(Some(calendar_message(organizer, &to, &cc, subject, text, html, ics, method)?))
}

/// Send `notice` about the meeting as Google now has it, from the account's mailbox. Returns how
/// many people it went to.
pub(crate) async fn send_notice(api: &crate::google::Api, ev: &Event, name: &str, tz: Tz, notice: Notice) -> anyhow::Result<usize> {
    let organizer = ev.organizer.as_ref().and_then(|o| o.email.clone()).unwrap_or_else(|| api.email.clone());
    let Some(raw) = notice_message(ev, (&organizer, name), notice, tz, crate::clock::now(), None)? else { return Ok(0) };
    api.gmail_send(&raw, None).await?;
    let (to, cc) = notice_recipients(ev, &organizer);
    Ok(to.len() + cc.len())
}

#[derive(Deserialize)]
pub struct ResendParams {
    id: i64,
    emails: Vec<String>,
    /// how the series recurs, from the app (see `invite_message`)
    #[serde(default)]
    series: Option<String>,
}

#[derive(Serialize, Debug)]
pub struct Resent {
    /// the addresses the invitation went to
    pub(crate) sent: Vec<String>,
    /// why it stopped, when a send failed (the ones in `sent` still went)
    pub(crate) error: Option<String>,
}

pub async fn resend_invite(ctx: Arc<AppCtx>, p: ResendParams) -> anyhow::Result<Resent> {
    send_invites(ctx, p.id, &p.emails, p.series.as_deref()).await
}

/// The meeting's invitation to just these attendees (Resend Invitation; people added to it).
pub(crate) async fn send_invites(ctx: Arc<AppCtx>, id: i64, emails: &[String], series: Option<&str>) -> anyhow::Result<Resent> {
    let (row, cal, me) = ctx
        .db
        .read(move |c| {
            let row = super::load_row(c, id)?;
            let cal = super::model::get_cal(c, row.calendar_id)?;
            let me = super::account_identity(c, row.account_id)?;
            Ok((row, cal, me))
        })
        .await?;
    if !row.organizer_self {
        return Err(crate::user_err!("not_organizer", "Only the meeting's organizer can resend its invitation."));
    }
    // an occurrence of a series: the series' invitation
    let gid = row
        .recurring_event_id
        .clone()
        .or(row.gcal_id.clone())
        .ok_or_else(|| crate::user_err!("not_sent", "This meeting hasn't reached Google yet: send it first."))?;
    let api = ctx.api(row.account_id).await?;
    let ev = gcal::get_event(&api, &cal.gcal_id, &gid).await?;
    let organizer = ev.organizer.as_ref().and_then(|o| o.email.clone()).unwrap_or(me.0.clone());
    let now = crate::clock::now();
    let mut sent = vec![];
    for email in emails {
        let Some(a) = ev.attendees.iter().flatten().find(|a| a.email.eq_ignore_ascii_case(email)) else { continue };
        let name = a.display_name.clone().unwrap_or_default();
        let raw = invite_message(&ev, (&organizer, &me.1), (&a.email, &name), cal.tz(), now, series)?;
        if let Err(e) = api.gmail_send(&raw, None).await {
            // nothing sent yet: a plain failure; else say which ones went, so they aren't sent twice
            if sent.is_empty() {
                return Err(e);
            }
            log::warn!("sending the invitation of event {} stopped after {} attendee(s): {}", id, sent.len(), crate::logging::err(&e));
            return Ok(Resent { sent, error: Some(e.to_string()) });
        }
        sent.push(email.clone());
    }
    log::info!("sent the invitation of event {} to {} attendee(s)", id, sent.len());
    Ok(Resent { sent, error: None })
}

/// The cancellation to people taken off a meeting (the meeting as Google now has it: an
/// occurrence edited on its own is cancelled for them as that one occurrence).
pub(crate) async fn send_cancels(ctx: Arc<AppCtx>, id: i64, people: &[Person]) -> anyhow::Result<Resent> {
    let found = ctx
        .db
        .read(move |c| {
            let Some(row) = c.query_row("SELECT * FROM events WHERE id=?1", [id], super::model::EventRow::from_row).optional()? else {
                return Ok(None);
            };
            let cal = super::model::get_cal(c, row.calendar_id)?;
            let me = super::account_identity(c, row.account_id)?;
            Ok(Some((row, cal, me)))
        })
        .await?;
    // deleted meanwhile: its deletion tells everyone
    let Some((row, cal, me)) = found else { return Ok(Resent { sent: vec![], error: None }) };
    let Some(gid) = row.gcal_id.clone().filter(|_| row.organizer_self) else { return Ok(Resent { sent: vec![], error: None }) };
    let api = ctx.api(row.account_id).await?;
    let ev = gcal::get_event(&api, &cal.gcal_id, &gid).await?;
    let organizer = ev.organizer.as_ref().and_then(|o| o.email.clone()).unwrap_or(me.0.clone());
    let now = crate::clock::now();
    let mut sent = vec![];
    for p in people {
        // put back on the meeting since: nothing to cancel
        if ev.attendees.iter().flatten().any(|a| a.email.eq_ignore_ascii_case(&p.email)) {
            continue;
        }
        let raw = cancel_message(&ev, (&organizer, &me.1), p, cal.tz(), now)?;
        if let Err(e) = api.gmail_send(&raw, None).await {
            if sent.is_empty() {
                return Err(e);
            }
            log::warn!("sending the cancellation of event {} stopped after {} person(s): {}", id, sent.len(), crate::logging::err(&e));
            return Ok(Resent { sent, error: Some(e.to_string()) });
        }
        sent.push(p.email.clone());
    }
    log::info!("sent the cancellation of event {} to {} person(s)", id, sent.len());
    Ok(Resent { sent, error: None })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::google::calendar::{Attendee, Person};
    use mail_parser::MimeHeaders;

    fn meeting(recurring: bool) -> Event {
        Event {
            ical_uid: Some("abc123@google.com".into()),
            summary: Some("Orion - Post Results Update".into()),
            location: Some("https://zoom.us/j/8125550147".into()),
            description: Some("<p>Meeting ID: 812 555 0147<br>Passcode: 7319</p>".into()),
            start: Some(EventDateTime {
                date_time: Some("2026-11-24T17:00:00+02:00".into()),
                time_zone: Some("Asia/Jerusalem".into()),
                date: None,
            }),
            end: Some(EventDateTime {
                date_time: Some("2026-11-24T17:30:00+02:00".into()),
                time_zone: Some("Asia/Jerusalem".into()),
                date: None,
            }),
            recurrence: recurring.then(|| vec!["RRULE:FREQ=WEEKLY;BYDAY=TU".to_string()]),
            sequence: Some(3),
            organizer: Some(Person {
                email: Some("kenny@duvz.demo".into()),
                display_name: Some("Kenny Green".into()),
                is_self: Some(true),
            }),
            attendees: Some(vec![
                Attendee {
                    email: "noa.s@oriontech.example".into(),
                    display_name: Some("Noa Shapiro".into()),
                    response_status: "accepted".into(),
                    ..Default::default()
                },
                Attendee {
                    email: "yoav@oriontech.example".into(),
                    display_name: Some("Yoav Barak".into()),
                    response_status: "needsAction".into(),
                    optional: Some(true),
                    ..Default::default()
                },
            ]),
            ..Default::default()
        }
    }

    #[test]
    fn a_request_for_the_same_meeting() {
        let now = Utc.with_ymd_and_hms(2026, 10, 20, 12, 0, 0).unwrap();
        let ics = request_ics(&meeting(false), ("kenny@duvz.demo", "Kenny Green"), now).unwrap();
        let unfolded = ics.replace("\r\n ", "");
        for want in [
            "METHOD:REQUEST",
            "UID:abc123@google.com",
            "SEQUENCE:3",
            "DTSTART:20261124T150000Z",
            "DTEND:20261124T153000Z",
            "ORGANIZER;CN=Kenny Green:mailto:kenny@duvz.demo",
            "ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED;RSVP=TRUE;CN=Noa Shapiro:mailto:noa.s@oriontech.example",
            "ROLE=OPT-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE;CN=Yoav Barak:mailto:yoav@oriontech.example",
            "SUMMARY:Orion - Post Results Update",
            "DESCRIPTION:Meeting ID: 812 555 0147\\nPasscode: 7319",
        ] {
            assert!(unfolded.contains(want), "missing {want}:\n{ics}");
        }
        assert!(ics.lines().all(|l| l.len() <= 76), "folded at 75 octets");
        assert!(!ics.contains("VTIMEZONE"), "a single meeting goes in UTC");
    }

    #[test]
    fn names_with_commas_are_quoted() {
        let mut ev = meeting(false);
        ev.attendees.as_mut().unwrap()[0].display_name = Some("Shapiro, Noa".into());
        let now = Utc.with_ymd_and_hms(2026, 10, 20, 12, 0, 0).unwrap();
        let ics = request_ics(&ev, ("kenny@duvz.demo", "Green; Kenny"), now).unwrap().replace(
            "
 ", "",
        );
        assert!(ics.contains("CN=\"Shapiro, Noa\":mailto:noa.s@oriontech.example"), "{ics}");
        assert!(ics.contains("ORGANIZER;CN=\"Green; Kenny\":mailto:"), "{ics}");
    }

    #[test]
    fn formatted_notes_go_out_formatted() {
        let mut ev = meeting(false);
        ev.description = Some(
            r#"<b>Agenda</b><ul><li>Q3</li></ul><a href="https://ex.com/d">deck</a><script>x</script><span style="color:red">ok</span>"#
                .into(),
        );
        let h = description_html(&ev).unwrap();
        assert!(h.starts_with(r#"<b>Agenda</b><ul><li>Q3</li></ul><a href="https://ex.com/d">deck</a>ok"#), "{h}");
        let now = Utc.with_ymd_and_hms(2026, 10, 20, 12, 0, 0).unwrap();
        let ics = request_ics(&ev, ("kenny@duvz.demo", "Kenny Green"), now).unwrap().replace("\r\n ", "");
        assert!(ics.contains("X-ALT-DESC;FMTTYPE=text/html:<html><body><b>Agenda</b>"), "{ics}");
        assert!(ics.contains("DESCRIPTION:Agenda"), "{ics}");
        ev.description = Some("plain notes".into());
        assert!(description_html(&ev).is_none());
    }

    #[test]
    fn html_notes_keep_links_as_words() {
        let mut ev = meeting(false);
        ev.description =
            Some(r#"<p>Agenda</p><p><a href="https://www.google.com/url?q=https://zoom.us/j/1&amp;sa=D">Join Zoom</a></p>"#.into());
        let d = description(&ev);
        assert!(d.contains("Join Zoom <https://zoom.us/j/1>"), "{d}");
        assert!(!d.contains("[1]") && !d.contains("google.com/url"), "{d}");
    }

    #[test]
    fn an_old_series_still_has_todays_rules() {
        let mut ev = meeting(true);
        ev.start.as_mut().unwrap().date_time = Some("2014-03-04T17:00:00+02:00".into());
        ev.end.as_mut().unwrap().date_time = Some("2014-03-04T17:30:00+02:00".into());
        let now = Utc.with_ymd_and_hms(2026, 10, 20, 12, 0, 0).unwrap();
        let ics = request_ics(&ev, ("kenny@duvz.demo", "Kenny Green"), now).unwrap().replace(
            "
 ", "",
        );
        assert!(ics.contains("20261025T020000"), "covers this year's clock change");
        assert!(ics.contains("RDATE") && ics.contains("2035"), "and the next ten years");
    }

    #[test]
    fn a_series_keeps_its_local_time() {
        let now = Utc.with_ymd_and_hms(2026, 10, 20, 12, 0, 0).unwrap();
        let ics = request_ics(&meeting(true), ("kenny@duvz.demo", "Kenny Green"), now).unwrap();
        assert!(ics.contains("DTSTART;TZID=Asia/Jerusalem:20261124T170000"), "{ics}");
        assert!(ics.contains("RRULE:FREQ=WEEKLY;BYDAY=TU"));
        assert!(ics.contains("BEGIN:VTIMEZONE\r\nTZID:Asia/Jerusalem"));
        // Israel's summer time starts on the Friday before the last Sunday of March, 02:00
        let tz = vtimezone(chrono_tz::Asia::Jerusalem, 2026, 2);
        assert!(tz.contains("BEGIN:DAYLIGHT\r\nDTSTART:20260327T020000\r\nTZOFFSETFROM:+0200\r\nTZOFFSETTO:+0300"), "{tz}");
        assert!(tz.contains("BEGIN:STANDARD\r\nDTSTART:20261025T020000\r\nTZOFFSETFROM:+0300\r\nTZOFFSETTO:+0200"), "{tz}");
        assert!(tz.contains("RDATE:20270326T020000"), "{tz}");
    }

    #[test]
    fn a_series_invitation_says_how_it_recurs() {
        let now = Utc.with_ymd_and_hms(2026, 10, 20, 12, 0, 0).unwrap();
        let text = "Occurs every Tuesday effective 24/11/2026 from 17:00 to 17:30.";
        let raw = invite_message(
            &meeting(true),
            ("kenny@duvz.demo", "Kenny Green"),
            ("yoav@oriontech.example", "Yoav Barak"),
            chrono_tz::Asia::Jerusalem,
            now,
            Some(text),
        )
        .unwrap();
        let m = mail_parser::MessageParser::default().parse(&raw).unwrap();
        assert_eq!(
            m.subject(),
            Some("Invitation: Orion - Post Results Update @ every Tuesday effective 24/11/2026 from 17:00 to 17:30 (Asia/Jerusalem)")
        );
        assert!(m.body_text(0).unwrap().contains("When: Occurs every Tuesday effective 24/11/2026 from 17:00 to 17:30 (Asia/Jerusalem)"));
        // a single meeting keeps its date, whatever is passed
        let one = invite_message(
            &meeting(false),
            ("kenny@duvz.demo", "Kenny Green"),
            ("a@x.example", ""),
            chrono_tz::Asia::Jerusalem,
            now,
            Some(text),
        )
        .unwrap();
        let m = mail_parser::MessageParser::default().parse(&one).unwrap();
        assert!(m.subject().unwrap().ends_with("@ Tuesday, 24 November 2026 17:00 - 17:30 (Asia/Jerusalem)"));
    }

    #[test]
    fn the_email_carries_the_request() {
        let now = Utc.with_ymd_and_hms(2026, 10, 20, 12, 0, 0).unwrap();
        let raw = invite_message(
            &meeting(false),
            ("kenny@duvz.demo", "Kenny Green"),
            ("yoav@oriontech.example", "Yoav Barak"),
            chrono_tz::Asia::Jerusalem,
            now,
            None,
        )
        .unwrap();
        // read back as a mail program would
        let m = mail_parser::MessageParser::default().parse(&raw).unwrap();
        assert_eq!(m.subject(), Some("Invitation: Orion - Post Results Update @ Tuesday, 24 November 2026 17:00 - 17:30 (Asia/Jerusalem)"));
        assert_eq!(m.to().and_then(|a| a.first()).and_then(|a| a.address()), Some("yoav@oriontech.example"));
        let types: Vec<String> =
            m.parts.iter().filter_map(|p| p.content_type()).map(|c| format!("{}/{}", c.ctype(), c.subtype().unwrap_or(""))).collect();
        assert!(types.contains(&"text/calendar".to_string()) && types.contains(&"application/ics".to_string()), "{types:?}");
        let cal = m.parts.iter().find(|p| p.content_type().is_some_and(|c| c.subtype() == Some("calendar"))).unwrap();
        assert_eq!(cal.content_type().unwrap().attribute("method"), Some("REQUEST"));
        assert!(String::from_utf8_lossy(cal.contents()).contains("UID:abc123@google.com"));
    }
}
