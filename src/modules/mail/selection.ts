// The main window's mail selection as the toolbar and the Edit / Actions menus act on it.
import { queryClient } from "../../api/query";
import type { Mailbox } from "../../api/mail";
import { findFolder } from "./folders";
import { useMailSel, useMailUi } from "./store";

/** The selected messages (all of a selected conversation's). */
export const sel = () => useMailSel.getState().selected.filter((x) => x > 0);

/** The message of a single selected row (a conversation row: its newest message). */
export const focused = () => {
  const s = useMailSel.getState();
  return s.focused && s.focused > 0 && s.keys.length === 1 ? s.focused : null;
};

/** The folder shown, when it is a real folder (not a search or an archive). */
export function currentFolder() {
  const f = useMailUi.getState().folder;
  if (f?.kind !== "folder") return null;
  return findFolder(queryClient.getQueryData<Mailbox[]>(["mail", "folders"]), f.id)?.folder ?? null;
}
