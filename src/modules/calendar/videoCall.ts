// The appointment window's Video Call button: the chosen link (main or backup, picked by the back
// end: calendar.pickCallLink) goes in the Location and at the top of the notes. Pressed again after
// the time changed, it swaps the link it put there before instead of adding a second one.

/** Whether `text` holds this link (ignoring a trailing slash and letter case). */
function holds(text: string, link: string) {
  const norm = (s: string) => s.trim().replace(/\/+$/, "").toLowerCase();
  const l = norm(link);
  return !!l && text.split(/[\s;,]+/).some((w) => norm(w) === l);
}

/** Location and notes with `link` in them; `known` are the video links of the settings (either may
 *  be there from an earlier press, and is replaced). */
export function withCallLink(location: string, notes: string, link: string, known: string[]): { location: string; notes: string } {
  const others = known.map((k) => k.trim()).filter((k) => k && k !== link.trim());
  // Location: empty or one of the video links → the link; something else (a room, an address) → kept, with the link after it
  let loc = location.trim();
  for (const k of others) {
    if (loc === k) loc = "";
    else if (holds(loc, k)) loc = loc.split(k).join(link);
  }
  if (!loc) loc = link;
  else if (!holds(loc, link)) loc = `${loc}; ${link}`;
  // Notes: a line that is one of the other video links is replaced; else the link goes on top
  const lines = notes.split("\n");
  let swapped = false;
  const out = lines.map((line) => {
    if (others.some((k) => line.trim() === k)) {
      swapped = true;
      return link;
    }
    return line;
  });
  let text = out.join("\n");
  if (!swapped && !holds(text, link)) text = text.trim() ? `${link}\n\n${notes}` : link;
  return { location: loc, notes: text };
}
