// A toolbar's saved layout: setting `toolbar.<module>` (null = built-in). Changes go through the
// app's Undo history (Ctrl+Z), like Reorder Folders; every main window refreshes on
// `settings.changed`.
import { useQuery } from "@tanstack/react-query";
import { rpc } from "../../api/rpc";
import { undoable } from "../../api/undo";
import { queryClient } from "../../api/query";
import { errorBox } from "../dialog";
import type { LayoutEntry, ToolbarId } from "./layout";

export const toolbarKey = (id: ToolbarId) => `toolbar.${id}`;

/** The stored value as it is (resolveLayout makes sense of it); undefined while loading. */
export function useSavedLayout(id: ToolbarId): unknown {
  const key = toolbarKey(id);
  return useQuery({ queryKey: ["settings", key], queryFn: () => rpc<unknown>("settings.get", { key }) }).data;
}

export async function saveLayout(id: ToolbarId, layout: LayoutEntry[] | null, undoLabel: string): Promise<void> {
  const key = toolbarKey(id);
  queryClient.setQueryData(["settings", key], layout);
  try {
    await undoable(undoLabel, "settings.set", { key, value: layout });
  } catch (e) {
    queryClient.invalidateQueries({ queryKey: ["settings", key] });
    errorBox(e);
  }
}
