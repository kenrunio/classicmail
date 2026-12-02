// An archived message (or an opened .eml file, `kind` "eml") in the Reading Pane / message window:
// the mail reader's look, read-only.
import { useEffect, useState } from "react";
import { useRpc } from "../../api/query";
import type { ArchiveAttachment, ArchiveMessageView } from "../../api/archive";
import { Icon, contextMenu, showMenu, type MenuItem } from "../../ui";
import { MessageBody } from "../mail/MessageBody";
import { markPainted } from "../../api/windows";
import { fullDate, sizeText } from "../mail/format";
import { AddressTokens } from "../mail/AddressTokens";
import { FileIcon } from "../mail/icons";
import { dragOut, prepareDragOut } from "../mail/actions";
import { attachmentTitle, openArchiveAttachment, saveAllArchiveAttachments, saveArchiveAttachment, type ReadOnlyKind } from "./actions";

export function useArchiveMessage(id: number | null, allowRemote: boolean, kind: ReadOnlyKind = "archive") {
  return useRpc<ArchiveMessageView>(
    [kind, "message", id, allowRemote],
    `${kind}.getMessage`,
    { id, allowRemote },
    { enabled: id !== null && id > 0, staleTime: 60_000, retry: false },
  );
}

export function ArchiveReader({ id, compact, kind = "archive" }: { id: number; compact?: boolean; kind?: ReadOnlyKind }) {
  // "download pictures" for this message only (a state reset in an effect would first fetch the
  // next message with pictures allowed)
  const [allowedId, setAllowedId] = useState<number | null>(null);
  const allow = allowedId === id;
  const q = useArchiveMessage(id, allow, kind);
  const m = q.data;
  useEffect(() => {
    if (q.isError) markPainted();
  }, [q.isError]);
  if (q.isError) return <div className="cm-mail-rp-empty">{(q.error as Error).message}</div>;
  if (!m) return <div className="cm-mail-rp-empty">{q.isFetching ? "Loading…" : ""}</div>;
  return (
    <div className={`cm-mail-reader${compact ? " compact" : ""}`} data-zoom>
      <ArchiveHeader m={m} kind={kind} onDownload={() => setAllowedId(id)} />
      <MessageBody html={m.html} plain={m.isPlain} allowRemote={allow || (m.hasRemote && !m.remoteBlocked)} />
    </div>
  );
}

function ArchiveHeader({ m, kind, onDownload }: { m: ArchiveMessageView; kind: ReadOnlyKind; onDownload: () => void }) {
  const bars: { icon: string; text: React.ReactNode; onClick?: () => void; key: string }[] = [];
  if (m.importance === 2) bars.push({ key: "imp", icon: "importance-high", text: "This message was sent with High importance." });
  if (m.importance === 0) bars.push({ key: "low", icon: "importance-low", text: "This message was sent with Low importance." });
  if (m.lastVerb === "forwarded") bars.push({ key: "verb", icon: "mail-forwarded", text: "You forwarded this message." });
  else if (m.lastVerb) bars.push({ key: "verb", icon: "mail-replied", text: "You replied to this message." });
  if (m.flagStatus === "flagged") bars.push({ key: "flag", icon: "flag", text: "Follow up." });
  if (m.flagStatus === "complete") bars.push({ key: "done", icon: "flag-complete", text: "Completed." });
  if (m.remoteBlocked)
    bars.push({
      key: "pics",
      icon: "info",
      text: "Click here to download pictures. To help protect your privacy, ClassicMail prevented automatic download of some pictures in this message.",
      onClick: onDownload,
    });
  if (m.bodySource === "unreadable") bars.push({ key: "err", icon: "warning", text: "The contents of this item could not be read from the archive." });
  const atts = m.attachments.filter((a) => !a.isInline);
  return (
    <div className="cm-mail-rp-header">
      <div className="cm-mail-rp-subject" dir="auto">
        {m.subject || "(no subject)"}
      </div>
      <div className="cm-mail-rp-from">
        <AddressTokens list={[{ name: m.fromName, email: m.fromEmail }]} showEmail />
      </div>
      {bars.map((b) => (
        <div key={b.key} className={`cm-mail-infobar${b.onClick ? " clickable" : ""}`} onClick={b.onClick}>
          <Icon name={b.icon} size={14} />
          <span>{b.text}</span>
        </div>
      ))}
      <table className="cm-mail-rp-fields">
        <tbody>
          <tr>
            <td>Sent:</td>
            <td>{fullDate(m.sentAt ?? m.receivedAt)}</td>
          </tr>
          <tr>
            <td>To:</td>
            <td className="cm-ellipsis">
              <AddressTokens list={m.to} />
            </td>
          </tr>
          {m.cc.length > 0 && (
            <tr>
              <td>Cc:</td>
              <td className="cm-ellipsis">
                <AddressTokens list={m.cc} />
              </td>
            </tr>
          )}
          {m.bcc.length > 0 && (
            <tr>
              <td>Bcc:</td>
              <td className="cm-ellipsis">
                <AddressTokens list={m.bcc} />
              </td>
            </tr>
          )}
        </tbody>
      </table>
      {atts.length > 0 && <AttachmentStrip messageId={m.id} kind={kind} atts={atts} />}
    </div>
  );
}

function AttachmentStrip({ messageId, kind, atts }: { messageId: number; kind: ReadOnlyKind; atts: ArchiveAttachment[] }) {
  const [sel, setSel] = useState<number | null>(null);
  // dragging a file out works for archived items (src-tauri/src/mail/drag_out.rs), not .eml files
  const drag = kind === "archive";
  const menu = (a: ArchiveAttachment): MenuItem[] => [
    { label: "Open", bold: true, onClick: () => openArchiveAttachment(messageId, a, false, kind) },
    { label: "Open With…", onClick: () => openArchiveAttachment(messageId, a, true, kind) },
    { label: "Save As…", icon: "save", onClick: () => saveArchiveAttachment(messageId, a, kind) },
    { label: "Save All Attachments…", onClick: () => saveAllArchiveAttachments(messageId, kind) },
  ];
  return (
    <div className="cm-mail-atts">
      <span className="cm-mail-att message">
        <Icon name="mail" size={14} />
        Message
      </span>
      {atts.map((a) => (
        <span
          key={a.index}
          className={`cm-mail-att${sel === a.index ? " selected" : ""}`}
          title={attachmentTitle(a)}
          onMouseDown={() => {
            setSel(a.index);
            if (drag) prepareDragOut({ archiveId: messageId, index: a.index });
          }}
          onDoubleClick={() => openArchiveAttachment(messageId, a, false, kind)}
          draggable={drag}
          onDragStart={drag ? (e) => dragOut(e, { archiveId: messageId, index: a.index }) : undefined}
          onContextMenu={(e) => {
            setSel(a.index);
            contextMenu(menu(a))(e);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") openArchiveAttachment(messageId, a, false, kind);
            if (e.key === "ContextMenu") {
              const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
              showMenu(r.left, r.bottom, menu(a));
            }
          }}
        >
          <FileIcon name={a.filename} mime={a.mimeType} />
          <span dir="auto">{a.filename}</span>
          <span className="cm-muted">({sizeText(a.size)})</span>
        </span>
      ))}
    </div>
  );
}
