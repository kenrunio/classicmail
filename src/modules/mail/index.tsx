// Mail module: Navigation Pane folders, message list + Reading Pane, Standard toolbar commands
// and the Edit / View / Actions menus.
import type { ModuleDef, ModuleMenus } from "../../shell/types";
import { CustomToolbar, type MenuItem } from "../../ui";
import { NavPane } from "./NavPane";
import { MailView, selectedRows } from "./MailView";
import { DEFAULT_ARRANGE, conversationsOn, folderKey, useMailSel, useMailUi } from "./store";
import { arrangeMenu, conversationsMenuItem, layoutMenu } from "./MessageList";
import { archiveItems, compose, replyWithAi, scheduleWithAi, deleteItems, findFromSender, followUpMenu, junkMenu, markAllRead, markRead, moveToFolder } from "./actions";
import { useMailboxes } from "./folders";
import { currentFolder, focused, sel } from "./selection";
import { MAIL_TOOLBAR, useMailToolbarCommands } from "./toolbar";
import { ArchiveToolbar, archiveMenus } from "../archive/toolbar";
import "./mail.css";

/** The Standard toolbar: mail commands, or the read-only set while an archive folder is shown. */
function ModToolbar() {
  const inArchive = useMailUi((u) => u.folder?.kind === "archive");
  return inArchive ? <ArchiveToolbar /> : <MailToolbar />;
}

function MailToolbar() {
  return <CustomToolbar id="mail" title="Mail" commands={useMailToolbarCommands()} defaults={MAIL_TOOLBAR} />;
}

function useMenus(): ModuleMenus {
  const m = useMailMenus();
  const inArchive = useMailUi((u) => u.folder?.kind === "archive");
  // archives: no Show as Conversations, nothing that changes items
  return inArchive ? archiveMenus(m.view?.filter((i) => !("label" in i) || i.label !== "Show as Conversations")) : m;
}

function useMailMenus(): ModuleMenus {
  // subscribe so menus reflect the selection / arrangement
  useMailSel((s) => s.selected);
  useMailSel((s) => s.keys);
  const key = useMailUi((u) => folderKey(u.folder));
  const arr = useMailUi((u) => u.arrangements[key]) ?? DEFAULT_ARRANGE;
  // the conversations check mark (read from the store when the menu is built)
  useMailUi((u) => conversationsOn(u, key));
  useMailboxes();
  const any = () => sel().length > 0;
  const edit: MenuItem[] = [
    { label: "Cut", icon: "cut", shortcut: "Ctrl+X", onClick: () => document.execCommand("cut") },
    { label: "Copy", icon: "copy", shortcut: "Ctrl+C", onClick: () => document.execCommand("copy") },
    { label: "Paste", icon: "paste", shortcut: "Ctrl+V", onClick: () => document.execCommand("paste") },
    { type: "separator" },
    { label: "Archive", icon: "archive", shortcut: "Backspace", disabled: !any(), onClick: () => archiveItems(sel()) },
    { label: "Delete", icon: "delete", shortcut: "Ctrl+D", disabled: !any(), onClick: () => deleteItems(sel()) },
    { label: "Move to Folder…", icon: "move", shortcut: "Ctrl+Shift+V", disabled: !any(), onClick: () => moveToFolder(sel()) },
    { label: "Copy to Folder…", disabled: !any(), onClick: () => moveToFolder(sel(), true) },
    { type: "separator" },
    { label: "Mark as Read", icon: "mark-read", shortcut: "Ctrl+Q", disabled: !any(), onClick: () => markRead(sel(), true) },
    { label: "Mark as Unread", icon: "mark-unread", shortcut: "Ctrl+U", disabled: !any(), onClick: () => markRead(sel(), false) },
    {
      label: "Mark All as Read",
      disabled: !currentFolder(),
      onClick: () => {
        const f = currentFolder();
        if (f) markAllRead(f);
      },
    },
    { type: "separator" },
    {
      label: "Select All",
      shortcut: "Ctrl+A",
      onClick: () => {
        const l = document.querySelector(".cm-mail-list") as HTMLElement | null;
        l?.focus();
        l?.dispatchEvent(new KeyboardEvent("keydown", { key: "a", ctrlKey: true, bubbles: true }));
      },
    },
  ];
  const view: MenuItem[] = [
    { label: "Arrange By", icon: "sort", submenu: arrangeMenu(arr, (p) => useMailUi.getState().setArrange(key, p)) },
    conversationsMenuItem(),
    { label: "Message List", submenu: layoutMenu() },
  ];
  const one = () => focused();
  const actions: MenuItem[] = [
    { label: "New Mail Message", icon: "new-mail", shortcut: "Ctrl+N", onClick: () => compose("new") },
    { type: "separator" },
    { label: "Reply", icon: "reply", shortcut: "Ctrl+R", disabled: !one(), onClick: () => one() && compose("replyAll", one()!) },
    { label: "Reply to All", icon: "reply-all", shortcut: "Ctrl+Shift+R", disabled: !one(), onClick: () => one() && compose("replyAll", one()!) },
    { label: "Reply with AI", icon: "reply-ai", disabled: !one(), onClick: () => one() && replyWithAi(one()!) },
    { label: "Schedule with AI", icon: "schedule-ai", disabled: !one(), onClick: () => one() && scheduleWithAi(one()!) },
    { label: "Forward", icon: "forward", shortcut: "Ctrl+F", disabled: !one(), onClick: () => one() && compose("forward", one()!) },
    { type: "separator" },
    { label: "Follow Up", icon: "flag", disabled: !any(), submenu: followUpMenu(sel) },
    { label: "Junk E-mail", icon: "junk", disabled: !any(), submenu: junkMenu(sel, () => selectedRows()[0]?.fromEmail) },
    {
      label: "Find All",
      icon: "find",
      disabled: !one(),
      submenu: [{ label: "Messages from Sender…", onClick: () => selectedRows()[0] && findFromSender(selectedRows()[0].fromEmail) }],
    },
  ];
  return { edit, view, actions };
}

export const mailModule: ModuleDef = {
  id: "mail",
  label: "Mail",
  icon: "mail",
  NavPane,
  View: MailView,
  Toolbar: ModToolbar,
  useMenus,
  newItem: () => compose("new"),
};
