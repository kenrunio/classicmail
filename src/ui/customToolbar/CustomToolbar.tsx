// A module's toolbar drawn from its saved layout, with the right-click menu (Rename…, Icon Only /
// Icon and Text, Remove, Customize Toolbar…, Reset Toolbar) and the Rename / Customize windows.
import { useMemo, useState } from "react";
import { Toolbar, TbSep } from "../toolbar";
import { showMenu, type MenuItem } from "../menu";
import {
  canChangeDisplay,
  canRename,
  entryName,
  isDefault,
  normalize,
  resolveLayout,
  sameLayout,
  SEPARATOR,
  shownLabel,
  type Display,
  type LayoutEntry,
  type ToolbarCommand,
  type ToolbarId,
} from "./layout";
import { saveLayout, useSavedLayout } from "./store";
import { RenameDialog } from "./RenameDialog";
import { CustomizeDialog } from "./CustomizeDialog";

export interface MenuActions {
  rename(): void;
  setDisplay(d: Display): void;
  remove(): void;
  customize(): void;
  reset(): void;
  /** a layout is saved (Reset has something to do) */
  isCustomized: boolean;
}

/** The right-click menu of a button (`cmd`) or a separator (`cmd` null). */
export function buttonMenu(entry: LayoutEntry, cmd: ToolbarCommand | null, a: MenuActions): MenuItem[] {
  const items: MenuItem[] = [];
  if (cmd && canRename(cmd)) items.push({ label: "Rename…", onClick: a.rename });
  if (cmd && canChangeDisplay(cmd)) {
    const text = shownLabel(entry, cmd) !== undefined;
    items.push(
      { label: "Icon Only", radio: true, checked: !text, onClick: () => a.setDisplay("icon") },
      { label: "Icon and Text", radio: true, checked: text, onClick: () => a.setDisplay("both") },
    );
  }
  if (items.length) items.push({ type: "separator" });
  items.push({ label: "Remove", onClick: a.remove }, { type: "separator" }, ...toolbarMenu(a));
  return items;
}

/** Right-click on empty toolbar space. */
function toolbarMenu(a: Pick<MenuActions, "customize" | "reset" | "isCustomized">): MenuItem[] {
  return [
    { label: "Customize Toolbar…", onClick: a.customize },
    { label: "Reset Toolbar", disabled: !a.isCustomized, onClick: a.reset },
  ];
}

/** The slot under a right-click: the element itself, or (a greyed-out button gets no mouse events)
 *  the slot whose box holds the point. */
function slotAt(e: React.MouseEvent): number | null {
  const hit = (e.target as Element).closest?.("[data-tb-index]");
  const el =
    hit ??
    [...e.currentTarget.querySelectorAll("[data-tb-index]")].find((s) => {
      const r = s.getBoundingClientRect();
      return e.clientX >= r.left && e.clientX < r.right && e.clientY >= r.top && e.clientY < r.bottom;
    });
  return el ? Number(el.getAttribute("data-tb-index")) : null;
}

export function CustomToolbar({
  id,
  title,
  commands,
  defaults,
}: {
  id: ToolbarId;
  /** the module's name, for the Customize window's title */
  title: string;
  commands: ToolbarCommand[];
  defaults: string[];
}) {
  const saved = useSavedLayout(id);
  const byId = useMemo(() => new Map(commands.map((c) => [c.id, c])), [commands]);
  const known = useMemo(() => new Set(byId.keys()), [byId]);
  const layout = useMemo(() => resolveLayout(saved, defaults, known), [saved, defaults, known]);
  const [renaming, setRenaming] = useState<number | null>(null);
  const [customizing, setCustomizing] = useState(false);
  const isCustomized = saved !== null && saved !== undefined;

  /** Save `next` unless it changes nothing; back to the built-in toolbar = clear the setting, so
   *  later versions' built-in toolbars still apply. */
  const commit = (next: LayoutEntry[], label: string) => {
    const n = normalize(next, byId);
    if (sameLayout(n, layout)) return;
    void saveLayout(id, isDefault(n, defaults) ? null : n, label);
  };
  const change = (i: number, patch: Partial<LayoutEntry>, label: string) =>
    commit(
      layout.map((e, j) => (j === i ? { ...e, ...patch } : e)),
      label,
    );
  const actions = (i: number | null): MenuActions => ({
    rename: () => i !== null && setRenaming(i),
    setDisplay: (d) => i !== null && change(i, { display: d }, "Change Toolbar Button"),
    remove: () =>
      i !== null &&
      commit(
        layout.filter((_, j) => j !== i),
        "Remove Toolbar Button",
      ),
    customize: () => setCustomizing(true),
    reset: () => void saveLayout(id, null, "Reset Toolbar"),
    isCustomized,
  });

  const onContextMenu = (e: React.MouseEvent) => {
    // a window a widget opened (a portal) passes its React events up through the toolbar: not ours
    if (!e.currentTarget.contains(e.target as Node)) return;
    // a text box on the toolbar keeps its own Cut / Copy / Paste (Customize can still move it)
    if ((e.target as Element).closest?.("input, textarea")) return;
    e.preventDefault();
    e.stopPropagation();
    const i = slotAt(e);
    const entry = i === null ? null : layout[i];
    const items = entry ? buttonMenu(entry, entry.id === SEPARATOR ? null : (byId.get(entry.id) ?? null), actions(i)) : toolbarMenu(actions(null));
    showMenu(e.clientX, e.clientY, items, { minWidth: 170 });
  };

  const renameEntry = renaming === null ? null : layout[renaming];
  const renameCmd = renameEntry ? byId.get(renameEntry.id) : undefined;
  return (
    <>
      <Toolbar className="cm-tb-custom" onContextMenu={onContextMenu}>
        {layout.map((e, i) => {
          const c = e.id === SEPARATOR ? null : byId.get(e.id);
          return (
            <span key={`${e.id}-${i}`} className="cm-tb-slot" data-tb-index={i}>
              {c ? c.render(shownLabel(e, c)) : <TbSep />}
            </span>
          );
        })}
      </Toolbar>
      {customizing && (
        <CustomizeDialog
          title={`Customize Toolbar — ${title}`}
          commands={commands}
          layout={layout}
          defaults={defaults}
          onCancel={() => setCustomizing(false)}
          onOk={(next) => {
            setCustomizing(false);
            commit(next, "Customize Toolbar");
          }}
        />
      )}
      {renameEntry && renameCmd && (
        <RenameDialog
          initial={entryName(renameEntry, renameCmd)}
          onDone={(name) => {
            setRenaming(null);
            if (name === null || renaming === null) return;
            const own = name && name !== renameCmd.name ? name : undefined;
            if (own !== renameEntry.name) change(renaming, { name: own }, "Rename Toolbar Button");
          }}
        />
      )}
    </>
  );
}
