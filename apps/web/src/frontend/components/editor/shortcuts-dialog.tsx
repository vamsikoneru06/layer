"use client";

import { Search } from "lucide-react";
import { useState } from "react";
import { Button } from "@/frontend/components/ui/button";
import { Dialog } from "@/frontend/components/ui/dialog";
import { formatShortcut, OTHER_SHORTCUTS, SHORTCUT_ACTIONS, SHORTCUT_NAMES, type Action, type ActionId } from "./editor-actions";

type ShortcutCat = "all" | "edit" | "arrange" | "tools" | "view";

export function ShortcutsDialog({ open, onClose, actions, mac }: { open: boolean; onClose: () => void; actions: Record<ActionId, Action>; mac: boolean }) {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState<ShortcutCat>("all");
  const catOf = (name: string): ShortcutCat => {
    const lo = name.toLowerCase();
    if (/tool|eyedropper|pen tool|draw tool|hand tool|select tool/.test(lo)) return "tools";
    if (/zoom|ruler|grid|wireframe|panel|present/.test(lo)) return "view";
    if (/align|group|bring|send|flip|lock|mask|rotate/.test(lo)) return "arrange";
    return "edit";
  };
  const allRows = [
    ...SHORTCUT_ACTIONS.flatMap((id) => (actions[id].shortcut ? [{ name: SHORTCUT_NAMES[id] ?? actions[id].label, keys: formatShortcut(actions[id].shortcut!, mac) }] : [])),
    ...OTHER_SHORTCUTS.map((o) => ({ name: o.does, keys: formatShortcut(o.spec, mac) })),
  ];
  const needle = query.trim().toLowerCase();
  const rows = allRows.filter((r) => {
    if (cat !== "all" && catOf(r.name) !== cat) return false;
    return !needle || r.name.toLowerCase().includes(needle) || r.keys.toLowerCase().includes(needle);
  });
  return (
    <Dialog open={open} onClose={onClose} title="Keyboard shortcuts">
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter shortcuts…"
          aria-label="Filter keyboard shortcuts"
          className="h-8 w-full rounded-lg border-[.5px] border-line bg-field pr-2.5 pl-8 text-[13px] text-text outline-none focus:border-text/40"
        />
      </div>
      <div role="tablist" aria-label="Shortcut categories" className="flex gap-1">
        {(["all", "edit", "arrange", "tools", "view"] as const).map((c) => (
          <button
            key={c}
            type="button"
            role="tab"
            aria-selected={cat === c}
            onClick={() => setCat(c)}
            className={`h-7 rounded-lg px-2.5 text-[12px] font-medium capitalize ${cat === c ? "bg-text text-bg" : "bg-field text-muted hover:text-text"}`}
          >
            {c}
          </button>
        ))}
      </div>
      <ul className="flex max-h-[45vh] flex-col overflow-y-auto text-sm">
        {rows.length === 0 ? (
          <li className="py-4 text-center text-[13px] text-muted">No matching shortcuts.</li>
        ) : (
          rows.map((r) => (
            <li key={r.name} className="flex items-center justify-between gap-4 py-1.5">
              <span>{r.name}</span>
              <kbd className="rounded-md bg-field px-2 py-0.5 font-sans text-[12px] text-muted">{r.keys}</kbd>
            </li>
          ))
        )}
      </ul>
      <div className="flex justify-end">
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      </div>
    </Dialog>
  );
}
