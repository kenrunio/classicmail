import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createPortal } from "react-dom";
import type { LayoutEntry, ToolbarCommand } from "./layout";
import type { MenuItem } from "../menu";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let saved: unknown = null;
const saveLayout = vi.fn(async () => {});
vi.mock("./store", () => ({ useSavedLayout: () => saved, saveLayout }));

const { CustomToolbar, buttonMenu } = await import("./CustomToolbar");
const { MenuHost, closeMenu } = await import("../menu");

const btn = (id: string, name: string, extra: Partial<ToolbarCommand> = {}): ToolbarCommand => ({
  id,
  name,
  icon: "x",
  render: (label) => (
    <button className="cm-tb-btn" data-cmd={id} title={`${name} tip`}>
      {label ?? ""}
    </button>
  ),
  ...extra,
});
const COMMANDS = [
  btn("x.a", "A", { iconOnly: true }),
  btn("x.b", "B"),
  btn("x.w", "W", { widget: true }),
  btn("x.c", "C"),
  { id: "x.box", name: "Box", widget: true, render: () => <input data-cmd="x.box" /> },
  { id: "x.pop", name: "Pop", widget: true, render: () => <span data-cmd="x.pop">{createPortal(<div className="x-popup">popup</div>, document.body)}</span> },
];
const DEFAULTS = ["x.a", "sep", "x.b", "x.w"];

let root: Root;
const draw = () =>
  act(() =>
    root.render(
      <>
        <CustomToolbar id="mail" title="Mail" commands={COMMANDS} defaults={DEFAULTS} />
        <MenuHost />
      </>,
    ),
  );
beforeEach(() => {
  saved = null;
  saveLayout.mockClear();
  const host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => closeMenu());
  act(() => root.unmount());
  document.body.innerHTML = "";
});

const slots = () => [...document.querySelectorAll<HTMLElement>("[data-tb-index]")];
const shown = () => slots().map((s) => s.querySelector("[data-cmd]")?.getAttribute("data-cmd") + ":" + (s.textContent ?? ""));
const labels = (items: MenuItem[]) => items.flatMap((i) => ("label" in i && i.label ? [i.label] : []));
const rightClick = (el: Element) => act(() => void el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 5, clientY: 5 })));
const menuItem = (text: string) => [...document.querySelectorAll<HTMLElement>(".cm-menu-label")].find((e) => e.textContent === text)!;
const choose = (text: string) =>
  act(
    () =>
      void menuItem(text)
        .closest<HTMLElement>(".cm-menu-item")!
        .dispatchEvent(new MouseEvent("click", { bubbles: true })),
  );

describe("CustomToolbar", () => {
  it("draws the built-in layout when nothing is saved", () => {
    draw();
    expect(slots()).toHaveLength(4);
    expect(shown()).toEqual(["x.a:", "undefined:", "x.b:B", "x.w:W"]);
  });

  it("draws a saved layout, with own names and text", () => {
    saved = [
      { id: "x.b", name: "Bee" },
      { id: "x.a", display: "both" },
    ];
    draw();
    expect(shown()).toEqual(["x.b:Bee", "x.a:A"]);
  });

  it("an emptied toolbar is still there and right-clickable", () => {
    saved = [];
    draw();
    const bar = document.querySelector(".cm-tb-custom")!;
    expect(bar).toBeTruthy();
    rightClick(bar);
    expect(menuItem("Customize Toolbar…")).toBeTruthy();
  });

  it("a right-click inside a text box keeps the box's own Cut / Copy / Paste menu", () => {
    saved = [{ id: "x.box" }];
    draw();
    const ev = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 5, clientY: 5 });
    act(() => void document.querySelector('[data-cmd="x.box"]')!.dispatchEvent(ev));
    expect(ev.defaultPrevented).toBe(false);
    expect(document.querySelector(".cm-menu-label")).toBeNull();
  });

  it("a right-click in a window a toolbar widget opened (a portal) is not the toolbar's", () => {
    saved = [{ id: "x.pop" }];
    draw();
    const ev = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 5, clientY: 5 });
    act(() => void document.querySelector(".x-popup")!.dispatchEvent(ev));
    expect(document.querySelector(".cm-menu-label")).toBeNull();
  });

  it("choosing the display a button already has saves nothing", () => {
    draw();
    rightClick(document.querySelector('[data-cmd="x.b"]')!);
    choose("Icon and Text");
    expect(saveLayout).not.toHaveBeenCalled();
  });

  it("a change that brings the toolbar back to the built-in one clears the setting", () => {
    saved = [{ id: "x.a", display: "both" }, { id: "sep" }, { id: "x.b" }, { id: "x.w" }];
    draw();
    rightClick(document.querySelector('[data-cmd="x.a"]')!);
    choose("Icon Only");
    expect(saveLayout).toHaveBeenCalledWith("mail", null, "Change Toolbar Button");
  });

  it("removing the one extra button clears the setting too", () => {
    saved = [{ id: "x.a" }, { id: "sep" }, { id: "x.b" }, { id: "x.w" }, { id: "x.c" }];
    draw();
    rightClick(document.querySelector('[data-cmd="x.c"]')!);
    choose("Remove");
    expect(saveLayout).toHaveBeenCalledWith("mail", null, "Remove Toolbar Button");
  });

  it("a display set back to the button's own is not stored", () => {
    saved = [{ id: "x.b", display: "icon" }];
    draw();
    rightClick(document.querySelector('[data-cmd="x.b"]')!);
    choose("Icon and Text");
    expect(saveLayout).toHaveBeenCalledWith("mail", [{ id: "x.b" }], "Change Toolbar Button");
  });

  it("Remove saves the rest of the layout as one undoable step", () => {
    draw();
    rightClick(document.querySelector('[data-cmd="x.b"]')!);
    choose("Remove");
    expect(saveLayout).toHaveBeenCalledWith("mail", [{ id: "x.a" }, { id: "sep" }, { id: "x.w" }], "Remove Toolbar Button");
  });

  it("Icon and Text switches a text-less button", () => {
    draw();
    rightClick(document.querySelector('[data-cmd="x.a"]')!);
    choose("Icon and Text");
    expect(saveLayout).toHaveBeenCalledWith("mail", [{ id: "x.a", display: "both" }, { id: "sep" }, { id: "x.b" }, { id: "x.w" }], "Change Toolbar Button");
  });

  it("Reset clears the saved layout", () => {
    saved = [{ id: "x.b" }];
    draw();
    rightClick(document.querySelector('[data-cmd="x.b"]')!);
    choose("Reset Toolbar");
    expect(saveLayout).toHaveBeenCalledWith("mail", null, "Reset Toolbar");
  });

  it("Rename… asks for the name; the command's own name (or nothing) clears it", () => {
    draw();
    rightClick(document.querySelector('[data-cmd="x.b"]')!);
    choose("Rename…");
    const input = document.querySelector<HTMLInputElement>(".cm-dialog input")!;
    expect(input.value).toBe("B");
    const type = (v: string) =>
      act(() => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, v);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
    type("Bee");
    act(() => void input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
    expect(saveLayout).toHaveBeenCalledWith("mail", [{ id: "x.a" }, { id: "sep" }, { id: "x.b", name: "Bee" }, { id: "x.w" }], "Rename Toolbar Button");
    expect(document.querySelector(".cm-dialog")).toBeNull();
  });
});

describe("Customize Toolbar…", () => {
  const dialogButton = (text: string) => [...document.querySelectorAll<HTMLButtonElement>(".cm-dialog button")].find((b) => b.textContent === text)!;
  const openCustomize = () => {
    rightClick(document.querySelector(".cm-tb-custom")!);
    choose("Customize Toolbar…");
  };

  it("opens for this module's toolbar", () => {
    draw();
    openCustomize();
    expect(document.querySelector(".cm-dialog")?.getAttribute("aria-label")).toBe("Customize Toolbar — Mail");
  });

  it("OK without a change saves nothing (no empty Undo step)", () => {
    saved = [{ id: "x.b" }];
    draw();
    openCustomize();
    act(() => void dialogButton("OK").dispatchEvent(new MouseEvent("click", { bubbles: true })));
    expect(saveLayout).not.toHaveBeenCalled();
    expect(document.querySelector(".cm-dialog")).toBeNull();
  });

  it("OK on the built-in layout clears the setting, so later versions' defaults still apply", () => {
    saved = [{ id: "x.b" }];
    draw();
    openCustomize();
    act(() => void dialogButton("Reset").dispatchEvent(new MouseEvent("click", { bubbles: true })));
    act(() => void dialogButton("OK").dispatchEvent(new MouseEvent("click", { bubbles: true })));
    expect(saveLayout).toHaveBeenCalledWith("mail", null, "Customize Toolbar");
  });

  it("OK with a change saves the new layout", () => {
    draw();
    openCustomize();
    const toolbarRow = [...document.querySelectorAll(".cm-tbc-toolbar .cm-tbc-row")].find((r) => r.textContent === "B")!;
    act(() => void toolbarRow.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })));
    act(() => void dialogButton("OK").dispatchEvent(new MouseEvent("click", { bubbles: true })));
    expect(saveLayout).toHaveBeenCalledWith("mail", [{ id: "x.a" }, { id: "sep" }, { id: "x.w" }], "Customize Toolbar");
  });
});

describe("buttonMenu", () => {
  const actions = { rename: vi.fn(), setDisplay: vi.fn(), remove: vi.fn(), customize: vi.fn(), reset: vi.fn(), isCustomized: true };
  it("a button: Rename, Icon Only / Icon and Text, Remove, Customize, Reset", () => {
    const items = buttonMenu({ id: "x.b" }, COMMANDS[1], actions);
    expect(labels(items)).toEqual(["Rename…", "Icon Only", "Icon and Text", "Remove", "Customize Toolbar…", "Reset Toolbar"]);
    expect(items.find((i) => "label" in i && i.label === "Icon and Text")).toMatchObject({ checked: true });
  });
  it("a widget: no Rename, no display choice", () => {
    expect(labels(buttonMenu({ id: "x.w" }, COMMANDS[2], actions))).toEqual(["Remove", "Customize Toolbar…", "Reset Toolbar"]);
  });
  it("a command without an icon: Rename but no display choice", () => {
    expect(labels(buttonMenu({ id: "o" }, btn("o", "Overlay", { icon: undefined }), actions))).toEqual(["Rename…", "Remove", "Customize Toolbar…", "Reset Toolbar"]);
  });
  it("a separator: Remove, Customize, Reset", () => {
    expect(labels(buttonMenu({ id: "sep" } as LayoutEntry, null, actions))).toEqual(["Remove", "Customize Toolbar…", "Reset Toolbar"]);
  });
  it("Reset is greyed out on an untouched toolbar", () => {
    const items = buttonMenu({ id: "x.b" }, COMMANDS[1], { ...actions, isCustomized: false });
    expect(items.find((i) => "label" in i && i.label === "Reset Toolbar")).toMatchObject({ disabled: true });
  });
});
