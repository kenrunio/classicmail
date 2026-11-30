// Right-click a toolbar › Customize Toolbar…: Available commands on the left, the toolbar on the
// right (Add, Remove, Move Up / Down), the selected button's Name and Show (icon only / icon and
// text), Reset to the built-in layout. Nothing is saved until OK.
import { useState } from "react";
import { Dialog } from "../dialog";
import { Icon } from "../icons";
import { availableCommands, canChangeDisplay, canRename, SEPARATOR, shownLabel, type LayoutEntry, type ToolbarCommand } from "./layout";

const SEP_ROW = "──────";

/** The layout as saved: own names trimmed, a name equal to the command's own (or empty) dropped. */
function tidy(list: LayoutEntry[], byId: Map<string, ToolbarCommand>): LayoutEntry[] {
  return list.map((e) => {
    const n: LayoutEntry = { id: e.id };
    const name = e.name?.trim();
    if (name && name !== byId.get(e.id)?.name) n.name = name;
    if (e.display) n.display = e.display;
    return n;
  });
}

export function CustomizeDialog({
  title,
  commands,
  layout,
  defaults,
  onOk,
  onCancel,
}: {
  title: string;
  commands: ToolbarCommand[];
  layout: LayoutEntry[];
  defaults: string[];
  onOk: (layout: LayoutEntry[]) => void;
  onCancel: () => void;
}) {
  const byId = new Map(commands.map((c) => [c.id, c]));
  const [list, setList] = useState<LayoutEntry[]>(layout);
  const [right, setRight] = useState<number | null>(null);
  const [left, setLeft] = useState<string | null>(null);
  const available = availableCommands(list, commands);

  const add = (id: string | null = left) => {
    if (!id) return;
    const at = right === null ? list.length : right + 1;
    setList([...list.slice(0, at), { id }, ...list.slice(at)]);
    setRight(at);
    if (id !== SEPARATOR) setLeft(null);
  };
  const remove = (i: number | null = right) => {
    if (i === null) return;
    const next = list.filter((_, j) => j !== i);
    setList(next);
    setRight(next.length ? Math.min(i, next.length - 1) : null);
  };
  const move = (d: -1 | 1) => {
    if (right === null) return;
    const to = right + d;
    if (to < 0 || to >= list.length) return;
    const next = [...list];
    [next[right], next[to]] = [next[to], next[right]];
    setList(next);
    setRight(to);
  };
  const patch = (p: Partial<LayoutEntry>) => right !== null && setList(list.map((e, j) => (j === right ? { ...e, ...p } : e)));

  const sel = right === null ? null : list[right];
  const selCmd = sel && sel.id !== SEPARATOR ? (byId.get(sel.id) ?? null) : null;
  const text = sel && selCmd ? shownLabel(sel, selCmd) !== undefined : false;
  const nameOk = !!selCmd && canRename(selCmd);
  const showOk = !!selCmd && canChangeDisplay(selCmd);

  const rowOf = (key: string, icon: string | undefined, label: string, selected: boolean, onClick: () => void, onDoubleClick: () => void) => (
    <div key={key} className={`cm-tbc-row${selected ? " selected" : ""}`} onClick={onClick} onDoubleClick={onDoubleClick}>
      <span className="cm-tbc-icon">{icon && <Icon name={icon} />}</span>
      {label}
    </div>
  );

  return (
    <Dialog
      title={title}
      width={560}
      onClose={onCancel}
      footer={
        <>
          <button className="cm-button cm-tbc-reset" onClick={() => (setList(defaults.map((id) => ({ id }))), setRight(null))}>
            Reset
          </button>
          <button className="cm-button default" onClick={() => onOk(tidy(list, byId))}>
            OK
          </button>
          <button className="cm-button" onClick={onCancel}>
            Cancel
          </button>
        </>
      }
    >
      <div className="cm-tbc">
        <div className="cm-tbc-col">
          <div>Available commands:</div>
          <div className="cm-tbc-list cm-tbc-available">
            {rowOf(
              SEPARATOR,
              undefined,
              "Separator",
              left === SEPARATOR,
              () => setLeft(SEPARATOR),
              () => add(SEPARATOR),
            )}
            {available.map((c) =>
              rowOf(
                c.id,
                c.icon,
                c.name,
                left === c.id,
                () => setLeft(c.id),
                () => add(c.id),
              ),
            )}
          </div>
        </div>
        <div className="cm-tbc-buttons">
          <button className="cm-button" disabled={!left} onClick={() => add()}>
            Add &gt;
          </button>
          <button className="cm-button" disabled={right === null} onClick={() => remove()}>
            &lt; Remove
          </button>
          <button className="cm-button" disabled={right === null || right === 0} onClick={() => move(-1)}>
            Move Up
          </button>
          <button className="cm-button" disabled={right === null || right === list.length - 1} onClick={() => move(1)}>
            Move Down
          </button>
        </div>
        <div className="cm-tbc-col">
          <div>Toolbar:</div>
          <div className="cm-tbc-list cm-tbc-toolbar">
            {list.map((e, i) => {
              const c = e.id === SEPARATOR ? null : byId.get(e.id);
              return rowOf(
                `${e.id}-${i}`,
                c?.icon,
                c ? e.name || c.name : SEP_ROW,
                right === i,
                () => setRight(i),
                () => remove(i),
              );
            })}
          </div>
        </div>
      </div>
      <div className="cm-tbc-props">
        <label className="cm-tbc-name">
          Name:
          <input className="cm-input" disabled={!nameOk} value={nameOk && sel && selCmd ? (sel.name ?? selCmd.name) : ""} onChange={(e) => patch({ name: e.target.value })} />
        </label>
        <span className="cm-tbc-show">
          Show:
          <label>
            <input type="radio" name="cm-tbc-show" disabled={!showOk} checked={showOk && !text} onChange={() => patch({ display: "icon" })} />
            Icon only
          </label>
          <label>
            <input type="radio" name="cm-tbc-show" disabled={!showOk} checked={showOk && text} onChange={() => patch({ display: "both" })} />
            Icon and text
          </label>
        </span>
      </div>
    </Dialog>
  );
}
