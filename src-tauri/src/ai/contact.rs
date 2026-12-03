//! Add Contact from an e-mail (right-click a message or an address › Add/Edit Contact): the AI
//! reads the conversation, and the person's latest few e-mails to me, for what they say about
//! that one person — name, company, job title, phones, postal address, web site — usually from
//! the signature. The front end puts the result into a new, unsaved Contact window.
//!
//! Privacy: only the conversation the user right-clicked, and that person's own recent e-mails,
//! are sent.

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

const SYSTEM: &str = "You read e-mails for the user and fill in an address-book entry for ONE person, given by e-mail address \
(and maybe a display name). Use only what the e-mails say about THAT person — usually the signature block under their own messages, \
sometimes a line like \"my mobile is …\". Never use another person's details (other senders' signatures, the user's own signature, \
people only mentioned), and never invent anything: leave a field empty (\"\") or a list empty when the e-mails don't say it. \
Split the name into givenName, middleName, familyName, with prefix (Mr., Dr.) and suffix (Jr., CFA) only when written. \
company is the organisation they work for; jobTitle and department as written. \
phones: each with type work | mobile | home | workFax | main | other, the number as written (keep the + country code). \
addresses: postal addresses of that person or their office, type work | home | other, split into street (may have several lines \
joined with \\n), city, region (state/county), postalCode, country. \
websites: their company or personal web pages (not links to documents, meetings or unsubscribe pages). \
Reply with JSON: {\"givenName\",\"middleName\",\"familyName\",\"prefix\",\"suffix\",\"company\",\"jobTitle\",\"department\",\
\"phones\":[{\"type\",\"value\"}],\"addresses\":[{\"type\",\"street\",\"city\",\"region\",\"postalCode\",\"country\"}],\"websites\":[string]}.";

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Params {
    message_id: i64,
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
}

pub fn register(r: &mut Registry) {
    r.add("ai.readContact", read_rpc);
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
    if let Err(e) = crate::mail::ensure_body(&ctx, p.message_id).await {
        log::debug!("readContact: ensure_body({}): {}", p.message_id, crate::logging::err(&e));
    }
    let id = p.message_id;
    let em = email.clone();
    let text = ctx
        .db
        .read(move |c| {
            let Some(src) = store::load_source(c, id)? else { return Ok(None) };
            let older = crate::ai::schedule::chain::older_messages(c, &src)?;
            let seen: Vec<i64> = std::iter::once(src.id).chain(older.iter().map(|m| m.id)).collect();
            let mut s = crate::ai::schedule::chain::chain_text(&src, &older);
            // the person's own latest e-mails (their signature, when this conversation has none of theirs)
            let mut st = c.prepare(
                "SELECT id FROM messages WHERE lower(from_email)=?1 AND is_draft=0 ORDER BY COALESCE(sent_date, internal_date) DESC LIMIT ?2",
            )?;
            let ids = st.query_map(params![em, MAX_THEIRS + seen.len() as i64], |r| r.get::<_, i64>(0))?.collect::<Result<Vec<_>, _>>()?;
            for mid in ids.into_iter().filter(|i| !seen.contains(i)).take(MAX_THEIRS as usize) {
                if let Some(m) = store::load_source(c, mid)? {
                    s.push_str("\n\n----- Another e-mail from this person -----\n");
                    s.push_str(&thread_context(&m));
                }
            }
            Ok(Some(s.chars().take(MAX_TEXT).collect::<String>()))
        })
        .await?
        .ok_or_else(|| crate::user_err!("not_found", "The message could not be found."))?;
    let prompt = json!({ "task": "contacts.read", "email": email, "name": p.name.trim(), "emails": text }).to_string();
    let opts = CompleteOpts { temperature: Some(0.0), timeout: std::time::Duration::from_secs(60), ..Default::default() };
    let g: ContactGuess = complete_json(&ctx, SYSTEM, &prompt, opts).await?;
    Ok(tidy(g))
}

#[cfg(test)]
mod tests {
    use super::*;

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
