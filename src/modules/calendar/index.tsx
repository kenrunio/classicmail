// Calendar module: Outlook 2007 calendar (Day / Work Week / Week / Month), Date Navigator,
// My Calendars, appointment / meeting items, reminders.
import { useEffect } from "react";
import type { ModuleDef, ModuleMenus } from "../../shell/types";
import { CustomToolbar, Icon, layoutHas, SEPARATOR as SEP, useSavedLayout, TbButton, TbDropdown, TbSplit, showMenu, type MenuItem, type ToolbarCommand } from "../../ui";
import { rpc } from "../../api/rpc";
import { newItemMenu } from "../../shell/newItems";
import { openWindow } from "../../api/windows";
import { NavPane } from "./NavPane";
import { CalendarView, navigate } from "./CalendarView";
import { copyItem, deleteItem, pasteItem, setCategories } from "./actions";
import { categorizeMenu, currentCategories, openColorCategories, showOnlyLabel, toggleShowOnly, useCategories } from "./categories";
import { openCleanUp } from "./cleanup";
import { goToDate, goToToday, newFromSelection, timeScaleItems, viewItems } from "./menus";
import { useCal, useCalSettings, type MonthDetail } from "./state";
import { useQueryClient } from "@tanstack/react-query";
import type { CalEvent } from "../../api/calendar";

/** Cached lists of calendar items (not the calendars or categories, whose ids are another table's). */
const ITEM_LISTS = [
  ["calendar", "events"],
  ["calendar", "search"],
  ["calendar", "series"],
];

/** The selected item, looked up in whatever calendar item lists are cached. */
function useSelectedItem(): () => CalEvent | undefined {
  const qc = useQueryClient();
  return () => {
    const id = useCal.getState().selectedId;
    if (id === null) return undefined;
    for (const [, data] of ITEM_LISTS.flatMap((queryKey) => qc.getQueriesData<CalEvent[]>({ queryKey }))) {
      if (Array.isArray(data)) {
        const hit = data.find((e) => e && e.id === id);
        if (hit) return hit;
      }
    }
    return undefined;
  };
}

/** "Categorize ▸" for the selected item (or "All Categories…" only, to edit the list). */
function categorizeItems(ev: CalEvent | undefined): MenuItem[] {
  if (!ev) return [{ label: "All Categories…", onClick: () => openColorCategories(null) }];
  return categorizeMenu(ev.categories ?? [], currentCategories(), (names) => setCategories(ev, names));
}

function arrangeItems(): MenuItem[] {
  const s = useCal.getState();
  return [
    { label: "Side by Side", radio: true, checked: s.arrangement === "sideBySide", onClick: () => useCal.getState().set({ arrangement: "sideBySide", overlaid: [] }) },
    { label: "Overlay", radio: true, checked: s.arrangement === "overlay", onClick: () => useCal.getState().set({ arrangement: "overlay" }) },
  ];
}

/** Toolbar "Show Only ▾": stays open while categories are ticked (each click redraws it). */
function showOnlyItems(reopen: () => void): MenuItem[] {
  const s = useCal.getState();
  const list = currentCategories();
  const show = s.showCats;
  const pick = (name: string) => {
    useCal.getState().set({ showCats: toggleShowOnly(useCal.getState().showCats, name, currentCategories()) });
    reopen();
  };
  return [
    { label: "All Categories", checked: !show, keepOpen: true, onClick: () => (useCal.getState().set({ showCats: null }), reopen()) },
    { type: "separator" },
    ...list.map((c): MenuItem => ({ label: c.name, icon: `cm-cat-${c.color}`, checked: !!show?.includes(c.name.toLowerCase()), keepOpen: true, onClick: () => pick(c.name) })),
    { label: "No Category", icon: "cm-cat-0", checked: !!show?.includes(""), keepOpen: true, onClick: () => pick("") },
    { type: "separator" },
    {
      label: "Line Up Categories in Columns",
      checked: s.lineUpCats,
      keepOpen: true,
      onClick: () => (useCal.getState().set({ lineUpCats: !useCal.getState().lineUpCats }), reopen()),
    },
  ];
}

function ShowOnlyButton() {
  const showCats = useCal((s) => s.showCats);
  const list = useCategories();
  const label = showOnlyLabel(showCats, list);
  return (
    <button
      className={`cm-tb-btn${showCats ? " pressed" : ""}`}
      title={
        showCats
          ? `Showing only: ${showCats.map((n) => (n ? (list.find((c) => c.name.toLowerCase() === n)?.name ?? n) : "No Category")).join(", ")}`
          : "Show only the items of some categories"
      }
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const open = () => showMenu(r.left, r.bottom, showOnlyItems(open), { minWidth: 200 });
        open();
      }}
    >
      <span>Show Only: {label}</span>
      <Icon name="chevron-down" size={10} />
    </button>
  );
}

/** The built-in Calendar toolbar (as in 1.24.17); the rest of the commands are in Customize Toolbar. */
export const CALENDAR_TOOLBAR: string[] = [
  "calendar.new",
  SEP,
  "calendar.print",
  "calendar.delete",
  SEP,
  "calendar.today",
  SEP,
  "calendar.day",
  "calendar.week",
  "calendar.month",
  "calendar.overlay",
  SEP,
  "calendar.categorize",
  "calendar.showOnly",
  "calendar.cleanUp",
  SEP,
  "calendar.addressBook",
];

function useCalendarToolbarCommands(): ToolbarCommand[] {
  const st = useCal();
  const selected = useSelectedItem();
  useCategories();
  const week = st.view === "week" || st.view === "workweek";
  const plain = st.listMode === "none";
  const button = (
    id: string,
    name: string,
    icon: string | undefined,
    p: { title?: string; onClick: () => unknown; disabled?: boolean; pressed?: boolean; iconOnly?: boolean },
  ): ToolbarCommand => ({
    id,
    name,
    icon,
    iconOnly: p.iconOnly,
    // a button without its own tooltip showed its text as one: keep that, whatever it is called
    render: (label) => <TbButton icon={icon} label={label} title={p.title ?? name} disabled={p.disabled} pressed={p.pressed} onClick={() => void p.onClick()} />,
  });
  return [
    {
      id: "calendar.new",
      name: "New",
      icon: "appointment",
      render: (label) => <TbSplit icon="appointment" label={label} title="New Appointment (Ctrl+N)" menu={newItemMenu} onClick={() => calendarModule.newItem()} />,
    },
    button("calendar.print", "Print", "print", { title: "Print (Ctrl+P)", onClick: () => window.print(), iconOnly: true }),
    button("calendar.delete", "Delete", "delete", {
      title: "Delete (Ctrl+D)",
      disabled: st.selectedId === null,
      iconOnly: true,
      onClick: () => {
        const ev = selected();
        if (ev) deleteItem(ev).then((ok) => ok && useCal.getState().set({ selectedId: null }));
      },
    }),
    button("calendar.today", "Today", "today", { title: "Go to Today", onClick: goToToday }),
    button("calendar.day", "Day", "view-day", { pressed: st.view === "day" && plain, onClick: () => st.setView("day") }),
    button("calendar.week", "Week", "view-week", { pressed: week && plain, onClick: () => st.setView(st.view === "week" ? "week" : "workweek") }),
    button("calendar.month", "Month", "view-month", { pressed: st.view === "month" && plain, onClick: () => st.setView("month") }),
    button("calendar.overlay", "Overlay", undefined, {
      title: "Side by Side / Overlay: show checked calendars next to each other or on top of each other",
      pressed: st.arrangement === "overlay",
      onClick: () => st.set({ arrangement: st.arrangement === "overlay" ? "sideBySide" : "overlay", overlaid: [] }),
    }),
    {
      id: "calendar.categorize",
      name: "Categorize",
      icon: "cm-cat-1",
      render: (label) => <TbDropdown icon="cm-cat-1" label={label} title="Categorize" menu={() => categorizeItems(selected())} />,
    },
    { id: "calendar.showOnly", name: "Show Only", widget: true, render: () => <ShowOnlyButton /> },
    button("calendar.cleanUp", "Clean Up", "delete", { title: "Clean Up Calendar: find and delete duplicate items", onClick: openCleanUp }),
    button("calendar.addressBook", "Address Book", "address-book", {
      title: "Address Book (Ctrl+Shift+B)",
      iconOnly: true,
      onClick: () => openWindow("address-book", {}, { label: "address-book", title: "Address Book" }),
    }),
    // ---- not on the toolbar by default (Customize Toolbar › Available commands) ----
    button("calendar.newAllDay", "New All Day Event", "calendar", { onClick: () => newFromSelection(useCal.getState().selection, { allDay: true }) }),
    button("calendar.newMeeting", "New Meeting Request", "meeting-request", {
      title: "New Meeting Request (Ctrl+Shift+Q)",
      onClick: () => newFromSelection(useCal.getState().selection, { meeting: true }),
    }),
    button("calendar.workWeek", "Work Week", "view-week", { pressed: st.view === "workweek" && plain, onClick: () => st.setView("workweek") }),
    button("calendar.previous", "Previous", "arrow-left", { title: "Previous (Alt+Left)", onClick: () => navigate(-1) }),
    button("calendar.next", "Next", "arrow-right", { title: "Next (Alt+Right)", onClick: () => navigate(1) }),
    button("calendar.goToDate", "Go to Date…", undefined, { title: "Go to Date (Ctrl+G)", onClick: goToDate }),
    button("calendar.recurrences", "View Recurrences", "recurring", {
      title: "Show the recurring appointments",
      pressed: st.listMode === "recurring",
      onClick: () => useCal.getState().set({ listMode: "recurring", search: "", selectedId: null }),
    }),
    button("calendar.sendReceive", "Send/Receive", "send-receive", { title: "Send/Receive All Folders (F9)", onClick: () => rpc("sync.now", {}) }),
    button("calendar.find", "Find", "find", { title: "Instant Search (Ctrl+E)", onClick: () => window.dispatchEvent(new CustomEvent("cm-focus-search")) }),
  ];
}

function ModToolbar() {
  // a category filter with Show Only taken off the toolbar would hide items with nothing on screen
  // saying so (Show Only is in no menu): drop the filter
  const saved = useSavedLayout("calendar");
  const filtered = useCal((s) => !!s.showCats);
  useEffect(() => {
    if (saved !== undefined && filtered && !layoutHas(saved, CALENDAR_TOOLBAR, "calendar.showOnly")) useCal.getState().set({ showCats: null });
  }, [saved, filtered]);
  return <CustomToolbar id="calendar" title="Calendar" commands={useCalendarToolbarCommands()} defaults={CALENDAR_TOOLBAR} />;
}

function useMenus(): ModuleMenus {
  const st = useCal();
  const settings = useCalSettings();
  const selected = useSelectedItem();
  const detail = (d: MonthDetail, label: string): MenuItem => ({ label, radio: true, checked: st.monthDetail === d, onClick: () => useCal.getState().set({ monthDetail: d }) });
  return {
    edit: [
      {
        label: "Copy",
        icon: "copy",
        shortcut: "Ctrl+C",
        disabled: st.selectedId === null,
        onClick: () => {
          const ev = selected();
          if (ev) copyItem(ev);
        },
      },
      { label: "Paste", icon: "paste", shortcut: "Ctrl+V", disabled: !st.clip.length || !st.selection, onClick: () => pasteItem(useCal.getState().selection) },
      { type: "separator" },
      {
        label: "Delete",
        icon: "delete",
        shortcut: "Ctrl+D",
        disabled: st.selectedId === null,
        onClick: () => {
          const ev = selected();
          if (ev) deleteItem(ev);
        },
      },
      { type: "separator" },
      { label: "Go to Date…", shortcut: "Ctrl+G", onClick: goToDate },
    ],
    view: [
      {
        label: "Current View",
        submenu: [
          ...viewItems(),
          { type: "separator" },
          { label: "Recurring Appointments", radio: true, checked: st.listMode === "recurring", onClick: () => useCal.getState().set({ listMode: "recurring", search: "" }) },
        ],
      },
      { label: "Day", icon: "view-day", shortcut: "Ctrl+Alt+1", radio: true, checked: st.view === "day", onClick: () => st.setView("day") },
      { label: "Work Week", icon: "view-week", shortcut: "Ctrl+Alt+2", radio: true, checked: st.view === "workweek", onClick: () => st.setView("workweek") },
      { label: "Week", icon: "view-week", shortcut: "Ctrl+Alt+3", radio: true, checked: st.view === "week", onClick: () => st.setView("week") },
      { label: "Month", icon: "view-month", shortcut: "Ctrl+Alt+4", radio: true, checked: st.view === "month", onClick: () => st.setView("month") },
      { type: "separator" },
      { label: "Month Details", submenu: [detail("low", "Low"), detail("medium", "Medium"), detail("high", "High")] },
      { label: "Time Scale", submenu: timeScaleItems(settings.timeScale) },
      { label: "Arrange Calendars", submenu: arrangeItems() },
      { type: "separator" },
      { label: "Today", icon: "today", onClick: goToToday },
      { label: "Previous", icon: "arrow-left", shortcut: "Alt+Left", onClick: () => navigate(-1) },
      { label: "Next", icon: "arrow-right", shortcut: "Alt+Right", onClick: () => navigate(1) },
    ],
    actions: [
      { label: "New Appointment", icon: "appointment", shortcut: "Ctrl+N", onClick: () => newFromSelection(useCal.getState().selection) },
      { label: "New All Day Event", icon: "calendar", onClick: () => newFromSelection(useCal.getState().selection, { allDay: true }) },
      { label: "New Meeting Request", icon: "meeting-request", shortcut: "Ctrl+Shift+Q", onClick: () => newFromSelection(useCal.getState().selection, { meeting: true }) },
      { type: "separator" },
      { label: "View Recurrences…", icon: "recurring", onClick: () => useCal.getState().set({ listMode: "recurring", search: "", selectedId: null }) },
      { type: "separator" },
      { label: "Categorize", icon: "cm-cat-1", submenu: categorizeItems(selected()) },
      { label: "Clean Up Calendar…", onClick: openCleanUp },
      { type: "separator" },
      { label: "Go to Date…", shortcut: "Ctrl+G", onClick: goToDate },
    ],
  };
}

export const calendarModule: ModuleDef = {
  id: "calendar",
  label: "Calendar",
  icon: "calendar",
  NavPane,
  View: CalendarView,
  Toolbar: ModToolbar,
  useMenus,
  newItem: () => newFromSelection(useCal.getState().selection),
};
