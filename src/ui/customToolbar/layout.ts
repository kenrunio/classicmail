// Customizable toolbars: the saved layout of a module's toolbar (setting `toolbar.<module>`) and
// the commands it is made of. A module declares its commands (id, name, icon, how to draw it with
// its live state) and its built-in layout; the saved layout only says which commands, in what
// order, under what name and showing text or not. Unset = the built-in layout.
// Design: docs/superpowers/specs/2026-11-30-customizable-toolbars-design.md
import type { ReactNode } from "react";

export type ToolbarId = "mail" | "calendar" | "contacts" | "tasks";

/** A separator's entry id (separators may appear any number of times). */
export const SEPARATOR = "sep";

/** "icon": icon only; "both": icon and text. */
export type Display = "icon" | "both";

export interface LayoutEntry {
  id: string;
  /** own name instead of the command's (shown when the button shows text) */
  name?: string;
  display?: Display;
}

export interface ToolbarCommand {
  /** stable id, e.g. "mail.forward" */
  id: string;
  /** name in the Customize window, and the button's text when it shows text */
  name: string;
  icon?: string;
  /** shown as icon only unless the layout says otherwise (today's text-less buttons) */
  iconOnly?: boolean;
  /** draws its own content (a search box, "Show Only: …"): no Rename and no display choice */
  widget?: boolean;
  /** the button with its live state; `label` undefined = icon only. Keeps its own tooltip. */
  render: (label: string | undefined) => ReactNode;
}

const isDisplay = (v: unknown): v is Display => v === "icon" || v === "both";

/** The layout to show: the saved one with unknown and repeated commands left out, or the built-in
 *  one when nothing (or nothing readable) is saved. */
export function resolveLayout(saved: unknown, defaults: string[], known: ReadonlySet<string>): LayoutEntry[] {
  if (!Array.isArray(saved)) return defaults.map((id) => ({ id }));
  const seen = new Set<string>();
  const out: LayoutEntry[] = [];
  for (const raw of saved) {
    if (!raw || typeof raw !== "object") continue;
    const { id, name, display } = raw as Record<string, unknown>;
    if (typeof id !== "string") continue;
    if (id !== SEPARATOR) {
      if (!known.has(id) || seen.has(id)) continue;
      seen.add(id);
    }
    const e: LayoutEntry = { id };
    if (typeof name === "string" && name) e.name = name;
    if (isDisplay(display)) e.display = display;
    out.push(e);
  }
  return out;
}

export const entryName = (e: LayoutEntry, c: ToolbarCommand) => e.name || c.name;
export const canRename = (c: ToolbarCommand) => !c.widget;
export const canChangeDisplay = (c: ToolbarCommand) => !c.widget && !!c.icon;

/** The button's text, or undefined for icon only. */
export function shownLabel(e: LayoutEntry, c: ToolbarCommand): string | undefined {
  if (!canChangeDisplay(c)) return entryName(e, c);
  const display = e.display ?? (c.iconOnly ? "icon" : "both");
  return display === "icon" ? undefined : entryName(e, c);
}

/** Commands not on the toolbar, A–Z by name. */
export function availableCommands(layout: LayoutEntry[], commands: ToolbarCommand[]): ToolbarCommand[] {
  const on = new Set(layout.map((e) => e.id));
  return commands.filter((c) => !on.has(c.id)).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}

export function sameLayout(a: LayoutEntry[], b: LayoutEntry[]): boolean {
  return a.length === b.length && a.every((e, i) => e.id === b[i].id && e.name === b[i].name && e.display === b[i].display);
}

/** The built-in layout, untouched (nothing renamed or switched). */
export function isDefault(layout: LayoutEntry[], defaults: string[]): boolean {
  return sameLayout(
    layout,
    defaults.map((id) => ({ id })),
  );
}

/** The layout as it is stored: a name equal to the command's own (or blank) and a display equal to
 *  the button's own are left out, so a change made and unmade is no change. */
export function normalize(layout: LayoutEntry[], byId: ReadonlyMap<string, ToolbarCommand>): LayoutEntry[] {
  return layout.map((e) => {
    const c = byId.get(e.id);
    const n: LayoutEntry = { id: e.id };
    const name = e.name?.trim();
    if (c && name && name !== c.name && canRename(c)) n.name = name;
    if (c && e.display && canChangeDisplay(c) && e.display !== (c.iconOnly ? "icon" : "both")) n.display = e.display;
    return n;
  });
}

/** Whether a command is on the toolbar shown (the built-in one when nothing is saved). */
export function layoutHas(saved: unknown, defaults: string[], id: string): boolean {
  return resolveLayout(saved, defaults, new Set([id])).some((e) => e.id === id);
}
