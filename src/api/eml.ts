// .eml message files opened in ClassicMail (src-tauri/src/eml.rs): read-only, shown like an
// archived item (`ArchiveMessageView`) in a `message` window with `?eml=<id>`.
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { errorForLog, rpc } from "./rpc";
import { openWindow } from "./windows";
import type { ArchiveMessageView } from "./archive";
import type { Prepared } from "./mailCompose";

export interface EmlOpened {
  id: number;
  name: string;
}

export const emlApi = {
  /** files Windows handed us (Explorer double-click, an attached .eml) not yet opened */
  take: () => rpc<EmlOpened[]>("eml.take", {}),
  open: (paths: string[]) => rpc<EmlOpened[]>("eml.open", { paths }),
  get: (id: number, allowRemote = false) => rpc<ArchiveMessageView>("eml.getMessage", { id, allowRemote }),
  headers: (id: number) => rpc<string>("eml.getHeaders", { id }),
  saveAttachment: (id: number, index: number, path: string) => rpc<string>("eml.saveAttachment", { id, index, path }),
  saveAllAttachments: (id: number, dir: string) => rpc<string[]>("eml.saveAllAttachments", { id, dir }),
  openAttachment: (id: number, index: number, confirmed = false, choose = false) => rpc<string>("eml.openAttachment", { id, index, confirmed, choose }),
  prepareCompose: (id: number, mode: "reply" | "replyAll" | "forward", accountId?: number) => rpc<Prepared>("eml.prepareCompose", { id, mode, accountId }),
};

export function openEmlWindow(f: EmlOpened) {
  return openWindow("message", { eml: f.id }, { title: `${f.name} - Message` });
}

/** Main window: open the files waiting in the queue (at start, and on `eml.pending`). */
let taking = false;
export async function openPendingEml() {
  if (taking) return;
  taking = true;
  try {
    for (const f of await emlApi.take()) await openEmlWindow(f);
  } catch (err) {
    rpc("app.log", { level: "error", message: `opening a message file failed: ${errorForLog(err)}` }).catch(() => {});
  } finally {
    taking = false;
  }
}

/** File › Open › Message File… */
export async function openEmlDialog() {
  const picked = await openDialog({
    title: "Open Message File",
    multiple: true,
    directory: false,
    filters: [{ name: "E-mail Messages (*.eml)", extensions: ["eml"] }],
  }).catch(() => null);
  const paths = Array.isArray(picked) ? picked : typeof picked === "string" ? [picked] : [];
  if (!paths.length) return;
  for (const f of await emlApi.open(paths)) await openEmlWindow(f);
}
