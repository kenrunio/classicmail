# Changelog

What changed in each ClassicMail version, newest first. Installers are built with
`node scripts/release.mjs`; each version is a "Version x.y.z" commit on `main`.

## 1.24.24 — 2026-12-03
- **Formatted notes in calendar items**: the notes of an appointment or meeting keep **bold**,
  *italic*, underline, links and bulleted / numbered lists — what Google Calendar itself shows.
  Pasted text keeps that much of its formatting (fonts, colours, sizes and pictures are dropped,
  as Google would). New **Basic Text** buttons on the Appointment tab: Bold, Italic, Underline,
  Bullets, Numbering, Clear Formatting and Hyperlink (Ctrl+click opens a link while editing).
  Invitations sent from your mailbox carry the formatted notes, also inside the invitation for
  Outlook. Notes with no formatting stay plain text, and a pasted table still offers the list /
  grid tidy-up. Formatted notes written in Google Calendar now show formatted too.
- **AI Analysis** moved from the contact window's **Show** group to **Options**.
- **Add/Edit Contact** is also on the right-click menu of a name in a meeting's To / Cc boxes
  (and of a recipient in a new message). For someone not in your contacts the AI reads their
  latest e-mails to you for their details.

## 1.24.23 — 2026-12-03
- **AI Analysis** in the contact window (**Show › AI Analysis**): the AI reads your e-mails with
  the person (Gmail is searched too, so older mail that isn't downloaded yet counts) and adds a
  short note to **Notes**: who they are, what they do, how you know them, what you've dealt with
  together and where things stand. It reads up to the latest 30 e-mails and the first 5. The note
  is headed with the date and how many e-mails it covers. It also fills the contact's **empty
  fields** from what the e-mails say (usually the latest signature): name, company, job title,
  department, phone numbers, postal address, web page, and other e-mail addresses of theirs
  (E-mail 2 / 3). Fields you already have are left as they are. Nothing is kept until you save.

## 1.24.22 — 2026-12-03
- **Add/Edit Contact asks before making a duplicate**: when no contact has the address, but one
  has the same first and last name and the same phone number (also when it is written differently,
  e.g. +972 4 555 0166 and 04-555-0166), ClassicMail asks whether it is the same person. **Same
  Person** opens that contact with the address added, and the details read from the e-mail filling
  its empty fields; **New Contact** carries on with a separate one. Nothing is saved until you press
  Save.

## 1.24.21 — 2026-12-03
- **Add/Edit Contact** on the right-click menu of a message and of a name or address in a message
  (From, To, Cc). If the address is already in your contacts, that contact opens. If not, a new
  contact opens with the name and address, and the AI reads the e-mail (and the person's latest
  few e-mails to you) for their company, job title, phone numbers, postal address and web site,
  usually from the signature. Nothing is saved until you press Save. For a message you sent, the
  message menu uses the first person it went to.

## 1.24.20 — 2026-12-03
- **Meeting e-mails come from your mailbox, like Outlook**: invitations, updates and cancellations
  for meetings you organise are now sent by ClassicMail from your own mail account, so they appear
  in **Sent Items**. One e-mail per change goes to all guests (required on To, optional on Cc);
  Google no longer sends its own copies. Guests on Google Calendar still see changes on their
  calendar straight away. If an e-mail can't be sent, ClassicMail says so and the change itself is
  kept (Responses › Resend Invitation sends it again). Meetings on shared or group calendars are
  still mailed by Google. To go back to Google sending them, choose **Options › Calendar › Send
  meeting invitations › From Google Calendar**.
- **Video Call** (new group in the Appointment / Meeting window, after Attendees): **Add Video Call**
  puts your video call link in the Location and at the top of the notes. When another meeting uses
  that link at the same time, or right before or after it (the gap set in Tools › Options ›
  Calendar), it uses your backup link instead and says why. Pressed again after changing the time,
  it swaps the link rather than adding a second one.
- **Options › Calendar**: typing into the middle of Meeting notes (or the video links or time-zone
  labels) no longer jumps the cursor to the end after the first character.

## 1.24.19 — 2026-12-02
- **Open .eml files**: double-click an e-mail message file (.eml) in Explorer, or use
  **File › Open › Message File (.eml)…**, and it opens in a ClassicMail message window: sender,
  recipients, pictures, attachments (Open, Save As, Save All), Print, Message Options (the Internet
  headers), and Reply / Reply to All / Forward into a normal new message. The installer offers
  ClassicMail for .eml files (pick it in Windows' "Open with" or Default apps). An e-mail attached
  to a message now also opens in ClassicMail instead of another program.

## 1.24.18 — 2026-11-30
- **Customizable toolbars** (Mail, Calendar, Contacts, Tasks): right-click a toolbar ›
  **Customize Toolbar…** to add, remove and reorder buttons and separators, rename a button and
  show it as icon only or icon and text. Besides today's buttons you can add the other commands
  from the menus (Mail: Reply to All, Mark as Read / Unread, Junk E-mail, Create Rule, Messages
  from Sender, the Find button and the "Type a contact to find" box, and more). Right-click a
  button for Rename…, Icon Only / Icon and Text and Remove; **Reset Toolbar** goes back to the
  built-in toolbar, and Ctrl+Z undoes any of it. The layout is kept with your settings; until you
  change it, every toolbar is exactly as before.

## 1.24.17 — 2026-11-30
- **Save PDF** (new toolbar button): saves the selected email as a PDF, laid out like its printout
  (A4, with its pictures). The Save window opens in the folder you've used before for files from
  that sender's company, the same folder Save As and Save All Attachments use.
- **Save Attachments** (new toolbar button): saves all of the email's attachments at once, starting
  in that same company folder. An email with no attachments says so.
- **A slimmer mail toolbar**: New, Archive, Forward and Reply are icons only (their names show on
  hover), Forward sits left of Reply, Send/Receive is at the far end, and the Find button and the
  "Type a contact to find" box are gone (Ctrl+E still searches; the Address Book button stays).

## 1.24.16 — 2026-11-26
- **Schedule with AI** chooses who is on the call: AI reads the whole email conversation, not just
  the newest message, and works out who the call is between. Someone the emails only name (the
  company's CFO, say) is found from your earlier meetings about the same company, and a colleague
  on Cc is a full attendee. The notes say who the call is between.

## 1.24.15 — 2026-11-26
- **Shared meetings**: an event someone shares from Apple Calendar (you're not on its guest list,
  so Google never puts it on your calendar) now shows **Add to Calendar**, which copies it to your
  calendar. Accept / Tentative on an invitation Google didn't add (a forwarded one) copy it too.
  The reading pane now finds these meetings on your calendar: the event's reminder carried an ID
  of its own that was taken for the meeting's. A response that couldn't add the meeting now says
  so and keeps the message, instead of deleting it.

## 1.24.14 — 2026-11-25
- **Schedule with AI**: a new button next to Reply with AI (also in the Actions and right-click
  menus and the message window) for an email where a call time has been agreed. AI reads the email
  and a new meeting opens filled in: the agreed time (read in the sender's time zone, with both
  times shown), everyone on the email (you left out, in company order A–Z), a short subject, the
  video call link and the notes. Nothing is sent until you press Send. Before it opens,
  ClassicMail checks the calendar the meeting goes into: if you already seem to be invited it
  offers to open that meeting instead, and if something else is booked then it asks first. If your
  video link is in another meeting at that time, or right before or after it (within "Gap between
  meetings"), the backup link is used, or you are warned when both are in use.
- **Options › Calendar**: Video call link, Backup video call link and a Meeting notes template for
  Schedule with AI. `{call link}` is the link; anything else in `{ }` is filled in by AI, e.g.
  "Call between {attendees with their positions and companies}".

## 1.24.13 — 2026-11-23
- **Large files go as Google Drive links**: Attach File now takes a file of any size. One too large
  for Gmail (over 25 MB, or what doesn't fit beside the other attachments) is put in a
  "ClassicMail" folder in your Google Drive and sent as a link. ClassicMail asks first ("Don't ask
  me again" skips the question). The upload starts at once and shows its progress on the
  attachment line. You can keep writing, press Send, or close the window: the message waits in the
  Outbox until the upload is done. It carries on after a broken connection or a restart. The same
  goes for a large file pasted (Ctrl+V) or dropped on the message, and Attach File's Recent Items
  now list large files too, marked "link".
- **Recipients get access when you press Send**: the file stays "only people with access", and
  everyone the message goes to is given access. If a recipient has no Google account, anyone with
  the link may open the file (or, if you prefer, it stays private: Options › Large Files).
- **The message shows a card per file**: its name as the link, its size and "Google Drive", above
  the quoted message. The plain-text version has the link written out. A saved draft keeps the
  cards and opening it again turns them back into attachments.
- **Tools › Options › Large Files**: the folder's name (renaming it renames the folder in Drive),
  each account's folder with its number of files and size, your Drive's storage, Open in Drive,
  and an option to move files older than 30 days to the Drive trash once a day, with Clean Up Now.
  ClassicMail finds its folder again after it is reinstalled, and you can move the folder anywhere
  in your Drive.
- **One more sign-in per account**: this needs a new permission, Google Drive for the files
  ClassicMail creates only. Until you sign in again (Tools › Account Settings), sending a large
  file says so. Your own Google Cloud project also needs the Google Drive API turned on
  (docs/google-setup.md, step 2).

## 1.24.12 — 2026-11-18
- **One video link per meeting**: when a meeting of yours links Zoom or Teams in its location or
  notes and Google adds a Google Meet as well (as it does by itself to events created in Gmail /
  Calendar or through a connector), ClassicMail takes the Meet off the event at the next sync. Only
  meetings still to come are fixed, and nobody is e-mailed about it. The order is Zoom, then Teams,
  then Meet. Someone else's meeting isn't changed, but its extra Meet isn't shown, and invitations
  ClassicMail sends carry only the one link.
- **Calendar › Show Only**: a new toolbar button, "Show Only: All Categories", picks which
  categories the calendar shows. Ticking one shows just that category (its name is on the button);
  tick more to add them ("Some Categories"). "No Category" covers items without one, and "All
  Categories" shows everything again. The menu stays open while you tick, and the Calendar always
  opens on all categories.
- **Busy days line up by category**: in Day and Week, meetings of the same category keep their
  own column all day, so one client's meetings sit one under the other instead of wherever there
  was room. A meeting with nothing beside it still takes the full width. Turn it off with "Line Up
  Categories in Columns" at the bottom of the Show Only menu.
- **The second time zone's times are lighter**: the other zone's hours (EST beside your own) are
  thinner, smaller and pale blue, so they aren't read as your local time.
- **Options › Calendar fits the window**: no more sideways scroll bar. When the window is narrow,
  a row's second setting (Gap between meetings, Time scale, a time zone's Label) moves to the next
  line, and the long time zone list shrinks to fit. "Calendar work week" is now "Work week".

## 1.24.11 — 2026-11-16
- **Meeting notes edit smoothly**: notes shown with their links act like the text box they are.
  A click edits them straight away, with the cursor where you clicked. Typing, Enter, Backspace,
  Delete, Ctrl+V and Ctrl+X edit them too, acting on any text you'd selected. A right-click gives
  the usual Cut / Copy / Paste menu. Switching to another window (to copy something to paste in)
  no longer takes the notes out of editing.
- **Saving a sent meeting asks who to tell**: Save or Save & Close on a meeting you organise, after
  changing what attendees see (notes, subject, location, time, recurrence, people), asks whether to
  send the update. It offers to send it to everyone, only to the people added or removed, or to
  nobody, as Outlook does. Send Update still sends at once.
- **Taking someone off a meeting tells only them**: when the only change to a sent meeting is the
  people on it, the people removed get a cancellation, and the people added an invitation, from
  your mailbox. Everyone else isn't e-mailed an update. Cancelling the whole meeting still tells
  everyone.

## 1.24.10 — 2026-11-11
- **Meeting notes can be selected and copied**: the notes (and the video-call details) shown with
  their links can now be selected with the mouse — across a link too — and copied, without the
  notes first switching to editing. A plain click still edits them, with the cursor where you
  clicked.
- **Table rows and columns in a message, like Word**: selecting across two or more rows of a table
  selects the whole rows; a click just left of a row selects the row, just above a column the
  column (drag for more). Backspace deletes the selected rows or columns; Delete empties the
  selected cells. Ctrl+Z undoes either.

## 1.24.9 — 2026-11-10
- **A dropped web page or Markdown file goes into the message**: drag a .md or .html file onto a
  message you're writing and it appears in the text, formatted as it looks (as Include › Web Page
  or MD does), where you dropped it; other files are still attached.

## 1.24.8 — 2026-11-08
- **Arrow keys keep a usual group**: when Tab after a name brings in the people you usually write
  to with them, an arrow key now keeps them too (staying in To), as Tab does; other keys still
  drop them.

## 1.24.7 — 2026-11-05
- **Cc on meetings**: the meeting window has a Cc row under To, for people whose attendance is
  optional (Google's optional guests). A meeting you're invited to shows them on a Cc row too.
- **Adding someone to a meeting invites only them**: when the only change to a meeting already
  sent is new people, Google gets the update quietly and just the new people are e-mailed the
  invitation (from your mailbox, as Resend Invitation does). Any other change still sends an
  update to everyone.
- **Copy and paste several calendar items**: Ctrl+click items to select more than one, Ctrl+C,
  then paste them into a slot; they keep the same time apart (the first lands on the slot).
  Items copied together must be from one day.
- **A second time zone in Day and Week**: Tools › Options › Calendar › Show a second time zone
  adds its time column to the right of yours, with a label over each (e.g. IST and ET).

## 1.24.6 — 2026-11-03
- **View in Calendar on a meeting request**: a button next to Accept / Tentative / Decline shows
  the meeting's day from your calendar in place of the message (scrolled to the meeting, which is
  selected), so you can see what's around it and still answer from the buttons above. Click it
  again to go back to the message.

## 1.24.5 — 2026-11-02
- **A folder you haven't placed keeps its usual spot**: in a mailbox whose folders you'd already
  rearranged, a newer entry (such as Archive) sat at the bottom; it now comes after the one it
  normally follows (Archive after Sent Items), and can be dragged from there.

## 1.24.4 — 2026-11-02
- **Copy and paste calendar items**: select an item and press Ctrl+C (or right-click › Copy), click a
  free slot and press Ctrl+V (or right-click › Paste). A meeting with other people becomes a new
  meeting at that time, for a follow-on meeting or as a template, and the same people are sent
  invitations (you can paste it without them instead). The original meeting is not changed.

## 1.24.3 — 2026-11-01
- **Colleagues stand alone in To**: Tab after someone at your own domain no longer brings in the
  people you usually write to with them. Names outside your firm still do.

## 1.24.2 — 2026-10-30
- **Calendar opens on this work week** each time you click Calendar (Navigation Pane,
  Go menu or Ctrl+2), wherever you left it. A date clicked in the To-Do Bar still opens that day.

## 1.24.1 — 2026-10-29
- First public release on GitHub, with an installer that has no built-in Google client: you import
  your own (see [docs/google-setup.md](docs/google-setup.md)). The welcome screen and Account
  Settings link to that guide.
- The demo mailboxes are a made-up firm, Duvz Software, with made-up people and companies.

## 1.24.0 — 2026-10-28
- **Pop-up boxes answer from the keyboard**, as in Windows: in a Yes/No box press Y or N (the
  underlined letter; C for Cancel, and so on) or Enter for the highlighted button. In every
  dialog, Enter presses the default button (OK), the arrow keys move between the buttons and
  Alt+letter presses the button starting with that letter.
- **Shortcuts work throughout the app**, whatever the keyboard language: Ctrl+R, Alt+F and the
  rest also work with Hebrew (or any other) keyboard on, and Ctrl+1–4 on a French one.
- **Menus from the keyboard**: each menu item has an underlined letter that chooses it; Alt+letter
  or F10 opens a menu with its first item highlighted, and Left / Right move along the menu bar.
- New shortcuts: Ctrl+Shift+I (Inbox), Ctrl+Shift+O (Outbox), Ctrl+Shift+E (New Folder), F3
  (search), Ctrl+M (Send/Receive); Ctrl+N and Ctrl+Shift+M / A / Q / C / K in item windows; Ctrl+P
  in appointments and contacts; Ctrl+C copies the selected contacts (Contacts, Address Book).
- Delete with the folder list focused deletes the folder (after asking), not the selected messages.
  Esc in an open menu or drop-down no longer closes the window too; Delete in the To-Do Bar or the
  calendar list no longer also deletes what is selected in the view; Enter on a focused button
  presses that button; Ctrl+Shift+V in a text box pastes; Delete, Insert and Backspace work with
  the reading pane focused; Tasks shortcuts work without clicking the list first.

## 1.23.0 — 2026-10-28
- **Drag folders around**, as in Outlook: drag a folder onto another folder, onto Inbox, or onto
  the mailbox's name (to the top level) to move it there, with its subfolders and mail. Holding
  the mouse button down first still just changes the order. Undo moves it back.
- **New Folder inside Inbox** makes a real subfolder of Inbox (in Gmail, a label "Inbox/<name>",
  as Outlook makes them), instead of a separate folder at the top level.
- A folder name Gmail keeps for itself (such as "Important" at the top level) now says so, instead
  of "Google API error 400: Invalid label name".

## 1.22.0 — 2026-10-27
- **Usual groups**: type a name in To and press Tab, and the people you usually write to with that
  person appear, highlighted, each where they usually are (To or Cc), learnt from your sent mail and
  the meetings you organised. Tab again keeps them and moves to Cc; Delete, Backspace, Esc or typing
  drops them, and the next name you add asks again (the group those people share). Also in meeting
  invitations (all into the one attendee line).
- After picking a name with Tab, the auto-complete list no longer pops up again over the Cc line.

## 1.21.1 — 2026-10-26
- **Time Zones list shortened** to about 30 regions with general names, as in Outlook
  ("(UTC-05:00) Eastern Time (US & Canada)", "(UTC+01:00) Central Europe (Paris, Berlin, Zurich,
  Rome, Madrid)", "(UTC+02:00) Israel") instead of every city.

## 1.21.0 — 2026-10-26
- **Time Zones** in the appointment / meeting window, as in Outlook: set the start and end in
  another zone (a meeting in New York at 10:00) instead of working out Israel time. The calendar
  shows it in your time, and a note under the times says what that is (17:00–18:00). Your own
  zone is the default; an item set in another zone opens showing its zone.

## 1.20.2 — 2026-10-26
- **Excel previews look like the spreadsheet**: cells stay on one line, numbers are right-aligned,
  and a wide sheet scrolls sideways instead of squeezing every column to one letter. Tables in
  ordinary e-mails no longer collapse that way either.

## 1.20.1 — 2026-10-25
- **Rename someone else's meeting** on your calendar, as in Outlook: the Subject of an invitation
  can be edited. Your subject shows everywhere in ClassicMail (and on your other computers); the
  organizer and the other guests keep theirs, which the meeting window shows under yours.

## 1.20.0 — 2026-10-25
- **Move and copy mail between mailboxes**, like Outlook: drag messages onto another mailbox's
  folder, or Move / Copy to Folder (which now lists every mailbox). Each message is copied across
  whole (date, attachments, unread and flag kept); a move then puts the original in its mailbox's
  Deleted Items. The status bar counts them; Undo removes the copies and brings the originals back.
- **"More than one company" check on Send**: a message to people at two or more outside companies
  (say three at orbit.example and one at random.example) asks you to check before it goes. Your own domains
  don't count, and a reply only asks when it adds a company that wasn't in the conversation. Tick
  "Don't ask me again" to stop it.
- A short English message with only a signature (initials like "J.R.", "US Cell") is no longer
  taken for Italian by the Translate bar.

## 1.19.1 — 2026-10-25
- **Open in New Window**: right-click Mail, Calendar, Contacts or Tasks in the Navigation Pane ›
  Open in New Window opens another ClassicMail window on it — for example Calendar on a second
  screen. It remembers where it was; closing it leaves the main window open.

## 1.19.0 — 2026-10-24
- **AI notice, once**: the first time you use an AI command, ClassicMail explains what goes to
  Gemini or Claude and asks you to turn AI on; until then nothing is sent. Tools › Options › AI
  shows when you agreed and has **Turn AI Off**.
- **Privacy Policy**: Help › Privacy Policy, also linked from Help › About.
- **Removing an account removes everything** kept for it on this computer (search index, cached
  attachments, translations, reminders, settings that named it, undo history) and withdraws its
  access at Google. Old attachment copies from reopened drafts are cleared after a week.
- **The log file holds no mail content**: no subjects, addresses, file names, search words or web
  addresses; ids and error codes only. It is kept small (two files of 2 MB).
- **Connecting your own Google account**: the setup guide (docs/google-setup.md) now covers
  ordinary @gmail.com accounts as well as Google Workspace.

## 1.18.9 — 2026-10-23
- **Open source**: ClassicMail is free and open source under the Apache License 2.0, © 2026 Duvz
  Software, written by Kenny Green. Help › About shows the version, the date it was built and the
  credit.
- **AI models list**: checked once a day by itself; Tools › Options › AI has **Update Models List**
  and shows when it was last checked.
- The welcome screen (no accounts yet) has one "Sign in with Google…" button.

## 1.18.8 — 2026-10-23
- **Web Page or MD looks like the page**: side-by-side columns, headers with a note at the right
  and section bars come through as the page laid them out, and never wider than the window.
- **Wide messages scroll sideways again** while you write.

## 1.18.7 — 2026-10-23
- **View Source**: right-click a message's text › View Source shows tabs above it: Message, HTML
  Source and Original Message (with Copy and Save As). While writing, Format Text › View Source
  lets you edit the message's HTML directly and flip back to see it.
- **Markdown**: a third format beside HTML and Plain Text (with a Preview tab); Markdown you paste
  comes in formatted; Include › Web Page or MD also takes Markdown files and links.
- **Table gridlines**: every table shows faint lines while you write (Format Text › Table › View
  Gridlines); they are never sent.
- The Insert Web Page dialog no longer shows a scroll bar.

## 1.18.6 — 2026-10-23
- **Include › Web Page**: put a web page into a message, from a web address or a page saved on
  your computer. It goes in as it looks on screen, ready to edit, in a form mail programs
  keep. Pages that build themselves with a script work too.

## 1.18.5 — 2026-10-22
- **Pasting a web page**: its floating widgets (an accessibility button, a cookie bar, a sticky
  header) are left out, and nothing in a message can float over the window (the circle under
  Send is gone).
- **Translate sends only text** to the AI: the words with their paragraphs, headings, lists and
  bold, never a pasted page's code. Back to Hebrew still puts the original back exactly.

## 1.18.4 — 2026-10-22
- **Translate turns Hebrew into English**: text you write or paste in Hebrew (or any language
  other than English) is translated to English, instead of "Your text is already in Hebrew".
  English text still translates into your own language.

## 1.18.3 — 2026-10-22
- **Attach File starts with the client's folder**: writing to a client, the menu opens with that
  company's folder and its newest files (any kind: Word, Excel, PowerPoint, PDF...), then
  Recent Items. Attaching a file to them also teaches ClassicMail their folder.
- **Recent Items shows what you just saved** in Word, Excel, PowerPoint or Acrobat (their
  shortcuts are now read the way Windows reads them).
- **Conversations**: the From column lists whoever wrote last first, then the others back in
  time, and leaves you out even when you replied.

## 1.18.2 — 2026-10-22
- **Every program can e-mail through ClassicMail**, 32-bit ones included (FactSet, Adobe and
  others), not just Word and Excel. Tools › Options shows when any part of the setup is missing
  and **Fix It** repairs all of it (one administrator prompt).
- **Attach File › Recent Items**: a document you just saved in Word or Excel heads the list.
- **Conversations**: the From column shows the original sender first, then the others in the
  order they wrote, and no longer adds your own name when you reply.

## 1.18.1 — 2026-10-21
- **Multi-day events by selecting days**: in Month view, select several days (drag across them,
  Shift+click or Shift+arrows) and type to add one all-day event over them, such as a
  conference. In Day / Week, the typing box in the all-day strip now spans the days selected.

## 1.18.0 — 2026-10-21
A code review of the whole program: about 100 fixes, plus these changes you can see.
- **Mail**
  - Pictures you download on one message are no longer allowed on the next one (or its sender).
  - AutoSave now works while you type.
  - The "permanently delete" warning goes by where the messages really are, in every window,
    and No really cancels.
  - "Messages from Sender" works from a message window, and new-mail alerts are never lost.
  - Format Painter keeps links, lines and lists.
  - Pasted tables are sent as they look on screen.
  - Moving the caret no longer redraws the whole compose window.
  - A send that gets a Google server error is not repeated straight away; it stays in the
    Outbox.
- **Calendar**
  - Changes made offline stay queued however long you're offline.
  - Remove Recurrence reaches Google.
  - Sync asks Google only for what changed, with a full read once a day.
  - Clean Up Duplicates keeps your ticks.
  - "5/1/26" means 2026, and all-day items keep their length across clock changes.
  - A resent invitation for a series says how it recurs.
- **Tasks**
  - Tasks use your Color Categories.
  - Subtasks move with their task to another account.
  - The reminder time takes any minute.
- **Contacts and Rules**
  - Closing a contact with "Yes, save" saves your edits.
  - "All mailboxes" can be chosen in Rules and Alerts, and a failed Apply no longer
    duplicates rules.
- **Faster**: address suggestions, Run Rules Now, contact sorting, splitter drags, and the
  calendar's month and week views.

## 1.17.0 — 2026-10-21 (test build)
- **The message body is one editable page**: your reply and the original below it are one
  text, as in Outlook and Word. A drag, Shift+click or Shift+arrows select across both;
  Ctrl+A is a real select-all; one undo history (Ctrl+Z / Ctrl+Y) for the whole message;
  copy, cut, delete and formatting work across both parts.
- **Pasted text keeps its formatting** (Word, Excel, other e-mails), with Office's leftovers
  cleaned out.
- Typing "- ", "* " or "1. " at the start of a line starts a list; Tab / Shift+Tab indent in
  lists and move between table cells.

## 1.16.9 — 2026-10-20
- **Meeting windows open at their normal size**, like the last one you sized, even if the last
  one was maximized (the main window still remembers being maximized).
- **The ribbon no longer squeezes its buttons** in a narrow window: "Propose New Time" keeps
  its whole label.
- **Responses**: every row is the same height.

## 1.16.8 — 2026-10-20
- **Meeting Responses**: in a meeting you organise, Responses (Attendees group, or the link on
  the "N attendees accepted" bar) lists each attendee, Required / Optional, their answer and
  any comment. **Resend Invitation** e-mails just the people who haven't answered (one, or all
  of them) a meeting request for the same meeting; they answer from their mail program and
  the meeting updates as usual.
- **Selecting text in a message**: a drag that starts in the margin or below the text now
  selects, as in Word.

## 1.16.7 — 2026-10-20
- **Attachment Reminder**: a picture in your message counts as attached, so "see the attached
  chart" over a pasted picture no longer asks whether you forgot to attach a file.

## 1.16.6 — 2026-10-20
- **Archive / Delete: the whole list settles at once.** The rows and group headers below the
  archived message (Yesterday, Last Week…) now move up together with it, instead of a second
  later.

## 1.16.5 — 2026-10-20
- **Archive (Backspace), Delete, Move and Junk are instant**: the message leaves the list at
  once and the next one shows in the reading pane, instead of after a short pause (about
  0.3 s before, under 0.1 s now).

## 1.16.4 — 2026-10-20
- **No more "This message is in Dutch"** on a short forward ("FYI") above a signature logo:
  pictures embedded in the text no longer count as words.
- **To / Cc / Bcc: Tab picks a name at once.** Names come up immediately, and typing "e" then
  Tab before the list appears takes the first name it would have shown, never a lone "e".
- **Ctrl+A selects all attachments** (also click, Ctrl+click, Shift+click); Delete removes them.
- **Esc closes a message like the X**, also with the cursor in the message text: a changed
  message asks "Do you want to save changes?".

## 1.16.3 — 2026-10-19
- **Someone else's meeting with no notes**: its Zoom / Meet details fill the window with one
  scroll bar, instead of a small box above an empty notes area.
- **Zoom's own notes read cleanly**: no "[name][1]" footnotes, and Google's redirect links open
  the real Zoom address. "More ways to join" is now "Joining instructions", as in Outlook.
  (Refreshed at the next Send/Receive.)

## 1.16.2 — 2026-10-19
- **Zoom / Meet details now reach meetings already in your calendar** (1.16.1 only filled
  them in for meetings that changed). They appear at the next Send/Receive.
- **Links open from the notes and the Zoom / Meet details**; a click elsewhere in the notes
  edits them. A Location with a web address gets a **Join** button.

## 1.16.1 — 2026-10-19
- **Meetings from Google Calendar users show their Zoom / Meet details**: the link, dial-in
  numbers and SIP appear above the notes (with clickable links), as in Outlook. AI Review's
  meeting lookups see them too. (Fills in at the next Send/Receive.)
- **Notes written in Outlook or Google Calendar read as text**, not as raw HTML.
- **Replies to your meetings** ("Accepted: …") show who accepted, tentatively accepted or
  declined, without Accept / Tentative / Decline buttons; a cancellation says so.
- The recurrence line shows the series' first date and usual times, also on a moved occurrence.
- **Send as Attachment works for every Windows user on the PC**: the shared mail DLL lives in
  ProgramData and each user's ClassicMail gets its own messages. After installing, click
  Tools › Options › Other › Set Up for Office… once (one administrator prompt).

## 1.16.0 — 2026-10-19
- **Send as Attachment from Word, Excel and other programs opens a ClassicMail message**
  with the document attached (and any recipients, subject and text the program gives).
  Turn it on in Tools › Options › Other. Windows asks once for administrator permission,
  because Office follows the computer's mail program setting. ClassicMail starts if it isn't
  running. Turning it off puts back the previous mail program (Outlook).
- **Pictures don't go to the AI**: Translate and AI Review on a message with a pasted
  screenshot no longer stall; the pictures stay where they were.

## 1.15.0 — 2026-10-19
- **AI Review can look things up** on this computer: free time in your calendar
  (`{a free slot Tuesday afternoon next week}`, also in the recipient's time zone), your
  meetings and their details (Zoom links, addresses), tasks and due dates, and exact time-zone
  conversions. Only your primary calendar counts as busy unless you name another one.
  Tools › Options › Calendar: usual meeting length (45 min) and gap between meetings (15 min).
- **Drop files from Explorer onto a message** to attach them.
- **The Translate bar** judges a message's language by its opening, so a short Hebrew e-mail
  over an English signature / disclaimer is offered a translation.
- Dragging names between To / Cc / Bcc now works in the real compose window too.

## 1.14.0 — 2026-10-19
- **Drag names between To, Cc and Bcc** to move them (Ctrl+drag copies), or from a message you
  read into one you write.
- **Drag an attachment** onto an Explorer folder, the desktop or another program.
- **Translate** leaves your signature as it is and translates the subject too (keeping RE: / FW:);
  Back to <language> puts both back.

## 1.13.0 — 2026-10-19
- **Resize table columns and rows with the mouse**: drag a column's or row's line, in your reply
  and in tables of a forwarded / quoted e-mail.
- **Even Out** (Format Text › Table): columns after the first as wide as the widest cell, rows
  after the header as tall as the tallest — a tidy table in one click.
- **The Font group follows the cursor**, like Word: font, size and Bold / Italic / Underline /
  Strikethrough of the text at the cursor or across the selection, blank when it is mixed. After
  Ctrl+A, a font or size changes the whole message, the original included.

## 1.12.0 — 2026-10-18
- **Tables in a forwarded or quoted e-mail can be edited as tables** (e.g. a table Claude wrote):
  with the cursor in one, Format Text › Table works on it — Shading, Borders, Pen Color, insert /
  delete rows and columns, Merge / Split Cells, Header Row, Cell Alignment.

## 1.11.0 — 2026-10-18
- **Attachment folders are learnt per company** (the other party's e-mail domain): Save As, Save
  All Attachments and Attach File › Browse open in the folder used before for that company — its
  usual folder when that has over 75% of the saves (Tools › Options › Preferences), otherwise the
  folder they all share (Clients\Acme for …\Acme and …\Acme\Results\Q3).
- **Tables like Word** (Format Text › Table): insert, Shading, Borders (all / outside / inside /
  one side / none, in a pen colour and width), insert / delete rows and columns (new ones take
  their neighbour's formatting), Merge / Split Cells, Header Row, Cell Alignment.
- **Font, Font Size and Format Painter work in the original below your reply** (an old e-mail
  reused as a template); Format Painter copies and paints between reply and original, and is on
  Format Text too.

## 1.10.0 — 2026-10-18
- **Names in From / To / Cc / Bcc can be cut, copied and pasted**, as in Outlook — in e-mails you
  read and in ones you write. Click a name (Ctrl/Shift+click, drag or Shift+arrows for more,
  Ctrl+A for all of them), then Ctrl+X / C / V or right-click. They copy as `Name <email>; …`.
- **AI Review uses `{curly braces}` only** — square brackets are ordinary text again. Instructions
  typed into the original below your reply (an old e-mail reused as a template) now work too.
- **Ctrl+A selects the whole message**, your reply and the original below it, wherever the
  cursor is; Copy, Cut, Delete, typing and formatting then act on all of it.
- **Paste files to attach them:** copy files in Explorer, then Ctrl+V (or Paste) in a message.
- **Typing fixes, like Word:** Caps Lock left on ("eLI" → "Eli", Caps Lock goes off); the Hebrew
  keyboard left on for an English word ("Eךן" → "Eli", the keyboard switches to English); an empty
  line runs right-to-left while a Hebrew keyboard is on.
- The ribbon's Paste pastes into the To / Cc / Subject box that has the cursor, not the body.

## 1.9.0 — 2026-10-14
- **Rules can be kept in Gmail** (Rules and Alerts › *Also keep these rules in Gmail*): rules Gmail
  can do become Gmail filters, so they work while ClassicMail is closed and on the phone; the rest
  show why they stay local. Needs Gmail's "manage settings" permission — sign in to each mailbox
  once more (Tools › Account Settings).
- **Attachment preview:** click an attachment to see it in the Reading Pane (PDF, pictures,
  Excel / CSV, Word, text, HTML, attached e-mails); "Message" goes back, double-click opens it.
- **Opening an e-mail is instant**, like New / Reply.
- Behind the scenes: code checks and formatting tools (they found an Edit-menu Undo / Redo bug, now
  fixed), tests on a fixed date.

## 1.8.0 — 2026-10-14
- **CRM link removed.** The CRM tab in Options, the CRM line above e-mails and Log to CRM are
  gone; the CRM now matches e-mail against Gmail itself. (The CRM token stays in Windows
  Credential Manager, "ClassicMail" / `crm.token`, until removed there.)
- **"Don't ask me again" on warnings.** Delete / empty / discard / no subject / forgotten
  attachment / plain text and similar warnings can be switched off from the box itself.
  Tools › Options › Other › **Show All Warnings Again** turns them all back on. Choices such as
  "Save changes?" and "this occurrence or the series?" still ask every time.
- **Search: results only Gmail found are tagged "Gmail"**, with **Show only these** / Show all
  results; in a folder search, the count covers only what is in that folder.

## 1.7.0 — 2026-10-14
- **Windows open finished, not blank.** A compose window is kept ready in the background, so
  New / Reply / Forward appear at once; every other window opens ~0.3 s sooner.
- Open conversations: the subject is indented like the name.
- Options › Appearance: narrower; the Modern / Classic choice is gone (always the new Outlook's
  font — Font and Size cover the rest).

## 1.6.1 — 2026-10-13
- Messages can be dragged onto **Archive** in the folder pane (archives them).

## 1.6.0 — 2026-10-13
- **Calendar right-click menu like Outlook's:** Quick Print; Accept / Tentative / Decline with
  Edit the Response / Send Now / Don't Send; Propose New Time (sent to the organizer as the
  response note); Reply (to everyone, with Reply to One in the message window) and Forward
  (Ctrl+R / Ctrl+F); Private; Show As; Categorize; Delete. The meeting window gets the same
  Respond group, and its Print prints the item.

## 1.5.1 — 2026-10-13
- Options › Mail: one choice for what to keep on this computer — the last N days or all mail —
  with attachments following it, and a size estimate for each.

## 1.5.0 — 2026-10-13
- **Download all mail** (optional): every message body in the background, optionally attachments
  too; progress in the status bar.
- **Gmail is searched alongside the local search**; its extra matches join the list.
- In a reply, Delete at the end of your text pulls the original up.
- Faster folder list; AI Review no longer treats links as instructions; mail merge builds each
  message when it is sent and keeps its pace after a restart; notes tables keep a blank "#".

## 1.4.3 — 2026-10-13
- Meeting notes: a table can be switched between list and grid at any time (the "Table header:"
  line keeps what is needed).

## 1.4.2 — 2026-10-13
- **Zoom:** Ctrl + mouse wheel in messages; View › Increase / Decrease Font Size.
- Meeting notes: tidy a pasted table as a list (phone) or a grid (desktop); grids show as real
  tables in ClassicMail.

## 1.4.1 — 2026-10-13
- Translate also translates names and the signature (Kenny → קני).

## 1.4.0 — 2026-10-13
- Meeting notes: phone-friendly tables.
- Compose ribbon: AI Review in its own AI group; Translate next to Spelling.
- Translate works in any message: into the original's language, else the default language set in
  Options › AI.

## 1.3.0 — 2026-10-13
- **Reply is Reply All**, with a Reply to One toggle in the message window (Ctrl+R).
- **Reply with AI** (drafts a reply), **Translate my reply** (and back), **AI Review**
  (fills in [instructions] in your text).

## 1.2.1 — 2026-10-13
- **Mail merge:** one personalised message per row of an Excel / CSV list ({Column} fields),
  sent paced through the Outbox, saved as drafts, or as a test to yourself.
- Attachments: large ones open; Open With…
- Hebrew mail labelled with the wrong character set shows correctly; no sideways scroll bar on
  Hebrew lists; language detection ignores links.
- Fixed a Reminders window that could be left orphaned.

## 1.1.0 — 2026-10-11
- **Show as Conversations**, with replies from Sent Items inside the thread.
- **Fast first download over Gmail IMAP** (read-only, resumable).
- Single-line list layout with a column chooser; drag mail to folders; reorder folders and
  Favorite Folders.
- **Archive** folder per mailbox (Gmail-archived mail; Backspace archives).
- **Outlook archives (.pst):** open read-only in the folder pane, search, reply / forward.
- **Calendar:** My / Shared / Other calendars, side-by-side view, colour categories (synced to
  Google), Clean Up Calendar for duplicates.
- **Translate bar** for foreign-language mail (Gemini / Claude), Options › AI.
- **Undo / Redo** (Ctrl+Z / Ctrl+Y) across mail, calendar, contacts and tasks.
- Contacts sort options; custom UI font, size and weight.
- Fixed a crash on Hebrew text.

## 1.0.0 — 2026-10-11
- First version: Mail, Calendar, Contacts, Tasks and the To-Do Bar for Google Workspace /
  Gmail, in the Outlook 2007 style — compose with signatures and send-as, Outlook-style Rules,
  reminders, desktop alerts, tray icon, close to tray and start with Windows.
