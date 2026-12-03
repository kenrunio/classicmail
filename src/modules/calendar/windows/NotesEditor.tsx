// The notes of a calendar item: a small rich-text editor with only the formatting Google Calendar
// shows (bold, italic, underline, links, bulleted and numbered lists). Pasted text keeps that much
// of its formatting and drops the rest. The value is plain text, or Google's HTML when formatted
// (../notesHtml.ts). A pasted table comes in as tab-separated lines, for the notes' table tidy-up.
import { useEffect, useRef } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { editorToNotes, notesToEditorHtml } from "../notesHtml";
import { openLink } from "../links";

export function NotesEditor({
  value,
  onChange,
  readOnly,
  mono,
  onEditor,
  onBlur,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  readOnly: boolean;
  /** the notes hold a fixed-width grid (a tidied table) */
  mono?: boolean;
  /** the editor, for the ribbon's formatting buttons (null when it goes) */
  onEditor?: (e: Editor | null) => void;
  onBlur?: () => void;
  autoFocus?: boolean;
}) {
  // the value last sent out (or taken in): a new value from outside (Video Call, Date & Time,
  // table tidy-up, Undo) replaces the editor's content; its own edits don't
  const last = useRef(value);
  const changeRef = useRef(onChange);
  changeRef.current = onChange;
  const readOnlyRef = useRef(readOnly);
  readOnlyRef.current = readOnly;
  const editorRef = useRef<Editor | null>(null);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: false,
        blockquote: false,
        code: false,
        codeBlock: false,
        horizontalRule: false,
        strike: false,
        link: { openOnClick: false, autolink: true, linkOnPaste: true, HTMLAttributes: { rel: null, target: null, class: "cm-cal-link" } },
      }),
    ],
    content: notesToEditorHtml(value),
    editable: !readOnly,
    autofocus: autoFocus ? "end" : false,
    editorProps: {
      attributes: { class: "cm-cal-notes-editor", spellcheck: "true" },
      // a link opens with a click when the notes can't be edited, else with Ctrl+click (Outlook)
      handleClick: (_view, _pos, event) => {
        const a = (event.target as HTMLElement | null)?.closest?.("a[href]");
        if (!a || !(readOnlyRef.current || event.ctrlKey || event.metaKey)) return false;
        event.preventDefault();
        openLink(a.getAttribute("href") ?? "");
        return true;
      },
      // a table (from Excel, a web page, a document) as tab-separated lines
      handlePaste: (_view, event) => {
        const html = event.clipboardData?.getData("text/html") ?? "";
        const text = (event.clipboardData?.getData("text/plain") ?? "").replace(/\r\n/g, "\n").replace(/\n+$/, "");
        if (!/<table[\s>]/i.test(html) && !/\t[^\n]*\n[^\n]*\t/.test(text)) return false;
        editorRef.current
          ?.chain()
          .focus()
          .insertContent(text.split("\n").map((l) => ({ type: "paragraph", content: l ? [{ type: "text", text: l }] : [] })))
          .run();
        return true;
      },
    },
    onUpdate: ({ editor: e }) => {
      const v = editorToNotes(e.getHTML());
      if (v === last.current) return;
      last.current = v;
      changeRef.current(v);
    },
    onBlur: () => onBlur?.(),
  });
  editorRef.current = editor;

  useEffect(() => {
    if (!editor || value === last.current) return;
    last.current = value;
    editor.commands.setContent(notesToEditorHtml(value), { emitUpdate: false });
  }, [editor, value]);

  useEffect(() => {
    editor?.setEditable(!readOnly, false);
  }, [editor, readOnly]);

  useEffect(() => {
    onEditor?.(editor);
    return () => onEditor?.(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  return <EditorContent editor={editor} className={`cm-cal-notes cm-cal-notes-rich${mono ? " mono" : ""}${readOnly ? " readonly" : ""}`} />;
}
