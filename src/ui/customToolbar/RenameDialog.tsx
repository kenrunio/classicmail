// Right-click a toolbar button › Rename…
import { useState } from "react";
import { Dialog } from "../dialog";

export function RenameDialog({ initial, onDone }: { initial: string; onDone: (name: string | null) => void }) {
  const [v, setV] = useState(initial);
  const ok = () => onDone(v.trim());
  return (
    <Dialog
      title="Rename Button"
      width={320}
      onClose={() => onDone(null)}
      footer={
        <>
          <button className="cm-button default" onClick={ok}>
            OK
          </button>
          <button className="cm-button" onClick={() => onDone(null)}>
            Cancel
          </button>
        </>
      }
    >
      <div className="cm-tbc-rename">
        <label htmlFor="cm-tbc-rename">Name:</label>
        <input
          id="cm-tbc-rename"
          className="cm-input"
          value={v}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => setV(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              ok();
            }
          }}
        />
      </div>
    </Dialog>
  );
}
