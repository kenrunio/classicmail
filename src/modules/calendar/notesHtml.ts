// Calendar notes with formatting — only what Google Calendar itself shows in an event's
// description: bold, italic, underline, links, bulleted and numbered lists, line breaks.
//
// A description is stored as plain text when it has none of that (as before, so the table tidy-up,
// the video-call link and the AI work on text), and otherwise as HTML in Google's own form:
// <b> <i> <u> <a href> <ul>/<ol>/<li> and <br> between lines (no <p>).
import { escapeHtml } from "../mail/format";
import { linkParts } from "./links";

/** Google descriptions may be HTML (made in Google Calendar, or an Outlook series) or plain text (ours). */
export function isHtmlNotes(description: string): boolean {
  return /<\/?(br|p|div|a|b|i|u|ul|ol|li|span|strong|em|font|table)\b/i.test(description);
}

const SAFE_URL = /^(https?:|mailto:)/i;
const BLOCK = new Set(["P", "DIV", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "PRE", "TR", "TABLE", "SECTION", "ARTICLE", "HEADER", "FOOTER"]);

/** Any HTML as Google's subset: the formatting Google shows is kept, everything else becomes its text. */
export function toGoogleHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  return trimBreaks(walk(doc.body));
}

function walk(node: Node): string {
  let out = "";
  for (const n of Array.from(node.childNodes)) {
    if (n.nodeType === Node.TEXT_NODE) {
      out += escapeHtml((n.textContent ?? "").replace(/\u00a0/g, " "));
      continue;
    }
    if (!(n instanceof HTMLElement)) continue;
    const tag = n.tagName;
    const inner = () => walk(n);
    const style = n.getAttribute("style") ?? "";
    if (tag === "BR") out += "<br>";
    else if (tag === "B" || tag === "STRONG" || /font-weight:\s*(bold|[6-9]00)/i.test(style)) out += wrap("b", inner());
    else if (tag === "I" || tag === "EM" || /font-style:\s*italic/i.test(style)) out += wrap("i", inner());
    else if (tag === "U" || /text-decoration[^;]*underline/i.test(style)) out += wrap("u", inner());
    else if (tag === "A") {
      const href = (n.getAttribute("href") ?? "").trim();
      const text = inner();
      out += SAFE_URL.test(href) && text ? `<a href="${escapeHtml(href)}">${text}</a>` : text;
    } else if (tag === "UL" || tag === "OL") {
      const items = Array.from(n.children)
        .filter((c) => c.tagName === "LI")
        .map((li) => `<li>${trimBreaks(walk(li))}</li>`)
        .join("");
      if (items) out += `${endLine(out)}<${tag.toLowerCase()}>${items}</${tag.toLowerCase()}>`;
    } else if (tag === "LI") out += `${endLine(out)}${inner()}`;
    else if (tag === "TD" || tag === "TH") out += `${inner()}\t`;
    else if (BLOCK.has(tag)) {
      const body = inner();
      out += `${endLine(out)}${body}<br>`;
    } else if (tag === "SCRIPT" || tag === "STYLE" || tag === "HEAD" || tag === "TITLE") continue;
    else out += inner();
  }
  return out;
}

const wrap = (t: string, s: string) => (s ? `<${t}>${s}</${t}>` : "");
/** a line break before a block, unless at the start or after a break or list already */
const endLine = (s: string) => (s === "" || /(<br>|<\/ul>|<\/ol>)$/.test(s) ? "" : "<br>");
/** no line breaks at the very start or end, and none right before or after a list (it is its own block) */
const trimBreaks = (s: string) =>
  s
    .replace(/(<br>)+(<(ul|ol)>)/g, "$2")
    .replace(/(<\/(ul|ol)>)<br>/g, "$1")
    .replace(/^(<br>)+|(<br>)+$/g, "");

/** True when the Google HTML has formatting to keep (a link whose words are its address doesn't count). */
export function hasFormatting(googleHtml: string): boolean {
  if (/<(b|i|u|ul|ol)>/.test(googleHtml)) return true;
  const doc = new DOMParser().parseFromString(googleHtml, "text/html");
  return Array.from(doc.querySelectorAll("a[href]")).some((a) => {
    const href = a.getAttribute("href") ?? "";
    const text = (a.textContent ?? "").trim();
    return text !== href && text !== href.replace(/^mailto:/i, "");
  });
}

/** Google HTML as text (lines kept; list items as "- " / "1. "; links as their words). */
export function googleHtmlText(googleHtml: string): string {
  const doc = new DOMParser().parseFromString(googleHtml, "text/html");
  doc.querySelectorAll("br").forEach((br) => br.replaceWith("\n"));
  doc.querySelectorAll("ol").forEach((ol) => Array.from(ol.children).forEach((li, i) => li.prepend(`${i + 1}. `)));
  doc.querySelectorAll("ul > li").forEach((li) => li.prepend("- "));
  doc.querySelectorAll("li").forEach((li) => li.append("\n"));
  doc.querySelectorAll("ul, ol").forEach((l) => {
    l.before("\n");
  });
  return (doc.body.textContent ?? "").replace(/\n{3,}/g, "\n\n").replace(/^\n+|\n+$/g, "");
}

/** A description as ClassicMail keeps it while editing: plain text, or Google HTML when formatted. */
export function notesValue(description: string): string {
  if (!isHtmlNotes(description)) return description;
  const g = toGoogleHtml(description);
  return hasFormatting(g) ? g : googleHtmlText(g);
}

/** The value as the editor's HTML: one paragraph per line, web addresses in text as links. */
export function notesToEditorHtml(value: string): string {
  if (!isHtmlNotes(value))
    return value
      .split("\n")
      .map((l) => `<p>${linkify(l)}</p>`)
      .join("");
  // Google HTML: the lines between <br>s (and the lists) as paragraphs
  const doc = new DOMParser().parseFromString(value, "text/html");
  let html = "";
  let line = "";
  const flush = () => {
    html += `<p>${line}</p>`;
    line = "";
  };
  for (const n of Array.from(doc.body.childNodes)) {
    if (n instanceof HTMLElement && n.tagName === "BR") flush();
    else if (n instanceof HTMLElement && (n.tagName === "UL" || n.tagName === "OL")) {
      if (line) flush();
      html += n.outerHTML;
    } else line += n instanceof HTMLElement ? n.outerHTML : escapeHtml(n.textContent ?? "");
  }
  if (line || !html) flush();
  return html;
}

const linkify = (text: string) =>
  linkParts(text)
    .map((p) => (p.url ? `<a href="${escapeHtml(p.url)}">${escapeHtml(p.text)}</a>` : escapeHtml(p.text)))
    .join("");

/** The editor's HTML back as the value: Google HTML when it has formatting, else plain text. */
export function editorToNotes(editorHtml: string): string {
  const g = toGoogleHtml(editorHtml);
  return hasFormatting(g) ? g : googleHtmlText(g);
}

/** Add a line of text at the end of the notes (Insert › Date & Time). */
export function appendNotesLine(value: string, text: string): string {
  if (isHtmlNotes(value)) return `${value}<br>${escapeHtml(text)}`;
  return `${value}${value && !value.endsWith("\n") ? "\n" : ""}${text}`;
}

/** The video-call link in formatted notes: an older video link replaced, else the link on top. */
export function withCallLinkHtml(value: string, link: string, others: string[]): string {
  let out = value;
  let swapped = false;
  for (const k of others.map((x) => x.trim()).filter((x) => x && x !== link.trim())) {
    if (out.includes(escapeHtml(k))) {
      out = out.split(escapeHtml(k)).join(escapeHtml(link));
      swapped = true;
    }
  }
  if (swapped || out.includes(escapeHtml(link))) return out;
  return `<a href="${escapeHtml(link)}">${escapeHtml(link)}</a><br><br>${out}`;
}
