# Customizable toolbars — design

Date: 2026-11-30 · Status: approved 2026-11-30

## Why

Kenny wants to change what is on the main toolbars himself — which buttons, in what order, and
what each one says — without a code change and a new installer each time. Today every toolbar is a
fixed list in code (src/modules/*/index.tsx), so even "drop the word Forward" (1.24.17) needed a
release. It works like classic Outlook's Customize: right-click the toolbar.

## Goals

- The **Mail, Calendar, Contacts and Tasks** toolbars of the main window can be customized:
  add, remove and reorder buttons and separators, rename a button, and show it as icon only or
  icon and text.
- **Out of the box each toolbar is exactly what it is today** (1.24.17), button for button.
- Customizing is done in the app, takes effect at once, and is kept across restarts and
  reinstalls.
- **Reset** puts a toolbar back to its built-in layout.

## Non-goals

- No buttons of Kenny's own making ("move to Invoices & Receipts", "forward to the accountant"):
  only the app's built-in commands.
- Not the Archive toolbar (shown in Mail while an archive folder is open), the Address Book
  window, or the message / compose / meeting / contact / task windows' toolbars.
- No new icons chosen by the user, no keyboard-shortcut editing, no several named toolbars per
  module, no import/export of layouts.

## Anti-goals (a failure even if it works)

- A toolbar that looks or behaves differently from today before Kenny has customized anything.
- A button that stops greying out, showing pressed, or opening its drop-down as it does today.
- A future version adding or renaming a command and thereby wiping or scrambling a saved layout.
- Getting into a state with no way back (an empty toolbar with no right-click, a broken layout).

## Approaches

- **A. A Customize window, Outlook style (chosen),** plus right-click shortcuts on a button
  (Rename…, Icon Only / Icon and Text, Remove). The whole toolbar is visible at once, bigger
  changes are easy, Cancel backs out; the shortcuts cover the one-button tweak.
- **B. Editing on the toolbar only** (right-click a button: rename, move left/right, remove, add).
  Quick for one change, tedious for moving buttons far, no Cancel. Its useful part is folded
  into A as the shortcuts.
- **C. A settings file to edit by hand.** Dropped: not "easily", and easy to break.

## How it works

### Commands

Each of the four modules declares its toolbar commands in one place: a stable **id**
(`mail.forward`, `calendar.today`, …), a **name** shown in the Customize window (and as the text
when shown with text), an **icon** (some have none, e.g. Overlay), its **tooltip**, and how it
renders: a plain button, a split button (New ▾, Send/Receive ▾), a drop-down (Move ▾, Follow
Up ▾), or a **widget** with its own content (Calendar's "Show Only: …" button, the "Type a
contact to find" box in Contacts). Each command keeps today's behaviour: when it is greyed out,
when it shows pressed, what its menu holds.

Today's buttons become commands with their current text and tooltips. A button that today shows
no text (Print, Delete, Archive, Forward, Reply, New in Mail, Address Book…) is a command whose
**default display is icon only**; its name (for the Customize list and for "icon and text") is
the obvious one ("Print", "Forward", "Address Book"…).

**Extra commands offered** (not on the toolbar by default) are the module's existing menu
commands (Actions / Edit / View menus and the item right-click menu) that act on the selection
or the view, for example:

- Mail: Reply to All, Mark as Read, Mark as Unread, Mark All as Read, Junk E-mail ▾, Copy to
  Folder…, Create Rule…, Find Related Messages, Messages from Sender, Message Options…,
  Instant Search (the old Find button), Find a Contact box (the old "Type a contact to find" box).
- Calendar: New All Day Event, Previous, Next, Go to Date…, Work Week, Send/Receive, Instant
  Search.
- Contacts / Tasks: the remaining commands of their menus (e.g. Tasks › Mark Incomplete, Instant
  Search).

The builder picks the exact extra list from each module's menus; anything that needs a choice
the toolbar can't make (a whole settings submenu, say) is left out.

### The saved layout

- One setting per module in the app's settings (the same store Tools › Options uses, so it
  lives in the database and survives reinstalls): `toolbar.mail`, `toolbar.calendar`,
  `toolbar.contacts`, `toolbar.tasks`.
- **Unset = the built-in layout**, so a toolbar Kenny never touched follows whatever the code's
  default is in later versions.
- Once customized it holds the ordered list of entries: a command id with an optional own name
  and display (icon only / icon and text), or a separator.
- A saved id the app no longer knows is skipped. A command added in a later version appears
  only in the Customize window's Available list, not on a customized toolbar.
- Every main window (including Open in New Window ones) shows the same layout and updates when
  it changes (the existing `settings.changed` event).
- Reset clears the setting.
- **Every change can be undone with Edit › Undo (Ctrl+Z)** — Remove, Rename, Icon Only / Icon
  and Text, Reset Toolbar and the Customize window's OK — written through the app's existing
  `undoable(label, "settings.set", …)`, as Reorder Folders and Favorites already are
  (src/modules/mail/NavPane.tsx). So nothing asks "are you sure?", and a misclicked Reset is one
  Ctrl+Z away. *(Builder's call, from the review.)*

### Right-click on a toolbar

- **On a button:** Rename…, Icon Only / Icon and Text (radio; Icon Only not offered for a
  command without an icon, Rename not for a widget whose text is its content), Remove, ─,
  Customize Toolbar…, Reset Toolbar.
- **On empty toolbar space or a separator:** Customize Toolbar…, Reset Toolbar.
- Rename asks for the text in a small prompt; empty text means "back to the command's own name".

### The Customize Toolbar window

```
 Customize Toolbar — Mail
 Available commands              Toolbar
 ┌──────────────────────┐        ┌──────────────────────┐
 │ ─ Separator ─        │ Add >  │ ✉ New ▾              │
 │ Create Rule…         │        │ Mail Merge           │
 │ Instant Search       │<Remove │ ─────────            │
 │ Junk E-mail ▾        │        │ 🖨 Print             │
 │ Mark as Read         │Move Up │ …                    │
 │ …                    │Move Dn │ Send/Receive ▾       │
 └──────────────────────┘        └──────────────────────┘
 Name: [Forward          ]  Show: (•) Icon only  ( ) Icon and text
 [Reset]                                        [OK] [Cancel]
```

- Available lists the module's commands not already on the toolbar, A–Z, with "Separator"
  always first (separators can be added any number of times). Each row shows the icon.
- Toolbar lists the current entries in order. Double-click adds / removes. Name and Show apply
  to the entry selected on the right.
- Reset (in the window) fills the right side with the built-in layout; nothing is saved until
  OK. Cancel discards everything.
- It is a dialog inside the main window (like the other `Dialog`s), opened for the module that
  is showing.

## Constraints

- No change to what any command does; only where it sits and how it is labelled.
- The tooltip keeps the command's own description and shortcut, whatever the button is called.
- An empty toolbar must still be right-clickable (it keeps its height), so Customize / Reset are
  always reachable.
- A long customized toolbar wraps onto a second row (the toolbar already wraps).
- Renaming an icon-only button changes its name in the Customize list and, once it is switched
  to Icon and Text, on the button; the tooltip stays the command's own (as in Outlook).

## Left to the builder

- The exact extra commands per module, and their names and icons (reusing existing icons).
- How commands get their live state (selection, view) — e.g. a hook per module returning the
  rendered commands — as long as hooks run in the same order on every render.
- Keyboard handling and drag-and-drop in the Customize window (buttons are enough).
- Tests: the layout ↔ setting round trip, unknown ids skipped, the default equals today's
  toolbar for each module.
