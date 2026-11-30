import { describe, expect, it } from "vitest";
import { availableCommands, entryName, isDefault, layoutHas, resolveLayout, sameLayout, shownLabel, type ToolbarCommand } from "./layout";

const cmd = (id: string, name: string, extra: Partial<ToolbarCommand> = {}): ToolbarCommand => ({ id, name, icon: "x", render: () => null, ...extra });
const known = new Set(["a", "b"]);
const DEFAULTS = ["a", "sep", "b"];

describe("resolveLayout", () => {
  it("no saved layout (or a broken one) is the built-in default", () => {
    for (const saved of [null, undefined, "x", {}, 5]) {
      expect(resolveLayout(saved, DEFAULTS, known)).toEqual([{ id: "a" }, { id: "sep" }, { id: "b" }]);
    }
  });

  it("skips unknown ids, repeats and non-entries; separators may repeat", () => {
    const saved = [{ id: "b" }, { id: "zz" }, { id: "a", name: "A!", display: "icon" }, { id: "b" }, 5, null, { id: "sep" }, { id: "sep" }];
    expect(resolveLayout(saved, DEFAULTS, known)).toEqual([{ id: "b" }, { id: "a", name: "A!", display: "icon" }, { id: "sep" }, { id: "sep" }]);
  });

  it("drops an empty name and an unknown display", () => {
    expect(resolveLayout([{ id: "a", name: "", display: "big" }], DEFAULTS, known)).toEqual([{ id: "a" }]);
  });

  it("an emptied toolbar stays empty", () => {
    expect(resolveLayout([], DEFAULTS, known)).toEqual([]);
  });
});

describe("shownLabel", () => {
  const fwd = cmd("f", "Forward", { iconOnly: true });
  it("icon-only by default for a text-less button", () => {
    expect(shownLabel({ id: "f" }, fwd)).toBeUndefined();
  });
  it("its own name or the custom one when shown with text", () => {
    expect(shownLabel({ id: "f", display: "both" }, fwd)).toBe("Forward");
    expect(shownLabel({ id: "f", name: "Fwd", display: "both" }, fwd)).toBe("Fwd");
    expect(shownLabel({ id: "b" }, cmd("b", "Mail Merge"))).toBe("Mail Merge");
  });
  it("a command without an icon, or a widget, always shows its text", () => {
    expect(shownLabel({ id: "o", display: "icon" }, cmd("o", "Overlay", { icon: undefined }))).toBe("Overlay");
    expect(shownLabel({ id: "w", display: "icon" }, cmd("w", "Show Only", { widget: true }))).toBe("Show Only");
  });
  it("entryName is the custom name, else the command's", () => {
    expect(entryName({ id: "f", name: "Fwd" }, fwd)).toBe("Fwd");
    expect(entryName({ id: "f" }, fwd)).toBe("Forward");
  });
});

describe("availableCommands", () => {
  it("the commands not on the toolbar, A–Z", () => {
    const all = [cmd("a", "Zeta"), cmd("b", "beta"), cmd("c", "Alpha")];
    expect(availableCommands([{ id: "a" }, { id: "sep" }], all).map((c) => c.id)).toEqual(["c", "b"]);
  });
});

describe("isDefault / sameLayout", () => {
  it("default only when the same ids with nothing renamed or changed", () => {
    expect(isDefault([{ id: "a" }, { id: "sep" }], ["a", "sep"])).toBe(true);
    expect(isDefault([{ id: "a", name: "x" }, { id: "sep" }], ["a", "sep"])).toBe(false);
    expect(isDefault([{ id: "a", display: "both" }, { id: "sep" }], ["a", "sep"])).toBe(false);
    expect(isDefault([{ id: "sep" }, { id: "a" }], ["a", "sep"])).toBe(false);
  });
  it("sameLayout compares id, name and display in order", () => {
    expect(sameLayout([{ id: "a", name: "x" }], [{ id: "a", name: "x" }])).toBe(true);
    expect(sameLayout([{ id: "a", name: "x" }], [{ id: "a" }])).toBe(false);
    expect(sameLayout([{ id: "a" }], [{ id: "a", display: "icon" }])).toBe(false);
    expect(sameLayout([{ id: "a" }], [{ id: "a" }, { id: "b" }])).toBe(false);
  });
});

describe("layoutHas", () => {
  it("whether a command is on the toolbar shown (built-in when nothing is saved)", () => {
    expect(layoutHas(null, ["a", "sep", "b"], "b")).toBe(true);
    expect(layoutHas([{ id: "a" }], ["a", "sep", "b"], "b")).toBe(false);
    expect(layoutHas([{ id: "b" }], ["a"], "b")).toBe(true);
  });
});
