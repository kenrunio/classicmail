# Customizable Toolbars Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mail, Calendar, Contacts and Tasks toolbars built from a saved, user-editable layout of built-in commands, with right-click shortcuts and an Outlook-style Customize Toolbar window; untouched toolbars look exactly as in 1.24.17.

**Architecture:** A module no longer writes its toolbar JSX directly. It returns a list of `ToolbarCommand`s (id, name, icon, and a `render(label)` that draws today's button with its live state) plus a default id list. A shared `CustomToolbar` (src/ui/customToolbar/) resolves the saved layout (setting `toolbar.<module>`, unset = defaults) against those commands, draws them, and owns the right-click menu, the Rename prompt and the Customize window. Saves go through `undoable("…", "settings.set", …)`, so Ctrl+Z undoes them.

**Tech Stack:** React 19 + TypeScript, zustand, @tanstack/react-query, vitest (jsdom); Tauri back end unchanged.

**Spec:** docs/superpowers/specs/2026-11-30-customizable-toolbars-design.md

## Global Constraints

- Default layout of each toolbar = exactly today's (1.24.17) buttons, order, text, tooltips, pressed / disabled behaviour.
- Settings keys: `toolbar.mail`, `toolbar.calendar`, `toolbar.contacts`, `toolbar.tasks`. Unset (null) = built-in default. Value = `LayoutEntry[]`.
- Separator entry id: `"sep"`.
- Undo labels: `Remove Toolbar Button`, `Rename Toolbar Button`, `Change Toolbar Button`, `Customize Toolbar`, `Reset Toolbar`.
- Right-click on a button: `Rename…`, `Icon Only`, `Icon and Text`, ─, `Remove`, ─, `Customize Toolbar…`, `Reset Toolbar`. On empty space / a separator: `Customize Toolbar…`, `Reset Toolbar`. (Remove is also offered on a separator.)
- Rename is not offered for a widget; Icon Only / Icon and Text not for a widget or a command without an icon.
- Tooltip is always the command's own (today's `title ?? label`), never the custom name.
- Not touched: Archive toolbar, Address Book window, item windows.
- Code style: Prettier (`npm run format:check`), ESLint clean, `npm run typecheck`.

## Review Focus

1. **Right-click on a greyed-out button** (Reply with nothing selected): Chromium may not dispatch mouse events to a disabled `<button>`. Expect the button's menu anyway. Pinned in Task 2 (hit-test by slot rectangles) and checked live in Task 4.
2. **A saved layout from an older/newer version** (unknown id, duplicate id, garbage value): toolbar still draws, unknown skipped. Pinned in Task 1 tests.
3. **Everything removed**: an empty toolbar keeps its height and still opens Customize / Reset on right-click. Pinned in Task 2 test.
4. **Customize OK with a layout equal to the default** saves `null` (so later versions' defaults still apply), and OK with no change saves nothing (no empty Undo step). Pinned in Task 3 test.
5. **Two main windows open** (Open in New Window): a change in one shows in the other via `settings.changed`. Checked live in Task 8.

---

### Task 1: Layout model (pure functions)

**Files:**
- Create: `src/ui/customToolbar/layout.ts`
- Test: `src/ui/customToolbar/layout.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type ToolbarId = "mail" | "calendar" | "contacts" | "tasks";
  export const SEPARATOR = "sep";
  export type Display = "icon" | "both";
  export interface LayoutEntry { id: string; name?: string; display?: Display }
  export interface ToolbarCommand {
    id: string;            // "mail.forward"
    name: string;          // list name and default text, e.g. "Forward"
    icon?: string;
    iconOnly?: boolean;    // default display is icon only (today's text-less buttons)
    widget?: boolean;      // draws its own content: no Rename / display choice
    render: (label: string | undefined) => ReactNode; // label undefined = icon only
  }
  export function resolveLayout(saved: unknown, defaults: string[], known: ReadonlySet<string>): LayoutEntry[];
  export function shownLabel(e: LayoutEntry, c: ToolbarCommand): string | undefined;
  export function entryName(e: LayoutEntry, c: ToolbarCommand): string; // e.name || c.name
  export function canRename(c: ToolbarCommand): boolean;        // !c.widget
  export function canChangeDisplay(c: ToolbarCommand): boolean; // !c.widget && !!c.icon
  export function availableCommands(layout: LayoutEntry[], commands: ToolbarCommand[]): ToolbarCommand[]; // not on layout, A–Z by name
  export function isDefault(layout: LayoutEntry[], defaults: string[]): boolean; // same ids, no name/display
  export function sameLayout(a: LayoutEntry[], b: LayoutEntry[]): boolean;
  ```

- [ ] **Step 1: Write the failing tests** in `layout.test.ts`:
  - `resolveLayout(null, ["a","sep","b"], known{a,b})` → `[{id:"a"},{id:"sep"},{id:"b"}]`; same for `undefined`, `"x"`, `{}`.
  - `resolveLayout([{id:"b"},{id:"zz"},{id:"a",name:"A!",display:"icon"},{id:"b"},5,{id:"sep"},{id:"sep"}], …)` → `[{id:"b"},{id:"a",name:"A!",display:"icon"},{id:"sep"},{id:"sep"}]` (unknown and duplicate non-separator ids and non-objects dropped; separators may repeat).
  - `resolveLayout([{id:"a",name:"",display:"big"}], …)` → `[{id:"a"}]`.
  - `resolveLayout([], …)` → `[]` (an emptied toolbar stays empty).
  - `shownLabel`: `{id}` with `iconOnly` cmd → `undefined`; with `display:"both"` → `"Forward"`; with `name:"Fwd", display:"both"` → `"Fwd"`; cmd without icon and `display:"icon"` → its name; widget → its name.
  - `availableCommands` excludes ids on the layout and sorts A–Z by name.
  - `isDefault([{id:"a"},{id:"sep"}], ["a","sep"])` true; with `name` set → false; `sameLayout` compares id, name, display in order.
- [ ] **Step 2:** Run `npx vitest run src/ui/customToolbar/layout.test.ts` — expect FAIL (module not found).
- [ ] **Step 3:** Implement `layout.ts` (types above; `resolveLayout` keeps only `name` that is a non-empty string and `display` of `"icon"|"both"`).
- [ ] **Step 4:** Run the test — expect PASS.
- [ ] **Step 5:** Commit `Toolbar layouts: model for a saved toolbar layout (unknown and duplicate buttons skipped)`.

### Task 2: CustomToolbar — drawing, saving, right-click, Rename

**Files:**
- Create: `src/ui/customToolbar/store.ts`, `src/ui/customToolbar/CustomToolbar.tsx`, `src/ui/customToolbar/RenameDialog.tsx`
- Modify: `src/ui/ui.css` (slot + empty-toolbar height), `src/ui/index.ts` (exports)
- Test: `src/ui/customToolbar/CustomToolbar.test.tsx`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  ```ts
  // store.ts
  export const toolbarKey = (id: ToolbarId) => `toolbar.${id}`;
  export function useSavedLayout(id: ToolbarId): unknown; // useQuery ["settings", key] → rpc("settings.get",{key})
  export async function saveLayout(id: ToolbarId, layout: LayoutEntry[] | null, undoLabel: string): Promise<void>;
  //   optimistic queryClient.setQueryData(["settings", key], layout) then
  //   undoable(undoLabel, "settings.set", { key, value: layout }); on error: invalidate + errorBox
  // CustomToolbar.tsx
  export function CustomToolbar(p: { id: ToolbarId; title: string; commands: ToolbarCommand[]; defaults: string[] }): JSX.Element;
  //   title: module name for the dialog ("Mail")
  export function buttonMenu(entry: LayoutEntry, cmd: ToolbarCommand | null, a: MenuActions): MenuItem[];
  export interface MenuActions { rename(): void; setDisplay(d: Display): void; remove(): void; customize(): void; reset(): void; isCustomized: boolean }
  // ui/index.ts re-exports CustomToolbar, SEPARATOR and the types from layout.ts
  ```

- [ ] **Step 1: Write the failing tests** (pattern: src/ui/menu.test.tsx; mock `../../api/rpc`, `../../api/undo`, and wrap in a `QueryClientProvider` with a fresh client, or mock `./store`):
  - three fake commands `x.a` (icon, iconOnly), `x.b` (icon, label), `x.w` (widget); defaults `["x.a","sep","x.b","x.w"]`; saved `null` → toolbar has 4 `[data-tb-index]` slots, `x.a` rendered with label `undefined`, `x.b` with `"B"`.
  - saved `[{id:"x.b",name:"Bee"},{id:"x.a",display:"both"}]` → renders b with "Bee", a with "A", in that order.
  - `buttonMenu` labels for `x.b`: `["Rename…","Icon Only","Icon and Text","Remove","Customize Toolbar…","Reset Toolbar"]` (separators aside), `Icon and Text` checked; for `x.w`: no Rename / Icon items; for a separator (`cmd` null): `["Remove","Customize Toolbar…","Reset Toolbar"]`; `Reset Toolbar` disabled when `isCustomized` is false.
  - Remove on `x.b` with saved null → `saveLayout("mail-like id", [{id:"x.a"},{id:"sep"},{id:"x.w"}], "Remove Toolbar Button")`.
  - Reset → `saveLayout(id, null, "Reset Toolbar")`.
  - saved `[]` → toolbar element still present with class `cm-tb-custom`; a `contextmenu` on it opens a menu with `Customize Toolbar…`.
- [ ] **Step 2:** Run `npx vitest run src/ui/customToolbar` — expect FAIL.
- [ ] **Step 3:** Implement.
  - Each entry is wrapped in `<span className="cm-tb-slot" data-tb-index={i}>` (CSS: `display:inline-flex; align-items:center;` no margin/padding — must not move anything); separators render `<TbSep />`.
  - `<Toolbar className="cm-tb-custom">` gets `onContextMenu`: find the slot by `(e.target as Element).closest("[data-tb-index]")`, else by the slot whose `getBoundingClientRect()` contains `clientX/clientY` (covers disabled buttons); none → empty-space menu. `e.preventDefault()` and `showMenu(e.clientX, e.clientY, …)`.
  - `.cm-tb-custom` gets a `min-height` equal to a normal toolbar row so an empty one stays clickable.
  - Rename: `RenameDialog` (a `Dialog` titled `Rename Button`, label `Name:`, a text box with the current `entryName`, OK / Cancel; Enter = OK, Esc = Cancel), rendered by CustomToolbar from local state. OK with text equal to the command's own name or empty → entry without `name`. Saves with `Rename Toolbar Button`.
  - Icon Only / Icon and Text → set `display` on the entry, `Change Toolbar Button`.
  - Every save starts from the resolved layout (so the first change of an untouched toolbar saves the whole list).
- [ ] **Step 4:** Run the tests — expect PASS. `npm run typecheck`.
- [ ] **Step 5:** Commit `Toolbar layouts: CustomToolbar draws a saved layout; right-click Rename, Icon Only / Icon and Text, Remove, Reset (undoable)`.

### Task 3: Customize Toolbar window

**Files:**
- Create: `src/ui/customToolbar/CustomizeDialog.tsx`
- Modify: `src/ui/customToolbar/CustomToolbar.tsx` (open it from the menu), `src/ui/ui.css`
- Test: `src/ui/customToolbar/CustomizeDialog.test.tsx`

**Interfaces:**
- Consumes: Task 1 (`availableCommands`, `entryName`, `canRename`, `canChangeDisplay`, `isDefault`, `sameLayout`).
- Produces:
  ```ts
  export function CustomizeDialog(p: {
    title: string;              // "Customize Toolbar — Mail"
    commands: ToolbarCommand[];
    layout: LayoutEntry[];      // resolved current layout
    defaults: string[];
    onOk(layout: LayoutEntry[]): void;
    onCancel(): void;
  }): JSX.Element;
  ```
  CustomToolbar's OK handler: `sameLayout(new, current)` → nothing; `isDefault(new, defaults)` → `saveLayout(id, null, "Customize Toolbar")`; else `saveLayout(id, new, "Customize Toolbar")`.

- [ ] **Step 1: Write the failing tests** (fake commands as in Task 2):
  - Available list = `Separator` first, then commands not on the toolbar A–Z; each row shows its icon (when it has one) and name.
  - select `x.c` in Available, click `Add >` → it is inserted after the selected Toolbar row (or at the end when none selected) and becomes selected; Available no longer lists it. `Separator` can be added twice.
  - select a Toolbar row, `Move Up` / `Move Down` reorder; disabled at the ends; `< Remove` returns a command to Available (a separator just disappears).
  - with `x.b` selected: Name box shows `entryName`; typing `Bee` then OK → `onOk` gets `name:"Bee"`; Name box and Show radios are disabled for a widget / separator; Show radios disabled for a command without an icon.
  - `Reset` fills Toolbar with `defaults` (no names/displays); OK → `onOk([{id:"x.a"},{id:"sep"},…])`.
  - `Cancel` → `onCancel`, `onOk` not called.
  - double-click on an Available row adds it; on a Toolbar row removes it.
- [ ] **Step 2:** Run — expect FAIL.
- [ ] **Step 3:** Implement with the existing `Dialog` (width ~560): two bordered lists (like `.cm-mail-picker`), buttons `Add >`, `< Remove`, `Move Up`, `Move Down` between them; below: `Name:` text box and `Show: ( ) Icon only ( ) Icon and text`; footer: `Reset` on the left, `OK` / `Cancel` on the right. Toolbar rows show icon + `entryName` (separators as `──────`).
- [ ] **Step 4:** Run — expect PASS; `npm run typecheck`.
- [ ] **Step 5:** Commit `Toolbar layouts: Customize Toolbar window (Add, Remove, Move Up/Down, Name, Icon only / Icon and text, Reset)`.

### Task 4: Mail toolbar from commands

**Files:**
- Create: `src/modules/mail/toolbar.tsx`
- Modify: `src/modules/mail/index.tsx` (MailToolbar → `<CustomToolbar id="mail" title="Mail" commands={useMailToolbarCommands()} defaults={MAIL_TOOLBAR} />`; move today's toolbar code out)

**Interfaces:**
- Consumes: Tasks 1–3 via `../../ui`.
- Produces: `export const MAIL_TOOLBAR: string[]`, `export function useMailToolbarCommands(): ToolbarCommand[]`.

Default (today, in order): `mail.new` (split, icon new-mail, iconOnly, name "New"), `mail.mailMerge`, sep, `mail.print` (iconOnly), `mail.move` (dropdown, iconOnly, name "Move to Folder"), `mail.delete` (iconOnly), `mail.archive` (iconOnly), sep, `mail.forward` (iconOnly), `mail.reply` (iconOnly), `mail.replyAi`, `mail.scheduleAi`, sep, `mail.saveAttachments`, `mail.savePdf`, sep, `mail.addressBook` (iconOnly), `mail.followUp` (dropdown, iconOnly, name "Follow Up"), sep, `mail.sendReceive` (split).

Extras (same handlers as the Actions / Edit menus and the message right-click menu in src/modules/mail/actions.tsx): `mail.replyAll` "Reply to All", `mail.markRead` "Mark as Read", `mail.markUnread` "Mark as Unread", `mail.markAllRead` "Mark All as Read", `mail.junk` "Junk E-mail" (dropdown, `junkMenu`), `mail.copyToFolder` "Copy to Folder…", `mail.createRule` "Create Rule…", `mail.findRelated` "Find Related Messages", `mail.fromSender` "Messages from Sender", `mail.messageOptions` "Message Options…", `mail.find` "Instant Search" (icon find, dispatches `cm-focus-search`), `mail.findContact` "Find a Contact" (widget: the old box from commit 8b566c3's `AddressBox` without its Address Book button; CSS `.cm-mail-addrbox` from that commit).

Each command's `render(label)` passes `title` = today's `title ?? label` explicitly, so a renamed button keeps its tooltip.

- [ ] **Step 1: Baseline.** Before changing any module, start the dev app (`node scripts/dev.mjs --slot 0`, demo accounts) and save screenshots of the toolbar row (`.cm-toolbar-row`, element screenshot via scripts/cdp.mjs) for Mail (a message selected), Calendar, Contacts and Tasks to the scratchpad: `base-mail.png`, `base-calendar.png`, `base-contacts.png`, `base-tasks.png` (images, not HTML: the new slot wrappers change the markup but must not change the pixels).
- [ ] **Step 2:** Implement `toolbar.tsx` and wire it in.
- [ ] **Step 3:** `npm run typecheck`, `npx eslint src/modules/mail src/ui`, `npx vitest run src/modules/mail src/ui`.
- [ ] **Step 4: Live check (Mail):** screenshot again with the same selection; compare with `base-mail.png` pixel by pixel (PIL `ImageChops.difference(...).getbbox()` is `None`). Then over CDP: right-click Forward → menu shows the Global Constraints items; right-click Reply with no message selected (disabled) → its menu opens (Review Focus 1; if not, add `.cm-tb-custom .cm-tb-btn:disabled{pointer-events:none}` so the rect hit-test gets the event, and re-check); Icon and Text on Forward shows "Forward"; Ctrl+Z puts it back; Remove all via Customize → empty toolbar still right-clickable; Reset Toolbar restores the baseline image.
- [ ] **Step 5:** Commit `Mail toolbar from customizable commands (default unchanged); extra commands: Reply to All, Mark Read/Unread, Junk, Create Rule, Instant Search, Find a Contact…`.

### Task 5: Calendar toolbar

**Files:** Create `src/modules/calendar/toolbar.tsx`; modify `src/modules/calendar/index.tsx` (ModToolbar → CustomToolbar id "calendar", title "Calendar").

Default: `calendar.new` (split, label "New"), sep, `calendar.print` (iconOnly), `calendar.delete` (iconOnly), sep, `calendar.today`, sep, `calendar.day`, `calendar.week`, `calendar.month`, `calendar.overlay` (no icon), sep, `calendar.categorize` (dropdown), `calendar.showOnly` (widget: the existing `ShowOnlyButton`), `calendar.cleanUp`, sep, `calendar.addressBook` (iconOnly).

Extras (from the Calendar View / Actions menus in the same file): `calendar.newAllDay` "New All Day Event", `calendar.workWeek` "Work Week", `calendar.previous` "Previous", `calendar.next` "Next", `calendar.goToDate` "Go to Date…", `calendar.sendReceive` "Send/Receive", `calendar.find` "Instant Search". Pressed state for Day / Week / Work Week / Month as today's buttons compute it.

- [ ] **Step 1:** Implement and wire.
- [ ] **Step 2:** typecheck / eslint / vitest as in Task 4.
- [ ] **Step 3:** Live: compare with `base-calendar.png` (identical); Show Only still opens its menu and its label still changes; right-click Today works.
- [ ] **Step 4:** Commit `Calendar toolbar from customizable commands (default unchanged)`.

### Task 6: Contacts toolbar

**Files:** Create `src/modules/contacts/toolbar.tsx`; modify `src/modules/contacts/index.tsx`.

Default: `contacts.new` (split, label "New"), sep, `contacts.print` (iconOnly), `contacts.move` (dropdown, iconOnly), `contacts.delete` (iconOnly), sep, `contacts.sendReceive`, sep, `contacts.findContact` (widget: existing `FindContactBox`), `contacts.addressBook` (iconOnly).

Extras: the Contacts Actions-menu commands that act on the selection (builder picks from `src/modules/contacts/index.tsx` menus; skip anything that opens a submenu of settings) plus `contacts.find` "Instant Search".

- [ ] **Step 1–4:** as Task 5, comparing with `base-contacts.png`. Commit `Contacts toolbar from customizable commands (default unchanged)`.

### Task 7: Tasks toolbar

**Files:** Create `src/modules/tasks/toolbar.tsx`; modify `src/modules/tasks/index.tsx`.

Default: `tasks.new` (split, label "New"), `tasks.print` (iconOnly), `tasks.move` (dropdown, iconOnly), `tasks.delete` (iconOnly), sep, `tasks.markComplete`, `tasks.followUp` (dropdown, label "Follow Up"), `tasks.categorize` (dropdown, iconOnly), sep, `tasks.sendReceive`, `tasks.find` (label "Search"), `tasks.addressBook` (iconOnly).

Extras: the Tasks Edit / Actions-menu commands that act on the selection (e.g. Mark Incomplete), builder's pick from that file.

- [ ] **Step 1–4:** as Task 5, comparing with `base-tasks.png`. Commit `Tasks toolbar from customizable commands (default unchanged)`.

### Task 8: Finish

**Files:** Modify `CHANGELOG.md` (`## Unreleased` entry: right-click any main toolbar › Customize Toolbar…, Rename / Icon Only / Remove, Reset, Ctrl+Z).

- [ ] **Step 1:** Live: Open in New Window, customize Mail in one window → the other updates (Review Focus 5). Restart the dev app → layout kept.
- [ ] **Step 2:** `npm run check` (typecheck, lint incl. clippy, format, all tests) — all pass.
- [ ] **Step 3:** Commit the changelog: `Changelog: customizable toolbars`.
