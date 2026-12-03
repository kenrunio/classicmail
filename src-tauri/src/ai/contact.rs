//! Add Contact from an e-mail (right-click a message or an address › Add/Edit Contact): the AI
//! reads the conversation, and the person's latest few e-mails to me, for what they say about
//! that one person — name, company, job title, phones, postal address, web site — usually from
//! the signature. The front end puts the result into a new, unsaved Contact window.
//!
//! Privacy: only the conversation the user right-clicked, and that person's own recent e-mails,
//! are sent.
//!
//! The contact window's Options › AI Analysis (`ai.analyseContact`): the AI reads the user's e-mails
//! with the person — Gmail is searched for them first, so older mail not synced yet counts — and
//! writes a few lines for the Notes: who they are, what they do, how they know the user.

use std::sync::Arc;

use rusqlite::params;
use serde::{Deserialize, Serialize};
use serde_json::json;

use super::{CompleteOpts, complete_json};
use crate::{ai::compose::thread_context, ctx::AppCtx, mail::compose::store, rpc::Registry};

/// The most text sent (characters).
const MAX_TEXT: usize = 40_000;
/// The person's own recent e-mails read besides the conversation.
const MAX_THEIRS: i64 = 3;

/// What each contact field means, for both prompts (one literal, so `concat!` can use it).
macro_rules! fields {
    () => {
        "Split the name into givenName, middleName, familyName, with prefix (Mr., Dr.) and suffix (Jr., CFA) only when written. \
company is the organisation they work for; jobTitle and department as written. \
phones: each with type work | mobile | home | workFax | main | other, the number as written (keep the + country code). \
addresses: postal addresses of that person or their office, type work | home | other, split into street (may have several lines \
joined with \\n), city, region (state/county), postalCode, country. \
websites: their company or personal web pages (not links to documents, meetings or unsubscribe pages). \
emails: other e-mail addresses of theirs that the e-mails give (\"my personal address is …\"), not ones already known. \
The fields as JSON: {\"givenName\",\"middleName\",\"familyName\",\"prefix\",\"suffix\",\"company\",\"jobTitle\",\"department\",\
\"phones\":[{\"type\",\"value\"}],\"addresses\":[{\"type\",\"street\",\"city\",\"region\",\"postalCode\",\"country\"}],\
\"websites\":[string],\"emails\":[string]}."
    };
}

const SYSTEM: &str = concat!(
    "You read e-mails for the user and fill in an address-book entry for ONE person, given by e-mail address \
(and maybe a display name). Use only what the e-mails say about THAT person — usually the signature block under their own messages, \
sometimes a line like \"my mobile is …\". Never use another person's details (other senders' signatures, the user's own signature, \
people only mentioned), and never invent anything: leave a field empty (\"\") or a list empty when the e-mails don't say it. ",
    fields!(),
    " Reply with those fields as the JSON object."
);

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Params {
    #[serde(default)]
    message_id: Option<i64>,
    email: String,
    #[serde(default)]
    name: String,
}

#[derive(Deserialize, Serialize, Default, Debug, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Phone {
    #[serde(rename = "type")]
    pub kind: String,
    pub value: String,
}

#[derive(Deserialize, Serialize, Default, Debug, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Address {
    #[serde(rename = "type")]
    pub kind: String,
    pub street: String,
    pub city: String,
    pub region: String,
    pub postal_code: String,
    pub country: String,
}

/// What the e-mails say about the person (empty strings / lists for what they don't).
#[derive(Deserialize, Serialize, Default, Debug)]
#[serde(rename_all = "camelCase", default)]
pub struct ContactGuess {
    pub given_name: String,
    pub middle_name: String,
    pub family_name: String,
    pub prefix: String,
    pub suffix: String,
    pub company: String,
    pub job_title: String,
    pub department: String,
    pub phones: Vec<Phone>,
    pub addresses: Vec<Address>,
    pub websites: Vec<String>,
    /// other addresses of theirs the e-mails give
    pub emails: Vec<String>,
}

pub fn register(r: &mut Registry) {
    r.add("ai.readContact", read_rpc);
    r.add("ai.analyseContact", analyse_rpc);
}

fn clean(s: &str) -> String {
    let t = s.trim();
    if t.eq_ignore_ascii_case("null") || t.eq_ignore_ascii_case("n/a") { String::new() } else { t.to_string() }
}

/// Trim, drop empty or made-up entries, keep only the types the contact form knows.
pub fn tidy(mut g: ContactGuess) -> ContactGuess {
    for s in [
        &mut g.given_name,
        &mut g.middle_name,
        &mut g.family_name,
        &mut g.prefix,
        &mut g.suffix,
        &mut g.company,
        &mut g.job_title,
        &mut g.department,
    ] {
        *s = clean(s);
    }
    const PHONES: &[&str] = &["work", "mobile", "home", "workFax", "homeFax", "main", "other"];
    g.phones = g
        .phones
        .into_iter()
        .filter_map(|p| {
            let value = clean(&p.value);
            // a number has digits
            (value.chars().filter(char::is_ascii_digit).count() >= 5)
                .then(|| Phone { kind: if PHONES.contains(&p.kind.as_str()) { p.kind } else { "other".into() }, value })
        })
        .fold(Vec::new(), |mut v: Vec<Phone>, p| {
            if !v.iter().any(|x| digits(&x.value) == digits(&p.value)) {
                v.push(p);
            }
            v
        });
    g.addresses = g
        .addresses
        .into_iter()
        .map(|a| Address {
            kind: if matches!(a.kind.as_str(), "work" | "home" | "other") { a.kind } else { "work".into() },
            street: clean(&a.street),
            city: clean(&a.city),
            region: clean(&a.region),
            postal_code: clean(&a.postal_code),
            country: clean(&a.country),
        })
        .filter(|a| !(a.street.is_empty() && a.city.is_empty() && a.postal_code.is_empty()))
        .collect();
    g.websites = g.websites.iter().map(|w| clean(w)).filter(|w| w.contains('.') && !w.contains(' ')).collect();
    g.websites.dedup();
    g.emails = g.emails.iter().map(|e| clean(e).to_lowercase()).filter(|e| e.contains('@') && !e.contains(' ')).collect();
    g.emails.dedup();
    g
}

fn digits(s: &str) -> String {
    s.chars().filter(char::is_ascii_digit).collect()
}

async fn read_rpc(ctx: Arc<AppCtx>, p: Params) -> anyhow::Result<ContactGuess> {
    let email = p.email.trim().to_lowercase();
    if email.is_empty() {
        return Ok(ContactGuess::default());
    }
    // the person's own latest e-mails (their signature, when the conversation has none of theirs;
    // all there is to read for a name in a meeting or a recipient)
    let em = email.clone();
    let theirs: Vec<i64> = ctx
        .db
        .read(move |c| {
            let mut st = c.prepare(
                "SELECT id FROM messages WHERE lower(from_email)=?1 AND is_draft=0 AND location=0 ORDER BY COALESCE(sent_date, internal_date) DESC LIMIT ?2",
            )?;
            Ok(st.query_map(params![em, MAX_THEIRS + 20], |r| r.get::<_, i64>(0))?.collect::<Result<Vec<_>, _>>()?)
        })
        .await?;
    let id = p.message_id;
    let mut fetch: Vec<i64> = id.into_iter().collect();
    fetch.extend(theirs.iter().filter(|t| Some(**t) != id).take(MAX_THEIRS as usize));
    for mid in &fetch {
        if let Err(e) = crate::mail::ensure_body(&ctx, *mid).await {
            log::debug!("readContact: ensure_body({mid}): {}", crate::logging::err(&e));
        }
    }
    let text = ctx
        .db
        .read(move |c| {
            let (mut s, seen) = match id {
                Some(id) => {
                    let Some(src) = store::load_source(c, id)? else { return Ok(None) };
                    let older = crate::ai::schedule::chain::older_messages(c, &src)?;
                    let seen: Vec<i64> = std::iter::once(src.id).chain(older.iter().map(|m| m.id)).collect();
                    (crate::ai::schedule::chain::chain_text(&src, &older), seen)
                }
                None => (String::new(), Vec::new()),
            };
            for mid in theirs.into_iter().filter(|i| !seen.contains(i)).take(MAX_THEIRS as usize) {
                if let Some(m) = store::load_source(c, mid)? {
                    s.push_str("\n\n----- Another e-mail from this person -----\n");
                    s.push_str(&thread_context(&m));
                }
            }
            Ok(Some(s.chars().take(MAX_TEXT).collect::<String>()))
        })
        .await?
        .ok_or_else(|| crate::user_err!("not_found", "The message could not be found."))?;
    if text.trim().is_empty() {
        return Ok(ContactGuess::default());
    }
    let prompt = json!({ "task": "contacts.read", "email": email, "name": p.name.trim(), "emails": text }).to_string();
    let opts = CompleteOpts { temperature: Some(0.0), timeout: std::time::Duration::from_secs(60), ..Default::default() };
    let g: ContactGuess = complete_json(&ctx, SYSTEM, &prompt, opts).await?;
    Ok(tidy(g))
}

/// The most e-mails AI Analysis reads (the newest, and the first few to see how it began).
const ANALYSE_NEWEST: usize = 30;
const ANALYSE_OLDEST: usize = 5;
/// Characters per e-mail, and in all.
const ANALYSE_PER_MSG: usize = 2_500;
const ANALYSE_TEXT: usize = 90_000;

const ANALYSE_SYSTEM: &str = concat!(
    "You read the e-mails between the user and ONE person and write two things about that person. \
1. summary: the Notes of their address-book entry. Cover what the e-mails show of: who they are (role, organisation, where they \
are based); what they or their organisation do; their relationship with the user (for example client, investor, adviser, \
supplier, colleague, friend, family) and how it began; the main things they have dealt with together, with months and years; \
where things stand now (the latest contact, anything open); and useful personal details they mentioned (an assistant, \
preferences, family). Write in English, as plain text in short paragraphs or lines starting with \"- \" (no Markdown, no \
headings), at most about 180 words. Leave out phone numbers, postal addresses and e-mail addresses (they go in details). \
2. details: their contact details, from their signature (the most recent one when it changed) or what they wrote about \
themselves. Never use another person's details (other senders' signatures, the user's own, people only mentioned). ",
    fields!(),
    " Be factual: never invent or guess; leave a field empty (\"\") or a list empty when the e-mails don't say it. \
Reply with JSON: {\"summary\": string, \"details\": {the fields}}."
);

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct AnalyseParams {
    emails: Vec<String>,
    #[serde(default)]
    name: String,
}

#[derive(Serialize, Default, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Analysis {
    /// the Notes text ("" when there are no e-mails with the person)
    pub summary: String,
    /// e-mails found with the person, from them and to them
    pub messages: usize,
    pub from_them: usize,
    /// first and last (ms)
    pub first: Option<i64>,
    pub last: Option<i64>,
    /// contact details read from the e-mails (for the empty fields)
    pub details: ContactGuess,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct Summary {
    summary: String,
    details: ContactGuess,
}

/// The user's e-mails with any of `emails` (lower case), newest first: (id, date, from them).
fn mail_with(c: &rusqlite::Connection, emails: &[String]) -> anyhow::Result<Vec<(i64, i64, bool)>> {
    let list = serde_json::to_string(emails)?;
    let mut st = c.prepare(
        "WITH p(e) AS (SELECT value FROM json_each(?1))
         SELECT m.id, COALESCE(m.sent_date, m.internal_date) AS d, lower(m.from_email) IN (SELECT e FROM p)
         FROM messages m
         WHERE m.is_draft = 0 AND m.location = 0
           AND (lower(m.from_email) IN (SELECT e FROM p)
                OR EXISTS (SELECT 1 FROM json_each(m.to_json) j WHERE lower(j.value ->> 'email') IN (SELECT e FROM p))
                OR EXISTS (SELECT 1 FROM json_each(m.cc_json) j WHERE lower(j.value ->> 'email') IN (SELECT e FROM p)))
         ORDER BY d DESC",
    )?;
    let rows = st.query_map([list], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?.collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

async fn analyse_rpc(ctx: Arc<AppCtx>, p: AnalyseParams) -> anyhow::Result<Analysis> {
    let mut emails: Vec<String> = p.emails.iter().map(|e| e.trim().to_lowercase()).filter(|e| e.contains('@')).collect();
    emails.sort();
    emails.dedup();
    if emails.is_empty() {
        return Err(crate::user_err!("no_email", "The contact has no e-mail address to look for."));
    }
    crate::ai::require_use(&ctx).await?;
    // Gmail first: older mail with the person that isn't in the local store yet is pulled in
    let accounts: Vec<_> = crate::accounts::list(&ctx.db).await?.into_iter().filter(|a| a.enabled).collect();
    let q = format!("{{{}}}", emails.iter().map(|e| format!("from:{e} to:{e} cc:{e}")).collect::<Vec<_>>().join(" "));
    let ids: Vec<i64> = accounts.iter().filter(|a| a.provider == "google" || a.provider == "demo").map(|a| a.id).collect();
    let searches: Vec<_> = ids.into_iter().map(|id| crate::mail::api::server_ids(&ctx, id, &q)).collect();
    for r in futures::future::join_all(searches).await {
        if let Err(e) = r {
            log::warn!("analyseContact: Gmail search: {}", crate::logging::err(&e));
        }
    }
    let em = emails.clone();
    let all = ctx.db.read(move |c| mail_with(c, &em)).await?;
    let mut out = Analysis {
        messages: all.len(),
        from_them: all.iter().filter(|m| m.2).count(),
        first: all.last().map(|m| m.1),
        last: all.first().map(|m| m.1),
        ..Default::default()
    };
    if all.is_empty() {
        return Ok(out);
    }
    // the newest e-mails, and the first few (how it began), oldest first
    let mut pick: Vec<i64> = all.iter().take(ANALYSE_NEWEST).map(|m| m.0).collect();
    for m in all.iter().rev().take(ANALYSE_OLDEST) {
        if !pick.contains(&m.0) {
            pick.push(m.0);
        }
    }
    let bodies = futures::stream::iter(pick.clone().into_iter().map(|id| {
        let ctx = ctx.clone();
        async move {
            if let Err(e) = crate::mail::ensure_body(&ctx, id).await {
                log::debug!("analyseContact: ensure_body({id}): {}", crate::logging::err(&e));
            }
        }
    }));
    use futures::StreamExt;
    bodies.buffer_unordered(6).collect::<Vec<_>>().await;
    let text = ctx
        .db
        .read(move |c| {
            let mut msgs = Vec::new();
            for id in pick {
                if let Some(m) = store::load_source(c, id)? {
                    msgs.push(m);
                }
            }
            msgs.sort_by_key(|m| m.date);
            let mut s = String::new();
            for m in &msgs {
                if s.chars().count() >= ANALYSE_TEXT {
                    break;
                }
                s.push_str("\n\n----- E-mail -----\n");
                s.extend(thread_context(m).chars().take(ANALYSE_PER_MSG));
            }
            Ok(s.chars().take(ANALYSE_TEXT).collect::<String>())
        })
        .await?;
    let date = |ms: Option<i64>| {
        ms.and_then(chrono::DateTime::from_timestamp_millis).map(|d| d.format("%Y-%m-%d").to_string()).unwrap_or_default()
    };
    let me: Vec<_> = accounts.iter().map(|a| json!({ "name": a.display_name, "email": a.email })).collect();
    let prompt = json!({
        "task": "contacts.analyse",
        "person": { "name": p.name.trim(), "emails": &emails },
        "user": me,
        "stats": { "emails": out.messages, "fromThem": out.from_them, "toThem": out.messages - out.from_them, "first": date(out.first), "last": date(out.last) },
        "emails": text,
    })
    .to_string();
    let opts = CompleteOpts { temperature: Some(0.2), timeout: std::time::Duration::from_secs(120), ..Default::default() };
    let r: Summary = complete_json(&ctx, ANALYSE_SYSTEM, &prompt, opts).await?;
    out.summary = r.summary.trim().to_string();
    let mut d = tidy(r.details);
    d.emails.retain(|e| !emails.contains(e));
    out.details = d;
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn analysis_reads_mail_to_and_from_the_person() {
        let (ctx, _g) = AppCtx::for_test().unwrap();
        let acct = crate::accounts::upsert(&ctx.db, "demo@duvz.demo", "Demo", "demo").await.unwrap().id;
        ctx.db
            .write(move |c| {
                let me = r#"[{"name":"Demo","email":"demo@duvz.demo"}]"#;
                let her = r#"[{"name":"Sarah","email":"Sarah@Harbor.example"}]"#;
                let mut st = c.prepare(
                    "INSERT INTO messages(account_id, gmail_id, internal_date, from_email, to_json, cc_json, location, label_ids) VALUES (?1,?2,?3,?4,?5,?6,?7,'')",
                )?;
                st.execute(params![acct, "a", 1_700_000_000_000i64, "sarah@harbor.example", me, "[]", 0])?;
                st.execute(params![acct, "b", 1_710_000_000_000i64, "SARAH@harbor.example", me, "[]", 0])?;
                st.execute(params![acct, "c", 1_720_000_000_000i64, "demo@duvz.demo", "[]", her, 0])?; // I wrote, she was on Cc
                st.execute(params![acct, "d", 1_730_000_000_000i64, "sarah@harbor.example", me, "[]", 1])?; // in the Trash
                st.execute(params![acct, "e", 1_740_000_000_000i64, "other@x.example", me, "[]", 0])?;
                Ok(())
            })
            .await
            .unwrap();
        let r = crate::rpc::build();
        let a =
            r.call(ctx.clone(), "ai.analyseContact", json!({ "emails": [" sarah@harbor.example "], "name": "Sarah Cohen" })).await.unwrap();
        assert_eq!(a["messages"], 3, "{a}");
        assert_eq!(a["fromThem"], 2);
        assert_eq!(a["first"], 1_700_000_000_000i64);
        assert_eq!(a["last"], 1_720_000_000_000i64);
        assert_eq!(a["summary"], "Sarah Cohen — 3 e-mails (2 from them) between 2023-11-14 and 2024-07-03; 3 read.");
        assert_eq!(a["details"]["company"], "Harbor", "{a}");
        assert_eq!(a["details"]["familyName"], "Cohen");
        let none = r.call(ctx.clone(), "ai.analyseContact", json!({ "emails": ["nobody@x.example"] })).await.unwrap();
        assert_eq!(none["messages"], 0);
        assert_eq!(none["summary"], "");
    }

    #[test]
    fn tidy_drops_junk_and_duplicates() {
        let g = tidy(ContactGuess {
            given_name: " Sarah ".into(),
            family_name: "null".into(),
            phones: vec![
                Phone { kind: "work".into(), value: "+1 (212) 555-0100".into() },
                Phone { kind: "cell".into(), value: "+1 917 555 0199".into() },
                Phone { kind: "work".into(), value: "+1-212-555-0100".into() },
                Phone { kind: "work".into(), value: "ext. 12".into() },
            ],
            addresses: vec![
                Address { kind: "office".into(), street: "1 Main St".into(), city: "New York".into(), ..Default::default() },
                Address { kind: "work".into(), country: "USA".into(), ..Default::default() },
            ],
            websites: vec!["harborcap.example".into(), "n/a".into()],
            ..Default::default()
        });
        assert_eq!(g.given_name, "Sarah");
        assert_eq!(g.family_name, "");
        assert_eq!(
            g.phones,
            vec![
                Phone { kind: "work".into(), value: "+1 (212) 555-0100".into() },
                Phone { kind: "other".into(), value: "+1 917 555 0199".into() },
            ]
        );
        assert_eq!(g.addresses.len(), 1);
        assert_eq!(g.addresses[0].kind, "work");
        assert_eq!(g.websites, vec!["harborcap.example"]);
    }
}
