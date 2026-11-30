// The Mail toolbar's commands (customizable: right-click the toolbar). MAIL_TOOLBAR is the built-in
// layout, button for button the toolbar of 1.24.17; the rest can be added from Customize Toolbar.
import { newItemMenu } from "../../shell/newItems";
import { rpc } from "../../api/rpc";
import { openWindow } from "../../api/windows";
import { SEPARATOR as S, TbButton, TbDropdown, TbSplit, type MenuItem, type ToolbarCommand } from "../../ui";
import { useAccounts } from "./useAccounts";
import { selectedRows } from "./MailView";
import { useMailSel } from "./store";
import { currentFolder, focused, sel } from "./selection";
import {
  archiveItems,
  compose,
  createRule,
  deleteItems,
  findFromSender,
  findRelated,
  followUpMenu,
  junkMenu,
  markAllRead,
  markRead,
  moveToFolder,
  printMessage,
  replyWithAi,
  saveAsPdf,
  saveAttachmentsOf,
  scheduleWithAi,
} from "./actions";
import { messageOptionsDialog } from "./dialogs";
import { startMailMerge } from "./merge";
import { useAiSettings } from "../ai/useTranslation";

export const MAIL_TOOLBAR: string[] = [
  "mail.new",
  "mail.mailMerge",
  S,
  "mail.print",
  "mail.move",
  "mail.delete",
  "mail.archive",
  S,
  "mail.forward",
  "mail.reply",
  "mail.replyAi",
  "mail.scheduleAi",
  S,
  "mail.saveAttachments",
  "mail.savePdf",
  S,
  "mail.addressBook",
  "mail.followUp",
  S,
  "mail.sendReceive",
];

const openAddressBook = () => openWindow("address-book", {}, { label: "address-book", title: "Address Book" });
/** the single selected row (Find Related, Messages from Sender, Message Options) */
const oneRow = () => (useMailSel.getState().keys.length === 1 ? selectedRows()[0] : undefined);

/** "Type a contact to find": Enter opens the Address Book on it. */
function FindContactBox() {
  return (
    <span className="cm-mail-addrbox">
      <input
        className="cm-input"
        placeholder="Type a contact to find"
        title="Find a Contact"
        onKeyDown={(e) => {
          if (e.key === "Enter" && e.currentTarget.value.trim()) {
            openWindow("address-book", { query: e.currentTarget.value.trim() }, { label: "address-book", title: "Address Book" });
            e.currentTarget.value = "";
          }
        }}
      />
    </span>
  );
}

export function useMailToolbarCommands(): ToolbarCommand[] {
  const s = useMailSel();
  const accounts = useAccounts();
  const one = s.keys.length === 1 && !!s.focused && s.focused > 0;
  const any = s.selected.some((x) => x > 0);
  const aiReady = !!useAiSettings().data?.configured;
  const aiTip = (t: string) => (aiReady ? t : "Set up AI in Tools › Options › AI");
  const withFocused = (f: (id: number) => unknown) => () => {
    const id = focused();
    if (id) f(id);
  };
  const button = (id: string, name: string, icon: string | undefined, title: string, onClick: () => unknown, disabled = false, iconOnly = false): ToolbarCommand => ({
    id,
    name,
    icon,
    iconOnly,
    render: (label) => <TbButton icon={icon} label={label} title={title} disabled={disabled} onClick={() => void onClick()} />,
  });
  const dropdown = (id: string, name: string, icon: string, title: string, menu: () => MenuItem[], disabled: boolean, iconOnly = false): ToolbarCommand => ({
    id,
    name,
    icon,
    iconOnly,
    render: (label) => <TbDropdown icon={icon} label={label} title={title} disabled={disabled} menu={menu} />,
  });

  return [
    {
      id: "mail.new",
      name: "New",
      icon: "new-mail",
      iconOnly: true,
      render: (label) => <TbSplit icon="new-mail" label={label} title="New Mail Message (Ctrl+N)" menu={newItemMenu} onClick={() => compose("new")} />,
    },
    button("mail.mailMerge", "Mail Merge", "mail-merge", "Mail Merge: one personalised message per row of an Excel or CSV list", () => startMailMerge()),
    button("mail.print", "Print", "print", "Print (Ctrl+P)", withFocused(printMessage), !one, true),
    dropdown(
      "mail.move",
      "Move to Folder",
      "move",
      "Move to Folder",
      () => [
        { label: "Move to Folder…", icon: "move", shortcut: "Ctrl+Shift+V", onClick: () => moveToFolder(sel()) },
        { label: "Copy to Folder…", icon: "copy", onClick: () => moveToFolder(sel(), true) },
      ],
      !any,
      true,
    ),
    button("mail.delete", "Delete", "delete", "Delete (Ctrl+D)", () => deleteItems(sel()), !any, true),
    button("mail.archive", "Archive", "archive", "Archive (Backspace)", () => archiveItems(sel()), !any, true),
    button(
      "mail.forward",
      "Forward",
      "forward",
      "Forward (Ctrl+F)",
      withFocused((id) => compose("forward", id)),
      !one,
      true,
    ),
    button(
      "mail.reply",
      "Reply",
      "reply",
      "Reply to everyone on the message (Ctrl+R) — Reply to One is in the message window",
      withFocused((id) => compose("replyAll", id)),
      !one,
      true,
    ),
    button("mail.replyAi", "Reply with AI", "reply-ai", aiTip("Reply with a short draft written by AI"), withFocused(replyWithAi), !one || !aiReady),
    button(
      "mail.scheduleAi",
      "Schedule with AI",
      "schedule-ai",
      aiTip("Set up a meeting from this email: time, people, call link and notes"),
      withFocused(scheduleWithAi),
      !one || !aiReady,
    ),
    button(
      "mail.saveAttachments",
      "Save Attachments",
      "save-attachments",
      "Save all the message's attachments, in the folder used before for the sender's company",
      withFocused(saveAttachmentsOf),
      !one,
    ),
    button("mail.savePdf", "Save PDF", "save-pdf", "Save the message as a PDF printout, in the folder used before for the sender's company", withFocused(saveAsPdf), !one),
    button("mail.addressBook", "Address Book", "address-book", "Address Book (Ctrl+Shift+B)", openAddressBook, false, true),
    dropdown("mail.followUp", "Follow Up", "flag", "Follow Up", () => followUpMenu(sel), !any, true),
    {
      id: "mail.sendReceive",
      name: "Send/Receive",
      icon: "send-receive",
      render: (label) => (
        <TbSplit
          icon="send-receive"
          label={label}
          title="Send/Receive All Folders (F9)"
          onClick={() => rpc("sync.now", {})}
          menu={() => [
            { label: "Send/Receive All", icon: "send-receive", shortcut: "F9", onClick: () => rpc("sync.now", {}) },
            { type: "separator" },
            ...accounts.map((a) => ({ label: `"${a.email}"`, onClick: () => rpc("sync.now", { accountId: a.id }) }) as MenuItem),
          ]}
        />
      ),
    },
    // ---- not on the toolbar by default (Customize Toolbar › Available commands) ----
    button(
      "mail.replyAll",
      "Reply to All",
      "reply-all",
      "Reply to All (Ctrl+Shift+R)",
      withFocused((id) => compose("replyAll", id)),
      !one,
    ),
    button("mail.markRead", "Mark as Read", "mark-read", "Mark as Read (Ctrl+Q)", () => markRead(sel(), true), !any),
    button("mail.markUnread", "Mark as Unread", "mark-unread", "Mark as Unread (Ctrl+U)", () => markRead(sel(), false), !any),
    button(
      "mail.markAllRead",
      "Mark All as Read",
      undefined,
      "Mark every message in this folder as read",
      () => {
        const f = currentFolder();
        if (f) return markAllRead(f);
      },
      !currentFolder(),
    ),
    dropdown("mail.junk", "Junk E-mail", "junk", "Junk E-mail", () => junkMenu(sel, () => selectedRows()[0]?.fromEmail), !any),
    button("mail.copyToFolder", "Copy to Folder…", "copy", "Copy to Folder", () => moveToFolder(sel(), true), !any),
    button("mail.createRule", "Create Rule…", "rules", "Create a rule from this message", withFocused(createRule), !one),
    button(
      "mail.findRelated",
      "Find Related Messages",
      "find",
      "Find messages with the same subject",
      () => {
        const r = oneRow();
        if (r) findRelated(r.subject);
      },
      !one,
    ),
    button(
      "mail.fromSender",
      "Messages from Sender",
      "find",
      "Find messages from the sender",
      () => {
        const r = oneRow();
        if (r) findFromSender(r.fromEmail);
      },
      !one,
    ),
    button(
      "mail.messageOptions",
      "Message Options…",
      "options",
      "Message Options",
      () => {
        const r = oneRow();
        if (r) messageOptionsDialog(r.id, r.importance);
      },
      !one,
    ),
    button("mail.find", "Find", "find", "Instant Search (Ctrl+E)", () => window.dispatchEvent(new CustomEvent("cm-focus-search"))),
    { id: "mail.findContact", name: "Find a Contact", widget: true, render: () => <FindContactBox /> },
  ];
}
