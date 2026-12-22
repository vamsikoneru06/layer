"use client";

import { Menu as MenuIcon } from "lucide-react";
import { Menu } from "@/frontend/components/ui/menu";
import { MENUS, toMenuItems, type Action, type ActionId } from "./editor-actions";

const TITLES = { file: "File", edit: "Edit", insert: "Insert", text: "Text", arrange: "Arrange", view: "View", help: "Help" } as const;

export function MenuBar({ actions, mac }: { actions: Record<ActionId, Action>; mac: boolean }) {
  return (
    <nav aria-label="Editor menus" className="flex items-center">
      {(Object.keys(TITLES) as (keyof typeof TITLES)[]).map((key) => (
        <Menu
          key={key}
          align="start"
          items={toMenuItems(actions, MENUS[key], mac)}
          trigger={(props) => (
            <button type="button" {...props} className="h-8 rounded-lg px-2.5 text-[13px] font-medium hover:bg-field aria-expanded:bg-field">
              {TITLES[key]}
            </button>
          )}
        />
      ))}
    </nav>
  );
}

/** Rulers and the side panels don't exist on a phone, and Help lists keyboard shortcuts. */
const PHONE_HIDDEN = new Set<ActionId>(["toggleRulers", "togglePanels"]);
const PHONE_MENU: readonly (ActionId | "separator")[] = [MENUS.file, MENUS.edit, MENUS.arrange, MENUS.view].flatMap((m, i) => [...(i > 0 ? (["separator"] as const) : []), ...m.filter((e) => e === "separator" || !PHONE_HIDDEN.has(e))]);

/** On a phone the menus share one button: File, Edit, Arrange and View in a single list. */
export function PhoneMenu({ actions, mac }: { actions: Record<ActionId, Action>; mac: boolean }) {
  return (
    <Menu
      align="start"
      // No keyboard shortcuts: a phone has no keyboard to press them on.
      items={toMenuItems(actions, PHONE_MENU, mac).map((item) => (item === "separator" ? item : { ...item, shortcut: undefined }))}
      trigger={(props) => (
        <button type="button" {...props} aria-label="Menu" className="flex size-8 flex-none items-center justify-center rounded-lg hover:bg-field aria-expanded:bg-field">
          <MenuIcon aria-hidden className="size-[18px]" />
        </button>
      )}
    />
  );
}
