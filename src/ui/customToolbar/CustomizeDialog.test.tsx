import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { LayoutEntry, ToolbarCommand } from "./layout";
import { CustomizeDialog } from "./CustomizeDialog";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const cmd = (id: string, name: string, extra: Partial<ToolbarCommand> = {}): ToolbarCommand => ({ id, name, icon: "print", render: () => null, ...extra });
const COMMANDS = [
  cmd("x.a", "Alpha", { iconOnly: true }),
  cmd("x.b", "Bravo"),
  cmd("x.w", "Widget", { widget: true }),
  cmd("x.c", "Charlie"),
  cmd("x.o", "Overlay", { icon: undefined }),
];
const DEFAULTS = ["x.a", "sep", "x.b"];

let root: Root;
const onOk = vi.fn();
const onCancel = vi.fn();
const open = (layout: LayoutEntry[]) =>
  act(() => root.render(<CustomizeDialog title="Customize Toolbar — Mail" commands={COMMANDS} layout={layout} defaults={DEFAULTS} onOk={onOk} onCancel={onCancel} />));
beforeEach(() => {
  onOk.mockClear();
  onCancel.mockClear();
  const host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});

const rows = (side: "available" | "toolbar") => [...document.querySelectorAll<HTMLElement>(`.cm-tbc-${side} .cm-tbc-row`)];
const names = (side: "available" | "toolbar") => rows(side).map((r) => r.textContent);
const click = (el: Element) => act(() => void el.dispatchEvent(new MouseEvent("click", { bubbles: true })));
const dbl = (el: Element) => act(() => void el.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })));
const button = (text: string) => [...document.querySelectorAll<HTMLButtonElement>(".cm-dialog button")].find((b) => b.textContent === text)!;
const row = (side: "available" | "toolbar", text: string) => rows(side).find((r) => r.textContent === text)!;
const nameBox = () => document.querySelector<HTMLInputElement>(".cm-tbc-name input")!;
const radio = (text: string) => [...document.querySelectorAll<HTMLLabelElement>(".cm-tbc-show label")].find((l) => l.textContent === text)!.querySelector("input")!;
const type = (input: HTMLInputElement, v: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, v);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });

describe("CustomizeDialog", () => {
  it("lists Separator first, then the commands not on the toolbar A–Z; the toolbar in order", () => {
    open([{ id: "x.a" }, { id: "sep" }, { id: "x.b" }]);
    expect(names("available")).toEqual(["Separator", "Charlie", "Overlay", "Widget"]);
    expect(names("toolbar")).toEqual(["Alpha", "──────", "Bravo"]);
    expect(rows("available")[1].querySelector("svg")).toBeTruthy();
  });

  it("Add puts the command after the selected toolbar row and selects it", () => {
    open([{ id: "x.a" }, { id: "sep" }, { id: "x.b" }]);
    click(row("toolbar", "Alpha"));
    click(row("available", "Charlie"));
    click(button("Add >"));
    expect(names("toolbar")).toEqual(["Alpha", "Charlie", "──────", "Bravo"]);
    expect(row("toolbar", "Charlie").classList.contains("selected")).toBe(true);
    expect(names("available")).not.toContain("Charlie");
  });

  it("with no toolbar row selected Add goes to the end; Separator can be added twice", () => {
    open([{ id: "x.a" }]);
    click(row("available", "Separator"));
    click(button("Add >"));
    click(row("available", "Separator"));
    click(button("Add >"));
    expect(names("toolbar")).toEqual(["Alpha", "──────", "──────"]);
  });

  it("Move Up / Move Down reorder, greyed at the ends; Remove gives the command back", () => {
    open([{ id: "x.a" }, { id: "sep" }, { id: "x.b" }]);
    click(row("toolbar", "Alpha"));
    expect(button("Move Up").disabled).toBe(true);
    click(button("Move Down"));
    expect(names("toolbar")).toEqual(["──────", "Alpha", "Bravo"]);
    click(row("toolbar", "Bravo"));
    expect(button("Move Down").disabled).toBe(true);
    click(button("< Remove"));
    expect(names("toolbar")).toEqual(["──────", "Alpha"]);
    expect(names("available")).toContain("Bravo");
  });

  it("double-click adds from Available and removes from the toolbar", () => {
    open([{ id: "x.a" }]);
    dbl(row("available", "Charlie"));
    expect(names("toolbar")).toEqual(["Alpha", "Charlie"]);
    dbl(row("toolbar", "Alpha"));
    expect(names("toolbar")).toEqual(["Charlie"]);
  });

  it("Name and Show change the selected button; OK hands back the layout", () => {
    open([{ id: "x.a" }, { id: "sep" }, { id: "x.b" }]);
    click(row("toolbar", "Bravo"));
    expect(nameBox().value).toBe("Bravo");
    type(nameBox(), "Bee");
    click(row("toolbar", "Alpha"));
    expect(radio("Icon only").checked).toBe(true);
    click(radio("Icon and text"));
    click(button("OK"));
    expect(onOk).toHaveBeenCalledWith([{ id: "x.a", display: "both" }, { id: "sep" }, { id: "x.b", name: "Bee" }]);
  });

  it("Name and Show are greyed for a widget and a separator; Show for a command without an icon", () => {
    open([{ id: "x.w" }, { id: "sep" }, { id: "x.o" }]);
    click(row("toolbar", "Widget"));
    expect(nameBox().disabled).toBe(true);
    expect(radio("Icon only").disabled).toBe(true);
    click(row("toolbar", "──────"));
    expect(nameBox().disabled).toBe(true);
    click(row("toolbar", "Overlay"));
    expect(nameBox().disabled).toBe(false);
    expect(radio("Icon and text").disabled).toBe(true);
  });

  it("Reset fills in the built-in layout", () => {
    open([{ id: "x.c", name: "C!" }]);
    click(button("Reset"));
    expect(names("toolbar")).toEqual(["Alpha", "──────", "Bravo"]);
    click(button("OK"));
    expect(onOk).toHaveBeenCalledWith([{ id: "x.a" }, { id: "sep" }, { id: "x.b" }]);
  });

  it("switching a button's display there and back hands back no display", () => {
    open([{ id: "x.a" }, { id: "sep" }, { id: "x.b" }]);
    click(row("toolbar", "Alpha"));
    click(radio("Icon and text"));
    click(radio("Icon only"));
    click(button("OK"));
    expect(onOk).toHaveBeenCalledWith([{ id: "x.a" }, { id: "sep" }, { id: "x.b" }]);
  });

  it("after Reset, a command picked in Available that is now on the toolbar can't be added again", () => {
    open([{ id: "x.a" }, { id: "sep" }]);
    click(row("available", "Bravo"));
    click(button("Reset"));
    expect(names("toolbar")).toEqual(["Alpha", "──────", "Bravo"]);
    expect(button("Add >").disabled).toBe(true);
  });

  it("Cancel hands back nothing", () => {
    open([{ id: "x.a" }]);
    dbl(row("available", "Charlie"));
    click(button("Cancel"));
    expect(onCancel).toHaveBeenCalled();
    expect(onOk).not.toHaveBeenCalled();
  });
});
